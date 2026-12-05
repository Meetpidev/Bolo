import { Router } from 'express';
import { z } from 'zod';
import { getLessonRepository } from '../db/lessonRepository.ts';
import { getRepository } from '../db/repository.ts';
import { requireStudent } from '../middleware/auth.ts';
import { AppError } from '../middleware/errorHandler.ts';
import {
  evaluateOralAnswer,
  fallbackParentNote,
  generateParentNote,
  generateSimpleExplanation,
  synthesizeNativeTts,
} from '../services/gemini.ts';
import type { LanguageCode, LessonCardRecord, QuestionRecord } from '../types.ts';

const router = Router();

function tokenizeKeywords(text: string): Set<string> {
  const stop = new Set(['the', 'and', 'for', 'with', 'from', 'that', 'this', 'what', 'how', 'why', 'are', 'you', 'your', 'into', 'own', 'does']);
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !stop.has(w))
  );
}

function pickCardField(card: LessonCardRecord, base: 'title' | 'simpler' | 'example' | 'body', lang: LanguageCode): string {
  const suffix = lang === 'hi' ? 'Hi' : lang === 'gu' ? 'Gu' : lang === 'mr' ? 'Mr' : 'En';
  const rec = card as unknown as Record<string, unknown>;
  return String(rec[`${base}${suffix}`] || rec[`${base}En`] || '').trim();
}

async function findMatchingLessonCard(chapterId: string, question: QuestionRecord, lang: LanguageCode) {
  const lessonRepo = await getLessonRepository();
  const bundle = await lessonRepo.getPublishedLessonForChapter(chapterId);
  if (!bundle || bundle.cards.length === 0) return null;

  const qTokens = tokenizeKeywords(`${question.topic} ${question.keyIdeas} ${question.textEn}`);
  let bestCard = bundle.cards[0];
  let bestScore = -1;

  for (const card of bundle.cards) {
    const cTokens = tokenizeKeywords(`${card.titleEn} ${card.bodyEn} ${card.checkKeyIdeas}`);
    let overlap = 0;
    for (const tok of qTokens) {
      if (cTokens.has(tok)) overlap++;
    }
    if (overlap > bestScore) {
      bestScore = overlap;
      bestCard = card;
    }
  }

  return {
    cardId: bestCard.id,
    order: bestCard.order,
    emoji: bestCard.emoji,
    title: pickCardField(bestCard, 'title', lang),
    simpler: pickCardField(bestCard, 'simpler', lang) || pickCardField(bestCard, 'body', lang),
    example: pickCardField(bestCard, 'example', lang),
  };
}

function getQuestionText(q: QuestionRecord, lang: LanguageCode): string {
  if (lang === 'hi') return q.textHi || q.textEn;
  if (lang === 'gu') return q.textGu || q.textEn;
  if (lang === 'mr') return q.textMr || q.textEn;
  return q.textEn;
}

function getModelAnswer(q: QuestionRecord, lang: LanguageCode): string {
  if (lang === 'hi') return q.modelAnswerHi || '';
  if (lang === 'gu') return q.modelAnswerGu || '';
  if (lang === 'mr') return q.modelAnswerMr || '';
  return q.modelAnswerEn || '';
}

function todayIst(): string {
  const ist = new Date(Date.now() + 5.5 * 3600000);
  return ist.toISOString().slice(0, 10);
}

