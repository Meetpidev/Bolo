import type { LanguageCode } from '../types.ts';

export type SpeechLocale = 'hi-IN' | 'gu-IN' | 'mr-IN' | 'en-IN';

export const LOCALE_MAP: Record<LanguageCode, SpeechLocale> = {
  hi: 'hi-IN',
  gu: 'gu-IN',
  mr: 'mr-IN',
  en: 'en-IN',
};

const LANGUAGE_NAME_KEYWORDS: Record<LanguageCode, string[]> = {
  gu: ['gujarati', 'ગુજરાતી', 'niranjan', 'dhwani'],
  hi: ['hindi', 'हिन्दी', 'हिंदी', 'swara', 'madhur', 'lekha', 'hemant', 'kalpana'],
  mr: ['marathi', 'मराठी', 'aarohi', 'manohar'],
  en: ['india', 'indian', 'neerja', 'prabhat', 'rishi', 'veena', 'heera', 'ravi'],
};

const PREFERRED_NATURAL_MARKERS = ['natural', 'neural', 'google', 'online', 'wavenet', 'studio'];
const PREFERRED_TEACHER_VOICES = ['dhwani', 'swara', 'aarohi', 'neerja', 'lekha', 'google'];

export interface VoiceSelectionResult {
  voice: SpeechSynthesisVoice | null;
  locale: SpeechLocale;
  isExactLocale: boolean;
  quality: 'native-natural' | 'native-local' | 'fallback' | 'none';
}

interface CachedAudioClip {
  buffer: ArrayBuffer;
  mimeType: string;
}

let activeToken = 0;
let activeAudio: HTMLAudioElement | null = null;
let activeSource: AudioBufferSourceNode | null = null;
let activeAbort: AbortController | null = null;
let speakingNow = false;
const speakingListeners = new Set<(speaking: boolean) => void>();

function setSpeakingState(next: boolean): void {
  if (speakingNow === next) return;
  speakingNow = next;
  for (const listener of speakingListeners) {
    try {
      listener(next);
    } catch {
      // ignore
    }
  }
}

export function isCurrentlySpeaking(): boolean {
  return speakingNow;
}

export function subscribeSpeakingState(listener: (speaking: boolean) => void): () => void {
  speakingListeners.add(listener);
  return () => {
    speakingListeners.delete(listener);
  };
}

// Cache raw audio clips (audio/mpeg or audio/wav) keyed by `${lang}:${cleanText}`
// so repeated prompts, page revisits, and prefetched karaoke sentences play instantaneously.
const audioClipCache = new Map<string, CachedAudioClip>();
const inflightFetches = new Map<string, Promise<CachedAudioClip | null>>();
const MAX_AUDIO_CACHE = 100;

// Shared Web Audio API context: once resumed inside any single user gesture (tap/click/key),
// it stays unlocked across async fetches and SPA page transitions, even on Safari & iframes.
let sharedAudioCtx: AudioContext | null = null;
let pendingAutoplay: (() => void) | null = null;
let unlockListenersAttached = false;

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

export type GujaratiVoiceChoice = 'niranjan' | 'dhwani';
const GU_VOICE_PREF_KEY = 'bolo_gujarati_voice';

export function getGujaratiVoicePref(): GujaratiVoiceChoice {
  try {
    const saved = localStorage.getItem(GU_VOICE_PREF_KEY);
    return saved === 'dhwani' ? 'dhwani' : 'niranjan';
  } catch {
    return 'niranjan';
  }
}

export function setGujaratiVoicePref(voice: GujaratiVoiceChoice): void {
  try {
    localStorage.setItem(GU_VOICE_PREF_KEY, voice);
  } catch {
    // ignore
  }
}

export function getLocaleForLanguage(lang: LanguageCode): SpeechLocale {
  return LOCALE_MAP[lang] ?? 'hi-IN';
}

export function isSpeechSupported(): boolean {
  return typeof window !== 'undefined' && (typeof Audio !== 'undefined' || 'speechSynthesis' in window);
}

function normalizeBcp47(tag: string): string {
  return tag.trim().replace(/_/g, '-').toLowerCase();
}

function getOrCreateAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (sharedAudioCtx) return sharedAudioCtx;
  const AudioCtx =
    window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  try {
    sharedAudioCtx = new AudioCtx();
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

function unlockAudioOnGesture(): void {
  const ctx = getOrCreateAudioContext();
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  const fn = pendingAutoplay;
  if (fn) {
    pendingAutoplay = null;
    fn();
  }
}

function ensureAutoplayUnlockListeners(): void {
  if (unlockListenersAttached || typeof window === 'undefined') return;
  unlockListenersAttached = true;

  window.addEventListener('pointerdown', unlockAudioOnGesture, { passive: true, capture: true });
  window.addEventListener('touchstart', unlockAudioOnGesture, { passive: true, capture: true });
  window.addEventListener('keydown', unlockAudioOnGesture, { passive: true, capture: true });
}

// Attach listeners eagerly so the student's very first interaction unlocks AudioContext for all subsequent screens.
ensureAutoplayUnlockListeners();

/**
 * Waits for browser speechSynthesis voices to finish populating (handles Chrome's async voiceschanged event).
 */
export async function getAvailableVoices(): Promise<SpeechSynthesisVoice[]> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  const immediate = window.speechSynthesis.getVoices();
  if (immediate.length > 0) return immediate;

  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.speechSynthesis.removeEventListener?.('voiceschanged', finish);
      resolve(window.speechSynthesis.getVoices());
    };
    window.speechSynthesis.addEventListener?.('voiceschanged', finish);
    setTimeout(finish, 450);
  });
}

/**
 * Scores and selects the best available browser SpeechSynthesisVoice for the student's locale
 * (hi-IN, gu-IN, mr-IN, en-IN), prioritizing exact locale + Natural/Neural/Google voices.
 */
export function selectBestBrowserVoice(
  voices: SpeechSynthesisVoice[],
  lang: LanguageCode
): VoiceSelectionResult {
  const locale = getLocaleForLanguage(lang);
  if (!voices.length) {
    return { voice: null, locale, isExactLocale: false, quality: 'none' };
  }

  const targetLocale = normalizeBcp47(locale);
  const langPrefix = lang.toLowerCase();
  const keywords = LANGUAGE_NAME_KEYWORDS[lang];

  let bestVoice: SpeechSynthesisVoice | null = null;
  let bestScore = -1;
  let bestExact = false;
  let bestNatural = false;

  for (const voice of voices) {
    const vLang = normalizeBcp47(voice.lang || '');
    const vName = (voice.name || '').toLowerCase();

    const isExactLocaleMatch = vLang === targetLocale;
    const isPrefixMatch = vLang === langPrefix || vLang.startsWith(`${langPrefix}-`);
    const isKeywordMatch = keywords.some((kw) => vName.includes(kw));

    // Only consider voices that actually belong to the requested language first
    if (!isExactLocaleMatch && !isPrefixMatch && !isKeywordMatch) continue;

    let score = 0;
    if (isExactLocaleMatch) score += 100;
    else if (isPrefixMatch) score += 70;
    if (isKeywordMatch) score += 35;

    const isNatural = PREFERRED_NATURAL_MARKERS.some((m) => vName.includes(m)) || !voice.localService;
    if (isNatural) score += 30;
    if (PREFERRED_TEACHER_VOICES.some((t) => vName.includes(t))) score += 15;
    if (vName.includes('google')) score += 10;

    if (score > bestScore) {
      bestScore = score;
      bestVoice = voice;
      bestExact = isExactLocaleMatch || isPrefixMatch || isKeywordMatch;
      bestNatural = isNatural;
    }
  }

  if (bestVoice && bestExact) {
    return {
      voice: bestVoice,
      locale,
      isExactLocale: true,
      quality: bestNatural ? 'native-natural' : 'native-local',
    };
  }

  // Last-resort browser fallback if OS lacks Gujarati/Marathi voices (e.g. hi-IN for Indic script)
  if (lang !== 'en') {
    const hiVoice = voices.find((v) => {
      const vl = normalizeBcp47(v.lang || '');
      return vl === 'hi-in' || vl.startsWith('hi-');
    });
    if (hiVoice) {
      return { voice: hiVoice, locale, isExactLocale: false, quality: 'fallback' };
    }
  }

  const enInVoice = voices.find((v) => normalizeBcp47(v.lang || '') === 'en-in');
  return {
    voice: enInVoice ?? voices[0] ?? null,
    locale,
    isExactLocale: false,
    quality: 'fallback',
  };
}

export function stopSpeaking(): void {
  activeToken++;
  pendingAutoplay = null;
  if (activeAbort) {
    activeAbort.abort();
    activeAbort = null;
  }
  if (activeSource) {
    try {
      activeSource.onended = null;
      activeSource.stop();
      activeSource.disconnect();
    } catch {
      // ignore
    }
    activeSource = null;
  }
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.currentTime = 0;
    } catch {
      // ignore
    }
    activeAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
  setSpeakingState(false);
}

