import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  BookOpen,
  Check,
  HelpCircle,
  Loader2,
  Mic,
  RotateCcw,
  Send,
  SkipForward,
  Square,
  Turtle,
  Volume2,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiRequest, ApiError } from '../../lib/api.ts';
import { detectVoiceCommand, detectYesNo } from '../../lib/commands.ts';
import { saveLastChapterId } from '../../lib/device.ts';
import { getLocalizedName, getLocalizedQuestionText, t } from '../../lib/i18n.ts';
import { speakText, stopSpeaking } from '../../utils/speech.ts';
import type {
  ChapterItem,
  EvaluationResponse,
  MatchedLessonCard,
  QuizFinishResponse,
  QuizQuestion,
} from '../../types.ts';
import { Button } from '../../components/ui/Button.tsx';
import { Card } from '../../components/ui/Card.tsx';

type QuizPhase = 'loading' | 'listening' | 'evaluating' | 'confirmUnclear' | 'feedback' | 'finishing';

export function QuizPage() {
  const { chapterId } = useParams<{ chapterId: string }>();
  const navigate = useNavigate();
  const { student, studentToken, language } = useAuth();

  const [sessionId, setSessionId] = useState<string>('');
  const [chapter, setChapter] = useState<ChapterItem | null>(null);
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [attempt, setAttempt] = useState(1);

  const [phase, setPhase] = useState<QuizPhase>('loading');
  const [transcript, setTranscript] = useState('');
  const [unclearTranscript, setUnclearTranscript] = useState('');
  const [evaluation, setEvaluation] = useState<EvaluationResponse | null>(null);
  const [explainText, setExplainText] = useState<string | null>(null);
  const [explainMatchedCard, setExplainMatchedCard] = useState<MatchedLessonCard | null>(null);
  const [lessonCompleted, setLessonCompleted] = useState(false);

  const [emptyStreak, setEmptyStreak] = useState(0);
  const [showQuietTip, setShowQuietTip] = useState(false);
  const [showWisprIdle, setShowWisprIdle] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const autoSubmitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  const currentQuestion = questions[currentIdx] ?? null;

  const clearTimers = useCallback(() => {
    if (autoSubmitTimerRef.current) {
      clearTimeout(autoSubmitTimerRef.current);
      autoSubmitTimerRef.current = null;
    }
    if (idleTimerRef.current) {
      clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
  }, []);

  const focusBox = useCallback(() => {
    setTimeout(() => {
      textareaRef.current?.focus();
    }, 60);
  }, []);

  // Keep textarea focused when learner clicks back from Wispr Flow
  useEffect(() => {
    const onWinFocus = () => {
      if (phase === 'listening' || phase === 'confirmUnclear') {
        textareaRef.current?.focus();
      }
    };
    window.addEventListener('focus', onWinFocus);
    return () => window.removeEventListener('focus', onWinFocus);
  }, [phase]);

  // Start quiz session
  useEffect(() => {
    mountedRef.current = true;
    if (!studentToken || !chapterId || !student) return;

    apiRequest<{
      sessionId: string;
      chapter: ChapterItem;
      questions: QuizQuestion[];
      hasLesson?: boolean;
      lessonCompleted?: boolean;
    }>('/api/quiz/start', {
      method: 'POST',
      token: studentToken,
      body: { chapterId },
    })
      .then((res) => {
        if (!mountedRef.current) return;
        setSessionId(res.sessionId);
        setChapter(res.chapter);
        setQuestions(res.questions);
        setLessonCompleted(Boolean(res.lessonCompleted));
        saveLastChapterId(student.id, chapterId);
        setCurrentIdx(0);
        setAttempt(1);
        setPhase('listening');
      })
      .catch((err) => {
        if (!mountedRef.current) return;
        if (err instanceof ApiError && err.status === 403) {
          speakText(t(language, 'learnLockedMsg'), language);
          navigate(`/learn/${chapterId}`, { replace: true });
          return;
        }
        navigate('/home', { replace: true });
      });

    return () => {
      mountedRef.current = false;
      clearTimers();
      stopSpeaking();
    };
  }, [studentToken, chapterId, student, navigate, clearTimers]);

  // Speak question aloud whenever moving to a new question
  useEffect(() => {
    if (!currentQuestion || phase === 'loading' || phase === 'finishing') return;
    if (attempt === 1 && !evaluation && !explainText && phase === 'listening') {
      const qText = getLocalizedQuestionText(currentQuestion, language);
      speakText(qText, language).then(() => {
        if (mountedRef.current) focusBox();
      });
    }
  }, [currentQuestion?.id, language, phase]);

  // 20-second Wispr Flow idle banner while listening with empty input
  useEffect(() => {
    if (idleTimerRef.current) {
      clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
    if (phase === 'listening' && transcript.trim().length === 0) {
      idleTimerRef.current = setTimeout(() => {
        if (mountedRef.current) setShowWisprIdle(true);
      }, 20_000);
    } else {
      setShowWisprIdle(false);
    }
    return () => {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    };
  }, [phase, transcript]);

  const finishQuiz = useCallback(async () => {
    clearTimers();
    stopSpeaking();
    setPhase('finishing');
    try {
      const summary = await apiRequest<QuizFinishResponse>('/api/quiz/finish', {
        method: 'POST',
        token: studentToken,
        body: { sessionId, language },
      });
      if (mountedRef.current) {
        navigate(`/summary/${sessionId}`, { state: { summary }, replace: true });
      }
    } catch {
      if (mountedRef.current) navigate('/home', { replace: true });
    }
  }, [clearTimers, studentToken, sessionId, language, navigate]);

  const advanceQuestion = useCallback(() => {
    clearTimers();
    stopSpeaking();
    setTranscript('');
    setUnclearTranscript('');
    setEvaluation(null);
    setExplainText(null);
    setExplainMatchedCard(null);
    setAttempt(1);
    setEmptyStreak(0);
    setShowQuietTip(false);
    setShowWisprIdle(false);

    if (currentIdx + 1 >= questions.length) {
      finishQuiz();
    } else {
      setCurrentIdx((idx) => idx + 1);
      setPhase('listening');
    }
  }, [clearTimers, currentIdx, questions.length, finishQuiz]);

  const handleExplainCommand = useCallback(async () => {
    if (!currentQuestion) return;
    clearTimers();
    setTranscript('');
    setPhase('evaluating');
    try {
      const res = await apiRequest<{ explanation: string; matchedLessonCard?: MatchedLessonCard | null }>(
        '/api/quiz/explain',
        {
          method: 'POST',
          token: studentToken,
          body: { questionId: currentQuestion.id, language },
        }
      );
      if (!mountedRef.current) return;
      setExplainText(res.explanation);
      setExplainMatchedCard(res.matchedLessonCard ?? null);
      setPhase('listening');
      const spoken = res.matchedLessonCard
        ? `${t(language, 'learnLookAtCardAgain')} ${res.explanation}`
        : res.explanation;
      await speakText(spoken, language);
      if (mountedRef.current) focusBox();
    } catch {
      if (!mountedRef.current) return;
      setPhase('listening');
      focusBox();
    }
  }, [currentQuestion, clearTimers, studentToken, language, focusBox]);

  const submitToBackend = useCallback(
    async (rawText: string, confirmed: boolean) => {
      if (!currentQuestion) return;
      clearTimers();
      setPhase('evaluating');
      setExplainText(null);
      setTranscript('');

      try {
        const res = await apiRequest<EvaluationResponse>('/api/quiz/answer', {
          method: 'POST',
          token: studentToken,
          body: {
            sessionId,
            questionId: currentQuestion.id,
            transcript: rawText.slice(0, 600),
            attempt,
            confirmed,
            language,
          },
        });
        if (!mountedRef.current) return;

        // Unclear verdict -> confirm with learner (Yes/No)
        if (res.verdict === 'unclear' && !confirmed) {
          setUnclearTranscript(rawText);
          setPhase('confirmUnclear');
          await speakText(t(language, 'quizUnclearAsk', { text: rawText }), language);
          if (mountedRef.current) focusBox();
          return;
        }

        setEvaluation(res);
        setPhase('feedback');
        setEmptyStreak(0);
        setShowQuietTip(false);

        if (res.verdict === 'correct') {
          await speakText(res.feedback || t(language, 'quizCorrectLabel'), language);
          if (!mountedRef.current) return;
          // Wait at least 2.5 seconds after speaking before advancing
          await new Promise((r) => setTimeout(r, 2500));
          if (mountedRef.current) advanceQuestion();
          return;
        }

        // Partly or wrong
        if (attempt < 3) {
          const lessonSpoken =
            attempt >= 2 && res.matchedLessonCard
              ? [
                  t(language, 'learnLookAtCardAgain'),
                  res.matchedLessonCard.simpler,
                  res.matchedLessonCard.example,
                ]
                  .filter(Boolean)
                  .join(' ')
              : [res.feedback, res.hint].filter(Boolean).join(' ');
          await speakText(lessonSpoken || t(language, 'quizWrongLabel'), language);
          if (!mountedRef.current) return;
          setAttempt((a) => a + 1);
          setPhase('listening');
          focusBox();
        } else {
          // 3rd attempt finished: speak feedback + model answer explanation, then advance
          const spoken = res.matchedLessonCard
            ? [
                res.feedback,
                t(language, 'learnLookAtCardAgain'),
                res.matchedLessonCard.simpler,
                res.explanation,
              ]
                .filter(Boolean)
                .join(' ')
            : [res.feedback, res.explanation].filter(Boolean).join(' ');
          await speakText(spoken || t(language, 'quizWrongLabel'), language);
          if (!mountedRef.current) return;
          await new Promise((r) => setTimeout(r, 2500));
          if (mountedRef.current) advanceQuestion();
        }
      } catch {
        // Section 11: Never show technical errors to students; say "Let's try the next question" and advance
        if (!mountedRef.current) return;
        await speakText(t(language, 'quizBackendDown'), language);
        if (mountedRef.current) advanceQuestion();
      }
    },
    [currentQuestion, clearTimers, studentToken, sessionId, attempt, language, advanceQuestion, focusBox]
  );

  const handleSubmission = useCallback(
    async (rawInput: string) => {
      const cleaned = rawInput.trim();

      // If currently confirming an unclear transcript, check dictated Yes/No
      if (phase === 'confirmUnclear') {
        const yn = detectYesNo(cleaned);
        if (yn === 'yes') {
          await submitToBackend(unclearTranscript, true);
        } else if (yn === 'no') {
          setUnclearTranscript('');
          setTranscript('');
          setPhase('listening');
          if (currentQuestion) {
            await speakText(getLocalizedQuestionText(currentQuestion, language), language);
          }
          focusBox();
        }
        return;
      }

      if (phase !== 'listening') return;

      // Empty or very short transcript (<2 chars): never judge, no penalty
      if (cleaned.length < 2) {
        const nextEmpty = emptyStreak + 1;
        setEmptyStreak(nextEmpty);
        if (nextEmpty >= 2) setShowQuietTip(true);
        setTranscript('');
        await speakText(t(language, 'quizEmptySpeak'), language);
        focusBox();
        return;
      }

      // Check exact whole-transcript commands first
      const cmd = detectVoiceCommand(cleaned);
      if (cmd) {
        setTranscript('');
        if (cmd === 'repeat' && currentQuestion) {
          await speakText(getLocalizedQuestionText(currentQuestion, language), language);
          focusBox();
        } else if (cmd === 'slower' && currentQuestion) {
          await speakText(getLocalizedQuestionText(currentQuestion, language), language, { rate: 0.7 });
          focusBox();
        } else if (cmd === 'explain') {
          await handleExplainCommand();
        } else if (cmd === 'skip') {
          advanceQuestion();
        } else if (cmd === 'stop') {
          stopSpeaking();
          navigate('/home');
        }
        return;
      }

      await submitToBackend(cleaned, false);
    },
    [
      phase,
      unclearTranscript,
      emptyStreak,
      currentQuestion,
      language,
      submitToBackend,
      handleExplainCommand,
      advanceQuestion,
      navigate,
      focusBox,
    ]
  );

  // Auto-submit 2 seconds after the last new text typed/dictated
  const handleTranscriptChange = (val: string) => {
    setTranscript(val);
    setShowWisprIdle(false);
    if (autoSubmitTimerRef.current) {
      clearTimeout(autoSubmitTimerRef.current);
      autoSubmitTimerRef.current = null;
    }

    if (val.trim().length > 0 && (phase === 'listening' || phase === 'confirmUnclear')) {
      autoSubmitTimerRef.current = setTimeout(() => {
        handleSubmission(val);
      }, 2000);
    }
  };

  if (phase === 'loading' || phase === 'finishing' || !currentQuestion) {
    return (
      <div className="min-h-screen bolo-mist-bg flex flex-col items-center justify-center p-6 gap-4">
        <Loader2 className="w-10 h-10 text-[#0b3fd9] animate-spin" />
        <p className="text-lg font-extrabold text-[#17181a]">{t(language, 'quizThinking')}</p>
      </div>
    );
  }

  const qText = getLocalizedQuestionText(currentQuestion, language);

  return (
    <div className="min-h-screen bolo-mist-bg px-4 sm:px-8 py-5 pb-12">
      <div className="max-w-2xl mx-auto space-y-5">
        {/* Top Quiz Progress Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9] truncate">
              {getLocalizedName(chapter, language)}
            </p>
            <p className="text-sm font-bold text-[#17181a]/75 tabular-nums">
              {t(language, 'quizQuestionProgress', { current: currentIdx + 1, total: questions.length })}
              {currentQuestion.isWeak && ` · ${t(language, 'quizWeakTag')}`}
            </p>
          </div>

          <Button
            variant="outline"
            size="admin"
            onClick={() => {
              stopSpeaking();
              navigate('/home');
            }}
            aria-label={t(language, 'quizStop')}
          >
            <Square className="w-4 h-4" />
            {t(language, 'quizStop')}
          </Button>
        </div>

        {/* Progress Bar */}
        <div className="h-2.5 w-full rounded-full bg-[#e0e9ff] border border-[#17181a] overflow-hidden">
          <div
            className="h-full bg-[#0b3fd9] transition-all duration-300"
            style={{ width: `${((currentIdx + 1) / questions.length) * 100}%` }}
          />
        </div>

        {/* Studied lesson badge */}
        {lessonCompleted && chapter && (
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-[#17181a] bg-emerald-100 px-3.5 py-1 text-xs font-extrabold text-emerald-950">
              <BookOpen className="w-3.5 h-3.5" />
              {t(language, 'learnStudiedPill', { chapter: getLocalizedName(chapter, language) })}
            </span>
          </div>
        )}

        {/* Question Card */}
        <Card surface="cream" padding="lg" className="space-y-5">
          <p className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-snug text-[#17181a]">
            {qText}
          </p>

          {/* Voice control icon buttons (min 48px touch targets) */}
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="outline"
              size="admin"
              className="min-h-[48px]"
              onClick={() => {
                speakText(qText, language);
                focusBox();
              }}
            >
              <Volume2 className="w-4 h-4" />
              {t(language, 'quizReplay')}
            </Button>

            <Button
              variant="outline"
              size="admin"
              className="min-h-[48px]"
              onClick={() => {
                speakText(qText, language, { rate: 0.7 });
                focusBox();
              }}
            >
              <Turtle className="w-4 h-4" />
              {t(language, 'quizSlower')}
            </Button>

            <Button
              variant="mist"
              size="admin"
              className="min-h-[48px]"
              onClick={handleExplainCommand}
              disabled={phase === 'evaluating'}
            >
              <HelpCircle className="w-4 h-4" />
              {t(language, 'quizExplain')}
            </Button>

            <Button
              variant="outline"
              size="admin"
              className="min-h-[48px]"
              onClick={advanceQuestion}
              disabled={phase === 'evaluating'}
            >
              <SkipForward className="w-4 h-4" />
              {t(language, 'quizSkip')}
            </Button>
          </div>
        </Card>

        {/* Explain Panel */}
        {explainText && (
          <Card surface="mist" padding="md" className="space-y-3">
            <p className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
              {t(language, 'quizAnswerLabel')}
            </p>
            <p className="text-lg font-bold text-[#17181a] leading-relaxed">{explainText}</p>
            {explainMatchedCard && chapterId && (
              <div className="pt-2 border-t border-[#17181a]/15 flex items-center justify-between gap-3 flex-wrap">
                <span className="text-sm font-extrabold text-[#17181a]">
                  {explainMatchedCard.emoji} {explainMatchedCard.title}
                </span>
                <Button
                  variant="brand"
                  size="admin"
                  onClick={() => {
                    stopSpeaking();
                    navigate(`/learn/${chapterId}?card=${explainMatchedCard.order}`);
                  }}
                >
                  <BookOpen className="w-4 h-4" />
                  {t(language, 'learnOpenThatCard')}
                </Button>
              </div>
            )}
          </Card>
        )}

        {/* Evaluation Feedback Card */}
        {evaluation && (phase === 'feedback' || (phase === 'listening' && attempt > 1)) && (
          <Card
            surface="white"
            padding="md"
            className={`space-y-2.5 ${
              evaluation.verdict === 'correct'
                ? 'bg-emerald-50 border-emerald-800'
                : evaluation.verdict === 'partly'
                  ? 'bg-amber-50 border-amber-800'
                  : 'bg-rose-50 border-rose-800'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase tracking-widest text-[#17181a]">
                {evaluation.verdict === 'correct'
                  ? t(language, 'quizCorrectLabel')
                  : evaluation.verdict === 'partly'
                    ? t(language, 'quizPartlyLabel')
                    : t(language, 'quizWrongLabel')}
              </span>
              {evaluation.verdict !== 'correct' && attempt <= 3 && phase === 'listening' && (
                <span className="text-xs font-bold text-[#0b3fd9]">
                  {t(language, 'quizTryAgain', { attempt })}
                </span>
              )}
            </div>

            {evaluation.feedback && (
              <p className="text-lg font-bold text-[#17181a] leading-snug">{evaluation.feedback}</p>
            )}

            {evaluation.hint && evaluation.verdict !== 'correct' && (
              <p className="text-base font-semibold text-[#17181a]/80">
                <span className="font-extrabold text-[#0b3fd9]">{t(language, 'quizHintLabel')}: </span>
                {evaluation.hint}
              </p>
            )}

            {/* Matched Lesson Card helper on 2nd+ wrong answer */}
            {evaluation.matchedLessonCard && evaluation.verdict !== 'correct' && chapterId && (
              <div className="rounded-2xl border-[1.5px] border-[#0b3fd9] bg-[#e0e9ff] p-3.5 space-y-2">
                <p className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
                  {t(language, 'learnLookAtCardAgain')}
                </p>
                <p className="text-base font-extrabold text-[#17181a]">
                  {evaluation.matchedLessonCard.emoji} {evaluation.matchedLessonCard.title}
                </p>
                {evaluation.matchedLessonCard.simpler && (
                  <p className="text-sm font-bold text-[#17181a]/90">{evaluation.matchedLessonCard.simpler}</p>
                )}
                {evaluation.matchedLessonCard.example && (
                  <p className="text-sm font-semibold text-[#17181a]/80">{evaluation.matchedLessonCard.example}</p>
                )}
                <div className="pt-1">
                  <Button
                    variant="brand"
                    size="admin"
                    onClick={() => {
                      stopSpeaking();
                      navigate(`/learn/${chapterId}?card=${evaluation.matchedLessonCard!.order}`);
                    }}
                  >
                    <BookOpen className="w-4 h-4" />
                    {t(language, 'learnOpenThatCard')}
                  </Button>
                </div>
              </div>
            )}

            {evaluation.explanation && (
              <p className="text-base font-semibold text-[#17181a] pt-1 border-t border-[#17181a]/15">
                <span className="font-extrabold text-emerald-800">{t(language, 'quizAnswerLabel')}: </span>
                {evaluation.explanation}
              </p>
            )}
          </Card>
        )}

        {/* Unclear Transcript Confirmation */}
        {phase === 'confirmUnclear' && (
          <Card surface="mist" padding="md" className="space-y-4">
            <p className="text-xl font-extrabold text-[#17181a]">
              {t(language, 'quizUnclearAsk', { text: unclearTranscript })}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <Button
                variant="outline"
                size="student"
                onClick={() => {
                  setUnclearTranscript('');
                  setTranscript('');
                  setPhase('listening');
                  speakText(qText, language);
                  focusBox();
                }}
              >
                <X className="w-5 h-5" />
                {t(language, 'no')}
              </Button>
              <Button
                variant="brand"
                size="student"
                onClick={() => submitToBackend(unclearTranscript, true)}
              >
                <Check className="w-5 h-5" />
                {t(language, 'yes')}
              </Button>
            </div>
          </Card>
        )}

        {/* Quiet Room Tip (after 2 empty tries) */}
        {showQuietTip && (
          <div className="rounded-2xl border-[1.5px] border-amber-700 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-950">
            {t(language, 'quizQuietTip')}
          </div>
        )}

        {/* 20s Wispr Flow Idle Banner */}
        {showWisprIdle && (
          <div className="rounded-2xl border-[1.5px] border-[#0b3fd9] bg-[#e0e9ff] px-4 py-3 text-sm font-bold text-[#0b3fd9]">
            {t(language, 'quizWisprIdle')}
          </div>
        )}

        {/* Always-focused Wispr Flow Dictation Box */}
        <Card surface="white" padding="md" className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className={`w-12 h-12 rounded-full border-[1.5px] border-[#17181a] flex items-center justify-center shrink-0 ${
                  phase === 'evaluating'
                    ? 'bg-[#e0e9ff] text-[#0b3fd9]'
                    : 'bg-[#0b3fd9] text-white bolo-mic-pulse'
                }`}
              >
                {phase === 'evaluating' ? (
                  <Loader2 className="w-6 h-6 animate-spin" />
                ) : (
                  <Mic className="w-6 h-6" />
                )}
              </div>
              <div>
                <p className="text-base font-extrabold text-[#17181a]">
                  {phase === 'evaluating' ? t(language, 'quizThinking') : t(language, 'quizListening')}
                </p>
                {transcript.trim().length > 0 && phase === 'listening' && (
                  <p className="text-xs font-bold text-[#0b3fd9]">{t(language, 'quizAutoSubmit')}</p>
                )}
              </div>
            </div>

            {transcript.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setTranscript('');
                  focusBox();
                }}
                aria-label="Clear text"
                className="min-h-[44px] min-w-[44px] rounded-full border-[1.5px] border-[#17181a] bg-[#fbf8ef] flex items-center justify-center cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
          </div>

          <textarea
            ref={textareaRef}
            value={transcript}
            onChange={(e) => handleTranscriptChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSubmission(transcript);
              }
            }}
            disabled={phase === 'evaluating' || phase === 'feedback'}
            rows={3}
            maxLength={600}
            autoFocus
            placeholder={t(language, 'quizPlaceholder')}
            className="w-full rounded-2xl border-[1.5px] border-[#17181a] bg-[#fbf8ef] p-4 text-xl font-bold text-[#17181a] placeholder:text-[#17181a]/40 focus:outline-none focus:ring-2 focus:ring-[#0b3fd9] resize-none"
          />

          <Button
            variant="primary"
            size="student"
            fullWidth
            disabled={phase === 'evaluating' || phase === 'feedback'}
            onClick={() => handleSubmission(transcript)}
          >
            <Send className="w-5 h-5" />
            {t(language, 'quizSend')}
          </Button>
        </Card>
      </div>
    </div>
  );
}
