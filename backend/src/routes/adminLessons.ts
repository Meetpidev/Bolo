import { Router } from 'express';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { getLessonRepository, type CreateCardInput } from '../db/lessonRepository.ts';
import { getRepository } from '../db/repository.ts';
import { extractSourceTextFromFile, MAX_SOURCE_CHARS, MAX_UPLOAD_BYTES } from '../lib/fileExtract.ts';
import {
  autoDraftQuizQuestionsFromLesson,
  runPassBWriteCard,
  runPassDTranslateCard,
  simplifySingleCard,
} from '../lib/lessonAi.js';
import { getLessonJob, startLessonGenerationJob, startRetryFailedCardsJob } from '../lib/lessonJobs.ts';
import { requireAdmin } from '../middleware/auth.ts';
import { AppError } from '../middleware/errorHandler.ts';
import type { CardWarning, LanguageCode, LessonCardKind, ReadingLevel } from '../types.ts';

const router = Router();
router.use(requireAdmin);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES },
});

// Rate limit AI lesson endpoints: 20 per hour per admin
const adminAiLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 20,
  keyGenerator: (req) => req.adminAuth?.sub || 'admin',
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'AI generation limit reached (20 requests per hour per admin). Please try again later.' },
});

const warningSchema = z.object({
  id: z.string().min(1),
  type: z.enum(['unsupported_claim', 'long_sentence', 'missing_translation']),
  message: z.string(),
  dismissed: z.boolean(),
});

const cardSchema = z.object({
  order: z.number().int().min(0).default(1),
  kind: z.enum(['INTRO', 'CONCEPT', 'EXAMPLE', 'SUMMARY']).default('CONCEPT'),
  titleEn: z.string().trim().min(1).max(200),
  titleHi: z.string().trim().max(200).default(''),
  titleGu: z.string().trim().max(200).default(''),
  titleMr: z.string().trim().max(200).default(''),
  bodyEn: z.string().trim().min(1).max(1200),
  bodyHi: z.string().trim().max(1200).default(''),
  bodyGu: z.string().trim().max(1200).default(''),
  bodyMr: z.string().trim().max(1200).default(''),
  simplerEn: z.string().trim().max(800).default(''),
  simplerHi: z.string().trim().max(800).default(''),
  simplerGu: z.string().trim().max(800).default(''),
  simplerMr: z.string().trim().max(800).default(''),
  exampleEn: z.string().trim().max(800).default(''),
  exampleHi: z.string().trim().max(800).default(''),
  exampleGu: z.string().trim().max(800).default(''),
  exampleMr: z.string().trim().max(800).default(''),
  emoji: z.string().trim().max(16).default('🌱'),
  checkQuestionEn: z.string().trim().max(500).default(''),
  checkQuestionHi: z.string().trim().max(500).default(''),
  checkQuestionGu: z.string().trim().max(500).default(''),
  checkQuestionMr: z.string().trim().max(500).default(''),
  checkKeyIdeas: z.string().trim().max(500).default(''),
  checkModelAnswerEn: z.string().trim().max(600).default(''),
  checkModelAnswerHi: z.string().trim().max(600).default(''),
  checkModelAnswerGu: z.string().trim().max(600).default(''),
  checkModelAnswerMr: z.string().trim().max(600).default(''),
  sourceExcerpt: z.string().trim().max(600).default(''),
  warnings: z.array(warningSchema).default([]),
  generationFailed: z.boolean().default(false),
});

const glossaryItemSchema = z.object({
  term: z.string().trim().min(1).max(120),
  meaningEn: z.string().trim().min(1).max(400),
  meaningHi: z.string().trim().max(400).default(''),
  meaningGu: z.string().trim().max(400).default(''),
  meaningMr: z.string().trim().max(400).default(''),
  exampleEn: z.string().trim().max(400).default(''),
  exampleHi: z.string().trim().max(400).default(''),
  exampleGu: z.string().trim().max(400).default(''),
  exampleMr: z.string().trim().max(400).default(''),
});