function yesterdayIst(): string {
  const ist = new Date(Date.now() + 5.5 * 3600000 - 86400000);
  return ist.toISOString().slice(0, 10);
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// POST /api/quiz/start { chapterId }
router.post('/start', requireStudent, async (req, res, next) => {
  try {
    const body = z.object({ chapterId: z.string().min(1) }).parse(req.body);
    const [repo, lessonRepo] = await Promise.all([getRepository(), getLessonRepository()]);
    const profile = await repo.getProfileById(req.studentAuth!.sub);
    if (!profile) throw new AppError(404, 'Profile not found');

    const chapter = await repo.getChapterById(body.chapterId);
    if (!chapter || !chapter.isPublished) {
      throw new AppError(404, 'Chapter not found');
    }
    const subject = await repo.getSubjectById(chapter.subjectId);
    if (!subject || !subject.isPublished || subject.standardId !== profile.standardId) {
      throw new AppError(403, 'This chapter is not in your class');
    }

    // Server-side quiz lock enforcement when chapter.requireLesson is true and published lesson exists
    const publishedLesson = await lessonRepo.getPublishedLessonForChapter(chapter.id);
    const hasLesson = Boolean(publishedLesson && publishedLesson.cards.length > 0);
    let lessonCompleted = false;
    if (hasLesson && publishedLesson) {
      const lp = await lessonRepo.getProgress(profile.id, publishedLesson.lesson.id);
      lessonCompleted = Boolean(lp?.completedAt);
      if (chapter.requireLesson && !lessonCompleted) {
        res.status(403).json({
          error: 'First learn the lesson, then take the quiz',
          locked: true,
          reason: 'LESSON_REQUIRED',
        });
        return;
      }
    }

    const publishedQuestions = await repo.listPublishedQuestionsForChapter(chapter.id);
    if (publishedQuestions.length === 0) {
      throw new AppError(400, 'No published questions in this chapter yet');
    }

    const stats = profile.isGuest ? [] : await repo.listTopicStatsForProfile(profile.id);
    const weakIds = new Set(stats.filter((t) => t.weak).map((t) => t.questionId));

    const newestQuestion = publishedQuestions.reduce((newest, question) =>
      question.createdAt > newest.createdAt ? question : newest
    );
    const remainingQuestions = publishedQuestions.filter((question) => question.id !== newestQuestion.id);
    const weakList = remainingQuestions.filter((question) => weakIds.has(question.id));
    const restList = shuffle(remainingQuestions.filter((question) => !weakIds.has(question.id)));
    const selected = [newestQuestion, ...weakList, ...restList].slice(0, 5);

    const session = await repo.createQuizSession({
      profileId: profile.id,
      chapterId: chapter.id,
      questionIds: selected.map((q) => q.id),
      total: selected.length,
    });

    res.status(201).json({
      sessionId: session.id,
      chapter,
      subject,
      hasLesson,
      lessonCompleted,
      questions: selected.map((q) => ({
        id: q.id,
        topic: q.topic,
        difficulty: q.difficulty,
        textEn: q.textEn,
        textHi: q.textHi,
        textGu: q.textGu,
        textMr: q.textMr,
        isWeak: weakIds.has(q.id),
      })),
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/quiz/answer
router.post('/answer', requireStudent, async (req, res, next) => {
  try {
    const body = z
      .object({
        sessionId: z.string().min(1),
        questionId: z.string().min(1),
        transcript: z.string().trim().min(1).max(600),
        attempt: z.number().int().min(1).max(3).default(1),
        confirmed: z.boolean().optional().default(false),
        language: z.enum(['hi', 'gu', 'mr', 'en']).optional(),
      })
      .parse(req.body);

    const repo = await getRepository();
    const profile = await repo.getProfileById(req.studentAuth!.sub);
    if (!profile) throw new AppError(404, 'Profile not found');

    const session = await repo.getQuizSessionById(body.sessionId);
    if (!session || session.profileId !== profile.id) {
      throw new AppError(404, 'Quiz session not found');
    }
    if (!session.questionIds.includes(body.questionId)) {
      throw new AppError(400, 'Question does not belong to this session');
    }

    const question = await repo.getQuestionById(body.questionId);
    if (!question) throw new AppError(404, 'Question not found');

    const lang: LanguageCode = body.language ?? profile.language;

    let evaluation;
    try {
      evaluation = await evaluateOralAnswer({
        questionNative: getQuestionText(question, lang),
        questionEn: question.textEn,
        modelAnswerEn: question.modelAnswerEn,
        keyIdeas: question.keyIdeas,
        transcript: body.transcript,
        language: lang,
        attempt: body.attempt,
        confirmed: body.confirmed,
      });
    } catch (err) {
      console.error('[Quiz Gemini Error]', err instanceof Error ? err.message : err);
      res.status(502).json({ error: 'AI tutor temporarily unavailable' });
      return;
    }

    await repo.createAnswer({
      sessionId: session.id,
      questionId: question.id,
      attempt: body.attempt,
      transcript: body.transcript,
      verdict: evaluation.verdict,
      misconception: evaluation.misconception,
      feedback: evaluation.feedback,
      hint: evaluation.hint,
    });

    // On final attempt if still wrong/partly, include model answer explanation in learner's language
    let explanation: string | null = null;
    if (body.attempt >= 3 && evaluation.verdict !== 'correct' && evaluation.verdict !== 'unclear') {
      const nativeModel = getModelAnswer(question, lang).trim();
      if (nativeModel) {
        explanation = nativeModel;
      } else {
        try {
          explanation = await generateSimpleExplanation({
            questionEn: question.textEn,
            modelAnswerEn: question.modelAnswerEn,
            language: lang,
          });
        } catch {
          explanation = question.modelAnswerEn;
        }
      }
    }

    // When a student gets a question wrong/partly twice, attach the matching lesson card (simpler + example)
    let matchedLessonCard = null;
    if (body.attempt >= 2 && evaluation.verdict !== 'correct' && evaluation.verdict !== 'unclear') {
      matchedLessonCard = await findMatchingLessonCard(session.chapterId, question, lang);
    }

    res.json({
      ...evaluation,
      explanation,
      matchedLessonCard,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/quiz/explain
router.post('/explain', requireStudent, async (req, res, next) => {
  try {
    const body = z
      .object({
        questionId: z.string().min(1),
        language: z.enum(['hi', 'gu', 'mr', 'en']).optional(),
      })
      .parse(req.body);

    const repo = await getRepository();
    const profile = await repo.getProfileById(req.studentAuth!.sub);
    if (!profile) throw new AppError(404, 'Profile not found');

    const question = await repo.getQuestionById(body.questionId);
    if (!question) throw new AppError(404, 'Question not found');

    const lang: LanguageCode = body.language ?? profile.language;

    // Prefer lesson card's simpler text + example if a published lesson exists for this chapter
    const matchedLessonCard = await findMatchingLessonCard(question.chapterId, question, lang);
    if (matchedLessonCard && matchedLessonCard.simpler) {
      const combined = [matchedLessonCard.simpler, matchedLessonCard.example].filter(Boolean).join(' ');
      res.json({ explanation: combined, matchedLessonCard });
      return;
    }

    const modelAnswer = getModelAnswer(question, lang).trim();
    if (modelAnswer) {
      res.json({ explanation: modelAnswer, matchedLessonCard: null });
      return;
    }

    try {
      const explanation = await generateSimpleExplanation({
        questionEn: question.textEn,
        modelAnswerEn: question.modelAnswerEn,
        language: lang,
      });
      res.json({ explanation, matchedLessonCard: null });
    } catch {
      res.json({ explanation: question.modelAnswerEn, matchedLessonCard: null });
    }
  } catch (err) {
    next(err);
  }
});

// POST /api/quiz/finish (idempotent)
router.post('/finish', requireStudent, async (req, res, next) => {
  try {
    const body = z
      .object({
        sessionId: z.string().min(1),
        language: z.enum(['hi', 'gu', 'mr', 'en']).optional(),
      })
      .parse(req.body);

    const repo = await getRepository();
    const profile = await repo.getProfileById(req.studentAuth!.sub);
    if (!profile) throw new AppError(404, 'Profile not found');

    const session = await repo.getQuizSessionById(body.sessionId);
    if (!session || session.profileId !== profile.id) {
      throw new AppError(404, 'Quiz session not found');
    }

    const lang: LanguageCode = body.language ?? profile.language;
    const chapter = await repo.getChapterById(session.chapterId);
    const answers = await repo.listAnswersForSession(session.id);

    const lessonRepo = await getLessonRepository();
    const publishedLesson = await lessonRepo.getPublishedLessonForChapter(session.chapterId);
    const hasLesson = Boolean(publishedLesson && publishedLesson.cards.length > 0);

    // If already finished, return stored result idempotently
    if (session.finishedAt) {
      const weakQuestions: Array<{ questionId: string; topic: string }> = [];
      for (const qId of session.questionIds) {
        const qAnswers = answers.filter((a) => a.questionId === qId);
        const solved = qAnswers.some((a) => a.verdict === 'correct');
        if (!solved) {
          const q = await repo.getQuestionById(qId);
          if (q) weakQuestions.push({ questionId: q.id, topic: q.topic });
        }
      }
      res.json({
        session,
        score: session.score,
        total: session.total,
        stars: session.total > 0 ? Math.round((session.score / session.total) * 5) : 0,
        streak: profile.streak,
        parentNote: session.parentNote ?? fallbackParentNote({ language: lang, learnerName: profile.name, score: session.score, total: session.total }),
        weakTopics: weakQuestions,
        chapter,
        hasLesson,
      });
      return;
    }

    // Compute per-question outcomes
    let score = 0;
    const weakTopics: Array<{ questionId: string; topic: string }> = [];

    for (const qId of session.questionIds) {
      const qAnswers = answers.filter((a) => a.questionId === qId);
      const solved = qAnswers.some((a) => a.verdict === 'correct');
      const hadMistake = qAnswers.some((a) => a.verdict === 'wrong' || a.verdict === 'partly');
      if (solved) {
        score++;
        if (!profile.isGuest) {
          await repo.upsertTopicStat(profile.id, qId, 0, false);
        }
      } else {
        const q = await repo.getQuestionById(qId);
        if (q) weakTopics.push({ questionId: q.id, topic: q.topic });
        if (!profile.isGuest) {
          await repo.upsertTopicStat(profile.id, qId, hadMistake ? 1 : 0, true);
        }
      }
    }

    // Update IST streak (guests excluded)
    let nextStreak = profile.streak;
    if (!profile.isGuest) {
      const today = todayIst();
      const yest = yesterdayIst();
      if (profile.lastPracticeDate === today) {
        nextStreak = Math.max(1, profile.streak);
      } else if (profile.lastPracticeDate === yest) {
        nextStreak = profile.streak + 1;
      } else {
        nextStreak = 1;
      }
      await repo.updateProfile(profile.id, { streak: nextStreak, lastPracticeDate: today });
    }

    const parentNote = await generateParentNote({
      language: lang,
      learnerName: profile.name,
      score,
      total: session.total,
      weakTopic: weakTopics[0]?.topic,
    });

    const finished = await repo.finishQuizSession(session.id, {
      score,
      parentNote,
      finishedAt: new Date().toISOString(),
    });

    res.json({
      session: finished,
      score,
      total: session.total,
      stars: session.total > 0 ? Math.round((score / session.total) * 5) : 0,
      streak: nextStreak,
      parentNote,
      weakTopics,
      chapter,
      hasLesson,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/quiz/progress
router.get('/progress', requireStudent, async (req, res, next) => {
  try {
    const [repo, lessonRepo] = await Promise.all([getRepository(), getLessonRepository()]);
    const profile = await repo.getProfileById(req.studentAuth!.sub);
    if (!profile) throw new AppError(404, 'Profile not found');

    const sessions = profile.isGuest ? [] : await repo.listSessionsForProfile(profile.id);
    const finishedSessions = sessions.filter((s) => Boolean(s.finishedAt));
    const lastSession = sessions[0] ?? null;
    const lastChapter = lastSession ? await repo.getChapterById(lastSession.chapterId) : null;

    const topicStats = profile.isGuest ? [] : await repo.listTopicStatsForProfile(profile.id);
    const weakTopics = [];
    for (const st of topicStats.filter((t) => t.weak)) {
      const q = await repo.getQuestionById(st.questionId);
      if (!q || !q.isPublished) continue;
      const ch = await repo.getChapterById(q.chapterId);
      if (!ch || !ch.isPublished || ch.standardId !== profile.standardId) continue;
      weakTopics.push({
        questionId: q.id,
        topic: q.topic,
        chapterId: ch.id,
        chapterNameEn: ch.nameEn,
        chapterNameHi: ch.nameHi,
        chapterNameGu: ch.nameGu,
        chapterNameMr: ch.nameMr,
        wrongCount: st.wrongCount,
      });
    }

    const continueLearning = await lessonRepo.getLatestUnfinishedLearningForProfile(profile.id, profile.standardId);

    res.json({
      streak: profile.streak,
      quizzesCompleted: finishedSessions.length,
      lastChapter,
      weakTopics,
      continueLearning,
    });
  } catch (err) {
    next(err);
  }
});

// Server-side native TTS endpoint for exact Gujarati/Marathi/Hindi/Indian English audio
router.post('/tts', async (req, res) => {
  try {
    const body = z
      .object({
        text: z.string().trim().min(1).max(650),
        language: z.enum(['hi', 'gu', 'mr', 'en']),
        voice: z.enum(['niranjan', 'dhwani']).optional(),
      })
      .parse(req.body);

    const { audio, contentType } = await synthesizeNativeTts(body);
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(audio);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn('[Bolo TTS] Fallback triggered:', msg);
    res.status(503).json({ error: 'TTS unavailable, use browser speechSynthesis' });
  }
});

export default router;
