import crypto from 'node:crypto';
import { getLessonRepository, type CreateCardInput } from '../db/lessonRepository.ts';
import { getRepository } from '../db/repository.ts';
import type { ReadingLevel } from '../types.ts';
import {
  runPassAPlan,
  runPassBWriteCard,
  runPassCGlossary,
  runPassDTranslateCard,
  runPassDTranslateGlossary,
  runQualityCheck,
  type PlannedTopic,
} from './lessonAi.js';

export type LessonJobStatus = 'PENDING' | 'RUNNING' | 'COMPLETED' | 'PARTIAL' | 'FAILED';

export interface LessonJobState {
  jobId: string;
  chapterId: string;
  lessonId: string | null;
  sourceId: string;
  status: LessonJobStatus;
  progress: number;
  currentPass: string;
  passIndex: number;
  totalPasses: number;
  failedCardOrders: number[];
  errors: string[];
  createdAt: string;
  updatedAt: string;
}

const jobs = new Map<string, LessonJobState>();
const MAX_JOBS = 100;

function trimOldJobs() {
  if (jobs.size <= MAX_JOBS) return;
  const oldest = Array.from(jobs.values())
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .slice(0, jobs.size - MAX_JOBS);
  for (const j of oldest) {
    jobs.delete(j.jobId);
  }
}

export function getLessonJob(jobId: string): LessonJobState | null {
  return jobs.get(jobId) ?? null;
}

function updateJob(jobId: string, patch: Partial<LessonJobState>) {
  const cur = jobs.get(jobId);
  if (!cur) return;
  Object.assign(cur, patch, { updatedAt: new Date().toISOString() });
}

function makePlaceholderFailedCard(topic: PlannedTopic, order: number): CreateCardInput {
  return {
    order,
    kind: topic.kind || 'CONCEPT',
    titleEn: topic.title || `Topic ${order}`,
    titleHi: '',
    titleGu: '',
    titleMr: '',
    bodyEn: 'This card could not be generated on the first try. Click "Retry failed cards" or edit manually.',
    bodyHi: '',
    bodyGu: '',
    bodyMr: '',
    simplerEn: '',
    simplerHi: '',
    simplerGu: '',
    simplerMr: '',
    exampleEn: '',
    exampleHi: '',
    exampleGu: '',
    exampleMr: '',
    emoji: '⚠️',
    checkQuestionEn: '',
    checkQuestionHi: '',
    checkQuestionGu: '',
    checkQuestionMr: '',
    checkKeyIdeas: topic.keyIdeas.join(', '),
    checkModelAnswerEn: '',
    checkModelAnswerHi: '',
    checkModelAnswerGu: '',
    checkModelAnswerMr: '',
    sourceExcerpt: topic.sourceExcerpt || '',
    warnings: [
      {
        id: `gen_fail_${order}`,
        type: 'missing_translation',
        message: 'AI generation failed for this card. Click "Retry failed cards" or "Regenerate this card".',
        dismissed: false,
      },
    ],
    generationFailed: true,
  };
}

export function startLessonGenerationJob(params: {
  chapterId: string;
  sourceId: string;
  readingLevel: ReadingLevel;
  adminId: string | null;
}): LessonJobState {
  trimOldJobs();
  const jobId = 'job_' + crypto.randomBytes(10).toString('hex');
  const now = new Date().toISOString();
  const state: LessonJobState = {
    jobId,
    chapterId: params.chapterId,
    lessonId: null,
    sourceId: params.sourceId,
    status: 'PENDING',
    progress: 5,
    currentPass: 'Pass A: Planning micro-topics',
    passIndex: 1,
    totalPasses: 4,
    failedCardOrders: [],
    errors: [],
    createdAt: now,
    updatedAt: now,
  };
  jobs.set(jobId, state);

  // Run asynchronously in background
  void runGenerationPipeline(jobId, params);
  return state;
}