async function speakWithBrowserSynthesis(
  text: string,
  lang: LanguageCode,
  rate: number,
  token: number
): Promise<void> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const voices = await getAvailableVoices();
  if (token !== activeToken) return;

  const selected = selectBestBrowserVoice(voices, lang);

  return new Promise((resolve) => {
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      if (selected.voice) {
        utter.voice = selected.voice;
      }
      // Always stamp the exact target BCP-47 locale (gu-IN / hi-IN / mr-IN / en-IN)
      utter.lang = selected.isExactLocale && selected.voice?.lang ? selected.voice.lang : selected.locale;
      utter.rate = rate;
      utter.pitch = 1;

      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        clearTimeout(safetyTimer);
        resolve();
      };
      const safetyTimer = setTimeout(done, Math.max(7000, text.length * 140));
      utter.onend = done;
      utter.onerror = done;

      if (token !== activeToken) {
        done();
        return;
      }
      window.speechSynthesis.speak(utter);
    } catch {
      resolve();
    }
  });
}

async function fetchNativeTtsClip(
  text: string,
  lang: LanguageCode,
  signal?: AbortSignal
): Promise<CachedAudioClip | null> {
  const clean = text.trim().slice(0, 650);
  if (!clean) return null;
  const guVoice = lang === 'gu' ? getGujaratiVoicePref() : undefined;
  const key = guVoice ? `${lang}:${guVoice}:${clean}` : `${lang}:${clean}`;
  const cached = audioClipCache.get(key);
  if (cached) return cached;

  const existing = inflightFetches.get(key);
  if (existing) return existing;

  const promise = (async (): Promise<CachedAudioClip | null> => {
    const controller = new AbortController();
    const onParentAbort = () => controller.abort();
    signal?.addEventListener('abort', onParentAbort, { once: true });
    const timeout = setTimeout(() => controller.abort(), 14_000);

    try {
      for (let attempt = 0; attempt < 2; attempt++) {
        if (controller.signal.aborted) return null;
        try {
          const res = await fetch(`${API_BASE}/api/quiz/tts`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(guVoice ? { text: clean, language: lang, voice: guVoice } : { text: clean, language: lang }),
            signal: controller.signal,
          });
          if (!res.ok) {
            if (attempt === 0) continue;
            return null;
          }
          const mimeType = (res.headers.get('content-type') || 'audio/mpeg').split(';')[0].trim();
          const buffer = await res.arrayBuffer();
          if (buffer.byteLength < 100) {
            if (attempt === 0) continue;
            return null;
          }
          clearTimeout(timeout);
          const clip: CachedAudioClip = { buffer, mimeType };
          if (audioClipCache.size >= MAX_AUDIO_CACHE) {
            const oldest = audioClipCache.keys().next().value;
            if (oldest) audioClipCache.delete(oldest);
          }
          audioClipCache.set(key, clip);
          return clip;
        } catch {
          if (attempt === 1 || controller.signal.aborted) {
            clearTimeout(timeout);
            return null;
          }
        }
      }
      clearTimeout(timeout);
      return null;
    } finally {
      clearTimeout(timeout);
      signal?.removeEventListener('abort', onParentAbort);
      inflightFetches.delete(key);
    }
  })();

  inflightFetches.set(key, promise);
  return promise;
}

type PlayResult = 'played' | 'blocked' | 'failed';

async function playWithAudioContext(clip: CachedAudioClip, rate: number, token: number): Promise<PlayResult> {
  const ctx = sharedAudioCtx;
  if (!ctx || ctx.state !== 'running') return 'blocked';
  if (token !== activeToken) return 'failed';

  try {
    const decoded = await ctx.decodeAudioData(clip.buffer.slice(0));
    if (token !== activeToken) return 'failed';

    return await new Promise<PlayResult>((resolve) => {
      const source = ctx.createBufferSource();
      source.buffer = decoded;
      source.playbackRate.value = rate;
      source.connect(ctx.destination);
      activeSource = source;

      let settled = false;
      const finish = (res: PlayResult) => {
        if (settled) return;
        settled = true;
        if (activeSource === source) activeSource = null;
        try {
          source.disconnect();
        } catch {
          // ignore
        }
        resolve(res);
      };

      source.onended = () => finish('played');
      try {
        source.start(0);
      } catch {
        finish('failed');
      }
    });
  } catch {
    return 'failed';
  }
}

async function playWithHtmlAudio(clip: CachedAudioClip, rate: number, token: number): Promise<PlayResult> {
  if (token !== activeToken) return 'failed';

  const blob = new Blob([clip.buffer], { type: clip.mimeType || 'audio/mpeg' });
  const blobUrl = URL.createObjectURL(blob);

  return new Promise<PlayResult>((resolve) => {
    const audio = new Audio(blobUrl);
    audio.playbackRate = rate;
    activeAudio = audio;

    let settled = false;
    const finish = (result: PlayResult) => {
      if (settled) return;
      settled = true;
      if (activeAudio === audio) activeAudio = null;
      URL.revokeObjectURL(blobUrl);
      resolve(result);
    };

    audio.onended = () => finish('played');
    audio.onerror = () => finish('failed');

    audio.play().catch((err: unknown) => {
      const name = err && typeof err === 'object' && 'name' in err ? String((err as { name: string }).name) : '';
      if (name === 'NotAllowedError') {
        finish('blocked');
      } else {
        finish('failed');
      }
    });
  });
}

