import { Router } from 'express';
import multer from 'multer';
import { parse } from 'csv-parse/sync';
import { z } from 'zod';
import { getRepository } from '../db/repository.ts';
import { getLessonRepository } from '../db/lessonRepository.ts';
import { requireAdmin } from '../middleware/auth.ts';
import { AppError } from '../middleware/errorHandler.ts';
import { generateQuestionsForChapter, translateMissingFields } from '../services/gemini.ts';
import type { Difficulty } from '../types.ts';

const router = Router();
router.use(requireAdmin);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 1024 * 1024 }, // 1MB max
});

function parsePageLimit(query: Record<string, unknown>) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.max(1, Math.min(100, Number(query.limit) || 20));
  const q = typeof query.q === 'string' ? query.q : undefined;
  return { page, limit, q };
}

// ============================================================================
// STANDARDS
// ============================================================================
const standardCreateSchema = z.object({
  order: z.number().int().min(0).default(0),
  key: z.string().trim().min(1).max(32),
  nameEn: z.string().trim().min(1).max(120),
  nameHi: z.string().trim().min(1).max(120),
  nameGu: z.string().trim().min(1).max(120),
  nameMr: z.string().trim().min(1).max(120),
  isPublished: z.boolean().default(true),
});

router.get('/standards', async (req, res, next) => {
  try {
    const repo = await getRepository();
    const { page, limit, q } = parsePageLimit(req.query as Record<string, unknown>);
    res.json(await repo.listStandardsAdmin({ page, limit, q }));
  } catch (err) {
    next(err);
  }
});

router.get('/standards/:id', async (req, res, next) => {
  try {
    const repo = await getRepository();
    const item = await repo.getStandardById(String(req.params.id));
    if (!item) throw new AppError(404, 'Standard not found');
    res.json({ standard: item });
  } catch (err) {
    next(err);
  }
});

router.post('/standards', async (req, res, next) => {
  try {
    const body = standardCreateSchema.parse(req.body);
    const repo = await getRepository();
    const created = await repo.createStandard(body);
    res.status(201).json({ standard: created });
  } catch (err) {
    next(err);
  }
});

router.patch('/standards/:id', async (req, res, next) => {
  try {
    const body = standardCreateSchema.partial().parse(req.body);
    const repo = await getRepository();
    const updated = await repo.updateStandard(String(req.params.id), body);
    if (!updated) throw new AppError(404, 'Standard not found');
    res.json({ standard: updated });
  } catch (err) {
    next(err);
  }
});

