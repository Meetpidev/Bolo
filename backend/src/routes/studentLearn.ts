import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { getLessonRepository } from '../db/lessonRepository.ts';
import { getRepository } from '../db/repository.ts';
import { answerLessonDoubt, evaluateLessonCheck } from '../lib/lessonAi.js';
import { requireStudent } from '../middleware/auth.ts';
import { AppError } from '../middleware/errorHandler.ts';
import type { CardEventType, GlossaryTermRecord, LanguageCode, LessonCardRecord } from '../types.ts';

const router = Router();
router.use(requireStudent);

// Doubt endpoint rate limit: 10 per minute per student
const doubtLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  keyGenerator: (req) => req.studentAuth?.sub || 'student',
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Please wait a moment before asking another question.' },
});

function pickLangField(
  obj: Record<string, unknown>,
  base: string,
  lang: LanguageCode
): string {
  const suffix = lang === 'hi' ? 'Hi' : lang === 'gu' ? 'Gu' : lang === 'mr' ? 'Mr' : 'En';
  const local = String(obj[`${base}${suffix}`] ?? '').trim();
  if (local) return local;
  return String(obj[`${base}En`] ?? '').trim();
}

function localizeCard(card: LessonCardRecord, lang: LanguageCode) {
  const rec = card as unknown as Record<string, unknown>;
  return {
    id: card.id,
    order: card.order,
    kind: card.kind,
    emoji: card.emoji,
    title: pickLangField(rec, 'title', lang),
    body: pickLangField(rec, 'body', lang),
    simpler: pickLangField(rec, 'simpler', lang),
    example: pickLangField(rec, 'example', lang),
    checkQuestion: pickLangField(rec, 'checkQuestion', lang),
    checkModelAnswer: pickLangField(rec, 'checkModelAnswer', lang),
    titleEn: card.titleEn,
    bodyEn: card.bodyEn,
    simplerEn: card.simplerEn,
    exampleEn: card.exampleEn,
  };
}

function localizeGlossary(term: GlossaryTermRecord, lang: LanguageCode) {
  const rec = term as unknown as Record<string, unknown>;
  return {
    id: term.id,
    term: term.term,
    meaning: pickLangField(rec, 'meaning', lang),
    example: pickLangField(rec, 'example', lang),
  };
}

