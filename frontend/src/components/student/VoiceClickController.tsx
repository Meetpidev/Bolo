import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Check, Mic, MicOff, Volume2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { t } from '../../lib/i18n.ts';
import { getLocaleForLanguage, isCurrentlySpeaking, subscribeSpeakingState } from '../../utils/speech.ts';
import { findMatchingClickable, triggerVoiceClick } from '../../utils/voiceClick.ts';

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string; confidence?: number };
  }>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

const VOICE_CLICK_PREF_KEY = 'bolo_voice_click_enabled';

function loadVoiceClickPref(): boolean {
  try {
    return localStorage.getItem(VOICE_CLICK_PREF_KEY) === 'true';
  } catch {
    return false;
  }
}

function saveVoiceClickPref(val: boolean): void {
  try {
    localStorage.setItem(VOICE_CLICK_PREF_KEY, val ? 'true' : 'false');
  } catch {
    // ignore
  }
}

export function VoiceClickController() {
  const { pathname } = useLocation();
  const { language } = useAuth();

  // Hide on admin dashboard routes
  const isAdminRoute = pathname.startsWith('/admin');
  const supported = getSpeechRecognitionCtor() !== null;

  const [enabled, setEnabled] = useState<boolean>(() => loadVoiceClickPref());
  const [listening, setListening] = useState(false);
  const [pausedForTts, setPausedForTts] = useState(false);
  const [heardText, setHeardText] = useState('');
  const [clickedLabel, setClickedLabel] = useState('');
  const [permError, setPermError] = useState('');

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const enabledRef = useRef(enabled);
  const languageRef = useRef(language);
  const restartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastClickAtRef = useRef(0);

  enabledRef.current = enabled;
  languageRef.current = language;

  const showFeedback = useCallback((heard: string, clicked: string) => {
    setHeardText(heard);
    setClickedLabel(clicked);
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = setTimeout(() => {
      setHeardText('');
      setClickedLabel('');
    }, 2600);
  }, []);

  const stopRecognition = useCallback(() => {
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      try {
        rec.onend = null;
        rec.onerror = null;
        rec.onresult = null;
        rec.stop();
      } catch {
        // ignore
      }
    }
    setListening(false);
  }, []);

  const startRecognition = useCallback(() => {
    if (!enabledRef.current || isAdminRoute) return;
    if (isCurrentlySpeaking()) {
      setPausedForTts(true);
      return;
    }
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;

    stopRecognition();
    setPausedForTts(false);
    setPermError('');

    const rec = new Ctor();
    rec.lang = getLocaleForLanguage(languageRef.current);
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 3;

    rec.onstart = () => {
      setListening(true);
    };

    rec.onresult = (event) => {
      if (isCurrentlySpeaking()) return;
      const now = Date.now();
      // Cooldown prevents double-clicking on rapid interim + final results
      if (now - lastClickAtRef.current < 900) return;

      let latestTranscript = '';
      let isFinal = false;
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        latestTranscript = res[0]?.transcript?.trim() || '';
        if (res.isFinal) isFinal = true;
      }

      if (!latestTranscript) return;
      setHeardText(latestTranscript);

      // Avoid hijacking free-form answer typing when a text input/textarea is actively focused,
      // unless the spoken phrase is a strict exact button command (like "Next", "Send", "Skip", "Replay").
      const activeEl = document.activeElement;
      const isTypingFieldFocused =
        activeEl instanceof HTMLTextAreaElement ||
        (activeEl instanceof HTMLInputElement &&
          ['text', 'search', 'email', 'password', 'tel', 'url'].includes(activeEl.type));

      const match = findMatchingClickable(latestTranscript, languageRef.current, {
        strictOnly: isTypingFieldFocused || !isFinal,
      });

      if (match) {
        lastClickAtRef.current = now;
        showFeedback(latestTranscript, match.label);
        triggerVoiceClick(match);
      } else if (isFinal) {
        if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
        feedbackTimerRef.current = setTimeout(() => setHeardText(''), 1800);
      }
    };

    rec.onerror = (ev) => {
      const code = ev?.error || '';
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        setPermError(t(languageRef.current, 'voiceClickMicDenied'));
        setEnabled(false);
        saveVoiceClickPref(false);
        stopRecognition();
      }
    };

    rec.onend = () => {
      setListening(false);
      recognitionRef.current = null;
      if (enabledRef.current && !isAdminRoute && !isCurrentlySpeaking()) {
        restartTimerRef.current = setTimeout(() => {
          startRecognition();
        }, 350);
      }
    };

    recognitionRef.current = rec;
    try {
      rec.start();
    } catch {
      // ignore already-started race
    }
  }, [isAdminRoute, showFeedback, stopRecognition]);

  // Pause voice recognition while Bolo is speaking aloud so Bolo doesn't click buttons with its own voice;
  // resume automatically right after Bolo finishes speaking.
  useEffect(() => {
    return subscribeSpeakingState((speaking) => {
      if (!enabledRef.current || isAdminRoute) return;
      if (speaking) {
        setPausedForTts(true);
        stopRecognition();
      } else {
        setPausedForTts(false);
        if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
        restartTimerRef.current = setTimeout(() => {
          startRecognition();
        }, 280);
      }
    });
  }, [isAdminRoute, startRecognition, stopRecognition]);

  // Start / restart recognition when enabled, language changes, or route changes
  useEffect(() => {
    if (isAdminRoute || !enabled) {
      stopRecognition();
      setPausedForTts(false);
      return;
    }
    startRecognition();
    return () => {
      stopRecognition();
    };
  }, [enabled, language, pathname, isAdminRoute, startRecognition, stopRecognition]);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
      stopRecognition();
    };
  }, [stopRecognition]);

  if (isAdminRoute || !supported) return null;

  const toggleVoiceClick = () => {
    const next = !enabled;
    setPermError('');
    setEnabled(next);
    saveVoiceClickPref(next);
  };

  return (
    <div
      data-voice-ignore="true"
      className="fixed bottom-4 right-4 z-40 flex flex-col items-end gap-2 pointer-events-none"
    >
      {/* Live heard / clicked pill */}
      {(clickedLabel || heardText || permError) && (
        <div
          className={`pointer-events-auto max-w-xs rounded-2xl border-[1.5px] border-[#17181a] px-3.5 py-2 text-xs font-extrabold shadow-sm flex items-center gap-2 ${
            permError
              ? 'bg-rose-50 text-rose-900'
              : clickedLabel
                ? 'bg-emerald-100 text-emerald-950'
                : 'bg-[#fffde8] text-[#17181a]'
          }`}
        >
          {clickedLabel ? (
            <>
              <Check className="w-4 h-4 shrink-0 text-emerald-700" />
              <span className="truncate">{clickedLabel}</span>
            </>
          ) : permError ? (
            <span>{permError}</span>
          ) : (
            <span className="truncate">“{heardText}”</span>
          )}
        </div>
      )}

      {/* Floating Voice-to-Click Toggle Button */}
      <button
        type="button"
        data-voice-ignore="true"
        onClick={toggleVoiceClick}
        aria-pressed={enabled}
        aria-label={t(language, 'voiceClickToggle')}
        className={`pointer-events-auto min-h-[52px] rounded-full border-[1.5px] border-[#17181a] px-4 py-2.5 flex items-center gap-2.5 text-sm font-extrabold shadow-md transition-transform active:scale-95 cursor-pointer ${
          enabled
            ? pausedForTts
              ? 'bg-[#e0e9ff] text-[#0b3fd9]'
              : 'bg-[#0b3fd9] text-white bolo-mic-pulse'
            : 'bg-[#fffde8] text-[#17181a] hover:bg-[#e0e9ff]'
        }`}
      >
        {enabled ? (
          pausedForTts ? (
            <Volume2 className="w-5 h-5 shrink-0" />
          ) : (
            <Mic className="w-5 h-5 shrink-0" />
          )
        ) : (
          <MicOff className="w-5 h-5 shrink-0 text-[#0b3fd9]" />
        )}
        <span className="whitespace-nowrap">
          {enabled
            ? listening
              ? t(language, 'voiceClickListening')
              : t(language, 'voiceClickActive')
            : t(language, 'voiceClickBtn')}
        </span>
      </button>
    </div>
  );
}
