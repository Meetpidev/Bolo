import { Router } from 'express';
import { getLessonRepository } from '../db/lessonRepository.ts';
import { getRepository } from '../db/repository.ts';
import { requireStudent } from '../middleware/auth.ts';
import { AppError } from '../middleware/errorHandler.ts';

const router = Router();

// GET /api/content/subjects - ONLY published subjects of learner's own standard
router.get('/subjects', requireStudent, async (req, res, next) => {
  try {
    const repo = await getRepository();
    const profile = await repo.getProfileById(req.studentAuth!.sub);
    if (!profile) throw new AppError(404, 'Profile not found');

    const standard = await repo.getStandardById(profile.standardId);
    if (!standard || !standard.isPublished) {
      res.json({ standard: null, subjects: [] });
      return;
    }

    const subjects = await repo.listPublishedSubjectsForStandard(profile.standardId);
    const sessions = profile.isGuest ? [] : await repo.listSessionsForProfile(profile.id);
    const completedChapterIds = new Set(
      sessions.filter((s) => Boolean(s.finishedAt) && s.score > 0).map((s) => s.chapterId)
    );

    const enriched = await Promise.all(
      subjects.map(async (sub) => {
        const chapters = await repo.listPublishedChaptersForSubject(sub.id);
        const chaptersWithQ = await Promise.all(
          chapters.map(async (ch) => {
            const qs = await repo.listPublishedQuestionsForChapter(ch.id);
            return { id: ch.id, hasQuestions: qs.length > 0 };
          })
        );
        const playable = chaptersWithQ.filter((c) => c.hasQuestions);
        const doneCount = playable.filter((c) => completedChapterIds.has(c.id)).length;
        const progressPercent = playable.length > 0 ? Math.round((doneCount / playable.length) * 100) : 0;

        return {
          ...sub,
          chapterCount: chapters.length,
          completedChapters: doneCount,
          progressPercent,
        };
      })
    );

    res.json({ standard, subjects: enriched });
  } catch (err) {
    next(err);
  }
});

// GET /api/content/subjects/:id/chapters - strictly enforces learner's standard
router.get('/subjects/:id/chapters', requireStudent, async (req, res, next) => {
  try {
    const [repo, lessonRepo] = await Promise.all([getRepository(), getLessonRepository()]);
    const profile = await repo.getProfileById(req.studentAuth!.sub);
    if (!profile) throw new AppError(404, 'Profile not found');

    const subject = await repo.getSubjectById(String(req.params.id));
    if (!subject || !subject.isPublished || subject.standardId !== profile.standardId) {
      throw new AppError(404, 'Subject not found for your class');
    }

    const chapters = await repo.listPublishedChaptersForSubject(subject.id);
    const sessions = profile.isGuest ? [] : await repo.listSessionsForProfile(profile.id);
    const topicStats = profile.isGuest ? [] : await repo.listTopicStatsForProfile(profile.id);
    const weakQuestionIds = new Set(topicStats.filter((t) => t.weak).map((t) => t.questionId));

    const lessonSummaries = await lessonRepo.getLessonSummaryMap(chapters.map((c) => c.id));
    const publishedLessonIds = Array.from(lessonSummaries.values())
      .map((s) => s.publishedLessonId)
      .filter((id): id is string => Boolean(id));
    const progressMap = await lessonRepo.getProgressForProfileChapterLessons(profile.id, publishedLessonIds);

    const enriched = await Promise.all(
      chapters.map(async (ch) => {
        const questions = await repo.listPublishedQuestionsForChapter(ch.id);
        const chapterSessions = sessions.filter((s) => s.chapterId === ch.id && Boolean(s.finishedAt));
        const bestScore = chapterSessions.reduce((max, s) => {
          const normalized = s.total > 0 ? Math.round((s.score / s.total) * 5) : 0;
          return Math.max(max, normalized);
        }, 0);
        const weakCount = questions.filter((q) => weakQuestionIds.has(q.id)).length;

        const ls = lessonSummaries.get(ch.id);
        const hasLesson = Boolean(ls?.publishedLessonId && (ls?.publishedCardCount ?? 0) > 0);
        const lp = ls?.publishedLessonId ? progressMap.get(ls.publishedLessonId) ?? null : null;
        const lessonCompleted = Boolean(lp?.completedAt);
        const quizLocked = Boolean(ch.requireLesson && hasLesson && !lessonCompleted);

        return {
          ...ch,
          questionCount: questions.length,
          bestScore,
          attempts: chapterSessions.length,
          weakCount,
          hasLesson,
          lessonId: ls?.publishedLessonId ?? null,
          lessonCardCount: ls?.publishedCardCount ?? 0,
          lessonCurrentOrder: lp?.currentCardOrder ?? 0,
          lessonCompleted,
          quizLocked,
        };
      })
    );

    res.json({ subject, chapters: enriched });
  } catch (err) {
    next(err);
  }
});

export default router;
