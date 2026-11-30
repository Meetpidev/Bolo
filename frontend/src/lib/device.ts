import type { LanguageCode } from '../types.ts';

const DEVICE_KEY = 'bolo_device_id';
const LANG_KEY = 'bolo_language';

export function getDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_KEY);
    if (existing && existing.length >= 8) return existing;
    const id =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `dev-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(DEVICE_KEY, id);
    return id;
  } catch {
    return 'dev-fallback';
  }
}

export function getSavedLanguage(): LanguageCode {
  try {
    const raw = localStorage.getItem(LANG_KEY);
    if (raw === 'hi' || raw === 'gu' || raw === 'mr' || raw === 'en') return raw;
  } catch {
    // ignore storage errors
  }
  return 'hi';
}

export function saveLanguage(lang: LanguageCode): void {
  try {
    localStorage.setItem(LANG_KEY, lang);
  } catch {
    // ignore
  }
}

export function getLastChapterId(profileId: string): string | null {
  try {
    return localStorage.getItem(`bolo_last_chapter_${profileId}`);
  } catch {
    return null;
  }
}

export function saveLastChapterId(profileId: string, chapterId: string): void {
  try {
    localStorage.setItem(`bolo_last_chapter_${profileId}`, chapterId);
  } catch {
    // ignore
  }
}

const LEARN_MANUAL_KEY = 'bolo_learn_manual_mode';
const LEARN_EVENT_QUEUE_KEY = 'bolo_offline_learn_events';

export function getLearnManualMode(): boolean {
  try {
    return localStorage.getItem(LEARN_MANUAL_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setLearnManualMode(manual: boolean): void {
  try {
    localStorage.setItem(LEARN_MANUAL_KEY, manual ? 'true' : 'false');
  } catch {
    // ignore
  }
}

export interface QueuedLearnEvent {
  lessonId: string;
  cardId: string;
  type: 'VIEWED' | 'REPLAYED' | 'SIMPLER' | 'EXAMPLE' | 'WORD_LOOKUP' | 'DOUBT' | 'CHECK_PASSED' | 'CHECK_FAILED';
}

export function enqueueOfflineLearnEvents(events: QueuedLearnEvent[]): void {
  if (!events.length) return;
  try {
    const raw = localStorage.getItem(LEARN_EVENT_QUEUE_KEY);
    const existing: QueuedLearnEvent[] = raw ? JSON.parse(raw) : [];
    const merged = [...existing, ...events].slice(-120);
    localStorage.setItem(LEARN_EVENT_QUEUE_KEY, JSON.stringify(merged));
  } catch {
    // ignore
  }
}

export function takeOfflineLearnEvents(): QueuedLearnEvent[] {
  try {
    const raw = localStorage.getItem(LEARN_EVENT_QUEUE_KEY);
    if (!raw) return [];
    localStorage.removeItem(LEARN_EVENT_QUEUE_KEY);
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