router.delete('/standards/:id', async (req, res, next) => {
  try {
    const repo = await getRepository();
    const result = await repo.deleteStandard(String(req.params.id));
    if (!result.deleted) throw new AppError(404, 'Standard not found');
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/standards/reorder', async (req, res, next) => {
  try {
    const { ids } = z.object({ ids: z.array(z.string().min(1)).min(1) }).parse(req.body);
    const repo = await getRepository();
    await repo.reorderStandards(ids);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// SUBJECTS
// ============================================================================
const ALLOWED_ICONS = ['Leaf', 'Calculator', 'BookOpen', 'FlaskConical', 'Globe', 'Landmark', 'Atom', 'Languages', 'HeartPulse', 'Compass', 'Briefcase', 'Cpu'] as const;
const ALLOWED_COLORS = ['emerald', 'blue', 'amber', 'rose', 'violet', 'teal', 'orange', 'indigo'] as const;

const subjectCreateSchema = z.object({
  standardId: z.string().min(1),
  order: z.number().int().min(0).default(0),
  nameEn: z.string().trim().min(1).max(120),
  nameHi: z.string().trim().min(1).max(120),
  nameGu: z.string().trim().min(1).max(120),
  nameMr: z.string().trim().min(1).max(120),
  icon: z.enum(ALLOWED_ICONS).default('BookOpen'),
  color: z.enum(ALLOWED_COLORS).default('blue'),
  isPublished: z.boolean().default(true),
});

router.get('/subjects', async (req, res, next) => {
  try {
    const repo = await getRepository();
    const { page, limit, q } = parsePageLimit(req.query as Record<string, unknown>);
    const standardId = typeof req.query.standardId === 'string' && req.query.standardId ? req.query.standardId : undefined;
    res.json(await repo.listSubjectsAdmin({ page, limit, q, standardId }));
  } catch (err) {
    next(err);
  }
});

router.get('/subjects/:id', async (req, res, next) => {
  try {
    const repo = await getRepository();
    const item = await repo.getSubjectById(String(req.params.id));
    if (!item) throw new AppError(404, 'Subject not found');
    res.json({ subject: item });
  } catch (err) {
    next(err);
  }
});

router.post('/subjects', async (req, res, next) => {
  try {
    const body = subjectCreateSchema.parse(req.body);
    const repo = await getRepository();
    const created = await repo.createSubject(body);
    res.status(201).json({ subject: created });
  } catch (err) {
    next(err);
  }
});

router.patch('/subjects/:id', async (req, res, next) => {
  try {
    const body = subjectCreateSchema.partial().parse(req.body);
    const repo = await getRepository();
    const updated = await repo.updateSubject(String(req.params.id), body);
    if (!updated) throw new AppError(404, 'Subject not found');
    res.json({ subject: updated });
  } catch (err) {
    next(err);
  }
});

router.delete('/subjects/:id', async (req, res, next) => {
  try {
    const repo = await getRepository();
    const result = await repo.deleteSubject(String(req.params.id));
    if (!result.deleted) throw new AppError(404, 'Subject not found');
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/subjects/reorder', async (req, res, next) => {
  try {
    const { ids } = z.object({ ids: z.array(z.string().min(1)).min(1) }).parse(req.body);
    const repo = await getRepository();
    await repo.reorderSubjects(ids);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// CHAPTERS
// ============================================================================
const chapterCreateSchema = z.object({
  subjectId: z.string().min(1),
  order: z.number().int().min(0).default(0),
  nameEn: z.string().trim().min(1).max(160),
  nameHi: z.string().trim().min(1).max(160),
  nameGu: z.string().trim().min(1).max(160),
  nameMr: z.string().trim().min(1).max(160),
  descriptionEn: z.string().trim().max(400).nullable().optional().default(null),
  isPublished: z.boolean().default(true),
  requireLesson: z.boolean().default(false),
});

router.get('/chapters', async (req, res, next) => {
  try {
    const [repo, lessonRepo] = await Promise.all([getRepository(), getLessonRepository()]);
    const { page, limit, q } = parsePageLimit(req.query as Record<string, unknown>);
    const standardId = typeof req.query.standardId === 'string' && req.query.standardId ? req.query.standardId : undefined;
    const subjectId = typeof req.query.subjectId === 'string' && req.query.subjectId ? req.query.subjectId : undefined;
    const result = await repo.listChaptersAdmin({ page, limit, q, standardId, subjectId });
    const summaryMap = await lessonRepo.getLessonSummaryMap(result.items.map((c) => c.id));
    res.json({
      ...result,
      items: result.items.map((c) => {
        const ls = summaryMap.get(c.id);
        return {
          ...c,
          lessonStatus: ls?.status ?? 'NONE',
          latestLessonId: ls?.latestLessonId ?? null,
          publishedLessonId: ls?.publishedLessonId ?? null,
        };
      }),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/chapters/:id', async (req, res, next) => {
  try {
    const repo = await getRepository();
    const item = await repo.getChapterById(String(req.params.id));
    if (!item) throw new AppError(404, 'Chapter not found');
    res.json({ chapter: item });
  } catch (err) {
    next(err);
  }
});

router.post('/chapters', async (req, res, next) => {
  try {
    const body = chapterCreateSchema.parse(req.body);
    const repo = await getRepository();
    const created = await repo.createChapter({
      ...body,
      descriptionEn: body.descriptionEn ?? null,
      requireLesson: Boolean(body.requireLesson),
    });
    res.status(201).json({ chapter: created });
  } catch (err) {
    next(err);
  }
});

router.patch('/chapters/:id', async (req, res, next) => {
  try {
    const body = chapterCreateSchema.partial().parse(req.body);
    const repo = await getRepository();
    const updated = await repo.updateChapter(String(req.params.id), body);
    if (!updated) throw new AppError(404, 'Chapter not found');
    res.json({ chapter: updated });
  } catch (err) {
    next(err);
  }
});

router.delete('/chapters/:id', async (req, res, next) => {
  try {
    const repo = await getRepository();
    const result = await repo.deleteChapter(String(req.params.id));
    if (!result.deleted) throw new AppError(404, 'Chapter not found');
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/chapters/reorder', async (req, res, next) => {
  try {
    const { ids } = z.object({ ids: z.array(z.string().min(1)).min(1) }).parse(req.body);
    const repo = await getRepository();
    await repo.reorderChapters(ids);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// QUESTIONS + BULK + CSV IMPORT/EXPORT
// ============================================================================
const questionCreateSchema = z.object({
  chapterId: z.string().min(1),
  order: z.number().int().min(0).default(0),
  topic: z.string().trim().min(1).max(160),
  textEn: z.string().trim().min(1).max(600),
  textHi: z.string().trim().max(600).default(''),
  textGu: z.string().trim().max(600).default(''),
  textMr: z.string().trim().max(600).default(''),
  modelAnswerEn: z.string().trim().min(1).max(800),
  modelAnswerHi: z.string().trim().max(800).default(''),
  modelAnswerGu: z.string().trim().max(800).default(''),
  modelAnswerMr: z.string().trim().max(800).default(''),
  keyIdeas: z.string().trim().min(1).max(600),
  difficulty: z.enum(['EASY', 'MEDIUM', 'HARD']).default('EASY'),
  isPublished: z.boolean().default(true),
});

function csvEscape(value: string | number | boolean): string {
  const s = String(value ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

router.get('/questions/export', async (req, res, next) => {
  try {
    const chapterId = z.string().min(1).parse(req.query.chapterId);
    const repo = await getRepository();
    const list = await repo.listQuestionsAdmin({ page: 1, limit: 500, chapterId });

    const headers = [
      'order',
      'topic',
      'difficulty',
      'isPublished',
      'keyIdeas',
      'textEn',
      'textHi',
      'textGu',
      'textMr',
      'modelAnswerEn',
      'modelAnswerHi',
      'modelAnswerGu',
      'modelAnswerMr',
    ];
    const lines = [headers.join(',')];
    for (const q of list.items) {
      lines.push(
        [
          q.order,
          q.topic,
          q.difficulty,
          q.isPublished,
          q.keyIdeas,
          q.textEn,
          q.textHi,
          q.textGu,
          q.textMr,
          q.modelAnswerEn,
          q.modelAnswerHi,
          q.modelAnswerGu,
          q.modelAnswerMr,
        ]
          .map(csvEscape)
          .join(',')
      );
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="bolo-questions-${chapterId}.csv"`);
    res.send('\uFEFF' + lines.join('\n'));
  } catch (err) {
    next(err);
  }
});

router.post('/questions/import', upload.single('file'), async (req, res, next) => {
  try {
    const chapterId = z.string().min(1).parse(req.body.chapterId || req.query.chapterId);
    const dryRun = String(req.query.dryRun) === 'true';

    if (!req.file) {
      throw new AppError(400, 'Please upload a CSV file');
    }

    const repo = await getRepository();
    const chapter = await repo.getChapterById(chapterId);
    if (!chapter) throw new AppError(404, 'Chapter not found');

    const content = req.file.buffer.toString('utf-8').replace(/^\uFEFF/, '');
    let records: Record<string, string>[];
    try {
      records = parse(content, {
        columns: true,
        skip_empty_lines: true,
        trim: true,
      }) as Record<string, string>[];
    } catch {
      throw new AppError(400, 'Could not parse CSV file. Check commas and quotes.');
    }

    if (records.length === 0) {
      throw new AppError(400, 'CSV file has no data rows');
    }
    if (records.length > 500) {
      throw new AppError(400, 'CSV exceeds maximum of 500 rows');
    }

    const existing = await repo.listQuestionsAdmin({ page: 1, limit: 500, chapterId });
    const baseOrder = existing.total;

    const preview: Array<{
      rowNumber: number;
      valid: boolean;
      errors: string[];
      data: {
        chapterId: string;
        order: number;
        topic: string;
        textEn: string;
        textHi: string;
        textGu: string;
        textMr: string;
        modelAnswerEn: string;
        modelAnswerHi: string;
        modelAnswerGu: string;
        modelAnswerMr: string;
        keyIdeas: string;
        difficulty: Difficulty;
        isPublished: boolean;
      };
    }> = [];

    records.forEach((raw, idx) => {
      const rowNumber = idx + 2; // 1-indexed + header row
      const errors: string[] = [];

      const topic = (raw.topic ?? '').trim();
      const textEn = (raw.textEn ?? '').trim();
      const modelAnswerEn = (raw.modelAnswerEn ?? '').trim();
      const keyIdeas = (raw.keyIdeas ?? '').trim();
      const diffRaw = (raw.difficulty ?? 'EASY').trim().toUpperCase();
      const difficulty = (['EASY', 'MEDIUM', 'HARD'].includes(diffRaw) ? diffRaw : 'EASY') as Difficulty;
      if (raw.difficulty && !['EASY', 'MEDIUM', 'HARD'].includes(diffRaw)) {
        errors.push(`Invalid difficulty "${raw.difficulty}" (use EASY, MEDIUM, or HARD)`);
      }
      if (!topic) errors.push('Missing topic');
      if (!textEn) errors.push('Missing textEn');
      if (!modelAnswerEn) errors.push('Missing modelAnswerEn');
      if (!keyIdeas) errors.push('Missing keyIdeas');

      const orderNum = raw.order ? Number(raw.order) : baseOrder + idx + 1;
      const isPublished = raw.isPublished ? raw.isPublished.toLowerCase() !== 'false' : true;

      preview.push({
        rowNumber,
        valid: errors.length === 0,
        errors,
        data: {
          chapterId,
          order: Number.isFinite(orderNum) ? orderNum : baseOrder + idx + 1,
          topic,
          textEn,
          textHi: (raw.textHi ?? '').trim(),
          textGu: (raw.textGu ?? '').trim(),
          textMr: (raw.textMr ?? '').trim(),
          modelAnswerEn,
          modelAnswerHi: (raw.modelAnswerHi ?? '').trim(),
          modelAnswerGu: (raw.modelAnswerGu ?? '').trim(),
          modelAnswerMr: (raw.modelAnswerMr ?? '').trim(),
          keyIdeas,
          difficulty,
          isPublished,
        },
      });
    });

    const invalidRows = preview.filter((r) => !r.valid);

    if (dryRun) {
      res.json({
        dryRun: true,
        totalRows: preview.length,
        validCount: preview.length - invalidRows.length,
        errorCount: invalidRows.length,
        rows: preview,
      });
      return;
    }

    if (invalidRows.length > 0) {
      res.status(400).json({
        error: `CSV contains ${invalidRows.length} invalid row(s). Fix them before importing.`,
        rows: preview,
      });
      return;
    }

    const inserted = await repo.createQuestionsBatch(preview.map((r) => r.data));
    res.status(201).json({
      importedCount: inserted.length,
      questions: inserted,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/questions/bulk', async (req, res, next) => {
  try {
    const body = z
      .object({
        ids: z.array(z.string().min(1)).min(1),
        action: z.enum(['publish', 'unpublish', 'delete']),
      })
      .parse(req.body);

    const repo = await getRepository();
    const affected = await repo.bulkQuestions(body.ids, body.action);
    res.json({ affected });
  } catch (err) {
    next(err);
  }
});

router.post('/questions/reorder', async (req, res, next) => {
  try {
    const { ids } = z.object({ ids: z.array(z.string().min(1)).min(1) }).parse(req.body);
    const repo = await getRepository();
    await repo.reorderQuestions(ids);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.get('/questions', async (req, res, next) => {
  try {
    const repo = await getRepository();
    const { page, limit, q } = parsePageLimit(req.query as Record<string, unknown>);
    const chapterId = typeof req.query.chapterId === 'string' && req.query.chapterId ? req.query.chapterId : undefined;
    const diffParam = typeof req.query.difficulty === 'string' && ['EASY', 'MEDIUM', 'HARD'].includes(req.query.difficulty)
      ? (req.query.difficulty as Difficulty)
      : undefined;
    const pubParam =
      req.query.isPublished === 'true' ? true : req.query.isPublished === 'false' ? false : undefined;

    res.json(
      await repo.listQuestionsAdmin({
        page,
        limit,
        q,
        chapterId,
        difficulty: diffParam,
        isPublished: pubParam,
      })
    );
  } catch (err) {
    next(err);
  }
});

router.get('/questions/:id', async (req, res, next) => {
  try {
    const repo = await getRepository();
    const item = await repo.getQuestionById(String(req.params.id));
    if (!item) throw new AppError(404, 'Question not found');
    res.json({ question: item });
  } catch (err) {
    next(err);
  }
});

router.post('/questions', async (req, res, next) => {
  try {
    const body = questionCreateSchema.parse(req.body);
    const repo = await getRepository();
    const created = await repo.createQuestion(body);
    res.status(201).json({ question: created });
  } catch (err) {
    next(err);
  }
});

router.patch('/questions/:id', async (req, res, next) => {
  try {
    const body = questionCreateSchema.partial().parse(req.body);
    const repo = await getRepository();
    const updated = await repo.updateQuestion(String(req.params.id), body);
    if (!updated) throw new AppError(404, 'Question not found');
    res.json({ question: updated });
  } catch (err) {
    next(err);
  }
});

router.delete('/questions/:id', async (req, res, next) => {
  try {
    const repo = await getRepository();
    const deleted = await repo.deleteQuestion(String(req.params.id));
    if (!deleted) throw new AppError(404, 'Question not found');
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// ADMIN AI HELPERS (Translate missing fields & Generate draft questions)
// ============================================================================
router.post('/ai/translate', async (req, res, next) => {
  try {
    const body = z
      .object({
        textEn: z.string().trim().min(1).max(600),
        modelAnswerEn: z.string().trim().min(1).max(800),
        textHi: z.string().optional(),
        textGu: z.string().optional(),
        textMr: z.string().optional(),
        modelAnswerHi: z.string().optional(),
        modelAnswerGu: z.string().optional(),
        modelAnswerMr: z.string().optional(),
      })
      .parse(req.body);

    try {
      const translated = await translateMissingFields({
        textEn: body.textEn,
        modelAnswerEn: body.modelAnswerEn,
        existing: {
          textHi: body.textHi,
          textGu: body.textGu,
          textMr: body.textMr,
          modelAnswerHi: body.modelAnswerHi,
          modelAnswerGu: body.modelAnswerGu,
          modelAnswerMr: body.modelAnswerMr,
        },
      });
      res.json(translated);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI translation failed';
      throw new AppError(502, msg === 'GEMINI_API_KEY_MISSING' ? 'GEMINI_API_KEY is not configured on the server' : 'AI translation failed. Please retry.');
    }
  } catch (err) {
    next(err);
  }
});

router.post('/ai/generate-questions', async (req, res, next) => {
  try {
    const body = z
      .object({
        chapterId: z.string().min(1),
        count: z.number().int().min(1).max(10).default(3),
      })
      .parse(req.body);

    const repo = await getRepository();
    const chapter = await repo.getChapterById(body.chapterId);
    if (!chapter) throw new AppError(404, 'Chapter not found');

    const existing = await repo.listQuestionsAdmin({ page: 1, limit: 200, chapterId: chapter.id });
    try {
      const drafts = await generateQuestionsForChapter({
        standardName: chapter.standardNameEn || 'Class 8',
        subjectName: chapter.subjectNameEn || 'Subject',
        chapterName: chapter.nameEn,
        chapterDescription: chapter.descriptionEn,
        existingTopics: existing.items.map((q) => q.topic),
        count: body.count,
      });
      res.json({ drafts });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI question generation failed';
      throw new AppError(502, msg === 'GEMINI_API_KEY_MISSING' ? 'GEMINI_API_KEY is not configured on the server' : 'AI question generation failed. Please retry.');
    }
  } catch (err) {
    next(err);
  }
});

export default router;
