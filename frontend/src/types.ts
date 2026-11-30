export type LanguageCode = 'hi' | 'gu' | 'mr' | 'en';
export type AdminRole = 'ADMIN' | 'SUPER_ADMIN';
export type Difficulty = 'EASY' | 'MEDIUM' | 'HARD';
export type Verdict = 'correct' | 'partly' | 'wrong' | 'unclear';
export type AvatarKey = 'sprout' | 'rocket' | 'sun' | 'flower' | 'bird' | 'cat';

export interface StandardItem {
  id: string;
  order: number;
  key: string;
  nameEn: string;
  nameHi: string;
  nameGu: string;
  nameMr: string;
  isPublished: boolean;
  createdAt?: string;
  subjectCount?: number;
  chapterCount?: number;
  questionCount?: number;
  studentCount?: number;
}

export interface SubjectItem {
  id: string;
  standardId: string;
  standardNameEn?: string;
  order: number;
  nameEn: string;
  nameHi: string;
  nameGu: string;
  nameMr: string;
  icon: string;
  color: string;
  isPublished: boolean;
  chapterCount?: number;
  questionCount?: number;
  completedChapters?: number;
  progressPercent?: number;
}

export interface ChapterItem {
  id: string;
  subjectId: string;
  subjectNameEn?: string;
  standardId?: string;
  standardNameEn?: string;
  order: number;
  nameEn: string;
  nameHi: string;
  nameGu: string;
  nameMr: string;
  descriptionEn: string | null;
  isPublished: boolean;
  requireLesson?: boolean;
  questionCount?: number;
  bestScore?: number;
  attempts?: number;
  weakCount?: number;
  // Admin chapter list summary
  lessonStatus?: 'NONE' | 'DRAFT' | 'IN_REVIEW' | 'PUBLISHED' | 'ARCHIVED';
  latestLessonId?: string | null;
  publishedLessonId?: string | null;
  // Student chapter card lesson info
  hasLesson?: boolean;
  lessonId?: string | null;
  lessonCardCount?: number;
  lessonCurrentOrder?: number;
  lessonCompleted?: boolean;
  quizLocked?: boolean;
}

export interface QuestionItem {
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
  createdAt?: string;
  updatedAt?: string;
}

export interface QuizQuestion {
  id: string;
  topic: string;
  difficulty: Difficulty;
  textEn: string;
  textHi: string;
  textGu: string;
  textMr: string;
  isWeak: boolean;
}

export interface StudentProfile {
  id: string;
  deviceId: string;
  name: string;
  avatar: AvatarKey;
  standardId: string;
  standard: StandardItem | null;
  language: LanguageCode;
  isGuest: boolean;
  streak: number;
  lastPracticeDate: string | null;
  createdAt: string;
}

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: AdminRole;
  isActive: boolean;
  createdAt: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface MatchedLessonCard {
  cardId: string;
  order: number;
  emoji: string;
  title: string;
  simpler: string;
  example: string;
}

export interface EvaluationResponse {
  verdict: Verdict;
  misconception: string;
  feedback: string;
  hint: string;
  explanation?: string | null;
  matchedLessonCard?: MatchedLessonCard | null;
}

export interface QuizFinishResponse {
  session: {
    id: string;
    chapterId: string;
    score: number;
    total: number;
    parentNote: string;
    finishedAt: string;
  };
  score: number;
  total: number;
  stars: number;
  streak: number;
  parentNote: string;
  weakTopics: Array<{ questionId: string; topic: string }>;
  chapter: ChapterItem | null;
  hasLesson?: boolean;
}

export interface ContinueLearningItem {
  chapterId: string;
  lessonId: string;
  chapterNameEn: string;
  chapterNameHi: string;
  chapterNameGu: string;
  chapterNameMr: string;
  currentCardOrder: number;
  totalCards: number;
  updatedAt: string;
}

export interface ProgressResponse {
  streak: number;
  quizzesCompleted: number;
  lastChapter: ChapterItem | null;
  weakTopics: Array<{
    questionId: string;
    topic: string;
    chapterId: string;
    chapterNameEn: string;
    chapterNameHi: string;
    chapterNameGu: string;
    chapterNameMr: string;
    wrongCount: number;
  }>;
  continueLearning?: ContinueLearningItem | null;
}