// GET /api/learn/chapters/:chapterId
router.get('/chapters/:chapterId', async (req, res, next) => {
  try {
    const chapterId = String(req.params.chapterId);
    const [coreRepo, lessonRepo] = await Promise.all([getRepository(), getLessonRepository()]);
    const profile = await coreRepo.getProfileById(req.studentAuth!.sub);
    if (!profile) throw new AppError(404, 'Profile not found');

    const chapter = await coreRepo.getChapterById(chapterId);
    if (!chapter || !chapter.isPublished) {
      throw new AppError(404, 'Lesson not found');
    }
    const subject = await coreRepo.getSubjectById(chapter.subjectId);
    if (!subject || !subject.isPublished || subject.standardId !== profile.standardId) {
      throw new AppError(404, 'Lesson not found');
    }

    const bundle = await lessonRepo.getPublishedLessonForChapter(chapter.id);
    if (!bundle || bundle.cards.length === 0) {
      throw new AppError(404, 'No published lesson for this chapter yet');
    }

    const queryLang = typeof req.query.language === 'string' ? req.query.language : '';
    const lang: LanguageCode = (['hi', 'gu', 'mr', 'en'].includes(queryLang) ? queryLang : profile.language) as LanguageCode;
    const progress = await lessonRepo.getProgress(profile.id, bundle.lesson.id);

    res.json({
      chapter,
      subject,
      lesson: {
        id: bundle.lesson.id,
        version: bundle.lesson.version,
        readingLevel: bundle.lesson.readingLevel,
        checkEveryCards: bundle.lesson.checkEveryCards,
        publishedAt: bundle.lesson.publishedAt,
      },
      cards: bundle.cards.map((c) => localizeCard(c, lang)),
      glossary: bundle.glossary.map((g) => localizeGlossary(g, lang)),
      progress,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/learn/progress
router.post('/progress', async (req, res, next) => {
  try {
    const body = z
      .object({
        lessonId: z.string().min(1),
        cardOrder: z.number().int().min(0).max(100),
        cardsUnderstood: z.number().int().min(0).max(100).optional(),
        completed: z.boolean().optional(),
      })
      .parse(req.body);

    const lessonRepo = await getLessonRepository();
    const bundle = await lessonRepo.getFullLessonById(body.lessonId);
    if (!bundle) throw new AppError(404, 'Lesson not found');

    const progress = await lessonRepo.upsertProgress({
      profileId: req.studentAuth!.sub,
      lessonId: body.lessonId,
      currentCardOrder: body.cardOrder,
      cardsUnderstood: body.cardsUnderstood,
      completed: body.completed,
    });

    res.json({ progress });
  } catch (err) {
    next(err);
  }
});

// POST /api/learn/events (batched CardEvent list)
router.post('/events', async (req, res, next) => {
  try {
    const eventItemSchema = z.object({
      lessonId: z.string().min(1),
      cardId: z.string().min(1),
      type: z.enum([
        'VIEWED',
        'REPLAYED',
        'SIMPLER',
        'EXAMPLE',
        'WORD_LOOKUP',
        'DOUBT',
        'CHECK_PASSED',
        'CHECK_FAILED',
      ]),
    });

    const body = z
      .object({
        events: z.array(eventItemSchema).min(1).max(60),
      })
      .parse(req.body);

    const lessonRepo = await getLessonRepository();
    const recorded = await lessonRepo.recordCardEvents(
      req.studentAuth!.sub,
      body.events as Array<{ lessonId: string; cardId: string; type: CardEventType }>
    );
    res.json({ recorded });
  } catch (err) {
    next(err);
  }
});

// POST /api/learn/check
router.post('/check', async (req, res, next) => {
  try {
    const body = z
      .object({
        cardId: z.string().min(1),
        transcript: z.string().trim().min(1).max(600),
        attempt: z.number().int().min(1).max(3).default(1),
        confirmed: z.boolean().optional().default(false),
        language: z.enum(['hi', 'gu', 'mr', 'en']).optional(),
      })
      .parse(req.body);

    const [coreRepo, lessonRepo] = await Promise.all([getRepository(), getLessonRepository()]);
    const profile = await coreRepo.getProfileById(req.studentAuth!.sub);
    if (!profile) throw new AppError(404, 'Profile not found');

    const card = await lessonRepo.getCardById(body.cardId);
    if (!card) throw new AppError(404, 'Lesson card not found');

    const lang: LanguageCode = body.language ?? profile.language;
    const rec = card as unknown as Record<string, unknown>;

    const evaluation = await evaluateLessonCheck({
      questionNative: pickLangField(rec, 'checkQuestion', lang),
      questionEn: card.checkQuestionEn || card.titleEn,
      modelAnswerEn: card.checkModelAnswerEn || card.simplerEn || card.bodyEn,
      keyIdeas: card.checkKeyIdeas || card.titleEn,
      transcript: body.transcript,
      language: lang,
      attempt: body.attempt,
      confirmed: body.confirmed,
    });

    res.json(evaluation);
  } catch (err) {
    next(err);
  }
});

// POST /api/learn/doubt
router.post('/doubt', doubtLimiter, async (req, res, next) => {
  try {
    const body = z
      .object({
        lessonId: z.string().min(1),
        cardId: z.string().min(1).nullable().optional(),
        question: z.string().trim().min(2).max(500),
        language: z.enum(['hi', 'gu', 'mr', 'en']).optional(),
      })
      .parse(req.body);

    const [coreRepo, lessonRepo] = await Promise.all([getRepository(), getLessonRepository()]);
    const profile = await coreRepo.getProfileById(req.studentAuth!.sub);
    if (!profile) throw new AppError(404, 'Profile not found');

    const bundle = await lessonRepo.getFullLessonById(body.lessonId);
    if (!bundle) throw new AppError(404, 'Lesson not found');

    const lang: LanguageCode = body.language ?? profile.language;
    const activeCard = body.cardId ? bundle.cards.find((c) => c.id === body.cardId) ?? null : null;

    let result: { answer: string; inLesson: boolean };
    try {
      result = await answerLessonDoubt({
        question: body.question,
        language: lang,
        cards: bundle.cards,
        sourceText: bundle.source?.rawText ?? null,
        activeCard,
      });
    } catch {
      const laterMsg: Record<LanguageCode, string> = {
        en: "We'll check this later. Please keep going!",
        hi: 'हम इसे बाद में देखेंगे। कृपया आगे बढ़ते रहें!',
        gu: 'આપણે આ પછી જોઈશું. કૃપા કરીને આગળ વધો!',
        mr: 'आपण हे नंतर पाहूया. कृपया पुढे चालू ठेवा!',
      };
      res.json({ answer: laterMsg[lang], inLesson: false });
      return;
    }

    await lessonRepo.createDoubtLog({
      profileId: profile.id,
      lessonId: bundle.lesson.id,
      cardId: activeCard?.id ?? null,
      question: body.question,
      answer: result.answer,
      inLesson: result.inLesson,
    });

    if (activeCard) {
      await lessonRepo.recordCardEvents(profile.id, [
        { lessonId: bundle.lesson.id, cardId: activeCard.id, type: 'DOUBT' },
      ]);
    }

    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