async function runGenerationPipeline(
  jobId: string,
  params: {
    chapterId: string;
    sourceId: string;
    readingLevel: ReadingLevel;
    adminId: string | null;
  }
) {
  try {
    const [coreRepo, lessonRepo] = await Promise.all([getRepository(), getLessonRepository()]);
    const [chapter, source] = await Promise.all([
      coreRepo.getChapterById(params.chapterId),
      lessonRepo.getSourceById(params.sourceId),
    ]);

    if (!chapter || !source) {
      updateJob(jobId, {
        status: 'FAILED',
        errors: ['Chapter or source text not found.'],
      });
      return;
    }

    // Create draft lesson upfront so partial results always persist
    const lesson = await lessonRepo.createLesson({
      chapterId: params.chapterId,
      sourceId: params.sourceId,
      readingLevel: params.readingLevel,
      checkEveryCards: 1,
      createdByAdminId: params.adminId,
      status: 'DRAFT',
    });

    updateJob(jobId, {
      lessonId: lesson.id,
      status: 'RUNNING',
      progress: 12,
      currentPass: 'Pass A: Splitting chapter into simple micro-topics',
      passIndex: 1,
    });

    // PASS A: Plan
    let plannedTopics: PlannedTopic[];
    try {
      plannedTopics = await runPassAPlan({
        rawText: source.rawText,
        readingLevel: params.readingLevel,
        teacherNotes: source.teacherNotes,
        chapterName: chapter.nameEn,
      });
    } catch (err) {
      updateJob(jobId, {
        status: 'FAILED',
        progress: 15,
        errors: [err instanceof Error ? `Pass A failed: ${err.message}` : 'Pass A (Plan) failed. Please retry.'],
      });
      return;
    }

    // PASS B: Write cards one by one so partial drafts survive any mid-run failure
    updateJob(jobId, {
      progress: 25,
      currentPass: `Pass B: Writing ${plannedTopics.length} simple learning cards`,
      passIndex: 2,
    });

    const cards: CreateCardInput[] = [];
    const failedOrders: number[] = [];
    const errors: string[] = [];

    for (let i = 0; i < plannedTopics.length; i++) {
      const topic = plannedTopics[i];
      const order = i + 1;
      try {
        const draft = await runPassBWriteCard({
          topic,
          order,
          totalTopics: plannedTopics.length,
          rawText: source.rawText,
          readingLevel: params.readingLevel,
          teacherNotes: source.teacherNotes,
        });
        cards.push({
          order,
          kind: draft.kind,
          titleEn: draft.titleEn,
          titleHi: '',
          titleGu: '',
          titleMr: '',
          bodyEn: draft.bodyEn,
          bodyHi: '',
          bodyGu: '',
          bodyMr: '',
          simplerEn: draft.simplerEn,
          simplerHi: '',
          simplerGu: '',
          simplerMr: '',
          exampleEn: draft.exampleEn,
          exampleHi: '',
          exampleGu: '',
          exampleMr: '',
          emoji: draft.emoji || '🌱',
          checkQuestionEn: draft.checkQuestionEn,
          checkQuestionHi: '',
          checkQuestionGu: '',
          checkQuestionMr: '',
          checkKeyIdeas: draft.checkKeyIdeas,
          checkModelAnswerEn: draft.checkModelAnswerEn,
          checkModelAnswerHi: '',
          checkModelAnswerGu: '',
          checkModelAnswerMr: '',
          sourceExcerpt: draft.sourceExcerpt,
          warnings: [],
          generationFailed: false,
        });
      } catch (err) {
        failedOrders.push(order);
        errors.push(`Card ${order} write failed: ${err instanceof Error ? err.message : 'AI error'}`);
        cards.push(makePlaceholderFailedCard(topic, order));
      }

      const pct = 25 + Math.round(((i + 1) / plannedTopics.length) * 28);
      updateJob(jobId, {
        progress: pct,
        currentPass: `Pass B: Wrote card ${order} of ${plannedTopics.length}`,
        failedCardOrders: [...failedOrders],
        errors: [...errors],
      });
    }

    // Persist partial draft immediately
    await lessonRepo.replaceCardsAndGlossary(lesson.id, cards, []);

    // PASS C: Glossary
    updateJob(jobId, {
      progress: 58,
      currentPass: 'Pass C: Extracting hard words for glossary',
      passIndex: 3,
    });

    const healthyCards = cards.filter((c) => !c.generationFailed);
    let englishGlossary: Array<{ term: string; meaningEn: string; exampleEn: string }> = [];
    if (healthyCards.length > 0) {
      try {
        englishGlossary = await runPassCGlossary({
          cards: healthyCards,
          rawText: source.rawText,
        });
      } catch (err) {
        errors.push(`Pass C glossary warning: ${err instanceof Error ? err.message : 'Could not extract glossary'}`);
      }
    }

    // PASS D: Translate cards + glossary into Hindi, Gujarati, Marathi
    updateJob(jobId, {
      progress: 65,
      currentPass: 'Pass D: Translating cards into Hindi, Gujarati & Marathi',
      passIndex: 4,
    });

    for (let i = 0; i < cards.length; i++) {
      const card = cards[i];
      if (card.generationFailed) continue;
      try {
        const tr = await runPassDTranslateCard(card, false);
        Object.assign(card, tr);
      } catch (err) {
        if (!failedOrders.includes(card.order)) failedOrders.push(card.order);
        card.generationFailed = true;
        card.warnings = [
          ...card.warnings,
          {
            id: `tr_fail_${card.order}`,
            type: 'missing_translation',
            message: 'Translation failed for this card. Click "Retry failed cards" or "Translate missing fields".',
            dismissed: false,
          },
        ];
        errors.push(`Card ${card.order} translation failed: ${err instanceof Error ? err.message : 'AI error'}`);
      }
      const pct = 65 + Math.round(((i + 1) / Math.max(1, cards.length)) * 20);
      updateJob(jobId, {
        progress: pct,
        currentPass: `Pass D: Translated card ${i + 1} of ${cards.length}`,
        failedCardOrders: [...failedOrders],
        errors: [...errors],
      });
    }

    let translatedGlossary = englishGlossary.map((g) => ({
      ...g,
      meaningHi: '',
      meaningGu: '',
      meaningMr: '',
      exampleHi: '',
      exampleGu: '',
      exampleMr: '',
    }));

    if (englishGlossary.length > 0) {
      try {
        translatedGlossary = await runPassDTranslateGlossary(englishGlossary);
      } catch (err) {
        errors.push(`Glossary translation warning: ${err instanceof Error ? err.message : 'Partial glossary'}`);
      }
    }

    // PASS E: Quality Check (unsupported claims + sentences > 15 words)
    updateJob(jobId, {
      progress: 90,
      currentPass: 'Checking grounding and readability',
      passIndex: 4,
    });

    const warningsByOrder = await runQualityCheck({
      cards: cards.filter((c) => !c.generationFailed),
      rawText: source.rawText,
    });

    for (const card of cards) {
      const qcWarnings = warningsByOrder.get(card.order) ?? [];
      card.warnings = [...card.warnings, ...qcWarnings];
    }

    await lessonRepo.replaceCardsAndGlossary(lesson.id, cards, translatedGlossary);

    updateJob(jobId, {
      status: failedOrders.length > 0 ? 'PARTIAL' : 'COMPLETED',
      progress: 100,
      currentPass: failedOrders.length > 0 ? 'Partial draft ready — retry failed cards' : 'Lesson draft ready for review',
      failedCardOrders: failedOrders,
      errors,
    });
  } catch (err) {
    updateJob(jobId, {
      status: 'FAILED',
      errors: [err instanceof Error ? err.message : 'Unexpected generation error'],
    });
  }
}

