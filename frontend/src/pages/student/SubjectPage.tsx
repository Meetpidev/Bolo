import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, BookOpen, CheckCircle2, Lock, Mic, Play, Star, Volume2, AlertCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiRequest } from '../../lib/api.ts';
import { getLocalizedName, t } from '../../lib/i18n.ts';
import { speakText, stopSpeaking } from '../../utils/speech.ts';
import type { ChapterItem, SubjectItem } from '../../types.ts';
import { SubjectIconBadge } from '../../components/ui/Avatar.tsx';
import { Button } from '../../components/ui/Button.tsx';
import { Card } from '../../components/ui/Card.tsx';
import { useToast } from '../../components/ui/Toast.tsx';

export function SubjectPage() {
  const { subjectId } = useParams<{ subjectId: string }>();
  const navigate = useNavigate();
  const { studentToken, language } = useAuth();
  const { toast } = useToast();

  const [subject, setSubject] = useState<SubjectItem | null>(null);
  const [chapters, setChapters] = useState<ChapterItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!studentToken || !subjectId) return;
    let active = true;
    setLoading(true);
    apiRequest<{ subject: SubjectItem; chapters: ChapterItem[] }>(
      `/api/content/subjects/${encodeURIComponent(subjectId)}/chapters`,
      { token: studentToken }
    )
      .then((res) => {
        if (!active) return;
        setSubject(res.subject);
        setChapters(res.chapters);
        const name = getLocalizedName(res.subject, language);
        speakText(`${name}. ${t(language, 'chaptersTitle')}.`, language);
      })
      .catch(() => {
        if (active) navigate('/home', { replace: true });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      stopSpeaking();
    };
  }, [studentToken, subjectId, language, navigate]);

  return (
    <div className="min-h-screen bolo-mist-bg px-5 sm:px-8 py-6 pb-14">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-3">
          <Button variant="outline" size="admin" onClick={() => navigate('/home')}>
            <ArrowLeft className="w-4 h-4" />
            {t(language, 'back')}
          </Button>
          {subject && (
            <button
              type="button"
              onClick={() => speakText(getLocalizedName(subject, language), language)}
              aria-label={t(language, 'quizReplay')}
              className="min-h-[48px] min-w-[48px] rounded-full border-[1.5px] border-[#17181a] bg-white hover:bg-[#e0e9ff] flex items-center justify-center cursor-pointer"
            >
              <Volume2 className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Subject Header */}
        {subject && (
          <Card surface="cream" padding="md" className="flex items-center gap-4">
            <SubjectIconBadge icon={subject.icon} color={subject.color} size="lg" />
            <div>
              <p className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
                {t(language, 'chaptersTitle')}
              </p>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#17181a]">
                {getLocalizedName(subject, language)}
              </h1>
            </div>
          </Card>
        )}

        {/* Chapters List */}
        {loading ? (
          <div className="space-y-4">
            {[1, 2].map((i) => (
              <div key={i} className="h-32 rounded-[24px] border-[1.5px] border-[#17181a]/20 bg-white animate-pulse" />
            ))}
          </div>
        ) : chapters.length === 0 ? (
          <Card surface="white" padding="lg" className="text-center">
            <p className="text-base font-bold text-[#17181a]">{t(language, 'noQuestionsYet')}</p>
          </Card>
        ) : (
          <div className="space-y-4">
            {chapters.map((ch) => {
              const qCount = ch.questionCount ?? 0;
              const best = ch.bestScore ?? 0;
              const weakCount = ch.weakCount ?? 0;
              const isEmpty = qCount === 0;
              const hasLesson = Boolean(ch.hasLesson);
              const totalCards = ch.lessonCardCount ?? 0;
              const doneCards = ch.lessonCompleted ? totalCards : Math.min(totalCards, ch.lessonCurrentOrder ?? 0);
              const lessonPct = totalCards > 0 ? Math.round((doneCards / totalCards) * 100) : 0;
              const quizLocked = Boolean(ch.quizLocked);

              return (
                <Card
                  key={ch.id}
                  surface={isEmpty && !hasLesson ? 'paper' : 'white'}
                  padding="md"
                  className="flex flex-col gap-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-2 min-w-0 flex-1">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <h2 className="text-xl font-extrabold text-[#17181a]">
                          {getLocalizedName(ch, language)}
                        </h2>
                        {ch.lessonCompleted && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 border border-emerald-700 px-2.5 py-0.5 text-xs font-extrabold text-emerald-900">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {t(language, 'learnCompletedBadge')}
                          </span>
                        )}
                        {weakCount > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 border border-amber-700 px-2.5 py-0.5 text-xs font-extrabold text-amber-900">
                            <AlertCircle className="w-3.5 h-3.5" />
                            {t(language, 'weakBadge', { count: weakCount })}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-4 flex-wrap text-sm font-semibold text-[#17181a]/70">
                        <span className="tabular-nums">
                          {isEmpty
                            ? t(language, 'noQuestionsYet')
                            : t(language, 'questionsCount', { count: qCount })}
                        </span>

                        {!isEmpty && (
                          <div className="flex items-center gap-0.5" aria-label={`${t(language, 'bestScore')}: ${best} / 5`}>
                            {[1, 2, 3, 4, 5].map((n) => (
                              <Star
                                key={n}
                                className={`w-4 h-4 ${
                                  n <= best ? 'fill-amber-400 text-amber-600' : 'text-[#17181a]/20'
                                }`}
                              />
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Lesson progress bar when a published lesson exists */}
                      {hasLesson && totalCards > 0 && (
                        <div className="space-y-1 max-w-xs pt-1">
                          <div className="flex items-center justify-between text-xs font-bold text-[#0b3fd9]">
                            <span>{t(language, 'learnBtn')}</span>
                            <span className="tabular-nums">
                              {t(language, 'learnProgressCards', { done: doneCards, total: totalCards })}
                            </span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-[#e0e9ff] border border-[#17181a]/40 overflow-hidden">
                            <div
                              className={`h-full transition-all duration-300 ${
                                ch.lessonCompleted ? 'bg-emerald-500' : 'bg-[#0b3fd9]'
                              }`}
                              style={{ width: `${lessonPct}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Action buttons: Learn + Quiz if lesson exists, else only Quiz */}
                    <div className="flex items-center gap-2.5 flex-wrap shrink-0">
                      {hasLesson && (
                        <Button
                          variant="brand"
                          size="student"
                          onClick={() => navigate(`/learn/${ch.id}`)}
                        >
                          <BookOpen className="w-5 h-5" />
                          {t(language, 'learnBtn')}
                        </Button>
                      )}

                      <Button
                        variant={isEmpty ? 'outline' : quizLocked ? 'mist' : 'primary'}
                        size="student"
                        disabled={isEmpty}
                        onClick={() => {
                          if (quizLocked) {
                            const msg = t(language, 'learnLockedMsg');
                            speakText(msg, language);
                            toast(msg, 'info');
                            return;
                          }
                          navigate(`/quiz/${ch.id}`);
                        }}
                      >
                        {quizLocked ? (
                          <Lock className="w-5 h-5" />
                        ) : hasLesson ? (
                          <Mic className="w-5 h-5" />
                        ) : (
                          <Play className="w-5 h-5 fill-current" />
                        )}
                        {isEmpty
                          ? t(language, 'noQuestionsYet')
                          : hasLesson
                            ? t(language, 'quizBtn')
                            : t(language, 'startQuiz')}
                      </Button>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
