import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Flame, Play, RotateCcw, Settings, Volume2, BookOpen, ChevronRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiRequest } from '../../lib/api.ts';
import { getLastChapterId } from '../../lib/device.ts';
import { getLocalizedName, t } from '../../lib/i18n.ts';
import { speakText, stopSpeaking } from '../../utils/speech.ts';
import type { ProgressResponse, StandardItem, SubjectItem } from '../../types.ts';
import { Avatar, SubjectIconBadge } from '../../components/ui/Avatar.tsx';
import { Button } from '../../components/ui/Button.tsx';
import { Card } from '../../components/ui/Card.tsx';

function ProgressRing({ percent }: { percent: number }) {
  const clamped = Math.max(0, Math.min(100, percent));
  const r = 18;
  const circ = 2 * Math.PI * r;
  const offset = circ - (clamped / 100) * circ;
  return (
    <div className="relative w-12 h-12 flex items-center justify-center shrink-0" aria-label={`${clamped}%`}>
      <svg className="w-12 h-12 -rotate-90" viewBox="0 0 44 44">
        <circle cx="22" cy="22" r={r} fill="none" stroke="#e0e9ff" strokeWidth="4" />
        <circle
          cx="22"
          cy="22"
          r={r}
          fill="none"
          stroke="#0b3fd9"
          strokeWidth="4"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          strokeLinecap="round"
        />
      </svg>
      <span className="absolute text-[10px] font-extrabold text-[#17181a] tabular-nums">{clamped}%</span>
    </div>
  );
}

