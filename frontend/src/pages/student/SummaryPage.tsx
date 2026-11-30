import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { BookOpen, Flame, Home, MessageCircle, Play, RotateCcw, Square, Star } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { getLocalizedName, t } from '../../lib/i18n.ts';
import { speakText, stopSpeaking } from '../../utils/speech.ts';
import type { QuizFinishResponse } from '../../types.ts';
import { Button } from '../../components/ui/Button.tsx';
import { Card } from '../../components/ui/Card.tsx';

export function SummaryPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { student, language } = useAuth();
  const summary = (location.state as { summary?: QuizFinishResponse } | null)?.summary;
  const [playingNote, setPlayingNote] = useState(false);

  const lowScoreWithLesson = Boolean(
    summary &&
      summary.hasLesson &&
      summary.chapter &&
      summary.total > 0 &&
      (summary.score / summary.total) * 5 < 3
  );

  useEffect(() => {
    if (!summary || !student) {
      navigate('/home', { replace: true });
      return;
    }
    const baseSpeak = t(language, 'summarySpeak', {
      name: student.name,
      score: summary.score,
      total: summary.total,
    });
    const fullSpeak = lowScoreWithLesson
      ? `${baseSpeak} ${t(language, 'learnReviewLessonSpeak')}`
      : baseSpeak;
    speakText(fullSpeak, language);
    return () => stopSpeaking();
  }, [summary, student, language, navigate, lowScoreWithLesson]);

  if (!summary || !student) return null;

  const handlePlayNote = async () => {
    if (playingNote) {
      stopSpeaking();
      setPlayingNote(false);
      return;
    }
    setPlayingNote(true);
    await speakText(summary.parentNote, language);
    setPlayingNote(false);
  };

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(summary.parentNote)}`;

  return (
    <div className="min-h-screen bolo-mist-bg px-5 sm:px-8 py-8 pb-16">
      <div className="max-w-xl mx-auto space-y-6">
        {/* Celebration Card */}
        <Card surface="cream" padding="lg" className="text-center space-y-5">
          <p className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
            {getLocalizedName(summary.chapter, language)}
          </p>

          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#17181a]">
            {t(language, 'summaryTitle', { name: student.name })}
          </h1>

          {/* 5 Stars */}
          <div className="flex items-center justify-center gap-2" aria-label={`${summary.stars} out of 5 stars`}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Star
                key={n}
                className={`w-10 h-10 ${
                  n <= summary.stars ? 'fill-amber-400 text-[#17181a]' : 'text-[#17181a]/20'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center justify-center gap-4 flex-wrap pt-1">
            <div className="rounded-full border-[1.5px] border-[#17181a] bg-white px-5 py-2 text-base font-extrabold tabular-nums">
              {t(language, 'summaryScore', { score: summary.score, total: summary.total })}
            </div>
            {!student.isGuest && (
              <div className="rounded-full border-[1.5px] border-[#17181a] bg-amber-100 px-5 py-2 text-base font-extrabold inline-flex items-center gap-1.5 tabular-nums">
                <Flame className="w-5 h-5 text-amber-700" />
                {t(language, 'streakDays', { count: summary.streak })}
              </div>
            )}
          </div>
        </Card>

        {/* Parent Note Card */}
        <Card surface="white" padding="md" className="space-y-4">
          <p className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
            {t(language, 'parentNoteTitle')}
          </p>
          <p className="text-lg font-bold text-[#17181a] leading-relaxed">{summary.parentNote}</p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <Button variant="brand" size="student" onClick={handlePlayNote}>
              {playingNote ? <Square className="w-5 h-5" /> : <Play className="w-5 h-5 fill-current" />}
              {playingNote ? t(language, 'stopNote') : t(language, 'playNote')}
            </Button>

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[56px] px-6 py-3.5 rounded-full border-[1.5px] border-[#17181a] bg-emerald-500 hover:bg-emerald-600 text-white text-base font-bold inline-flex items-center justify-center gap-2 transition-transform active:scale-[0.97]"
            >
              <MessageCircle className="w-5 h-5" />
              {t(language, 'shareWhatsApp')}
            </a>
          </div>
        </Card>

        {/* Weak Topics Review */}
        <Card surface="white" padding="md" className="space-y-3">
          <p className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
            {t(language, 'weakReviewTitle')}
          </p>
          {summary.weakTopics.length === 0 ? (
            <p className="text-base font-bold text-emerald-800">{t(language, 'allStrong')}</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {summary.weakTopics.map((wt) => (
                <span
                  key={wt.questionId}
                  className="rounded-full border-[1.5px] border-[#17181a] bg-amber-50 px-4 py-1.5 text-sm font-bold text-[#17181a]"
                >
                  {wt.topic}
                </span>
              ))}
            </div>
          )}
        </Card>

        {/* Review the lesson prompt when score < 3/5 */}
        {lowScoreWithLesson && summary.chapter && (
          <Card surface="mist" padding="md" className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-base font-extrabold text-[#17181a]">
              {t(language, 'learnReviewLessonSpeak')}
            </p>
            <Button
              variant="brand"
              size="student"
              onClick={() => navigate(`/learn/${summary.chapter!.id}`)}
            >
              <BookOpen className="w-5 h-5" />
              {t(language, 'learnReviewLessonBtn')}
            </Button>
          </Card>
        )}

        {/* Actions */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Button variant="outline" size="student" onClick={() => navigate('/home')}>
            <Home className="w-5 h-5" />
            {t(language, 'backHome')}
          </Button>
          {summary.chapter && (
            <Button variant="primary" size="student" onClick={() => navigate(`/quiz/${summary.chapter!.id}`)}>
              <RotateCcw className="w-5 h-5" />
              {t(language, 'practiseAgainBtn')}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