async function playServerNativeTts(
  text: string,
  lang: LanguageCode,
  rate: number,
  token: number
): Promise<PlayResult> {
  const controller = new AbortController();
  activeAbort = controller;
  const clip = await fetchNativeTtsClip(text, lang, controller.signal);
  if (activeAbort === controller) activeAbort = null;
  if (!clip || token !== activeToken) return 'failed';

  if (sharedAudioCtx && sharedAudioCtx.state === 'running') {
    const ctxResult = await playWithAudioContext(clip, rate, token);
    if (ctxResult === 'played' || token !== activeToken) return ctxResult;
  }

  return playWithHtmlAudio(clip, rate, token);
}

/**
 * Unified global speech playback for exact Gujarati (gu-IN), Hindi (hi-IN), Marathi (mr-IN), and Indian English (en-IN).
 * Guarantees authentic native pronunciation across all OS/browsers (including Windows without local Gujarati packs)
 * via dedicated server-side native TTS first, with smart locale-matched browser voice selection as offline fallback.
 */
export async function speakText(
  text: string,
  lang: LanguageCode,
  options?: { rate?: number; onAutoplayBlocked?: () => void }
): Promise<void> {
  ensureAutoplayUnlockListeners();
  const clean = text.trim();
  if (!clean) return;
  stopSpeaking();
  const token = activeToken;
  const rate = options?.rate ?? 1;
  setSpeakingState(true);

  try {
    const result = await playServerNativeTts(clean, lang, rate, token);
    if (token !== activeToken) return;

    if (result === 'played') return;

    if (result === 'blocked') {
      options?.onAutoplayBlocked?.();
      pendingAutoplay = () => {
        speakText(clean, lang, { rate });
      };
      return;
    }

    // Offline / unreachable server fallback using best detected browser voice for hi-IN / gu-IN / mr-IN / en-IN
    await speakWithBrowserSynthesis(clean, lang, rate, token);
  } finally {
    if (token === activeToken) {
      setSpeakingState(false);
    }
  }
}

/**
 * Splits English, Hindi/Marathi (।), and Gujarati text into clean readable sentences.
 */
export function splitIntoSentences(text: string): string[] {
  const clean = text.trim();
  if (!clean) return [];
  const parts = clean
    .split(/(?<=[.!?।])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts : [clean];
}

/**
 * Speaks an array of sentences sequentially with next-sentence prefetching so Learn Mode karaoke highlighting
 * stays synchronized in exact Gujarati (gu-IN), Hindi (hi-IN), Marathi (mr-IN), or Indian English (en-IN).
 */
export async function speakSentences(
  sentences: string[],
  lang: LanguageCode,
  options?: {
    rate?: number;
    startIndex?: number;
    onSentenceIndex?: (idx: number) => void;
    onDone?: () => void;
    onAutoplayBlocked?: () => void;
  }
): Promise<void> {
  ensureAutoplayUnlockListeners();
  if (!sentences.length) {
    options?.onDone?.();
    return;
  }
  stopSpeaking();
  const token = activeToken;
  const rate = options?.rate ?? 1;
  const start = Math.max(0, options?.startIndex ?? 0);
  setSpeakingState(true);

  try {
    for (let i = start; i < sentences.length; i++) {
      if (token !== activeToken) return;
      const sentence = sentences[i].trim();
      if (!sentence) continue;

      // Prefetch the next sentence while the current one plays for gapless karaoke narration
      const nextSentence = sentences[i + 1]?.trim();
      if (nextSentence) {
        fetchNativeTtsClip(nextSentence, lang).catch(() => {});
      }

      options?.onSentenceIndex?.(i);

      const result = await playServerNativeTts(sentence, lang, rate, token);
      if (token !== activeToken) return;

      if (result === 'played') continue;

      if (result === 'blocked') {
        options?.onAutoplayBlocked?.();
        pendingAutoplay = () => {
          speakSentences(sentences, lang, {
            rate,
            startIndex: i,
            onSentenceIndex: options?.onSentenceIndex,
            onDone: options?.onDone,
          });
        };
        return;
      }

      // Offline fallback using best matched browser voice for the student's locale
      await speakWithBrowserSynthesis(sentence, lang, rate, token);
    }

    if (token === activeToken) {
      options?.onSentenceIndex?.(-1);
      options?.onDone?.();
    }
  } finally {
    if (token === activeToken) {
      setSpeakingState(false);
    }
  }
}
