import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  HelpCircle,
  Lightbulb,
  Loader2,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  Star,
  Turtle,
  Volume2,
  X,
} from 'lucide-react';
import { apiRequest } from '../../lib/api.ts';
import { detectLearnCommand } from '../../lib/commands.ts';
import {
  enqueueOfflineLearnEvents,
  getLearnManualMode,
  takeOfflineLearnEvents,
  type QueuedLearnEvent,
} from '../../lib/device.ts';
import { t } from '../../lib/i18n.ts';
import { speakSentences, speakText, splitIntoSentences, stopSpeaking } from '../../utils/speech.ts';
import type {
  CardEventType,
  LanguageCode,
  LearnCard,
  LearnGlossaryTerm,
} from '../../types.ts';
import { Button } from '../ui/Button.tsx';
import { Card } from '../ui/Card.tsx';

export interface LearnPlayerProps {
  mode: 'student' | 'preview';
  lessonId: string;
  chapterId: string;
  chapterTitle: string;
  language: LanguageCode;
  cards: LearnCard[];
  glossary: LearnGlossaryTerm[];
  checkEveryCards?: number;
  initialCardIndex?: number;
  studentToken?: string | null;
  resumeWelcome?: boolean;
  onClose: () => void;
  onTakeQuiz?: () => void;
}

type ViewLayer = 'normal' | 'simpler' | 'example';
type ScreenMode = 'card' | 'check' | 'summary';

const CONFETTI_PIECES = [
  { left: '8%', color: '#0b3fd9', delay: '0s', duration: '2.1s' },
  { left: '18%', color: '#f59e0b', delay: '0.2s', duration: '2.4s' },
  { left: '29%', color: '#10b981', delay: '0.1s', duration: '2.2s' },
  { left: '41%', color: '#f43f5e', delay: '0.35s', duration: '2.5s' },
  { left: '53%', color: '#0b3fd9', delay: '0.15s', duration: '2.0s' },
  { left: '64%', color: '#f59e0b', delay: '0.4s', duration: '2.6s' },
  { left: '75%', color: '#10b981', delay: '0.05s', duration: '2.3s' },
  { left: '87%', color: '#8b5cf6', delay: '0.25s', duration: '2.1s' },
  { left: '94%', color: '#f43f5e', delay: '0.3s', duration: '2.4s' },
];

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function kindLabel(kind: LearnCard['kind'], lang: LanguageCode): string {
  if (kind === 'INTRO') return t(lang, 'learnCardKindIntro');
  if (kind === 'EXAMPLE') return t(lang, 'learnCardKindExample');
  if (kind === 'SUMMARY') return t(lang, 'learnCardKindSummary');
  return t(lang, 'learnCardKindConcept');
}

