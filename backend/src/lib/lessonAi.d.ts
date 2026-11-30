import type {
  CardWarning,
  Difficulty,
  EvaluationResult,
  LanguageCode,
  LessonCardKind,
  ReadingLevel,
} from '../types.ts';

export interface PlannedTopic {
  kind: LessonCardKind;
  title: string;
  keyIdeas: string[];
  sourceExcerpt: string;
}

export interface EnglishCardDraft {
  kind: LessonCardKind;
  titleEn: string;
  bodyEn: string;
  simplerEn: string;
  exampleEn: string;
  emoji: string;
  checkQuestionEn: string;
  checkKeyIdeas: string;
  checkModelAnswerEn: string;
  sourceExcerpt: string;
}

export interface TranslatedCardFields {
  titleHi: string;
  titleGu: string;
  titleMr: string;
  bodyHi: string;
  bodyGu: string;
  bodyMr: string;
  simplerHi: string;
  simplerGu: string;
  simplerMr: string;
  exampleHi: string;
  exampleGu: string;
  exampleMr: string;
  checkQuestionHi: string;
  checkQuestionGu: string;
  checkQuestionMr: string;
  checkModelAnswerHi: string;
  checkModelAnswerGu: string;
  checkModelAnswerMr: string;
}

export interface EnglishGlossaryDraft {
  term: string;
  meaningEn: string;
  exampleEn: string;
}

export interface TranslatedGlossaryDraft extends EnglishGlossaryDraft {
  meaningHi: string;
  meaningGu: string;
  meaningMr: string;
  exampleHi: string;
  exampleGu: string;
  exampleMr: string;
}

export interface DraftedQuizQuestion {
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
}

export function runPassAPlan(input: {
  rawText: string;
  readingLevel: ReadingLevel;
  teacherNotes?: string | null;
  chapterName: string;
}): Promise<PlannedTopic[]>;

export function runPassBWriteCard(input: {
  topic: PlannedTopic;
  order: number;
  totalTopics: number;
  rawText: string;
  readingLevel: ReadingLevel;
  teacherNotes?: string | null;
  customInstruction?: string | null;
}): Promise<EnglishCardDraft>;

export function runPassCGlossary(input: {
  cards: Array<{ titleEn: string; bodyEn: string; exampleEn: string }>;
  rawText: string;
}): Promise<EnglishGlossaryDraft[]>;

export function runPassDTranslateCard(
  card: Partial<EnglishCardDraft & TranslatedCardFields> & {
    titleEn: string;
    bodyEn: string;
    simplerEn: string;
    exampleEn: string;
    checkQuestionEn: string;
    checkModelAnswerEn: string;
  },
  preserveExisting?: boolean
): Promise<TranslatedCardFields>;

export function runPassDTranslateGlossary(terms: EnglishGlossaryDraft[]): Promise<TranslatedGlossaryDraft[]>;

export function runQualityCheck(input: {
  cards: Array<{ order: number; titleEn: string; bodyEn: string; simplerEn: string }>;
  rawText: string;
}): Promise<Map<number, CardWarning[]>>;

export function simplifySingleCard(
  card: {
    titleEn: string;
    bodyEn: string;
    simplerEn: string;
    exampleEn: string;
    checkQuestionEn: string;
    checkModelAnswerEn: string;
  },
  rawText?: string | null
): Promise<{ bodyEn: string; simplerEn: string; exampleEn: string } & TranslatedCardFields>;

export function autoDraftQuizQuestionsFromLesson(input: {
  chapterName: string;
  cards: Array<{ titleEn: string; bodyEn: string; exampleEn: string }>;
  count?: number;
}): Promise<DraftedQuizQuestion[]>;

export function evaluateLessonCheck(input: {
  questionNative: string;
  questionEn: string;
  modelAnswerEn: string;
  keyIdeas: string;
  transcript: string;
  language: LanguageCode;
  attempt: number;
  confirmed: boolean;
}): Promise<EvaluationResult>;

export function answerLessonDoubt(input: {
  question: string;
  language: LanguageCode;
  cards: Array<{ titleEn: string; bodyEn: string; simplerEn: string; exampleEn: string }>;
  sourceText?: string | null;
  activeCard?: { titleEn: string; bodyEn: string } | null;
}): Promise<{ answer: string; inLesson: boolean }>;