export function startRetryFailedCardsJob(lessonId: string): LessonJobState {
  trimOldJobs();
  const jobId = 'job_' + crypto.randomBytes(10).toString('hex');
  const now = new Date().toISOString();
  const state: LessonJobState = {
    jobId,
    chapterId: '',
    lessonId,
    sourceId: '',
    status: 'RUNNING',
    progress: 10,
    currentPass: 'Retrying failed cards...',
    passIndex: 2,
    totalPasses: 4,
    failedCardOrders: [],
    errors: [],
    createdAt: now,
    updatedAt: now,
  };
  jobs.set(jobId, state);

  void (async () => {
    try {
      const lessonRepo = await getLessonRepository();
      const bundle = await lessonRepo.getFullLessonById(lessonId);
      if (!bundle || !bundle.source) {
        updateJob(jobId, { status: 'FAILED', errors: ['Lesson or source text not found.'] });
        return;
      }
      updateJob(jobId, { chapterId: bundle.lesson.chapterId, sourceId: bundle.source.id });
      const failedCards = bundle.cards.filter((c) => c.generationFailed);
      if (failedCards.length === 0) {
        updateJob(jobId, { status: 'COMPLETED', progress: 100, currentPass: 'All cards already ready' });
        return;
      }

      const stillFailed: number[] = [];
      const errors: string[] = [];

      for (let i = 0; i < failedCards.length; i++) {
        const card = failedCards[i];
        try {
          const needsRewrite = card.bodyEn.includes('could not be generated') || !card.simplerEn;
          let updatedFields: Partial<CreateCardInput> = {};
          if (needsRewrite) {
            const draft = await runPassBWriteCard({
              topic: {
                kind: card.kind,
                title: card.titleEn,
                keyIdeas: card.checkKeyIdeas ? card.checkKeyIdeas.split(',').map((s) => s.trim()).filter(Boolean) : [card.titleEn],
                sourceExcerpt: card.sourceExcerpt,
              },
              order: card.order,
              totalTopics: bundle.cards.length,
              rawText: bundle.source.rawText,
              readingLevel: bundle.lesson.readingLevel,
              teacherNotes: bundle.source.teacherNotes,
            });
            const tr = await runPassDTranslateCard(draft, false);
            updatedFields = { ...draft, ...tr, generationFailed: false, warnings: [] };
          } else {
            const tr = await runPassDTranslateCard(card, true);
            updatedFields = { ...tr, generationFailed: false, warnings: card.warnings.filter((w) => w.type !== 'missing_translation') };
          }
          await lessonRepo.updateCard(card.id, updatedFields);
        } catch (err) {
          stillFailed.push(card.order);
          errors.push(`Card ${card.order} retry failed: ${err instanceof Error ? err.message : 'AI error'}`);
        }
        updateJob(jobId, {
          progress: 15 + Math.round(((i + 1) / failedCards.length) * 80),
          currentPass: `Retried ${i + 1} of ${failedCards.length} failed card(s)`,
          failedCardOrders: [...stillFailed],
          errors: [...errors],
        });
      }

      updateJob(jobId, {
        status: stillFailed.length > 0 ? 'PARTIAL' : 'COMPLETED',
        progress: 100,
        currentPass: stillFailed.length > 0 ? 'Some cards still need manual editing' : 'All failed cards recovered',
      });
    } catch (err) {
      updateJob(jobId, {
        status: 'FAILED',
        errors: [err instanceof Error ? err.message : 'Retry failed'],
      });
    }
  })();

  return state;
}
