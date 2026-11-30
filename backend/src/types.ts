export type LanguageCode = 'hi' | 'gu' | 'mr' | 'en';
export type AdminRole = 'ADMIN' | 'SUPER_ADMIN';
export type Difficulty = 'EASY' | 'MEDIUM' | 'HARD';
export type Verdict = 'correct' | 'partly' | 'wrong' | 'unclear';
export type AvatarKey = 'sprout' | 'rocket' | 'sun' | 'flower' | 'bird' | 'cat';

export interface AdminRecord {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  role: AdminRole;
  isActive: boolean;
  createdAt: string;
}

export interface StandardRecord {
  id: string;
  order: number;
  key: string;
  nameEn: string;
  nameHi: string;
  nameGu: string;
  nameMr: string;
  isPublished: boolean;
  createdAt: string;
}

export interface SubjectRecord {
  id: string;
  standardId: string;
  order: number;
  nameEn: string;
  nameHi: string;
  nameGu: string;
  nameMr: string;
  icon: string;
  color: string;
  isPublished: boolean;
}

export interface ChapterRecord {
  id: string;
  subjectId: string;
  order: number;
  nameEn: string;
  nameHi: string;
  nameGu: string;
  nameMr: string;
  descriptionEn: string | null;
  isPublished: boolean;
  requireLesson: boolean;
}

export interface QuestionRecord {
  id: string;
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
  createdAt: string;
  updatedAt: string;
}

export interface ProfileRecord {
  id: string;
  deviceId: string;
  name: string;
  avatar: string;
  standardId: string;
  language: LanguageCode;
  pinHash: string;
  failedAttempts: number;
  lockedUntil: string | null;
  isGuest: boolean;
  streak: number;
  lastPracticeDate: string | null;
  createdAt: string;
}

export interface QuizSessionRecord {
  id: string;
  profileId: string;
  chapterId: string;
  questionIds: string[];
  total: number;
  score: number;
  parentNote: string | null;
  startedAt: string;
  finishedAt: string | null;
}

export interface AnswerRecord {
  id: string;
  sessionId: string;
  questionId: string;
  attempt: number;
  transcript: string;
  verdict: Verdict;
  misconception: string;
  feedback: string;
  hint: string;
  createdAt: string;
}

export interface TopicStatRecord {
  id: string;
  profileId: string;
  questionId: string;
  wrongCount: number;
  weak: boolean;
  updatedAt: string;
}

export interface EvaluationResult {
  verdict: Verdict;
  misconception: string;
  feedback: string;
  hint: string;
}

export type LessonStatus = 'DRAFT' | 'IN_REVIEW' | 'PUBLISHED' | 'ARCHIVED';
export type ReadingLevel = 'VERY_SIMPLE' | 'SIMPLE';
export type LessonCardKind = 'INTRO' | 'CONCEPT' | 'EXAMPLE' | 'SUMMARY';
export type CardEventType =
  | 'VIEWED'
  | 'REPLAYED'
  | 'SIMPLER'
  | 'EXAMPLE'
  | 'WORD_LOOKUP'
  | 'DOUBT'
  | 'CHECK_PASSED'
  | 'CHECK_FAILED';

export interface CardWarning {
  id: string;
  type: 'unsupported_claim' | 'long_sentence' | 'missing_translation';
  message: string;
  dismissed: boolean;
}

export interface LessonSourceRecord {
  id: string;
  chapterId: string;
  title: string;
  rawText: string;
  sourceLanguage: LanguageCode;
  teacherNotes: string | null;
  uploadedByAdminId: string | null;
  createdAt: string;
}

export interface LessonRecord {
  id: string;
  chapterId: string;
  sourceId: string | null;
  version: number;
  status: LessonStatus;
  readingLevel: ReadingLevel;
  checkEveryCards: number;
  readabilityAvgWords: number | null;
  readabilityLongWordPct: number | null;
  createdByAdminId: string | null;
  createdByName?: string | null;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
}

export interface LessonCardRecord {
  id: string;
  lessonId: string;
  order: number;
  kind: LessonCardKind;
  titleEn: string;
  titleHi: string;
  titleGu: string;
  titleMr: string;
  bodyEn: string;
  bodyHi: string;
  bodyGu: string;
  bodyMr: string;
  simplerEn: string;
  simplerHi: string;
  simplerGu: string;
  simplerMr: string;
  exampleEn: string;
  exampleHi: string;
  exampleGu: string;
  exampleMr: string;
  emoji: string;
  checkQuestionEn: string;
  checkQuestionHi: string;
  checkQuestionGu: string;
  checkQuestionMr: string;
  checkKeyIdeas: string;
  checkModelAnswerEn: string;
  checkModelAnswerHi: string;
  checkModelAnswerGu: string;
  checkModelAnswerMr: string;
  sourceExcerpt: string;
  warnings: CardWarning[];
  generationFailed: boolean;
}

export interface GlossaryTermRecord {
  id: string;
  lessonId: string;
  term: string;
  meaningEn: string;
  meaningHi: string;
  meaningGu: string;
  meaningMr: string;
  exampleEn: string;
  exampleHi: string;
  exampleGu: string;
  exampleMr: string;
}

export interface LessonProgressRecord {
  id: string;
  profileId: string;
  lessonId: string;
  currentCardOrder: number;
  completedAt: string | null;
  cardsUnderstood: number;
  startedAt: string;
  updatedAt: string;
}

export interface CardEventRecord {
  id: string;
  profileId: string;
  lessonId: string;
  cardId: string;
  type: CardEventType;
  createdAt: string;
}

export interface DoubtLogRecord {
  id: string;
  profileId: string;
  lessonId: string;
  cardId: string | null;
  question: string;
  answer: string;
  inLesson: boolean;
  createdAt: string;
  studentName?: string;
  cardTitleEn?: string | null;
}