export interface AdminDashboardStats {
  totalStudents: number;
  activeThisWeek: number;
  quizzesCompleted: number;
  totalQuestions: number;
  quizzesPerDay: Array<{ date: string; count: number }>;
  hardestQuestions: Array<{
    questionId: string;
    topic: string;
    textEn: string;
    chapterNameEn: string;
    attempts: number;
    correctRate: number;
  }>;
  recentActivity: Array<{
    sessionId: string;
    studentName: string;
    studentAvatar: string;
    chapterNameEn: string;
    score: number;
    total: number;
    finishedAt: string;
  }>;
}

export interface StudentListItem {
  id: string;
  name: string;
  avatar: string;
  standardId: string;
  standardNameEn: string;
  language: LanguageCode;
  streak: number;
  quizzesCompleted: number;
  lastActiveAt: string | null;
  createdAt: string;
}

export interface StudentDetailResponse {
  profile: Omit<StudentProfile, 'standard'> & { standardNameEn: string };
  chapterScores: Array<{
    chapterId: string;
    chapterNameEn: string;
    subjectNameEn: string;
    attempts: number;
    bestScore: number;
    total: number;
    lastAttemptAt: string;
  }>;
  weakTopics: Array<{
    questionId: string;
    topic: string;
    textEn: string;
    chapterNameEn: string;
    wrongCount: number;
  }>;
}

export interface GeneratedDraft {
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

// ============================================================================
// LEARN MODE & ADMIN LESSON STUDIO TYPES
// ============================================================================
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

export interface LearnCard {
  id: string;
  order: number;
  kind: LessonCardKind;
  emoji: string;
  title: string;
  body: string;
  simpler: string;
  example: string;
  checkQuestion: string;
  checkModelAnswer: string;
  titleEn?: string;
  bodyEn?: string;
  simplerEn?: string;
  exampleEn?: string;
}

export interface LearnGlossaryTerm {
  id: string;
  term: string;
  meaning: string;
  example: string;
}

export interface LessonProgressItem {
  id: string;
  profileId: string;
  lessonId: string;
  currentCardOrder: number;
  completedAt: string | null;
  cardsUnderstood: number;
  startedAt: string;
  updatedAt: string;
}

export interface LearnChapterResponse {
  chapter: ChapterItem;
  subject: SubjectItem;
  lesson: {
    id: string;
    version: number;
    readingLevel: ReadingLevel;
    checkEveryCards: number;
    publishedAt: string | null;
  };
  cards: LearnCard[];
  glossary: LearnGlossaryTerm[];
  progress: LessonProgressItem | null;
}

export interface AdminLessonSource {
  id: string;
  chapterId: string;
  title: string;
  rawText: string;
  sourceLanguage: LanguageCode;
  teacherNotes: string | null;
  uploadedByAdminId: string | null;
  createdAt: string;
}

export interface AdminLessonVersion {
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

export interface AdminLessonCard {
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

export interface AdminGlossaryTerm {
  id?: string;
  lessonId?: string;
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

export interface AdminLessonBundle {
  lesson: AdminLessonVersion;
  source: AdminLessonSource | null;
  cards: AdminLessonCard[];
  glossary: AdminGlossaryTerm[];
  chapter?: ChapterItem;
}

export interface LessonJobState {
  jobId: string;
  chapterId: string;
  lessonId: string | null;
  sourceId: string;
  status: 'PENDING' | 'RUNNING' | 'COMPLETED' | 'PARTIAL' | 'FAILED';
  progress: number;
  currentPass: string;
  passIndex: number;
  totalPasses: number;
  failedCardOrders: number[];
  errors: string[];
}

export interface LessonCardAnalytics {
  cardId: string;
  order: number;
  titleEn: string;
  emoji: string;
  viewed: number;
  replayed: number;
  simpler: number;
  example: number;
  wordLookup: number;
  doubts: number;
  checkPassed: number;
  checkFailed: number;
  checkPassRate: number | null;
  confusionScore: number;
  isConfusing: boolean;
}

export interface LessonAnalyticsResult {
  lessonId: string;
  startedCount: number;
  completedCount: number;
  completionRate: number;
  cards: LessonCardAnalytics[];
  recentDoubts: Array<{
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
  }>;
}