// POST /api/admin/lessons/sources (JSON text OR multipart file .txt/.md/.docx/.pdf)
router.post(
  '/sources',
  (req, res, next) => {
    const ct = req.headers['content-type'] || '';
    if (ct.includes('multipart/form-data')) {
      upload.single('file')(req, res, (err) => {
        if (err) {
          if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
            next(new AppError(400, 'File exceeds the 2 MB limit. Please upload a smaller file or paste text directly.'));
            return;
          }
          next(new AppError(400, 'Could not process uploaded file.'));
          return;
        }
        next();
      });
    } else {
      next();
    }
  },
  async (req, res, next) => {
    try {
      const baseBody = z
        .object({
          chapterId: z.string().min(1),
          title: z.string().trim().max(160).optional(),
          rawText: z.string().optional(),
          sourceLanguage: z.enum(['en', 'hi', 'gu', 'mr']).default('en'),
          teacherNotes: z.string().trim().max(800).nullable().optional(),
        })
        .parse(req.body);

      const coreRepo = await getRepository();
      const chapter = await coreRepo.getChapterById(baseBody.chapterId);
      if (!chapter) throw new AppError(404, 'Chapter not found');

      let rawText = (baseBody.rawText ?? '').trim();
      let title = baseBody.title?.trim() || `${chapter.nameEn} Source`;

      if (req.file) {
        const extracted = await extractSourceTextFromFile(req.file);
        rawText = extracted.text;
        if (!baseBody.title?.trim()) {
          title = extracted.title;
        }
      }

      if (!rawText || rawText.length < 20) {
        throw new AppError(400, 'Please paste chapter text (at least 20 characters) or upload a .txt, .md, .docx, or text-based .pdf file.');
      }
      if (rawText.length > MAX_SOURCE_CHARS) {
        throw new AppError(
          400,
          `Source text is ${rawText.length.toLocaleString()} characters, which is over the ${MAX_SOURCE_CHARS.toLocaleString()}-character limit. Please shorten it.`
        );
      }

      const lessonRepo = await getLessonRepository();
      const source = await lessonRepo.createSource({
        chapterId: chapter.id,
        title,
        rawText,
        sourceLanguage: baseBody.sourceLanguage as LanguageCode,
        teacherNotes: baseBody.teacherNotes?.trim() || null,
        uploadedByAdminId: req.adminAuth!.sub,
      });

      res.status(201).json({ source });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/admin/lessons/:chapterId/generate
router.post('/:chapterId/generate', adminAiLimiter, async (req, res, next) => {
  try {
    const chapterId = String(req.params.chapterId);
    const body = z
      .object({
        sourceId: z.string().min(1).optional(),
        readingLevel: z.enum(['VERY_SIMPLE', 'SIMPLE']).default('VERY_SIMPLE'),
      })
      .parse(req.body ?? {});

    const [coreRepo, lessonRepo] = await Promise.all([getRepository(), getLessonRepository()]);
    const chapter = await coreRepo.getChapterById(chapterId);
    if (!chapter) throw new AppError(404, 'Chapter not found');

    const source = body.sourceId
      ? await lessonRepo.getSourceById(body.sourceId)
      : await lessonRepo.getLatestSourceForChapter(chapterId);
    if (!source || source.chapterId !== chapterId) {
      throw new AppError(400, 'Please add or upload chapter source text before generating a lesson.');
    }

    const job = startLessonGenerationJob({
      chapterId,
      sourceId: source.id,
      readingLevel: body.readingLevel as ReadingLevel,
      adminId: req.adminAuth!.sub,
    });

    res.status(202).json({ jobId: job.jobId, job });
  } catch (err) {
    next(err);
  }
});

// GET /api/admin/lessons/jobs/:jobId
router.get('/jobs/:jobId', async (req, res, next) => {
  try {
    const job = getLessonJob(String(req.params.jobId));
    if (!job) {
      // Server may have restarted mid-job; return FAILED per spec so admin can retry
      res.json({
        job: {
          jobId: String(req.params.jobId),
          status: 'FAILED',
          progress: 0,
          currentPass: 'Job interrupted by server restart',
          passIndex: 0,
          totalPasses: 4,
          failedCardOrders: [],
          errors: ['The background job expired or the server restarted mid-run. Please retry generation.'],
        },
      });
      return;
    }
    res.json({ job });
  } catch (err) {
    next(err);
  }
});

// GET /api/admin/lessons/chapter/:chapterId/versions
router.get('/chapter/:chapterId/versions', async (req, res, next) => {
  try {
    const chapterId = String(req.params.chapterId);
    const [coreRepo, lessonRepo] = await Promise.all([getRepository(), getLessonRepository()]);
    const chapter = await coreRepo.getChapterById(chapterId);
    if (!chapter) throw new AppError(404, 'Chapter not found');

    const [versions, latestSource] = await Promise.all([
      lessonRepo.listLessonsForChapter(chapterId),
      lessonRepo.getLatestSourceForChapter(chapterId),
    ]);

    res.json({ chapter, versions, latestSource });
  } catch (err) {
    next(err);
  }
});

// POST /api/admin/lessons/cards/:cardId/regenerate
router.post('/cards/:cardId/regenerate', adminAiLimiter, async (req, res, next) => {
  try {
    const cardId = String(req.params.cardId);
    const body = z
      .object({
        instruction: z.string().trim().max(300).optional(),
      })
      .parse(req.body ?? {});

    const lessonRepo = await getLessonRepository();
    const card = await lessonRepo.getCardById(cardId);
    if (!card) throw new AppError(404, 'Lesson card not found');

    const bundle = await lessonRepo.getFullLessonById(card.lessonId);
    if (!bundle) throw new AppError(404, 'Lesson not found');

    const rawText = bundle.source?.rawText || bundle.cards.map((c) => `${c.titleEn}. ${c.bodyEn}`).join('\n');

    const draft = await runPassBWriteCard({
      topic: {
        kind: card.kind as LessonCardKind,
        title: card.titleEn,
        keyIdeas: card.checkKeyIdeas
          ? card.checkKeyIdeas.split(',').map((s) => s.trim()).filter(Boolean)
          : [card.titleEn],
        sourceExcerpt: card.sourceExcerpt,
      },
      order: card.order,
      totalTopics: bundle.cards.length,
      rawText,
      readingLevel: bundle.lesson.readingLevel,
      teacherNotes: bundle.source?.teacherNotes ?? null,
      customInstruction: body.instruction,
    });

    const tr = await runPassDTranslateCard(draft, false);
    const updated = await lessonRepo.updateCard(card.id, {
      ...draft,
      ...tr,
      warnings: [],
      generationFailed: false,
    });

    res.json({ card: updated });
  } catch (err) {
    next(err);
  }
});

// POST /api/admin/lessons/cards/:cardId/simplify
router.post('/cards/:cardId/simplify', adminAiLimiter, async (req, res, next) => {
  try {
    const cardId = String(req.params.cardId);
    const lessonRepo = await getLessonRepository();
    const card = await lessonRepo.getCardById(cardId);
    if (!card) throw new AppError(404, 'Lesson card not found');
    const bundle = await lessonRepo.getFullLessonById(card.lessonId);

    const simplified = await simplifySingleCard(card, bundle?.source?.rawText ?? null);
    const updated = await lessonRepo.updateCard(card.id, {
      ...simplified,
      warnings: card.warnings.filter((w) => w.type !== 'long_sentence'),
      generationFailed: false,
    });

    res.json({ card: updated });
  } catch (err) {
    next(err);
  }
});

// POST /api/admin/lessons/cards/:cardId/translate-missing
router.post('/cards/:cardId/translate-missing', adminAiLimiter, async (req, res, next) => {
  try {
    const cardId = String(req.params.cardId);
    const lessonRepo = await getLessonRepository();
    const card = await lessonRepo.getCardById(cardId);
    if (!card) throw new AppError(404, 'Lesson card not found');

    const tr = await runPassDTranslateCard(card, true);
    const updated = await lessonRepo.updateCard(card.id, {
      ...tr,
      warnings: card.warnings.filter((w) => w.type !== 'missing_translation'),
      generationFailed: false,
    });
    res.json({ card: updated });
  } catch (err) {
    next(err);
  }
});

// GET /api/admin/lessons/:lessonId
router.get('/:lessonId', async (req, res, next) => {
  try {
    const lessonId = String(req.params.lessonId);
    const [coreRepo, lessonRepo] = await Promise.all([getRepository(), getLessonRepository()]);
    const bundle = await lessonRepo.getFullLessonById(lessonId);
    if (!bundle) throw new AppError(404, 'Lesson not found');
    const chapter = await coreRepo.getChapterById(bundle.lesson.chapterId);
    res.json({ ...bundle, chapter });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/admin/lessons/:lessonId (auto-save lesson settings, glossary, or full card updates)
router.patch('/:lessonId', async (req, res, next) => {
  try {
    const lessonId = String(req.params.lessonId);
    const body = z
      .object({
        readingLevel: z.enum(['VERY_SIMPLE', 'SIMPLE']).optional(),
        checkEveryCards: z.number().int().min(1).max(3).optional(),
        requireLesson: z.boolean().optional(),
        glossary: z.array(glossaryItemSchema).optional(),
      })
      .parse(req.body ?? {});

    const [coreRepo, lessonRepo] = await Promise.all([getRepository(), getLessonRepository()]);
    const existing = await lessonRepo.getFullLessonById(lessonId);
    if (!existing) throw new AppError(404, 'Lesson not found');

    if (body.readingLevel !== undefined || body.checkEveryCards !== undefined) {
      await lessonRepo.updateLesson(lessonId, {
        readingLevel: body.readingLevel as ReadingLevel | undefined,
        checkEveryCards: body.checkEveryCards,
      });
    }
    if (body.glossary !== undefined) {
      await lessonRepo.replaceGlossary(lessonId, body.glossary);
    }
    if (body.requireLesson !== undefined) {
      await coreRepo.updateChapter(existing.lesson.chapterId, { requireLesson: body.requireLesson });
    }

    const updated = await lessonRepo.getFullLessonById(lessonId);
    const chapter = await coreRepo.getChapterById(existing.lesson.chapterId);
    res.json({ ...updated, chapter });
  } catch (err) {
    next(err);
  }
});

// POST /api/admin/lessons/:lessonId/retry-failed
router.post('/:lessonId/retry-failed', adminAiLimiter, async (req, res, next) => {
  try {
    const lessonId = String(req.params.lessonId);
    const lessonRepo = await getLessonRepository();
    const bundle = await lessonRepo.getFullLessonById(lessonId);
    if (!bundle) throw new AppError(404, 'Lesson not found');
    const job = startRetryFailedCardsJob(lessonId);
    res.status(202).json({ jobId: job.jobId, job });
  } catch (err) {
    next(err);
  }
});

// POST /api/admin/lessons/:lessonId/cards
router.post('/:lessonId/cards', async (req, res, next) => {
  try {
    const lessonId = String(req.params.lessonId);
    const body = cardSchema.parse(req.body);
    const lessonRepo = await getLessonRepository();
    const existing = await lessonRepo.getFullLessonById(lessonId);
    if (!existing) throw new AppError(404, 'Lesson not found');

    const created = await lessonRepo.createCard(lessonId, body as CreateCardInput);
    res.status(201).json({ card: created });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/admin/lessons/:lessonId/cards/:cardId
router.patch('/:lessonId/cards/:cardId', async (req, res, next) => {
  try {
    const cardId = String(req.params.cardId);
    const body = cardSchema.partial().parse(req.body);
    const lessonRepo = await getLessonRepository();
    const cur = await lessonRepo.getCardById(cardId);
    if (!cur || cur.lessonId !== String(req.params.lessonId)) {
      throw new AppError(404, 'Lesson card not found');
    }
    const updated = await lessonRepo.updateCard(cardId, body as Partial<CreateCardInput>);
    res.json({ card: updated });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/admin/lessons/:lessonId/cards/:cardId
router.delete('/:lessonId/cards/:cardId', async (req, res, next) => {
  try {
    const lessonId = String(req.params.lessonId);
    const cardId = String(req.params.cardId);
    const lessonRepo = await getLessonRepository();
    const ok = await lessonRepo.deleteCard(lessonId, cardId);
    if (!ok) throw new AppError(404, 'Lesson card not found');
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

// POST /api/admin/lessons/:lessonId/cards/:cardId/duplicate
router.post('/:lessonId/cards/:cardId/duplicate', async (req, res, next) => {
  try {
    const lessonId = String(req.params.lessonId);
    const cardId = String(req.params.cardId);
    const lessonRepo = await getLessonRepository();
    const orig = await lessonRepo.getCardById(cardId);
    if (!orig || orig.lessonId !== lessonId) throw new AppError(404, 'Lesson card not found');

    const { id: _id, lessonId: _lid, ...rest } = orig;
    const dup = await lessonRepo.createCard(lessonId, {
      ...rest,
      order: 0,
      titleEn: `${rest.titleEn} (Copy)`,
      warnings: rest.warnings.map((w: CardWarning) => ({ ...w })),
    });
    res.status(201).json({ card: dup });
  } catch (err) {
    next(err);
  }
});

// POST /api/admin/lessons/:lessonId/reorder
router.post('/:lessonId/reorder', async (req, res, next) => {
  try {
    const lessonId = String(req.params.lessonId);
    const { ids } = z.object({ ids: z.array(z.string().min(1)).min(1) }).parse(req.body);
    const lessonRepo = await getLessonRepository();
    await lessonRepo.reorderCards(lessonId, ids);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// POST /api/admin/lessons/:lessonId/status (DRAFT | IN_REVIEW | PUBLISHED)
router.post('/:lessonId/status', async (req, res, next) => {
  try {
    const lessonId = String(req.params.lessonId);
    const { status } = z.object({ status: z.enum(['DRAFT', 'IN_REVIEW', 'PUBLISHED']) }).parse(req.body);

    const lessonRepo = await getLessonRepository();
    const bundle = await lessonRepo.getFullLessonById(lessonId);
    if (!bundle) throw new AppError(404, 'Lesson not found');

    if (status === 'PUBLISHED') {
      // Enforce publish checklist: >= 3 cards, all 4 languages filled, no unresolved warnings
      if (bundle.cards.length < 3) {
        throw new AppError(400, 'At least 3 cards are required before publishing this lesson.');
      }
      const missingLang = bundle.cards.find(
        (c) =>
          !c.titleEn.trim() ||
          !c.titleHi.trim() ||
          !c.titleGu.trim() ||
          !c.titleMr.trim() ||
          !c.bodyEn.trim() ||
          !c.bodyHi.trim() ||
          !c.bodyGu.trim() ||
          !c.bodyMr.trim()
      );
      if (missingLang) {
        throw new AppError(
          400,
          `Card #${missingLang.order} ("${missingLang.titleEn}") is missing text in one or more languages. Fill or click "Translate missing fields" first.`
        );
      }
      const unresolved = bundle.cards.find((c) => c.warnings.some((w) => !w.dismissed));
      if (unresolved) {
        throw new AppError(
          400,
          `Card #${unresolved.order} ("${unresolved.titleEn}") still has an unresolved warning. Edit the card or dismiss the warning before publishing.`
        );
      }

      const published = await lessonRepo.publishLessonAtomically(lessonId);
      res.json({ lesson: published });
      return;
    }

    const updated = await lessonRepo.updateLesson(lessonId, { status });
    res.json({ lesson: updated });
  } catch (err) {
    next(err);
  }
});

// POST /api/admin/lessons/:lessonId/draft-questions (unsaved editable drafts grounded in the lesson)
router.post('/:lessonId/draft-questions', adminAiLimiter, async (req, res, next) => {
  try {
    const lessonId = String(req.params.lessonId);
    const { count } = z.object({ count: z.number().int().min(5).max(10).default(6) }).parse(req.body ?? {});

    const [coreRepo, lessonRepo] = await Promise.all([getRepository(), getLessonRepository()]);
    const bundle = await lessonRepo.getFullLessonById(lessonId);
    if (!bundle || bundle.cards.length === 0) {
      throw new AppError(400, 'Add lesson cards before drafting quiz questions.');
    }
    const chapter = await coreRepo.getChapterById(bundle.lesson.chapterId);

    const drafts = await autoDraftQuizQuestionsFromLesson({
      chapterName: chapter?.nameEn || 'Chapter',
      cards: bundle.cards,
      count,
    });

    res.json({ drafts });
  } catch (err) {
    next(err);
  }
});

// GET /api/admin/lessons/:lessonId/analytics
router.get('/:lessonId/analytics', async (req, res, next) => {
  try {
    const lessonId = String(req.params.lessonId);
    const lessonRepo = await getLessonRepository();
    const bundle = await lessonRepo.getFullLessonById(lessonId);
    if (!bundle) throw new AppError(404, 'Lesson not found');
    const analytics = await lessonRepo.getLessonAnalytics(lessonId);
    res.json({ analytics });
  } catch (err) {
    next(err);
  }
});

// POST /api/admin/lessons/:lessonId/restore
router.post('/:lessonId/restore', async (req, res, next) => {
  try {
    const lessonId = String(req.params.lessonId);
    const lessonRepo = await getLessonRepository();
    const restored = await lessonRepo.restoreLessonVersion(lessonId, req.adminAuth!.sub);
    if (!restored) throw new AppError(404, 'Lesson version not found');
    res.status(201).json(restored);
  } catch (err) {
    next(err);
  }
});

export default router;