export function HomePage() {
  const navigate = useNavigate();
  const { student, studentToken, language } = useAuth();

  const [standard, setStandard] = useState<StandardItem | null>(student?.standard ?? null);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [progress, setProgress] = useState<ProgressResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!student) return;
    speakText(t(language, 'greetingSpeak', { name: student.name }), language);
    return () => stopSpeaking();
  }, [student?.id, language]);

  useEffect(() => {
    if (!studentToken) return;
    let active = true;
    setLoading(true);
    Promise.all([
      apiRequest<{ standard: StandardItem | null; subjects: SubjectItem[] }>('/api/content/subjects', {
        token: studentToken,
      }),
      apiRequest<ProgressResponse>('/api/quiz/progress', { token: studentToken }),
    ])
      .then(([contentRes, progRes]) => {
        if (!active) return;
        setStandard(contentRes.standard);
        setSubjects(contentRes.subjects);
        setProgress(progRes);
      })
      .catch(() => {
        // handled gracefully with empty states
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [studentToken, student?.standardId]);

  if (!student) return null;

  const savedLastChapterId = getLastChapterId(student.id);
  const continueChapterId = progress?.lastChapter?.id || savedLastChapterId;
  const continueChapterName = progress?.lastChapter ? getLocalizedName(progress.lastChapter, language) : null;
  const streak = progress?.streak ?? student.streak ?? 0;

  return (
    <div className="min-h-screen bolo-mist-bg px-5 sm:px-8 py-6 pb-14">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Top Bar */}
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Avatar avatar={student.avatar} size="md" />
            <div className="min-w-0">
              <p className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
                {getLocalizedName(standard, language) || 'Bolo'}
              </p>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#17181a] truncate">
                {t(language, 'greeting', { name: student.name })}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => speakText(t(language, 'greetingSpeak', { name: student.name }), language)}
              aria-label={t(language, 'quizReplay')}
              className="min-h-[48px] min-w-[48px] rounded-full border-[1.5px] border-[#17181a] bg-white hover:bg-[#e0e9ff] flex items-center justify-center cursor-pointer"
            >
              <Volume2 className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => navigate('/settings')}
              aria-label={t(language, 'settingsTitle')}
              className="min-h-[48px] min-w-[48px] rounded-full border-[1.5px] border-[#17181a] bg-white hover:bg-[#e0e9ff] flex items-center justify-center cursor-pointer"
            >
              <Settings className="w-5 h-5" />
            </button>
          </div>
        </header>

        {student.isGuest && (
          <div className="rounded-2xl border-[1.5px] border-[#17181a] bg-[#e0e9ff] px-4 py-3 text-sm font-bold text-[#0b3fd9]">
            {t(language, 'guestBanner')}
          </div>
        )}

        {/* Streak + Continue Hero Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card surface="cream" padding="md" className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-amber-100 border-[1.5px] border-[#17181a] flex items-center justify-center text-amber-700 shrink-0">
              <Flame className="w-8 h-8" />
            </div>
            <div>
              <p className="text-3xl font-extrabold text-[#17181a] tabular-nums leading-none">{streak}</p>
              <p className="text-sm font-bold text-[#17181a]/70 mt-1">
                {t(language, 'streakDays', { count: streak })}
              </p>
            </div>
          </Card>

          <Card surface="cream" padding="md" className="sm:col-span-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
                {t(language, 'continueChapter')}
              </p>
              <p className="text-xl font-extrabold text-[#17181a] truncate mt-0.5">
                {continueChapterName || (subjects[0] ? getLocalizedName(subjects[0], language) : t(language, 'yourSubjects'))}
              </p>
            </div>
            <Button
              variant="brand"
              size="student"
              onClick={() => {
                if (continueChapterId) {
                  navigate(`/quiz/${continueChapterId}`);
                } else if (subjects[0]) {
                  navigate(`/subject/${subjects[0].id}`);
                }
              }}
              disabled={!continueChapterId && subjects.length === 0}
            >
              <Play className="w-5 h-5 fill-current" />
              {t(language, 'continueChapter')}
            </Button>
          </Card>
        </div>

        {/* Continue learning + Practise Again */}
        {progress?.continueLearning && (
          <Card surface="mist" padding="md" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-[#0b3fd9] border-[1.5px] border-[#17181a] flex items-center justify-center text-white shrink-0">
                <BookOpen className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
                  {t(language, 'learnContinueCard')}
                </p>
                <p className="text-xl font-extrabold text-[#17181a] truncate">
                  {getLocalizedName(
                    {
                      nameEn: progress.continueLearning.chapterNameEn,
                      nameHi: progress.continueLearning.chapterNameHi,
                      nameGu: progress.continueLearning.chapterNameGu,
                      nameMr: progress.continueLearning.chapterNameMr,
                    },
                    language
                  )}
                </p>
                <p className="text-xs font-bold text-[#17181a]/75 tabular-nums">
                  {t(language, 'learnResumeFrom', {
                    current: progress.continueLearning.currentCardOrder,
                    total: progress.continueLearning.totalCards,
                  })}
                </p>
              </div>
            </div>
            <Button
              variant="brand"
              size="student"
              onClick={() => navigate(`/learn/${progress.continueLearning!.chapterId}`)}
            >
              <BookOpen className="w-5 h-5" />
              {t(language, 'learnBtn')}
            </Button>
          </Card>
        )}

        {/* Practise Again (Weak topics) */}
        {progress && progress.weakTopics.length > 0 && (
          <Card surface="white" padding="md" className="space-y-3">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-amber-100 border-[1.5px] border-[#17181a] flex items-center justify-center text-amber-900">
                  <RotateCcw className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-extrabold text-[#17181a]">{t(language, 'practiseAgain')}</h2>
                  <p className="text-xs font-medium text-[#17181a]/70">{t(language, 'weakTopicsHint')}</p>
                </div>
              </div>
              <Button
                variant="mist"
                size="admin"
                onClick={() => navigate(`/quiz/${progress.weakTopics[0].chapterId}`)}
              >
                {t(language, 'startQuiz')}
              </Button>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              {progress.weakTopics.slice(0, 6).map((wt) => (
                <button
                  key={wt.questionId}
                  type="button"
                  onClick={() => navigate(`/quiz/${wt.chapterId}`)}
                  className="min-h-[40px] rounded-full border-[1.5px] border-[#17181a] bg-amber-50 hover:bg-amber-100 px-4 py-1.5 text-sm font-bold text-[#17181a] transition-transform active:scale-[0.97] cursor-pointer"
                >
                  {wt.topic}
                </button>
              ))}
            </div>
          </Card>
        )}

        {/* Your Subjects Grid */}
        <section className="space-y-4">
          <h2 className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
            {t(language, 'yourSubjects')}
          </h2>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[1, 2].map((n) => (
                <div key={n} className="h-32 rounded-[24px] border-[1.5px] border-[#17181a]/20 bg-white animate-pulse" />
              ))}
            </div>
          ) : subjects.length === 0 ? (
            <Card surface="white" padding="lg" className="text-center space-y-2">
              <BookOpen className="w-10 h-10 mx-auto text-[#0b3fd9]" />
              <p className="text-base font-bold text-[#17181a]">{t(language, 'noSubjectsYet')}</p>
            </Card>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {subjects.map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => navigate(`/subject/${sub.id}`)}
                  className="rounded-[24px] border-[1.5px] border-[#17181a] bg-[#fffde8] hover:bg-[#e0e9ff] p-5 flex items-center justify-between gap-4 text-left transition-transform active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0b3fd9]"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <SubjectIconBadge icon={sub.icon} color={sub.color} size="lg" />
                    <div className="min-w-0">
                      <p className="text-xl font-extrabold text-[#17181a] truncate">
                        {getLocalizedName(sub, language)}
                      </p>
                      <p className="text-sm font-semibold text-[#17181a]/70 mt-0.5 tabular-nums">
                        {t(language, 'chaptersCount', { count: sub.chapterCount ?? 0 })}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <ProgressRing percent={sub.progressPercent ?? 0} />
                    <ChevronRight className="w-5 h-5 text-[#17181a]/50" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
