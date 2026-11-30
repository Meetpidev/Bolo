import React, { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { BookOpen, Loader2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiRequest } from '../../lib/api.ts';
import { getLocalizedName, t } from '../../lib/i18n.ts';
import { stopSpeaking } from '../../utils/speech.ts';
import type { LearnChapterResponse } from '../../types.ts';
import { LearnPlayer } from '../../components/student/LearnPlayer.tsx';
import { Button } from '../../components/ui/Button.tsx';
import { Card } from '../../components/ui/Card.tsx';

export function LearnPage() {
  const { chapterId } = useParams<{ chapterId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { student, studentToken, language } = useAuth();

  const [data, setData] = useState<LearnChapterResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!studentToken || !chapterId) return;
    let active = true;
    setLoading(true);
    setNotFound(false);

    apiRequest<LearnChapterResponse>(
      `/api/learn/chapters/${encodeURIComponent(chapterId)}?language=${encodeURIComponent(language)}`,
      { token: studentToken }
    )
      .then((res) => {
        if (!active) return;
        setData(res);
      })
      .catch(() => {
        if (!active) return;
        setNotFound(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      stopSpeaking();
    };
  }, [studentToken, chapterId, language]);

  if (!student) return null;

  if (loading) {
    return (
      <div className="min-h-screen bolo-mist-bg flex flex-col items-center justify-center p-6 gap-4">
        <Loader2 className="w-10 h-10 text-[#0b3fd9] animate-spin" />
        <p className="text-lg font-extrabold text-[#17181a]">{t(language, 'learnBtn')}...</p>
      </div>
    );
  }

  if (notFound || !data || data.cards.length === 0) {
    return (
      <div className="min-h-screen bolo-mist-bg flex items-center justify-center p-6">
        <Card surface="cream" padding="lg" className="max-w-md w-full text-center space-y-4">
          <BookOpen className="w-12 h-12 mx-auto text-[#0b3fd9]" />
          <p className="text-xl font-extrabold text-[#17181a]">{t(language, 'noQuestionsYet')}</p>
          <Button variant="primary" size="student" fullWidth onClick={() => navigate('/home')}>
            {t(language, 'backHome')}
          </Button>
        </Card>
      </div>
    );
  }

  // Support deep link ?card=<order> (from Quiz "Open that card") or resume from progress.currentCardOrder
  const requestedCardOrder = Number(searchParams.get('card') || '0');
  let initialIndex = 0;
  let resumeWelcome = false;

  if (requestedCardOrder > 0) {
    const foundIdx = data.cards.findIndex((c) => c.order === requestedCardOrder);
    initialIndex = foundIdx >= 0 ? foundIdx : Math.min(data.cards.length - 1, requestedCardOrder - 1);
  } else if (data.progress && !data.progress.completedAt && data.progress.currentCardOrder > 1) {
    const foundIdx = data.cards.findIndex((c) => c.order === data.progress!.currentCardOrder);
    initialIndex = foundIdx >= 0 ? foundIdx : 0;
    resumeWelcome = initialIndex > 0;
  }

  return (
    <LearnPlayer
      mode="student"
      lessonId={data.lesson.id}
      chapterId={data.chapter.id}
      chapterTitle={getLocalizedName(data.chapter, language)}
      language={language}
      cards={data.cards}
      glossary={data.glossary}
      checkEveryCards={data.lesson.checkEveryCards || 1}
      initialCardIndex={initialIndex}
      studentToken={studentToken}
      resumeWelcome={resumeWelcome}
      onClose={() => navigate(`/subject/${data.subject.id}`)}
      onTakeQuiz={() => navigate(`/quiz/${data.chapter.id}`)}
    />
  );
}