export function LearnPlayer({
  mode,
  lessonId,
  chapterId,
  chapterTitle,
  language,
  cards,
  glossary,
  checkEveryCards = 1,
  initialCardIndex = 0,
  studentToken,
  resumeWelcome = false,
  onClose,
  onTakeQuiz,
}: LearnPlayerProps) {
  const safeInitialIdx = Math.max(0, Math.min(cards.length - 1, initialCardIndex));
  const [cardIdx, setCardIdx] = useState(safeInitialIdx);
  const [layer, setLayer] = useState<ViewLayer>('normal');
  const [screenMode, setScreenMode] = useState<ScreenMode>('card');
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);

  // Audio / karaoke state
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [activeSentenceIdx, setActiveSentenceIdx] = useState<number>(-1);
  const speakSessionRef = useRef(0);

  // Command input (Wispr Flow always-focused)
  const [commandInput, setCommandInput] = useState('');
  const [showCommandIdle, setShowCommandIdle] = useState(false);
  const commandInputRef = useRef<HTMLInputElement>(null);
  const commandAutoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const commandIdleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Glossary bottom sheet
  const [activeGlossary, setActiveGlossary] = useState<LearnGlossaryTerm | null>(null);

  // Doubt modal/sheet
  const [doubtOpen, setDoubtOpen] = useState(false);
  const [doubtQuestion, setDoubtQuestion] = useState('');
  const [doubtLoading, setDoubtLoading] = useState(false);
  const [doubtAnswer, setDoubtAnswer] = useState<string | null>(null);
  const doubtInputRef = useRef<HTMLTextAreaElement>(null);

  // Understanding check state
  const [checkAnswer, setCheckAnswer] = useState('');
  const [checkAttempt, setCheckAttempt] = useState(1);
  const [checkLoading, setCheckLoading] = useState(false);
  const [checkStatus, setCheckStatus] = useState<'idle' | 'passed' | 'retry' | 'skipped'>('idle');
  const [checkFeedback, setCheckFeedback] = useState('');
  const checkInputRef = useRef<HTMLTextAreaElement>(null);
  const checkAutoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Event batching + offline queue
  const eventQueueRef = useRef<QueuedLearnEvent[]>([]);
  const [offlineNote, setOfflineNote] = useState(false);
  const mountedRef = useRef(true);
  const cardsUnderstoodRef = useRef(0);
  const manualMode = useMemo(() => (mode === 'student' ? getLearnManualMode() : false), [mode]);

  const currentCard = cards[cardIdx] ?? null;

  // Displayed text according to current layer
  const activeText = useMemo(() => {
    if (!currentCard) return '';
    if (layer === 'simpler') return currentCard.simpler || currentCard.body;
    if (layer === 'example') return currentCard.example || currentCard.body;
    return currentCard.body;
  }, [currentCard, layer]);

  const sentences = useMemo(() => splitIntoSentences(activeText), [activeText]);

  // Keep command box focused when on card view and no sheet/modal open
  const focusCommandBox = useCallback(() => {
    if (screenMode !== 'card' || doubtOpen || activeGlossary) return;
    setTimeout(() => {
      commandInputRef.current?.focus();
    }, 50);
  }, [screenMode, doubtOpen, activeGlossary]);

  const flushEvents = useCallback(async () => {
    if (mode !== 'student' || !studentToken) return;
    const offline = takeOfflineLearnEvents();
    const pending: QueuedLearnEvent[] = [...offline, ...eventQueueRef.current];
    eventQueueRef.current = [];
    if (pending.length === 0) return;

    try {
      await apiRequest('/api/learn/events', {
        method: 'POST',
        token: studentToken,
        body: { events: pending },
      });
      if (mountedRef.current) setOfflineNote(false);
    } catch {
      enqueueOfflineLearnEvents(pending);
      if (mountedRef.current) setOfflineNote(true);
    }
  }, [mode, studentToken]);

  const recordEvent = useCallback(
    (cardId: string, type: CardEventType) => {
      if (mode !== 'student') return;
      eventQueueRef.current.push({ lessonId, cardId, type });
      if (eventQueueRef.current.length >= 3) {
        flushEvents();
      }
    },
    [mode, lessonId, flushEvents]
  );

  const saveProgress = useCallback(
    async (order: number, completed: boolean) => {
      if (mode !== 'student' || !studentToken) return;
      try {
        await apiRequest('/api/learn/progress', {
          method: 'POST',
          token: studentToken,
          body: {
            lessonId,
            cardOrder: order,
            cardsUnderstood: cardsUnderstoodRef.current,
            completed,
          },
        });
      } catch {
        // Offline resilience: never block learning
      }
    },
    [mode, studentToken, lessonId]
  );

  // Periodically flush events + on unmount
  useEffect(() => {
    mountedRef.current = true;
    const interval = setInterval(() => {
      flushEvents();
    }, 6000);
    const onOnline = () => flushEvents();
    window.addEventListener('online', onOnline);
    return () => {
      mountedRef.current = false;
      clearInterval(interval);
      window.removeEventListener('online', onOnline);
      if (commandAutoTimerRef.current) clearTimeout(commandAutoTimerRef.current);
      if (commandIdleTimerRef.current) clearTimeout(commandIdleTimerRef.current);
      if (checkAutoTimerRef.current) clearTimeout(checkAutoTimerRef.current);
      stopSpeaking();
      flushEvents();
    };
  }, [flushEvents]);

  // Keep focus when returning from Wispr Flow
  useEffect(() => {
    const onWinFocus = () => {
      if (doubtOpen) {
        doubtInputRef.current?.focus();
      } else if (screenMode === 'check') {
        checkInputRef.current?.focus();
      } else if (screenMode === 'card' && !activeGlossary) {
        commandInputRef.current?.focus();
      }
    };
    window.addEventListener('focus', onWinFocus);
    return () => window.removeEventListener('focus', onWinFocus);
  }, [screenMode, doubtOpen, activeGlossary]);

  // 20s idle notice for command box
  useEffect(() => {
    if (commandIdleTimerRef.current) clearTimeout(commandIdleTimerRef.current);
    if (screenMode === 'card' && !doubtOpen && !activeGlossary && commandInput.trim().length === 0) {
      commandIdleTimerRef.current = setTimeout(() => {
        if (mountedRef.current) setShowCommandIdle(true);
      }, 20_000);
    } else {
      setShowCommandIdle(false);
    }
    return () => {
      if (commandIdleTimerRef.current) clearTimeout(commandIdleTimerRef.current);
    };
  }, [screenMode, doubtOpen, activeGlossary, commandInput]);

  // Karaoke speech runner
  const stopAudio = useCallback(() => {
    speakSessionRef.current += 1;
    stopSpeaking();
    setIsSpeaking(false);
    setActiveSentenceIdx(-1);
  }, []);

  const readActiveText = useCallback(
    async (textToRead: string, opts?: { rate?: number; prefix?: string }) => {
      const mySession = ++speakSessionRef.current;
      stopSpeaking();
      setAutoplayBlocked(false);
      setIsSpeaking(true);
      setActiveSentenceIdx(-1);

      if (opts?.prefix) {
        let blockedPrefix = false;
        await speakText(opts.prefix, language, {
          rate: opts.rate ?? 0.95,
          onAutoplayBlocked: () => {
            blockedPrefix = true;
            if (speakSessionRef.current === mySession && mountedRef.current) {
              setIsSpeaking(false);
              setAutoplayBlocked(true);
            }
          },
        });
        if (blockedPrefix || speakSessionRef.current !== mySession || !mountedRef.current) return;
      }

      const list = splitIntoSentences(textToRead);
      await speakSentences(list, language, {
        rate: opts?.rate ?? 0.95,
        onSentenceIndex: (idx: number) => {
          if (speakSessionRef.current === mySession && mountedRef.current) {
            setAutoplayBlocked(false);
            setIsSpeaking(true);
            setActiveSentenceIdx(idx);
          }
        },
        onAutoplayBlocked: () => {
          if (speakSessionRef.current === mySession && mountedRef.current) {
            setIsSpeaking(false);
            setActiveSentenceIdx(-1);
            setAutoplayBlocked(true);
          }
        },
        onDone: () => {
          if (speakSessionRef.current === mySession && mountedRef.current) {
            setIsSpeaking(false);
            setActiveSentenceIdx(-1);
          }
        },
      });
    },
    [language]
  );

  const welcomePlayedRef = useRef(false);

  // Record VIEWED + save progress + AUTO-SPEAK whenever entering a new card or changing language
  useEffect(() => {
    if (!currentCard || screenMode !== 'card') return;
    recordEvent(currentCard.id, 'VIEWED');
    saveProgress(currentCard.order, false);

    if (!manualMode) {
      const shouldPrefixWelcome = resumeWelcome && safeInitialIdx > 0 && !welcomePlayedRef.current;
      if (shouldPrefixWelcome) welcomePlayedRef.current = true;
      const prefix = shouldPrefixWelcome
        ? `${t(language, 'learnWelcomeBack')} ${currentCard.title}.`
        : `${currentCard.title}.`;
      readActiveText(currentCard.body, { prefix });
    } else {
      stopAudio();
    }
    focusCommandBox();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardIdx, screenMode, language]);

  const goToCard = useCallback(
    (nextIdx: number) => {
      stopAudio();
      setAutoplayBlocked(false);
      setLayer('normal');
      setActiveGlossary(null);
      setDoubtOpen(false);
      setDoubtAnswer(null);
      setCheckAnswer('');
      setCheckAttempt(1);
      setCheckStatus('idle');
      setCheckFeedback('');

      if (nextIdx >= cards.length) {
        setScreenMode('summary');
        saveProgress(cards.length, true);
        flushEvents();
        const summarySpoken = [
          t(language, 'learnDoneTitle', { count: cards.length }),
          t(language, 'learnDoneSubtitle'),
        ].join(' ');
        speakText(summarySpoken, language);
      } else {
        setCardIdx(Math.max(0, nextIdx));
        setScreenMode('card');
      }
    },
    [stopAudio, cards.length, saveProgress, flushEvents, language]
  );

  const handleNextFromCard = useCallback(() => {
    if (!currentCard) return;
    stopAudio();
    setAutoplayBlocked(false);

    // Should we show an understanding check before moving to the next card?
    const hasCheck = Boolean(currentCard.checkQuestion && currentCard.checkQuestion.trim().length > 0);
    const shouldCheck =
      hasCheck &&
      currentCard.kind !== 'SUMMARY' &&
      (cardIdx + 1) % Math.max(1, checkEveryCards) === 0;

    if (shouldCheck) {
      setScreenMode('check');
      setCheckAttempt(1);
      setCheckAnswer('');
      setCheckStatus('idle');
      setCheckFeedback('');
      speakText(currentCard.checkQuestion, language).then(() => {
        if (mountedRef.current) checkInputRef.current?.focus();
      });
      return;
    }

    goToCard(cardIdx + 1);
  }, [currentCard, stopAudio, cardIdx, checkEveryCards, language, goToCard]);

  const handleDidntUnderstand = useCallback(() => {
    if (!currentCard) return;
    setAutoplayBlocked(false);
    if (layer === 'normal') {
      setLayer('simpler');
      recordEvent(currentCard.id, 'SIMPLER');
      readActiveText(currentCard.simpler || currentCard.body);
    } else if (layer === 'simpler') {
      setLayer('example');
      recordEvent(currentCard.id, 'EXAMPLE');
      readActiveText(currentCard.example || currentCard.simpler || currentCard.body);
    } else {
      // Already saw simpler + example -> open Ask a question
      stopAudio();
      setDoubtOpen(true);
      setDoubtAnswer(null);
      setDoubtQuestion('');
      setTimeout(() => doubtInputRef.current?.focus(), 80);
    }
  }, [currentCard, layer, recordEvent, readActiveText, stopAudio]);

  const handleShowExample = useCallback(() => {
    if (!currentCard) return;
    setAutoplayBlocked(false);
    setLayer('example');
    recordEvent(currentCard.id, 'EXAMPLE');
    readActiveText(currentCard.example || currentCard.body);
  }, [currentCard, recordEvent, readActiveText]);

  const handlePlayPause = useCallback(() => {
    if (!currentCard) return;
    setAutoplayBlocked(false);
    if (isSpeaking) {
      stopAudio();
    } else {
      readActiveText(activeText);
    }
  }, [currentCard, isSpeaking, stopAudio, readActiveText, activeText]);

  const handleReplay = useCallback(() => {
    if (!currentCard) return;
    setAutoplayBlocked(false);
    recordEvent(currentCard.id, 'REPLAYED');
    readActiveText(activeText);
  }, [currentCard, recordEvent, readActiveText, activeText]);

  const handleSlower = useCallback(() => {
    if (!currentCard) return;
    setAutoplayBlocked(false);
    recordEvent(currentCard.id, 'REPLAYED');
    readActiveText(activeText, { rate: 0.7 });
  }, [currentCard, recordEvent, readActiveText, activeText]);

  const submitDoubt = useCallback(
    async (questionText: string) => {
      const cleaned = questionText.trim();
      if (!cleaned || !currentCard) return;
      stopAudio();
      setDoubtLoading(true);
      setDoubtAnswer(null);
      recordEvent(currentCard.id, 'DOUBT');

      if (mode === 'preview') {
        const previewReply =
          currentCard.simpler ||
          currentCard.example ||
          'In Student Mode, Bolo answers doubts using only this lesson.';
        setDoubtAnswer(previewReply);
        setDoubtLoading(false);
        speakText(previewReply, language);
        return;
      }

      try {
        const res = await apiRequest<{ answer: string; inLesson: boolean }>('/api/learn/doubt', {
          method: 'POST',
          token: studentToken,
          body: {
            lessonId,
            cardId: currentCard.id,
            question: cleaned.slice(0, 500),
            language,
          },
        });
        if (!mountedRef.current) return;
        setDoubtAnswer(res.answer);
        speakText(res.answer, language);
      } catch {
        if (!mountedRef.current) return;
        const fallback = currentCard.simpler || t(language, 'learnCheckLater');
        setDoubtAnswer(fallback);
        speakText(fallback, language);
      } finally {
        if (mountedRef.current) setDoubtLoading(false);
      }
    },
    [currentCard, stopAudio, recordEvent, mode, studentToken, lessonId, language]
  );

  // Command box handler (Wispr Flow voice commands or typed commands)
  const executeCommand = useCallback(
    (raw: string) => {
      const cleaned = raw.trim();
      if (!cleaned) return;
      setCommandInput('');
      if (commandAutoTimerRef.current) {
        clearTimeout(commandAutoTimerRef.current);
        commandAutoTimerRef.current = null;
      }

      const cmd = detectLearnCommand(cleaned);
      if (cmd === 'next') {
        handleNextFromCard();
        return;
      }
      if (cmd === 'back') {
        if (cardIdx > 0) goToCard(cardIdx - 1);
        return;
      }
      if (cmd === 'repeat') {
        handleReplay();
        return;
      }
      if (cmd === 'slower') {
        handleSlower();
        return;
      }
      if (cmd === 'simpler') {
        handleDidntUnderstand();
        return;
      }
      if (cmd === 'example') {
        handleShowExample();
        return;
      }
      if (cmd === 'stop') {
        stopAudio();
        onClose();
        return;
      }

      // If student spoke a longer question into the command box, treat it as a doubt seamlessly
      if (cleaned.length >= 6) {
        setDoubtOpen(true);
        setDoubtQuestion(cleaned);
        submitDoubt(cleaned);
      }
    },
    [
      handleNextFromCard,
      cardIdx,
      goToCard,
      handleReplay,
      handleSlower,
      handleDidntUnderstand,
      handleShowExample,
      stopAudio,
      onClose,
      submitDoubt,
    ]
  );

  const handleCommandChange = (val: string) => {
    setCommandInput(val);
    setShowCommandIdle(false);
    if (commandAutoTimerRef.current) clearTimeout(commandAutoTimerRef.current);
    if (val.trim().length > 0) {
      commandAutoTimerRef.current = setTimeout(() => {
        executeCommand(val);
      }, 2000);
    }
  };

  // Understanding Check submission
  const submitCheck = useCallback(
    async (rawAnswer: string) => {
      const cleaned = rawAnswer.trim();
      if (!cleaned || !currentCard || checkLoading) return;
      if (checkAutoTimerRef.current) {
        clearTimeout(checkAutoTimerRef.current);
        checkAutoTimerRef.current = null;
      }
      stopAudio();
      setCheckLoading(true);
      setCheckAnswer('');

      if (mode === 'preview') {
        setCheckLoading(false);
        setCheckStatus('passed');
        setCheckFeedback(t(language, 'quizCorrectLabel'));
        await speakText(t(language, 'quizCorrectLabel'), language);
        setTimeout(() => {
          if (mountedRef.current) goToCard(cardIdx + 1);
        }, 1600);
        return;
      }

      try {
        const res = await apiRequest<{ verdict: string; feedback: string; hint?: string }>(
          '/api/learn/check',
          {
            method: 'POST',
            token: studentToken,
            body: {
              cardId: currentCard.id,
              transcript: cleaned.slice(0, 600),
              attempt: checkAttempt,
              language,
            },
          }
        );
        if (!mountedRef.current) return;

        if (res.verdict === 'correct') {
          cardsUnderstoodRef.current += 1;
          recordEvent(currentCard.id, 'CHECK_PASSED');
          setCheckStatus('passed');
          setCheckFeedback(res.feedback || t(language, 'quizCorrectLabel'));
          await speakText(res.feedback || t(language, 'quizCorrectLabel'), language);
          if (!mountedRef.current) return;
          setTimeout(() => {
            if (mountedRef.current) goToCard(cardIdx + 1);
          }, 1800);
          return;
        }

        if (res.verdict === 'unclear') {
          // Neutral offline / AI failure -> never block
          setCheckStatus('skipped');
          setCheckFeedback(t(language, 'learnCheckLater'));
          await speakText(t(language, 'learnCheckLater'), language);
          if (!mountedRef.current) return;
          setTimeout(() => {
            if (mountedRef.current) goToCard(cardIdx + 1);
          }, 1400);
          return;
        }

        // Wrong or partly: max 2 tries, never block!
        if (checkAttempt < 2) {
          setCheckStatus('retry');
          const gentle = [
            t(language, 'learnCheckNoProblem'),
            currentCard.simpler || res.feedback,
          ]
            .filter(Boolean)
            .join(' ');
          setCheckFeedback(gentle);
          setCheckAttempt(2);
          await speakText(gentle, language);
          if (mountedRef.current) checkInputRef.current?.focus();
        } else {
          // 2nd try complete — record CHECK_FAILED and move on kindly
          recordEvent(currentCard.id, 'CHECK_FAILED');
          setCheckStatus('skipped');
          const kindClose = [res.feedback, currentCard.checkModelAnswer].filter(Boolean).join(' ');
          setCheckFeedback(kindClose || t(language, 'learnCheckLater'));
          await speakText(kindClose || t(language, 'learnCheckLater'), language);
          if (!mountedRef.current) return;
          setTimeout(() => {
            if (mountedRef.current) goToCard(cardIdx + 1);
          }, 1800);
        }
      } catch {
        // Offline or server unavailable -> "We'll check this later" and move on
        if (!mountedRef.current) return;
        setCheckStatus('skipped');
        setCheckFeedback(t(language, 'learnCheckLater'));
        await speakText(t(language, 'learnCheckLater'), language);
        if (!mountedRef.current) return;
        setTimeout(() => {
          if (mountedRef.current) goToCard(cardIdx + 1);
        }, 1200);
      } finally {
        if (mountedRef.current) setCheckLoading(false);
      }
    },
    [currentCard, checkLoading, stopAudio, mode, language, goToCard, cardIdx, studentToken, lessonId, checkAttempt]
  );

  const handleCheckChange = (val: string) => {
    setCheckAnswer(val);
    if (checkAutoTimerRef.current) clearTimeout(checkAutoTimerRef.current);
    if (val.trim().length > 0 && !checkLoading && checkStatus !== 'passed') {
      checkAutoTimerRef.current = setTimeout(() => {
        submitCheck(val);
      }, 2000);
    }
  };

  // Highlight glossary terms inside a sentence with dotted blue underline
  const renderSentenceWithGlossary = useCallback(
    (sentence: string) => {
      if (!glossary || glossary.length === 0) return sentence;
      const validTerms = glossary
        .filter((g) => g.term && g.term.trim().length >= 2)
        .sort((a, b) => b.term.length - a.term.length);
      if (validTerms.length === 0) return sentence;

      const pattern = new RegExp(`(${validTerms.map((g) => escapeRegex(g.term.trim())).join('|')})`, 'gi');
      const parts = sentence.split(pattern);

      return parts.map((part, idx) => {
        const matched = validTerms.find((g) => g.term.trim().toLowerCase() === part.toLowerCase());
        if (!matched) return <React.Fragment key={idx}>{part}</React.Fragment>;
        return (
          <button
            key={idx}
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              stopAudio();
              setActiveGlossary(matched);
              if (currentCard) {
                recordEvent(currentCard.id, 'WORD_LOOKUP');
              }
              speakText(`${matched.term}. ${matched.meaning}`, language);
            }}
            className="inline font-extrabold text-[#0b3fd9] underline decoration-dotted decoration-[#0b3fd9] decoration-2 underline-offset-4 hover:bg-[#e0e9ff] rounded px-0.5 cursor-pointer"
          >
            {part}
          </button>
        );
      });
    },
    [glossary, stopAudio, currentCard, recordEvent, language]
  );

  // Build 3 short summary bullets from lesson cards
  const summaryBullets = useMemo(() => {
    const summaryCard = cards.find((c) => c.kind === 'SUMMARY');
    if (summaryCard) {
      const sents = splitIntoSentences(summaryCard.body);
      if (sents.length >= 2) return sents.slice(0, 3);
    }
    return cards
      .filter((c) => c.kind !== 'INTRO')
      .slice(0, 3)
      .map((c) => `${c.emoji} ${c.title}`);
  }, [cards]);

  if (!currentCard && screenMode !== 'summary') {
    return null;
  }

  return (
    <div className="min-h-screen bolo-mist-bg px-4 sm:px-6 py-4 pb-10 flex flex-col">
      <div className="w-full max-w-xl mx-auto flex-1 flex flex-col gap-4">
        {/* Top Bar: Close + Chapter Name + Progress Dots */}
        <header className="flex items-center justify-between gap-3">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              stopAudio();
              onClose();
            }}
            aria-label={t(language, 'back')}
            className="min-h-[48px] min-w-[48px] rounded-full border-[1.5px] border-[#17181a] bg-white hover:bg-[#e0e9ff] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="min-w-0 flex-1 text-center">
            <p className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9] truncate">
              {chapterTitle}
            </p>
            {screenMode !== 'summary' && (
              <p className="text-xs font-bold text-[#17181a]/70 tabular-nums mt-0.5">
                {t(language, 'learnCardCounter', { current: cardIdx + 1, total: cards.length })}
              </p>
            )}
          </div>

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              stopAudio();
              setDoubtOpen(true);
              setDoubtAnswer(null);
              setDoubtQuestion('');
              setTimeout(() => doubtInputRef.current?.focus(), 80);
            }}
            aria-label={t(language, 'learnAskQuestion')}
            className="min-h-[48px] min-w-[48px] rounded-full border-[1.5px] border-[#17181a] bg-[#fffde8] hover:bg-[#e0e9ff] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <HelpCircle className="w-5 h-5 text-[#0b3fd9]" />
          </button>
        </header>

        {/* Progress Dots */}
        <div className="flex items-center justify-center gap-2 px-2" aria-hidden="true">
          {cards.map((c, idx) => {
            const isCurrent = screenMode !== 'summary' && idx === cardIdx;
            const isDone = screenMode === 'summary' || idx < cardIdx;
            return (
              <button
                key={c.id}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => goToCard(idx)}
                className={`h-2.5 rounded-full border border-[#17181a] transition-all cursor-pointer ${
                  isCurrent
                    ? 'w-8 bg-[#0b3fd9]'
                    : isDone
                      ? 'w-3 bg-emerald-500'
                      : 'w-3 bg-white'
                }`}
                aria-label={`Card ${idx + 1}`}
              />
            );
          })}
        </div>

        {offlineNote && (
          <div className="rounded-2xl border border-amber-700 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-900 text-center">
            {t(language, 'learnOfflineSaved')}
          </div>
        )}

        {/* ============================================================
            MODE 1: MICRO-LESSON CARD VIEW
           ============================================================ */}
        {screenMode === 'card' && currentCard && (
          <>
            <Card surface="cream" padding="lg" className="space-y-5 flex-1 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-[#17181a] bg-white px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-[#0b3fd9]">
                    <BookOpen className="w-3.5 h-3.5" />
                    {layer === 'simpler'
                      ? t(language, 'learnSimplerLabel')
                      : layer === 'example'
                        ? t(language, 'learnExampleLabel')
                        : kindLabel(currentCard.kind, language)}
                  </span>

                  {layer !== 'normal' && (
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setLayer('normal');
                        readActiveText(currentCard.body);
                      }}
                      className="text-xs font-extrabold text-[#0b3fd9] underline cursor-pointer"
                    >
                      {kindLabel(currentCard.kind, language)}
                    </button>
                  )}
                </div>

                {/* Big Emoji + Title */}
                <div className="flex items-start gap-4">
                  <div
                    className="w-16 h-16 rounded-2xl border-[1.5px] border-[#17181a] bg-white flex items-center justify-center text-4xl shrink-0"
                    aria-hidden="true"
                  >
                    {currentCard.emoji || '🌱'}
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#17181a] leading-snug pt-1">
                    {currentCard.title}
                  </h1>
                </div>

                {/* Karaoke Body Text (24px+, calm spacing) */}
                <div className="text-[24px] sm:text-[26px] font-bold text-[#17181a] leading-[1.55] space-y-2 pt-1">
                  {sentences.map((sent, idx) => {
                    const isActive = idx === activeSentenceIdx;
                    return (
                      <span
                        key={idx}
                        className={`inline transition-colors duration-200 rounded-lg px-1 py-0.5 ${
                          isActive ? 'bg-[#e0e9ff] text-[#17181a]' : ''
                        }`}
                      >
                        {renderSentenceWithGlossary(sent)}{' '}
                      </span>
                    );
                  })}
                </div>

                {glossary.length > 0 && (
                  <p className="text-xs font-bold text-[#0b3fd9]/80 flex items-center gap-1.5 pt-1">
                    <Sparkles className="w-3.5 h-3.5" />
                    {t(language, 'learnGlossaryTapHint')}
                  </p>
                )}
              </div>

              {/* Prominent Play button only if browser blocked cold-load autoplay or user enabled manual mode */}
              {(autoplayBlocked || manualMode) && !isSpeaking && (
                <div className="pt-2">
                  <Button
                    variant="brand"
                    size="student"
                    fullWidth
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={handlePlayPause}
                    className="text-lg"
                  >
                    <Play className="w-6 h-6 fill-current" />
                    {t(language, 'learnTapToListen')}
                  </Button>
                </div>
              )}

              {/* 56px Pill Controls */}
              <div className="space-y-3 pt-2 border-t border-[#17181a]/15">
                <div className="grid grid-cols-3 gap-2">
                  <Button
                    variant={isSpeaking ? 'brand' : 'outline'}
                    size="student"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={handlePlayPause}
                    className="px-3 text-sm"
                  >
                    {isSpeaking ? <Pause className="w-5 h-5 shrink-0" /> : <Play className="w-5 h-5 shrink-0 fill-current" />}
                    <span className="truncate">{isSpeaking ? t(language, 'learnPause') : t(language, 'learnPlay')}</span>
                  </Button>

                  <Button
                    variant="outline"
                    size="student"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={handleReplay}
                    className="px-3 text-sm"
                  >
                    <RotateCcw className="w-5 h-5 shrink-0" />
                    <span className="truncate">{t(language, 'learnReplay')}</span>
                  </Button>

                  <Button
                    variant="outline"
                    size="student"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={handleSlower}
                    className="px-3 text-sm"
                  >
                    <Turtle className="w-5 h-5 shrink-0" />
                    <span className="truncate">{t(language, 'learnSlower')}</span>
                  </Button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <Button
                    variant="mist"
                    size="student"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={handleDidntUnderstand}
                    className="text-sm sm:text-base"
                  >
                    <Lightbulb className="w-5 h-5 shrink-0" />
                    <span>
                      {layer === 'example'
                        ? t(language, 'learnAskQuestion')
                        : t(language, 'learnDidntUnderstand')}
                    </span>
                  </Button>

                  <Button
                    variant="outline"
                    size="student"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={handleShowExample}
                    className="text-sm sm:text-base"
                  >
                    <Sparkles className="w-5 h-5 shrink-0 text-[#0b3fd9]" />
                    <span>{t(language, 'learnShowExample')}</span>
                  </Button>
                </div>

                {/* Back & Next */}
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <Button
                    variant="outline"
                    size="student"
                    disabled={cardIdx === 0}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => goToCard(cardIdx - 1)}
                  >
                    <ArrowLeft className="w-5 h-5" />
                    {t(language, 'back')}
                  </Button>

                  <Button
                    variant="primary"
                    size="student"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={handleNextFromCard}
                  >
                    {t(language, 'next')}
                    <ArrowRight className="w-5 h-5" />
                  </Button>
                </div>
              </div>
            </Card>

            {/* Visible Always-Focused Wispr Flow Command Box */}
            <Card surface="white" padding="sm" className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="bolo-learn-command-input"
                  className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9] flex items-center gap-1.5"
                >
                  <Mic className="w-3.5 h-3.5" />
                  {t(language, 'learnCommandLabel')}
                </label>
                {commandInput.trim().length > 0 && (
                  <span className="text-[11px] font-bold text-[#0b3fd9]">{t(language, 'quizAutoSubmit')}</span>
                )}
              </div>

              {showCommandIdle && (
                <div className="rounded-xl border border-[#0b3fd9] bg-[#e0e9ff] px-3 py-1.5 text-xs font-bold text-[#0b3fd9]">
                  {t(language, 'learnCommandIdle')}
                </div>
              )}

              <div className="flex items-center gap-2">
                <input
                  id="bolo-learn-command-input"
                  ref={commandInputRef}
                  type="text"
                  autoFocus
                  value={commandInput}
                  onChange={(e) => handleCommandChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      executeCommand(commandInput);
                    }
                  }}
                  placeholder={t(language, 'learnCommandPlaceholder')}
                  className="flex-1 min-h-[48px] rounded-full border-[1.5px] border-[#17181a] bg-[#fbf8ef] px-4 text-base font-bold text-[#17181a] placeholder:text-[#17181a]/45 focus:outline-none focus:ring-2 focus:ring-[#0b3fd9]"
                />
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => executeCommand(commandInput)}
                  aria-label={t(language, 'quizSend')}
                  className="min-h-[48px] min-w-[48px] rounded-full border-[1.5px] border-[#17181a] bg-[#0b3fd9] text-white flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </Card>
          </>
        )}

        {/* ============================================================
            MODE 2: GENTLE UNDERSTANDING CHECK
           ============================================================ */}
        {screenMode === 'check' && currentCard && (
          <Card surface="cream" padding="lg" className="space-y-5 relative overflow-hidden">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-[#17181a] bg-[#e0e9ff] px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-[#0b3fd9]">
                <Star className="w-3.5 h-3.5 fill-current" />
                {t(language, 'learnCheckTitle')}
              </span>
              <button
                type="button"
                onClick={() => speakText(currentCard.checkQuestion, language)}
                aria-label={t(language, 'learnReplay')}
                className="min-h-[44px] min-w-[44px] rounded-full border-[1.5px] border-[#17181a] bg-white flex items-center justify-center cursor-pointer"
              >
                <Volume2 className="w-5 h-5" />
              </button>
            </div>

            <p className="text-2xl sm:text-3xl font-extrabold text-[#17181a] leading-snug">
              {currentCard.checkQuestion}
            </p>

            {/* Star Burst on Pass */}
            {checkStatus === 'passed' && (
              <div className="rounded-2xl border-[1.5px] border-emerald-700 bg-emerald-50 p-5 text-center space-y-2">
                <div className="flex items-center justify-center gap-2 bolo-star-burst">
                  <Star className="w-9 h-9 fill-amber-400 text-[#17181a]" />
                  <Star className="w-12 h-12 fill-amber-400 text-[#17181a]" />
                  <Star className="w-9 h-9 fill-amber-400 text-[#17181a]" />
                </div>
                <p className="text-xl font-extrabold text-emerald-900">{checkFeedback}</p>
              </div>
            )}

            {/* Gentle retry / skip feedback */}
            {(checkStatus === 'retry' || checkStatus === 'skipped') && checkFeedback && (
              <div className="rounded-2xl border-[1.5px] border-[#0b3fd9] bg-[#e0e9ff] p-4 space-y-1.5">
                <p className="text-lg font-bold text-[#17181a] leading-relaxed">{checkFeedback}</p>
                {checkStatus === 'retry' && (
                  <p className="text-xs font-extrabold text-[#0b3fd9]">
                    {t(language, 'learnCheckTryOnceMore')}
                  </p>
                )}
              </div>
            )}

            {checkStatus !== 'passed' && checkStatus !== 'skipped' && (
              <div className="space-y-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-full border-[1.5px] border-[#17181a] bg-[#0b3fd9] text-white flex items-center justify-center shrink-0 bolo-mic-pulse">
                    {checkLoading ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <Mic className="w-5 h-5" />
                    )}
                  </div>
                  <p className="text-sm font-extrabold text-[#17181a]">
                    {checkLoading ? t(language, 'quizThinking') : t(language, 'learnCheckSpeakHint')}
                  </p>
                </div>

                <textarea
                  ref={checkInputRef}
                  rows={3}
                  autoFocus
                  disabled={checkLoading}
                  value={checkAnswer}
                  onChange={(e) => handleCheckChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      submitCheck(checkAnswer);
                    }
                  }}
                  placeholder={t(language, 'quizPlaceholder')}
                  className="w-full rounded-2xl border-[1.5px] border-[#17181a] bg-white p-4 text-xl font-bold text-[#17181a] placeholder:text-[#17181a]/40 focus:outline-none focus:ring-2 focus:ring-[#0b3fd9] resize-none"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <Button
                    variant="outline"
                    size="student"
                    disabled={checkLoading}
                    onClick={() => goToCard(cardIdx + 1)}
                  >
                    {t(language, 'learnCheckSkip')}
                    <ArrowRight className="w-5 h-5" />
                  </Button>
                  <Button
                    variant="primary"
                    size="student"
                    loading={checkLoading}
                    disabled={checkAnswer.trim().length === 0}
                    onClick={() => submitCheck(checkAnswer)}
                  >
                    <Send className="w-5 h-5" />
                    {t(language, 'quizSend')}
                  </Button>
                </div>
              </div>
            )}
          </Card>
        )}

        {/* ============================================================
            MODE 3: SUMMARY CELEBRATION CARD (CSS-ONLY CONFETTI)
           ============================================================ */}
        {screenMode === 'summary' && (
          <Card surface="cream" padding="lg" className="relative overflow-hidden text-center space-y-6">
            {/* Pure CSS confetti */}
            <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
              {CONFETTI_PIECES.map((piece, idx) => (
                <span
                  key={idx}
                  className="bolo-confetti-piece"
                  style={{
                    left: piece.left,
                    backgroundColor: piece.color,
                    animationDelay: piece.delay,
                    animationDuration: piece.duration,
                  }}
                />
              ))}
            </div>

            <div className="relative z-10 space-y-5">
              <div className="w-20 h-20 mx-auto rounded-full border-[1.5px] border-[#17181a] bg-amber-200 flex items-center justify-center text-4xl bolo-star-burst">
                🎉
              </div>

              <div className="space-y-2">
                <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#17181a]">
                  {t(language, 'learnDoneTitle', { count: cards.length })}
                </h1>
                <p className="text-base font-bold text-[#17181a]/75">
                  {t(language, 'learnDoneSubtitle')}
                </p>
              </div>

              {/* 3 short bullet points */}
              <div className="rounded-2xl border-[1.5px] border-[#17181a] bg-white p-4 text-left space-y-2.5">
                <p className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
                  {t(language, 'learnKeyPoints')}
                </p>
                <ul className="space-y-2">
                  {summaryBullets.map((b, i) => (
                    <li key={i} className="text-base font-bold text-[#17181a] flex items-start gap-2">
                      <span className="text-[#0b3fd9] font-extrabold">•</span>
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <Button
                  variant="outline"
                  size="student"
                  onClick={() => goToCard(0)}
                >
                  <RotateCcw className="w-5 h-5" />
                  {t(language, 'learnReadAgain')}
                </Button>

                {onTakeQuiz && (
                  <Button
                    variant="brand"
                    size="student"
                    onClick={() => {
                      stopAudio();
                      onTakeQuiz();
                    }}
                  >
                    <Mic className="w-5 h-5" />
                    {t(language, 'learnTakeQuizNow')}
                  </Button>
                )}
              </div>
            </div>
          </Card>
        )}
      </div>

      {/* ============================================================
          GLOSSARY BOTTOM SHEET
         ============================================================ */}
      {activeGlossary && (
        <div
          className="fixed inset-0 z-50 bg-[#17181a]/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={t(language, 'learnGlossaryTitle')}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setActiveGlossary(null);
              focusCommandBox();
            }
          }}
        >
          <div className="w-full max-w-lg rounded-t-[28px] sm:rounded-[28px] border-[1.5px] border-[#17181a] bg-[#fffde8] p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
                  {t(language, 'learnGlossaryTitle')}
                </p>
                <h2 className="text-2xl font-extrabold text-[#17181a] mt-0.5">{activeGlossary.term}</h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    speakText(
                      `${activeGlossary.term}. ${activeGlossary.meaning}. ${activeGlossary.example}`,
                      language
                    )
                  }
                  aria-label={t(language, 'learnPlay')}
                  className="min-h-[44px] min-w-[44px] rounded-full border-[1.5px] border-[#17181a] bg-[#0b3fd9] text-white flex items-center justify-center cursor-pointer"
                >
                  <Volume2 className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveGlossary(null);
                    focusCommandBox();
                  }}
                  aria-label="Close"
                  className="min-h-[44px] min-w-[44px] rounded-full border-[1.5px] border-[#17181a] bg-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <p className="text-xl font-bold text-[#17181a] leading-relaxed">{activeGlossary.meaning}</p>

            {activeGlossary.example && (
              <div className="rounded-2xl border-[1.5px] border-[#17181a] bg-white p-4">
                <p className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
                  {t(language, 'learnExampleLabel')}
                </p>
                <p className="text-base font-bold text-[#17181a] mt-1">{activeGlossary.example}</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================
          ASK A QUESTION (DOUBT) SHEET
         ============================================================ */}
      {doubtOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#17181a]/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={t(language, 'learnDoubtTitle')}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setDoubtOpen(false);
              focusCommandBox();
            }
          }}
        >
          <div className="w-full max-w-lg rounded-t-[28px] sm:rounded-[28px] border-[1.5px] border-[#17181a] bg-[#fbf8ef] p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
                  {t(language, 'learnAskQuestion')}
                </p>
                <h2 className="text-xl font-extrabold text-[#17181a] mt-0.5">
                  {t(language, 'learnDoubtTitle')}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDoubtOpen(false);
                  focusCommandBox();
                }}
                aria-label="Close"
                className="min-h-[44px] min-w-[44px] rounded-full border-[1.5px] border-[#17181a] bg-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <textarea
              ref={doubtInputRef}
              rows={3}
              autoFocus
              value={doubtQuestion}
              onChange={(e) => setDoubtQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  submitDoubt(doubtQuestion);
                }
              }}
              placeholder={t(language, 'learnDoubtPlaceholder')}
              className="w-full rounded-2xl border-[1.5px] border-[#17181a] bg-white p-4 text-lg font-bold text-[#17181a] placeholder:text-[#17181a]/40 focus:outline-none focus:ring-2 focus:ring-[#0b3fd9] resize-none"
            />

            <Button
              variant="brand"
              size="student"
              fullWidth
              loading={doubtLoading}
              disabled={doubtQuestion.trim().length === 0}
              onClick={() => submitDoubt(doubtQuestion)}
            >
              <Mic className="w-5 h-5" />
              {doubtLoading ? t(language, 'learnDoubtThinking') : t(language, 'learnDoubtSend')}
            </Button>

            {doubtAnswer && (
              <div className="rounded-2xl border-[1.5px] border-[#17181a] bg-[#fffde8] p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
                    {t(language, 'brand')}
                  </span>
                  <button
                    type="button"
                    onClick={() => speakText(doubtAnswer, language)}
                    aria-label={t(language, 'learnReplay')}
                    className="min-h-[36px] min-w-[36px] rounded-full border border-[#17181a] bg-white flex items-center justify-center cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-lg font-bold text-[#17181a] leading-relaxed">{doubtAnswer}</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
