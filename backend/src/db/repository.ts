import crypto from 'node:crypto';
import { Pool, type PoolClient } from 'pg';
import type {
  AdminRecord,
  AdminRole,
  AnswerRecord,
  ChapterRecord,
  Difficulty,
  LanguageCode,
  ProfileRecord,
  QuestionRecord,
  QuizSessionRecord,
  StandardRecord,
  SubjectRecord,
  TopicStatRecord,
  Verdict,
} from '../types.ts';
import { SEED_CHAPTERS, SEED_QUESTIONS, SEED_STANDARDS, SEED_SUBJECTS } from './seedData.ts';

function cuid(): string {
  return 'c' + crypto.randomBytes(12).toString('hex');
}

function nowIso(): string {
  return new Date().toISOString();
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface StandardWithCounts extends StandardRecord {
  subjectCount: number;
  chapterCount: number;
  questionCount: number;
  studentCount: number;
}

export interface SubjectWithCounts extends SubjectRecord {
  standardNameEn?: string;
  chapterCount: number;
  questionCount: number;
}

export interface ChapterWithCounts extends ChapterRecord {
  subjectNameEn?: string;
  standardId?: string;
  standardNameEn?: string;
  questionCount: number;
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

export interface StudentDetailStats {
  profile: Omit<ProfileRecord, 'pinHash'> & { standardNameEn: string };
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

export interface BoloRepository {
  mode: 'postgres' | 'memory';
  seedDefaults(): Promise<void>;

  // Admins
  countAdmins(): Promise<number>;
  countActiveSuperAdmins(): Promise<number>;
  listAdmins(params: { page: number; limit: number; q?: string }): Promise<PaginatedResult<Omit<AdminRecord, 'passwordHash'>>>;
  getAdminByEmail(email: string): Promise<AdminRecord | null>;
  getAdminById(id: string): Promise<AdminRecord | null>;
  createAdmin(data: { email: string; name: string; passwordHash: string; role: AdminRole }): Promise<AdminRecord>;
  updateAdmin(id: string, patch: Partial<Pick<AdminRecord, 'name' | 'role' | 'isActive' | 'passwordHash'>>): Promise<AdminRecord | null>;

  // Standards
  listPublishedStandards(): Promise<StandardRecord[]>;
  listStandardsAdmin(params: { page: number; limit: number; q?: string }): Promise<PaginatedResult<StandardWithCounts>>;
  getStandardById(id: string): Promise<StandardWithCounts | null>;
  createStandard(data: Omit<StandardRecord, 'id' | 'createdAt'>): Promise<StandardRecord>;
  updateStandard(id: string, patch: Partial<Omit<StandardRecord, 'id' | 'createdAt'>>): Promise<StandardRecord | null>;
  deleteStandard(id: string): Promise<{ deleted: boolean; subjectCount: number; chapterCount: number; questionCount: number }>;
  reorderStandards(orderedIds: string[]): Promise<void>;

  // Subjects
  listPublishedSubjectsForStandard(standardId: string): Promise<SubjectRecord[]>;
  listSubjectsAdmin(params: { page: number; limit: number; q?: string; standardId?: string }): Promise<PaginatedResult<SubjectWithCounts>>;
  getSubjectById(id: string): Promise<SubjectWithCounts | null>;
  createSubject(data: Omit<SubjectRecord, 'id'>): Promise<SubjectRecord>;
  updateSubject(id: string, patch: Partial<Omit<SubjectRecord, 'id'>>): Promise<SubjectRecord | null>;
  deleteSubject(id: string): Promise<{ deleted: boolean; chapterCount: number; questionCount: number }>;
  reorderSubjects(orderedIds: string[]): Promise<void>;

  // Chapters
  listPublishedChaptersForSubject(subjectId: string): Promise<ChapterRecord[]>;
  listChaptersAdmin(params: { page: number; limit: number; q?: string; standardId?: string; subjectId?: string }): Promise<PaginatedResult<ChapterWithCounts>>;
  getChapterById(id: string): Promise<ChapterWithCounts | null>;
  createChapter(data: Omit<ChapterRecord, 'id'>): Promise<ChapterRecord>;
  updateChapter(id: string, patch: Partial<Omit<ChapterRecord, 'id'>>): Promise<ChapterRecord | null>;
  deleteChapter(id: string): Promise<{ deleted: boolean; questionCount: number }>;
  reorderChapters(orderedIds: string[]): Promise<void>;

  // Questions
  listPublishedQuestionsForChapter(chapterId: string): Promise<QuestionRecord[]>;
  listQuestionsAdmin(params: {
    page: number;
    limit: number;
    q?: string;
    chapterId?: string;
    difficulty?: Difficulty;
    isPublished?: boolean;
  }): Promise<PaginatedResult<QuestionRecord>>;
  getQuestionById(id: string): Promise<QuestionRecord | null>;
  createQuestion(data: Omit<QuestionRecord, 'id' | 'createdAt' | 'updatedAt'>): Promise<QuestionRecord>;
  createQuestionsBatch(rows: Array<Omit<QuestionRecord, 'id' | 'createdAt' | 'updatedAt'>>): Promise<QuestionRecord[]>;
  updateQuestion(id: string, patch: Partial<Omit<QuestionRecord, 'id' | 'createdAt' | 'updatedAt'>>): Promise<QuestionRecord | null>;
  deleteQuestion(id: string): Promise<boolean>;
  bulkQuestions(ids: string[], action: 'publish' | 'unpublish' | 'delete'): Promise<number>;
  reorderQuestions(orderedIds: string[]): Promise<void>;

  // Profiles
  listProfilesByDevice(deviceId: string): Promise<ProfileRecord[]>;
  getProfileById(id: string): Promise<ProfileRecord | null>;
  findProfileByNameAndStandard(name: string, standardId: string): Promise<ProfileRecord | null>;
  createProfile(data: {
    deviceId: string;
    name: string;
    avatar: string;
    standardId: string;
    language: LanguageCode;
    pinHash: string;
    isGuest?: boolean;
  }): Promise<ProfileRecord>;
  updateProfile(
    id: string,
    patch: Partial<
      Pick<
        ProfileRecord,
        'name' | 'avatar' | 'standardId' | 'language' | 'pinHash' | 'failedAttempts' | 'lockedUntil' | 'streak' | 'lastPracticeDate'
      >
    >
  ): Promise<ProfileRecord | null>;
  deleteProfile(id: string): Promise<boolean>;
  listStudentsAdmin(params: { page: number; limit: number; q?: string; standardId?: string }): Promise<PaginatedResult<StudentListItem>>;
  getStudentDetailAdmin(id: string): Promise<StudentDetailStats | null>;

  // Sessions, Answers, TopicStats
  createQuizSession(data: { profileId: string; chapterId: string; questionIds: string[]; total: number }): Promise<QuizSessionRecord>;
  getQuizSessionById(id: string): Promise<QuizSessionRecord | null>;
  finishQuizSession(id: string, data: { score: number; parentNote: string; finishedAt: string }): Promise<QuizSessionRecord | null>;
  listSessionsForProfile(profileId: string): Promise<QuizSessionRecord[]>;
  createAnswer(data: Omit<AnswerRecord, 'id' | 'createdAt'>): Promise<AnswerRecord>;
  listAnswersForSession(sessionId: string): Promise<AnswerRecord[]>;
  listTopicStatsForProfile(profileId: string): Promise<TopicStatRecord[]>;
  upsertTopicStat(profileId: string, questionId: string, wrongDelta: number, weak: boolean): Promise<TopicStatRecord>;

  // Dashboard Stats
  getAdminDashboardStats(): Promise<AdminDashboardStats>;
}

function paginate<T>(items: T[], page: number, limit: number): PaginatedResult<T> {
  const safeLimit = Math.max(1, Math.min(100, limit));
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / safeLimit));
  const safePage = Math.max(1, Math.min(page, totalPages));
  const start = (safePage - 1) * safeLimit;
  return {
    items: items.slice(start, start + safeLimit),
    total,
    page: safePage,
    limit: safeLimit,
    totalPages,
  };
}

function last14DaysKeys(): string[] {
  const out: string[] = [];
  const now = new Date();
  for (let i = 13; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86400000);
    // IST date YYYY-MM-DD
    const ist = new Date(d.getTime() + 5.5 * 3600000);
    out.push(ist.toISOString().slice(0, 10));
  }
  return out;
}

function toIstDateString(iso: string): string {
  const d = new Date(iso);
  const ist = new Date(d.getTime() + 5.5 * 3600000);
  return ist.toISOString().slice(0, 10);
}

// ============================================================================
// IN-MEMORY REPOSITORY (Zero-config fallback when DATABASE_URL is not set)
// ============================================================================
class MemoryRepository implements BoloRepository {
  mode = 'memory' as const;
  private admins: AdminRecord[] = [];
  private standards: StandardRecord[] = [];
  private subjects: SubjectRecord[] = [];
  private chapters: ChapterRecord[] = [];
  private questions: QuestionRecord[] = [];
  private profiles: ProfileRecord[] = [];
  private sessions: QuizSessionRecord[] = [];
  private answers: AnswerRecord[] = [];
  private topicStats: TopicStatRecord[] = [];

  async seedDefaults(): Promise<void> {
    if (this.standards.length > 0) return;

    const stdIdByKey = new Map<string, string>();
    for (const s of SEED_STANDARDS) {
      const rec: StandardRecord = {
        id: cuid(),
        ...s,
        createdAt: nowIso(),
      };
      this.standards.push(rec);
      stdIdByKey.set(s.key, rec.id);
    }

    const subjIdByKey = new Map<string, string>();
    for (const sub of SEED_SUBJECTS) {
      const standardId = stdIdByKey.get(sub.standardKey);
      if (!standardId) continue;
      const rec: SubjectRecord = {
        id: cuid(),
        standardId,
        order: sub.order,
        nameEn: sub.nameEn,
        nameHi: sub.nameHi,
        nameGu: sub.nameGu,
        nameMr: sub.nameMr,
        icon: sub.icon,
        color: sub.color,
        isPublished: sub.isPublished,
      };
      this.subjects.push(rec);
      subjIdByKey.set(`${sub.standardKey}:${sub.nameEn}`, rec.id);
    }

    const chapIdByName = new Map<string, string>();
    for (const ch of SEED_CHAPTERS) {
      const subjectId = subjIdByKey.get(`${ch.standardKey}:${ch.subjectNameEn}`);
      if (!subjectId) continue;
      const rec: ChapterRecord = {
        id: cuid(),
        subjectId,
        order: ch.order,
        nameEn: ch.nameEn,
        nameHi: ch.nameHi,
        nameGu: ch.nameGu,
        nameMr: ch.nameMr,
        descriptionEn: ch.descriptionEn,
        isPublished: ch.isPublished,
        requireLesson: false,
      };
      this.chapters.push(rec);
      chapIdByName.set(ch.nameEn, rec.id);
    }

    for (const q of SEED_QUESTIONS) {
      const chapterId = chapIdByName.get(q.chapterNameEn);
      if (!chapterId) continue;
      const now = nowIso();
      this.questions.push({
        id: cuid(),
        chapterId,
        order: q.order,
        topic: q.topic,
        textEn: q.textEn,
        textHi: q.textHi,
        textGu: q.textGu,
        textMr: q.textMr,
        modelAnswerEn: q.modelAnswerEn,
        modelAnswerHi: q.modelAnswerHi,
        modelAnswerGu: q.modelAnswerGu,
        modelAnswerMr: q.modelAnswerMr,
        keyIdeas: q.keyIdeas,
        difficulty: q.difficulty,
        isPublished: q.isPublished,
        createdAt: now,
        updatedAt: now,
      });
    }
  }

  async countAdmins(): Promise<number> {
    return this.admins.length;
  }

  async countActiveSuperAdmins(): Promise<number> {
    return this.admins.filter((a) => a.role === 'SUPER_ADMIN' && a.isActive).length;
  }

  async listAdmins(params: { page: number; limit: number; q?: string }) {
    const query = params.q?.trim().toLowerCase() ?? '';
    const filtered = this.admins
      .filter((a) => !query || a.name.toLowerCase().includes(query) || a.email.toLowerCase().includes(query))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map(({ passwordHash: _pw, ...rest }) => rest);
    return paginate(filtered, params.page, params.limit);
  }

  async getAdminByEmail(email: string) {
    return this.admins.find((a) => a.email.toLowerCase() === email.toLowerCase()) ?? null;
  }

  async getAdminById(id: string) {
    return this.admins.find((a) => a.id === id) ?? null;
  }

  async createAdmin(data: { email: string; name: string; passwordHash: string; role: AdminRole }) {
    const rec: AdminRecord = {
      id: cuid(),
      email: data.email.toLowerCase(),
      name: data.name,
      passwordHash: data.passwordHash,
      role: data.role,
      isActive: true,
      createdAt: nowIso(),
    };
    this.admins.push(rec);
    return rec;
  }

  async updateAdmin(id: string, patch: Partial<Pick<AdminRecord, 'name' | 'role' | 'isActive' | 'passwordHash'>>) {
    const found = this.admins.find((a) => a.id === id);
    if (!found) return null;
    Object.assign(found, patch);
    return found;
  }

  // Standards
  async listPublishedStandards() {
    return this.standards.filter((s) => s.isPublished).sort((a, b) => a.order - b.order);
  }

  private enrichStandard(s: StandardRecord): StandardWithCounts {
    const subIds = new Set(this.subjects.filter((sub) => sub.standardId === s.id).map((sub) => sub.id));
    const chapIds = new Set(this.chapters.filter((ch) => subIds.has(ch.subjectId)).map((ch) => ch.id));
    const questionCount = this.questions.filter((q) => chapIds.has(q.chapterId)).length;
    const studentCount = this.profiles.filter((p) => p.standardId === s.id && !p.isGuest).length;
    return {
      ...s,
      subjectCount: subIds.size,
      chapterCount: chapIds.size,
      questionCount,
      studentCount,
    };
  }

  async listStandardsAdmin(params: { page: number; limit: number; q?: string }) {
    const q = params.q?.trim().toLowerCase() ?? '';
    const filtered = this.standards
      .filter(
        (s) =>
          !q ||
          s.key.toLowerCase().includes(q) ||
          s.nameEn.toLowerCase().includes(q) ||
          s.nameHi.toLowerCase().includes(q) ||
          s.nameGu.toLowerCase().includes(q) ||
          s.nameMr.toLowerCase().includes(q)
      )
      .sort((a, b) => a.order - b.order)
      .map((s) => this.enrichStandard(s));
    return paginate(filtered, params.page, params.limit);
  }

  async getStandardById(id: string) {
    const found = this.standards.find((s) => s.id === id);
    return found ? this.enrichStandard(found) : null;
  }

  async createStandard(data: Omit<StandardRecord, 'id' | 'createdAt'>) {
    const rec: StandardRecord = { id: cuid(), ...data, createdAt: nowIso() };
    this.standards.push(rec);
    return rec;
  }

  async updateStandard(id: string, patch: Partial<Omit<StandardRecord, 'id' | 'createdAt'>>) {
    const found = this.standards.find((s) => s.id === id);
    if (!found) return null;
    Object.assign(found, patch);
    return found;
  }

  async deleteStandard(id: string) {
    const exists = this.standards.some((s) => s.id === id);
    if (!exists) return { deleted: false, subjectCount: 0, chapterCount: 0, questionCount: 0 };
    const subIds = new Set(this.subjects.filter((s) => s.standardId === id).map((s) => s.id));
    const chapIds = new Set(this.chapters.filter((c) => subIds.has(c.subjectId)).map((c) => c.id));
    const qIds = new Set(this.questions.filter((q) => chapIds.has(q.chapterId)).map((q) => q.id));

    this.standards = this.standards.filter((s) => s.id !== id);
    this.subjects = this.subjects.filter((s) => !subIds.has(s.id));
    this.chapters = this.chapters.filter((c) => !chapIds.has(c.id));
    this.questions = this.questions.filter((q) => !qIds.has(q.id));
    this.topicStats = this.topicStats.filter((t) => !qIds.has(t.questionId));
    this.answers = this.answers.filter((a) => !qIds.has(a.questionId));
    this.sessions = this.sessions.filter((s) => !chapIds.has(s.chapterId));
    return { deleted: true, subjectCount: subIds.size, chapterCount: chapIds.size, questionCount: qIds.size };
  }

  async reorderStandards(orderedIds: string[]) {
    orderedIds.forEach((id, idx) => {
      const s = this.standards.find((item) => item.id === id);
      if (s) s.order = idx + 1;
    });
  }

  // Subjects
  async listPublishedSubjectsForStandard(standardId: string) {
    return this.subjects
      .filter((s) => s.standardId === standardId && s.isPublished)
      .sort((a, b) => a.order - b.order);
  }

  private enrichSubject(s: SubjectRecord): SubjectWithCounts {
    const std = this.standards.find((st) => st.id === s.standardId);
    const chapIds = new Set(this.chapters.filter((ch) => ch.subjectId === s.id).map((ch) => ch.id));
    const questionCount = this.questions.filter((q) => chapIds.has(q.chapterId)).length;
    return {
      ...s,
      standardNameEn: std?.nameEn ?? '',
      chapterCount: chapIds.size,
      questionCount,
    };
  }

  async listSubjectsAdmin(params: { page: number; limit: number; q?: string; standardId?: string }) {
    const q = params.q?.trim().toLowerCase() ?? '';
    const filtered = this.subjects
      .filter((s) => (!params.standardId || s.standardId === params.standardId))
      .filter(
        (s) =>
          !q ||
          s.nameEn.toLowerCase().includes(q) ||
          s.nameHi.toLowerCase().includes(q) ||
          s.nameGu.toLowerCase().includes(q) ||
          s.nameMr.toLowerCase().includes(q)
      )
      .sort((a, b) => a.order - b.order)
      .map((s) => this.enrichSubject(s));
    return paginate(filtered, params.page, params.limit);
  }

  async getSubjectById(id: string) {
    const found = this.subjects.find((s) => s.id === id);
    return found ? this.enrichSubject(found) : null;
  }

  async createSubject(data: Omit<SubjectRecord, 'id'>) {
    const rec: SubjectRecord = { id: cuid(), ...data };
    this.subjects.push(rec);
    return rec;
  }

  async updateSubject(id: string, patch: Partial<Omit<SubjectRecord, 'id'>>) {
    const found = this.subjects.find((s) => s.id === id);
    if (!found) return null;
    Object.assign(found, patch);
    return found;
  }

  async deleteSubject(id: string) {
    const exists = this.subjects.some((s) => s.id === id);
    if (!exists) return { deleted: false, chapterCount: 0, questionCount: 0 };
    const chapIds = new Set(this.chapters.filter((c) => c.subjectId === id).map((c) => c.id));
    const qIds = new Set(this.questions.filter((q) => chapIds.has(q.chapterId)).map((q) => q.id));

    this.subjects = this.subjects.filter((s) => s.id !== id);
    this.chapters = this.chapters.filter((c) => !chapIds.has(c.id));
    this.questions = this.questions.filter((q) => !qIds.has(q.id));
    this.topicStats = this.topicStats.filter((t) => !qIds.has(t.questionId));
    this.answers = this.answers.filter((a) => !qIds.has(a.questionId));
    this.sessions = this.sessions.filter((s) => !chapIds.has(s.chapterId));
    return { deleted: true, chapterCount: chapIds.size, questionCount: qIds.size };
  }

  async reorderSubjects(orderedIds: string[]) {
    orderedIds.forEach((id, idx) => {
      const s = this.subjects.find((item) => item.id === id);
      if (s) s.order = idx + 1;
    });
  }

  // Chapters
  async listPublishedChaptersForSubject(subjectId: string) {
    return this.chapters
      .filter((c) => c.subjectId === subjectId && c.isPublished)
      .sort((a, b) => a.order - b.order);
  }

  private enrichChapter(c: ChapterRecord): ChapterWithCounts {
    const sub = this.subjects.find((s) => s.id === c.subjectId);
    const std = sub ? this.standards.find((st) => st.id === sub.standardId) : undefined;
    const questionCount = this.questions.filter((q) => q.chapterId === c.id).length;
    return {
      ...c,
      subjectNameEn: sub?.nameEn ?? '',
      standardId: sub?.standardId ?? '',
      standardNameEn: std?.nameEn ?? '',
      questionCount,
    };
  }

  async listChaptersAdmin(params: { page: number; limit: number; q?: string; standardId?: string; subjectId?: string }) {
    const q = params.q?.trim().toLowerCase() ?? '';
    const subIdsForStd = params.standardId
      ? new Set(this.subjects.filter((s) => s.standardId === params.standardId).map((s) => s.id))
      : null;

    const filtered = this.chapters
      .filter((c) => (!params.subjectId || c.subjectId === params.subjectId))
      .filter((c) => (!subIdsForStd || subIdsForStd.has(c.subjectId)))
      .filter(
        (c) =>
          !q ||
          c.nameEn.toLowerCase().includes(q) ||
          c.nameHi.toLowerCase().includes(q) ||
          c.nameGu.toLowerCase().includes(q) ||
          c.nameMr.toLowerCase().includes(q)
      )
      .sort((a, b) => a.order - b.order)
      .map((c) => this.enrichChapter(c));
    return paginate(filtered, params.page, params.limit);
  }

  async getChapterById(id: string) {
    const found = this.chapters.find((c) => c.id === id);
    return found ? this.enrichChapter(found) : null;
  }

  async createChapter(data: Omit<ChapterRecord, 'id'>) {
    const rec: ChapterRecord = { id: cuid(), ...data, requireLesson: Boolean(data.requireLesson) };
    this.chapters.push(rec);
    return rec;
  }

  async updateChapter(id: string, patch: Partial<Omit<ChapterRecord, 'id'>>) {
    const found = this.chapters.find((c) => c.id === id);
    if (!found) return null;
    Object.assign(found, patch);
    return found;
  }

  async deleteChapter(id: string) {
    const exists = this.chapters.some((c) => c.id === id);
    if (!exists) return { deleted: false, questionCount: 0 };
    const qIds = new Set(this.questions.filter((q) => q.chapterId === id).map((q) => q.id));
    this.chapters = this.chapters.filter((c) => c.id !== id);
    this.questions = this.questions.filter((q) => !qIds.has(q.id));
    this.topicStats = this.topicStats.filter((t) => !qIds.has(t.questionId));
    this.answers = this.answers.filter((a) => !qIds.has(a.questionId));
    this.sessions = this.sessions.filter((s) => s.chapterId !== id);
    return { deleted: true, questionCount: qIds.size };
  }

  async reorderChapters(orderedIds: string[]) {
    orderedIds.forEach((id, idx) => {
      const c = this.chapters.find((item) => item.id === id);
      if (c) c.order = idx + 1;
    });
  }

  // Questions
  async listPublishedQuestionsForChapter(chapterId: string) {
    return this.questions
      .filter((q) => q.chapterId === chapterId && q.isPublished)
      .sort((a, b) => a.order - b.order);
  }

  async listQuestionsAdmin(params: {
    page: number;
    limit: number;
    q?: string;
    chapterId?: string;
    difficulty?: Difficulty;
    isPublished?: boolean;
  }) {
    const query = params.q?.trim().toLowerCase() ?? '';
    const filtered = this.questions
      .filter((item) => (!params.chapterId || item.chapterId === params.chapterId))
      .filter((item) => (!params.difficulty || item.difficulty === params.difficulty))
      .filter((item) => (params.isPublished === undefined || item.isPublished === params.isPublished))
      .filter(
        (item) =>
          !query ||
          item.topic.toLowerCase().includes(query) ||
          item.textEn.toLowerCase().includes(query) ||
          item.textHi.toLowerCase().includes(query) ||
          item.textGu.toLowerCase().includes(query) ||
          item.textMr.toLowerCase().includes(query) ||
          item.keyIdeas.toLowerCase().includes(query)
      )
      .sort((a, b) => a.order - b.order);
    return paginate(filtered, params.page, params.limit);
  }

  async getQuestionById(id: string) {
    return this.questions.find((q) => q.id === id) ?? null;
  }

  async createQuestion(data: Omit<QuestionRecord, 'id' | 'createdAt' | 'updatedAt'>) {
    const now = nowIso();
    const rec: QuestionRecord = { id: cuid(), ...data, createdAt: now, updatedAt: now };
    this.questions.push(rec);
    return rec;
  }

  async createQuestionsBatch(rows: Array<Omit<QuestionRecord, 'id' | 'createdAt' | 'updatedAt'>>) {
    const created: QuestionRecord[] = [];
    for (const r of rows) {
      created.push(await this.createQuestion(r));
    }
    return created;
  }

  async updateQuestion(id: string, patch: Partial<Omit<QuestionRecord, 'id' | 'createdAt' | 'updatedAt'>>) {
    const found = this.questions.find((q) => q.id === id);
    if (!found) return null;
    Object.assign(found, patch, { updatedAt: nowIso() });
    return found;
  }

  async deleteQuestion(id: string) {
    const before = this.questions.length;
    this.questions = this.questions.filter((q) => q.id !== id);
    this.answers = this.answers.filter((a) => a.questionId !== id);
    this.topicStats = this.topicStats.filter((t) => t.questionId !== id);
    return this.questions.length < before;
  }

  async bulkQuestions(ids: string[], action: 'publish' | 'unpublish' | 'delete') {
    const set = new Set(ids);
    if (action === 'delete') {
      const before = this.questions.length;
      this.questions = this.questions.filter((q) => !set.has(q.id));
      this.answers = this.answers.filter((a) => !set.has(a.questionId));
      this.topicStats = this.topicStats.filter((t) => !set.has(t.questionId));
      return before - this.questions.length;
    }
    let count = 0;
    const isPublished = action === 'publish';
    for (const q of this.questions) {
      if (set.has(q.id)) {
        q.isPublished = isPublished;
        q.updatedAt = nowIso();
        count++;
      }
    }
    return count;
  }

  async reorderQuestions(orderedIds: string[]) {
    orderedIds.forEach((id, idx) => {
      const q = this.questions.find((item) => item.id === id);
      if (q) {
        q.order = idx + 1;
        q.updatedAt = nowIso();
      }
    });
  }

  // Profiles
  async listProfilesByDevice(deviceId: string) {
    return this.profiles
      .filter((p) => p.deviceId === deviceId && !p.isGuest)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async getProfileById(id: string) {
    return this.profiles.find((p) => p.id === id) ?? null;
  }

  async findProfileByNameAndStandard(name: string, standardId: string) {
    const norm = name.trim().toLowerCase().replace(/\s+/g, ' ');
    return (
      this.profiles.find(
        (p) => !p.isGuest && p.standardId === standardId && p.name.trim().toLowerCase().replace(/\s+/g, ' ') === norm
      ) ?? null
    );
  }

  async createProfile(data: {
    deviceId: string;
    name: string;
    avatar: string;
    standardId: string;
    language: LanguageCode;
    pinHash: string;
    isGuest?: boolean;
  }) {
    const rec: ProfileRecord = {
      id: cuid(),
      deviceId: data.deviceId,
      name: data.name,
      avatar: data.avatar,
      standardId: data.standardId,
      language: data.language,
      pinHash: data.pinHash,
      failedAttempts: 0,
      lockedUntil: null,
      isGuest: Boolean(data.isGuest),
      streak: 0,
      lastPracticeDate: null,
      createdAt: nowIso(),
    };
    this.profiles.push(rec);
    return rec;
  }

  async updateProfile(id: string, patch: Partial<ProfileRecord>) {
    const found = this.profiles.find((p) => p.id === id);
    if (!found) return null;
    Object.assign(found, patch);
    return found;
  }

  async deleteProfile(id: string) {
    const before = this.profiles.length;
    this.profiles = this.profiles.filter((p) => p.id !== id);
    const sIds = new Set(this.sessions.filter((s) => s.profileId === id).map((s) => s.id));
    this.sessions = this.sessions.filter((s) => s.profileId !== id);
    this.answers = this.answers.filter((a) => !sIds.has(a.sessionId));
    this.topicStats = this.topicStats.filter((t) => t.profileId !== id);
    return this.profiles.length < before;
  }

  async listStudentsAdmin(params: { page: number; limit: number; q?: string; standardId?: string }) {
    const query = params.q?.trim().toLowerCase() ?? '';
    const list: StudentListItem[] = this.profiles
      .filter((p) => !p.isGuest)
      .filter((p) => (!params.standardId || p.standardId === params.standardId))
      .filter((p) => !query || p.name.toLowerCase().includes(query))
      .map((p) => {
        const std = this.standards.find((s) => s.id === p.standardId);
        const completed = this.sessions.filter((s) => s.profileId === p.id && s.finishedAt);
        const lastActive = completed
          .map((s) => s.finishedAt!)
          .sort()
          .pop() ?? p.createdAt;
        return {
          id: p.id,
          name: p.name,
          avatar: p.avatar,
          standardId: p.standardId,
          standardNameEn: std?.nameEn ?? '',
          language: p.language,
          streak: p.streak,
          quizzesCompleted: completed.length,
          lastActiveAt: lastActive,
          createdAt: p.createdAt,
        };
      })
      .sort((a, b) => (b.lastActiveAt ?? '').localeCompare(a.lastActiveAt ?? ''));
    return paginate(list, params.page, params.limit);
  }

  async getStudentDetailAdmin(id: string): Promise<StudentDetailStats | null> {
    const profile = this.profiles.find((p) => p.id === id);
    if (!profile) return null;
    const std = this.standards.find((s) => s.id === profile.standardId);
    const { pinHash: _pin, ...safeProfile } = profile;

    const completed = this.sessions.filter((s) => s.profileId === id && s.finishedAt);
    const byChapter = new Map<string, { attempts: number; bestScore: number; total: number; lastAttemptAt: string }>();
    for (const s of completed) {
      const existing = byChapter.get(s.chapterId);
      if (!existing) {
        byChapter.set(s.chapterId, {
          attempts: 1,
          bestScore: s.score,
          total: s.total,
          lastAttemptAt: s.finishedAt!,
        });
      } else {
        existing.attempts++;
        existing.bestScore = Math.max(existing.bestScore, s.score);
        if (s.finishedAt! > existing.lastAttemptAt) existing.lastAttemptAt = s.finishedAt!;
      }
    }

    const chapterScores = Array.from(byChapter.entries()).map(([chapterId, stat]) => {
      const ch = this.chapters.find((c) => c.id === chapterId);
      const sub = ch ? this.subjects.find((s) => s.id === ch.subjectId) : undefined;
      return {
        chapterId,
        chapterNameEn: ch?.nameEn ?? 'Chapter',
        subjectNameEn: sub?.nameEn ?? 'Subject',
        ...stat,
      };
    });

    const weakTopics = this.topicStats
      .filter((t) => t.profileId === id && t.weak)
      .map((t) => {
        const q = this.questions.find((item) => item.id === t.questionId);
        const ch = q ? this.chapters.find((c) => c.id === q.chapterId) : undefined;
        return {
          questionId: t.questionId,
          topic: q?.topic ?? 'Topic',
          textEn: q?.textEn ?? '',
          chapterNameEn: ch?.nameEn ?? '',
          wrongCount: t.wrongCount,
        };
      });

    return {
      profile: { ...safeProfile, standardNameEn: std?.nameEn ?? '' },
      chapterScores,
      weakTopics,
    };
  }

  // Sessions & Answers
  async createQuizSession(data: { profileId: string; chapterId: string; questionIds: string[]; total: number }) {
    const rec: QuizSessionRecord = {
      id: cuid(),
      profileId: data.profileId,
      chapterId: data.chapterId,
      questionIds: data.questionIds,
      total: data.total,
      score: 0,
      parentNote: null,
      startedAt: nowIso(),
      finishedAt: null,
    };
    this.sessions.push(rec);
    return rec;
  }

  async getQuizSessionById(id: string) {
    return this.sessions.find((s) => s.id === id) ?? null;
  }

  async finishQuizSession(id: string, data: { score: number; parentNote: string; finishedAt: string }) {
    const found = this.sessions.find((s) => s.id === id);
    if (!found) return null;
    found.score = data.score;
    found.parentNote = data.parentNote;
    found.finishedAt = data.finishedAt;
    return found;
  }

  async listSessionsForProfile(profileId: string) {
    return this.sessions
      .filter((s) => s.profileId === profileId)
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  }

  async createAnswer(data: Omit<AnswerRecord, 'id' | 'createdAt'>) {
    const rec: AnswerRecord = { id: cuid(), ...data, createdAt: nowIso() };
    this.answers.push(rec);
    return rec;
  }

  async listAnswersForSession(sessionId: string) {
    return this.answers
      .filter((a) => a.sessionId === sessionId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async listTopicStatsForProfile(profileId: string) {
    return this.topicStats.filter((t) => t.profileId === profileId);
  }

  async upsertTopicStat(profileId: string, questionId: string, wrongDelta: number, weak: boolean) {
    const found = this.topicStats.find((t) => t.profileId === profileId && t.questionId === questionId);
    if (found) {
      found.wrongCount = Math.max(0, found.wrongCount + wrongDelta);
      found.weak = weak;
      found.updatedAt = nowIso();
      return found;
    }
    const rec: TopicStatRecord = {
      id: cuid(),
      profileId,
      questionId,
      wrongCount: Math.max(0, wrongDelta),
      weak,
      updatedAt: nowIso(),
    };
    this.topicStats.push(rec);
    return rec;
  }

  async getAdminDashboardStats(): Promise<AdminDashboardStats> {
    const nonGuests = this.profiles.filter((p) => !p.isGuest);
    const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString();
    const completed = this.sessions.filter((s) => Boolean(s.finishedAt));

    const activeIds = new Set(
      completed.filter((s) => (s.finishedAt ?? '') >= weekAgo).map((s) => s.profileId)
    );

    const dayCounts = new Map<string, number>();
    for (const day of last14DaysKeys()) dayCounts.set(day, 0);
    for (const s of completed) {
      const key = toIstDateString(s.finishedAt!);
      if (dayCounts.has(key)) dayCounts.set(key, (dayCounts.get(key) ?? 0) + 1);
    }

    // Hardest questions by correct rate
    const byQuestion = new Map<string, { attempts: number; correct: number }>();
    for (const a of this.answers) {
      const entry = byQuestion.get(a.questionId) ?? { attempts: 0, correct: 0 };
      entry.attempts++;
      if (a.verdict === 'correct') entry.correct++;
      byQuestion.set(a.questionId, entry);
    }

    const hardestQuestions = Array.from(byQuestion.entries())
      .map(([questionId, stat]) => {
        const q = this.questions.find((item) => item.id === questionId);
        const ch = q ? this.chapters.find((c) => c.id === q.chapterId) : undefined;
        return {
          questionId,
          topic: q?.topic ?? 'Unknown',
          textEn: q?.textEn ?? '',
          chapterNameEn: ch?.nameEn ?? '',
          attempts: stat.attempts,
          correctRate: stat.attempts > 0 ? Math.round((stat.correct / stat.attempts) * 100) : 0,
        };
      })
      .sort((a, b) => a.correctRate - b.correctRate || b.attempts - a.attempts)
      .slice(0, 6);

    const recentActivity = completed
      .slice()
      .sort((a, b) => (b.finishedAt ?? '').localeCompare(a.finishedAt ?? ''))
      .slice(0, 8)
      .map((s) => {
        const p = this.profiles.find((item) => item.id === s.profileId);
        const ch = this.chapters.find((c) => c.id === s.chapterId);
        return {
          sessionId: s.id,
          studentName: p?.name ?? 'Guest',
          studentAvatar: p?.avatar ?? 'sprout',
          chapterNameEn: ch?.nameEn ?? 'Chapter',
          score: s.score,
          total: s.total,
          finishedAt: s.finishedAt!,
        };
      });

    return {
      totalStudents: nonGuests.length,
      activeThisWeek: activeIds.size,
      quizzesCompleted: completed.length,
      totalQuestions: this.questions.length,
      quizzesPerDay: Array.from(dayCounts.entries()).map(([date, count]) => ({ date, count })),
      hardestQuestions,
      recentActivity,
    };
  }
}

// ============================================================================
// NEON POSTGRESQL REPOSITORY (Matches Prisma schema tables 1:1 + SQL txns)
// ============================================================================
class PgRepository implements BoloRepository {
  mode = 'postgres' as const;
  private pool: Pool;

  constructor(connectionString: string) {
    this.pool = new Pool({
      connectionString,
      ssl: connectionString.includes('localhost') ? undefined : { rejectUnauthorized: false },
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 8000,
    });
  }

  async ensureTables(): Promise<void> {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS "Admin" (
        "id" TEXT PRIMARY KEY,
        "email" TEXT NOT NULL UNIQUE,
        "name" TEXT NOT NULL,
        "passwordHash" TEXT NOT NULL,
        "role" TEXT NOT NULL DEFAULT 'ADMIN',
        "isActive" BOOLEAN NOT NULL DEFAULT true,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS "Standard" (
        "id" TEXT PRIMARY KEY,
        "order" INTEGER NOT NULL DEFAULT 0,
        "key" TEXT NOT NULL UNIQUE,
        "nameEn" TEXT NOT NULL,
        "nameHi" TEXT NOT NULL,
        "nameGu" TEXT NOT NULL,
        "nameMr" TEXT NOT NULL,
        "isPublished" BOOLEAN NOT NULL DEFAULT true,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS "Subject" (
        "id" TEXT PRIMARY KEY,
        "standardId" TEXT NOT NULL REFERENCES "Standard"("id") ON DELETE CASCADE,
        "order" INTEGER NOT NULL DEFAULT 0,
        "nameEn" TEXT NOT NULL,
        "nameHi" TEXT NOT NULL,
        "nameGu" TEXT NOT NULL,
        "nameMr" TEXT NOT NULL,
        "icon" TEXT NOT NULL DEFAULT 'BookOpen',
        "color" TEXT NOT NULL DEFAULT 'blue',
        "isPublished" BOOLEAN NOT NULL DEFAULT true
      );
      CREATE TABLE IF NOT EXISTS "Chapter" (
        "id" TEXT PRIMARY KEY,
        "subjectId" TEXT NOT NULL REFERENCES "Subject"("id") ON DELETE CASCADE,
        "order" INTEGER NOT NULL DEFAULT 0,
        "nameEn" TEXT NOT NULL,
        "nameHi" TEXT NOT NULL,
        "nameGu" TEXT NOT NULL,
        "nameMr" TEXT NOT NULL,
        "descriptionEn" TEXT,
        "isPublished" BOOLEAN NOT NULL DEFAULT true,
        "requireLesson" BOOLEAN NOT NULL DEFAULT false
      );
      ALTER TABLE "Chapter" ADD COLUMN IF NOT EXISTS "requireLesson" BOOLEAN NOT NULL DEFAULT false;
      CREATE TABLE IF NOT EXISTS "Question" (
        "id" TEXT PRIMARY KEY,
        "chapterId" TEXT NOT NULL REFERENCES "Chapter"("id") ON DELETE CASCADE,
        "order" INTEGER NOT NULL DEFAULT 0,
        "topic" TEXT NOT NULL,
        "textEn" TEXT NOT NULL,
        "textHi" TEXT NOT NULL,
        "textGu" TEXT NOT NULL,
        "textMr" TEXT NOT NULL,
        "modelAnswerEn" TEXT NOT NULL,
        "modelAnswerHi" TEXT NOT NULL,
        "modelAnswerGu" TEXT NOT NULL,
        "modelAnswerMr" TEXT NOT NULL,
        "keyIdeas" TEXT NOT NULL,
        "difficulty" TEXT NOT NULL DEFAULT 'EASY',
        "isPublished" BOOLEAN NOT NULL DEFAULT true,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS "Profile" (
        "id" TEXT PRIMARY KEY,
        "deviceId" TEXT NOT NULL,
        "name" TEXT NOT NULL,
        "avatar" TEXT NOT NULL DEFAULT 'sprout',
        "standardId" TEXT NOT NULL REFERENCES "Standard"("id"),
        "language" TEXT NOT NULL DEFAULT 'hi',
        "pinHash" TEXT NOT NULL,
        "failedAttempts" INTEGER NOT NULL DEFAULT 0,
        "lockedUntil" TIMESTAMPTZ,
        "isGuest" BOOLEAN NOT NULL DEFAULT false,
        "streak" INTEGER NOT NULL DEFAULT 0,
        "lastPracticeDate" TEXT,
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS "QuizSession" (
        "id" TEXT PRIMARY KEY,
        "profileId" TEXT NOT NULL REFERENCES "Profile"("id") ON DELETE CASCADE,
        "chapterId" TEXT NOT NULL REFERENCES "Chapter"("id") ON DELETE CASCADE,
        "questionIds" TEXT[] NOT NULL,
        "total" INTEGER NOT NULL,
        "score" INTEGER NOT NULL DEFAULT 0,
        "parentNote" TEXT,
        "startedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        "finishedAt" TIMESTAMPTZ
      );
      CREATE TABLE IF NOT EXISTS "Answer" (
        "id" TEXT PRIMARY KEY,
        "sessionId" TEXT NOT NULL REFERENCES "QuizSession"("id") ON DELETE CASCADE,
        "questionId" TEXT NOT NULL REFERENCES "Question"("id") ON DELETE CASCADE,
        "attempt" INTEGER NOT NULL,
        "transcript" TEXT NOT NULL,
        "verdict" TEXT NOT NULL,
        "misconception" TEXT NOT NULL DEFAULT '',
        "feedback" TEXT NOT NULL DEFAULT '',
        "hint" TEXT NOT NULL DEFAULT '',
        "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS "TopicStat" (
        "id" TEXT PRIMARY KEY,
        "profileId" TEXT NOT NULL REFERENCES "Profile"("id") ON DELETE CASCADE,
        "questionId" TEXT NOT NULL REFERENCES "Question"("id") ON DELETE CASCADE,
        "wrongCount" INTEGER NOT NULL DEFAULT 0,
        "weak" BOOLEAN NOT NULL DEFAULT false,
        "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE ("profileId", "questionId")
      );
    `);
  }

  private async withTx<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async seedDefaults(): Promise<void> {
    await this.ensureTables();
    const { rows } = await this.pool.query('SELECT COUNT(*)::int AS cnt FROM "Standard"');
    if (rows[0].cnt > 0) return;

    await this.withTx(async (client) => {
      const stdIdByKey = new Map<string, string>();
      for (const s of SEED_STANDARDS) {
        const id = cuid();
        await client.query(
          `INSERT INTO "Standard" ("id","order","key","nameEn","nameHi","nameGu","nameMr","isPublished")
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
          [id, s.order, s.key, s.nameEn, s.nameHi, s.nameGu, s.nameMr, s.isPublished]
        );
        stdIdByKey.set(s.key, id);
      }

      const subjIdByKey = new Map<string, string>();
      for (const sub of SEED_SUBJECTS) {
        const stdId = stdIdByKey.get(sub.standardKey);
        if (!stdId) continue;
        const id = cuid();
        await client.query(
          `INSERT INTO "Subject" ("id","standardId","order","nameEn","nameHi","nameGu","nameMr","icon","color","isPublished")
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
          [id, stdId, sub.order, sub.nameEn, sub.nameHi, sub.nameGu, sub.nameMr, sub.icon, sub.color, sub.isPublished]
        );
        subjIdByKey.set(`${sub.standardKey}:${sub.nameEn}`, id);
      }

      const chapIdByName = new Map<string, string>();
      for (const ch of SEED_CHAPTERS) {
        const subId = subjIdByKey.get(`${ch.standardKey}:${ch.subjectNameEn}`);
        if (!subId) continue;
        const id = cuid();
        await client.query(
          `INSERT INTO "Chapter" ("id","subjectId","order","nameEn","nameHi","nameGu","nameMr","descriptionEn","isPublished")
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [id, subId, ch.order, ch.nameEn, ch.nameHi, ch.nameGu, ch.nameMr, ch.descriptionEn, ch.isPublished]
        );
        chapIdByName.set(ch.nameEn, id);
      }

      for (const q of SEED_QUESTIONS) {
        const chapId = chapIdByName.get(q.chapterNameEn);
        if (!chapId) continue;
        await client.query(
          `INSERT INTO "Question" ("id","chapterId","order","topic","textEn","textHi","textGu","textMr","modelAnswerEn","modelAnswerHi","modelAnswerGu","modelAnswerMr","keyIdeas","difficulty","isPublished")
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
          [
            cuid(),
            chapId,
            q.order,
            q.topic,
            q.textEn,
            q.textHi,
            q.textGu,
            q.textMr,
            q.modelAnswerEn,
            q.modelAnswerHi,
            q.modelAnswerGu,
            q.modelAnswerMr,
            q.keyIdeas,
            q.difficulty,
            q.isPublished,
          ]
        );
      }
    });
  }

  private mapIso(val: unknown): string {
    if (!val) return nowIso();
    return val instanceof Date ? val.toISOString() : String(val);
  }

  private mapNullableIso(val: unknown): string | null {
    if (!val) return null;
    return val instanceof Date ? val.toISOString() : String(val);
  }

  // Admins
  async countAdmins() {
    const { rows } = await this.pool.query('SELECT COUNT(*)::int AS cnt FROM "Admin"');
    return rows[0].cnt;
  }

  async countActiveSuperAdmins() {
    const { rows } = await this.pool.query(
      `SELECT COUNT(*)::int AS cnt FROM "Admin" WHERE "role" = 'SUPER_ADMIN' AND "isActive" = true`
    );
    return rows[0].cnt;
  }

  async listAdmins(params: { page: number; limit: number; q?: string }) {
    const q = params.q?.trim() ? `%${params.q.trim()}%` : null;
    const { rows } = await this.pool.query(
      `SELECT "id","email","name","role","isActive","createdAt" FROM "Admin"
       WHERE ($1::text IS NULL OR "name" ILIKE $1 OR "email" ILIKE $1)
       ORDER BY "createdAt" ASC`,
      [q]
    );
    const items = rows.map((r) => ({
      id: r.id,
      email: r.email,
      name: r.name,
      role: r.role as AdminRole,
      isActive: Boolean(r.isActive),
      createdAt: this.mapIso(r.createdAt),
    }));
    return paginate(items, params.page, params.limit);
  }

  async getAdminByEmail(email: string) {
    const { rows } = await this.pool.query(`SELECT * FROM "Admin" WHERE LOWER("email") = LOWER($1) LIMIT 1`, [email]);
    if (!rows[0]) return null;
    const r = rows[0];
    return { ...r, role: r.role as AdminRole, createdAt: this.mapIso(r.createdAt) };
  }

  async getAdminById(id: string) {
    const { rows } = await this.pool.query(`SELECT * FROM "Admin" WHERE "id" = $1 LIMIT 1`, [id]);
    if (!rows[0]) return null;
    const r = rows[0];
    return { ...r, role: r.role as AdminRole, createdAt: this.mapIso(r.createdAt) };
  }

  async createAdmin(data: { email: string; name: string; passwordHash: string; role: AdminRole }) {
    const id = cuid();
    const { rows } = await this.pool.query(
      `INSERT INTO "Admin" ("id","email","name","passwordHash","role","isActive")
       VALUES ($1,$2,$3,$4,$5,true) RETURNING *`,
      [id, data.email.toLowerCase(), data.name, data.passwordHash, data.role]
    );
    const r = rows[0];
    return { ...r, role: r.role as AdminRole, createdAt: this.mapIso(r.createdAt) };
  }

  async updateAdmin(id: string, patch: Partial<Pick<AdminRecord, 'name' | 'role' | 'isActive' | 'passwordHash'>>) {
    const current = await this.getAdminById(id);
    if (!current) return null;
    const { rows } = await this.pool.query(
      `UPDATE "Admin" SET "name"=$2, "role"=$3, "isActive"=$4, "passwordHash"=$5 WHERE "id"=$1 RETURNING *`,
      [
        id,
        patch.name ?? current.name,
        patch.role ?? current.role,
        patch.isActive ?? current.isActive,
        patch.passwordHash ?? current.passwordHash,
      ]
    );
    const r = rows[0];
    return { ...r, role: r.role as AdminRole, createdAt: this.mapIso(r.createdAt) };
  }

  // Standards
  async listPublishedStandards() {
    const { rows } = await this.pool.query(
      `SELECT * FROM "Standard" WHERE "isPublished" = true ORDER BY "order" ASC, "createdAt" ASC`
    );
    return rows.map((r) => ({ ...r, createdAt: this.mapIso(r.createdAt) }));
  }

  async listStandardsAdmin(params: { page: number; limit: number; q?: string }) {
    const q = params.q?.trim() ? `%${params.q.trim()}%` : null;
    const { rows } = await this.pool.query(
      `SELECT st.*,
        (SELECT COUNT(*)::int FROM "Subject" s WHERE s."standardId" = st."id") AS "subjectCount",
        (SELECT COUNT(*)::int FROM "Chapter" c JOIN "Subject" s ON s."id" = c."subjectId" WHERE s."standardId" = st."id") AS "chapterCount",
        (SELECT COUNT(*)::int FROM "Question" qn JOIN "Chapter" c ON c."id" = qn."chapterId" JOIN "Subject" s ON s."id" = c."subjectId" WHERE s."standardId" = st."id") AS "questionCount",
        (SELECT COUNT(*)::int FROM "Profile" p WHERE p."standardId" = st."id" AND p."isGuest" = false) AS "studentCount"
       FROM "Standard" st
       WHERE ($1::text IS NULL OR st."key" ILIKE $1 OR st."nameEn" ILIKE $1 OR st."nameHi" ILIKE $1 OR st."nameGu" ILIKE $1 OR st."nameMr" ILIKE $1)
       ORDER BY st."order" ASC, st."createdAt" ASC`,
      [q]
    );
    return paginate(
      rows.map((r) => ({ ...r, createdAt: this.mapIso(r.createdAt) })),
      params.page,
      params.limit
    );
  }

  async getStandardById(id: string) {
    const { rows } = await this.pool.query(
      `SELECT st.*,
        (SELECT COUNT(*)::int FROM "Subject" s WHERE s."standardId" = st."id") AS "subjectCount",
        (SELECT COUNT(*)::int FROM "Chapter" c JOIN "Subject" s ON s."id" = c."subjectId" WHERE s."standardId" = st."id") AS "chapterCount",
        (SELECT COUNT(*)::int FROM "Question" qn JOIN "Chapter" c ON c."id" = qn."chapterId" JOIN "Subject" s ON s."id" = c."subjectId" WHERE s."standardId" = st."id") AS "questionCount",
        (SELECT COUNT(*)::int FROM "Profile" p WHERE p."standardId" = st."id" AND p."isGuest" = false) AS "studentCount"
       FROM "Standard" st WHERE st."id" = $1`,
      [id]
    );
    if (!rows[0]) return null;
    return { ...rows[0], createdAt: this.mapIso(rows[0].createdAt) };
  }

  async createStandard(data: Omit<StandardRecord, 'id' | 'createdAt'>) {
    const id = cuid();
    const { rows } = await this.pool.query(
      `INSERT INTO "Standard" ("id","order","key","nameEn","nameHi","nameGu","nameMr","isPublished")
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [id, data.order, data.key, data.nameEn, data.nameHi, data.nameGu, data.nameMr, data.isPublished]
    );
    return { ...rows[0], createdAt: this.mapIso(rows[0].createdAt) };
  }

  async updateStandard(id: string, patch: Partial<Omit<StandardRecord, 'id' | 'createdAt'>>) {
    const cur = await this.getStandardById(id);
    if (!cur) return null;
    const { rows } = await this.pool.query(
      `UPDATE "Standard" SET "order"=$2,"key"=$3,"nameEn"=$4,"nameHi"=$5,"nameGu"=$6,"nameMr"=$7,"isPublished"=$8
       WHERE "id"=$1 RETURNING *`,
      [
        id,
        patch.order ?? cur.order,
        patch.key ?? cur.key,
        patch.nameEn ?? cur.nameEn,
        patch.nameHi ?? cur.nameHi,
        patch.nameGu ?? cur.nameGu,
        patch.nameMr ?? cur.nameMr,
        patch.isPublished ?? cur.isPublished,
      ]
    );
    return { ...rows[0], createdAt: this.mapIso(rows[0].createdAt) };
  }

  async deleteStandard(id: string) {
    const info = await this.getStandardById(id);
    if (!info) return { deleted: false, subjectCount: 0, chapterCount: 0, questionCount: 0 };
    await this.pool.query(`DELETE FROM "Standard" WHERE "id" = $1`, [id]);
    return {
      deleted: true,
      subjectCount: info.subjectCount,
      chapterCount: info.chapterCount,
      questionCount: info.questionCount,
    };
  }

  async reorderStandards(orderedIds: string[]) {
    await this.withTx(async (client) => {
      for (let i = 0; i < orderedIds.length; i++) {
        await client.query(`UPDATE "Standard" SET "order" = $2 WHERE "id" = $1`, [orderedIds[i], i + 1]);
      }
    });
  }

  // Subjects
  async listPublishedSubjectsForStandard(standardId: string) {
    const { rows } = await this.pool.query(
      `SELECT * FROM "Subject" WHERE "standardId" = $1 AND "isPublished" = true ORDER BY "order" ASC`,
      [standardId]
    );
    return rows;
  }

  async listSubjectsAdmin(params: { page: number; limit: number; q?: string; standardId?: string }) {
    const q = params.q?.trim() ? `%${params.q.trim()}%` : null;
    const { rows } = await this.pool.query(
      `SELECT s.*, st."nameEn" AS "standardNameEn",
        (SELECT COUNT(*)::int FROM "Chapter" c WHERE c."subjectId" = s."id") AS "chapterCount",
        (SELECT COUNT(*)::int FROM "Question" qn JOIN "Chapter" c ON c."id" = qn."chapterId" WHERE c."subjectId" = s."id") AS "questionCount"
       FROM "Subject" s
       JOIN "Standard" st ON st."id" = s."standardId"
       WHERE ($1::text IS NULL OR s."standardId" = $1)
         AND ($2::text IS NULL OR s."nameEn" ILIKE $2 OR s."nameHi" ILIKE $2 OR s."nameGu" ILIKE $2 OR s."nameMr" ILIKE $2)
       ORDER BY s."order" ASC`,
      [params.standardId ?? null, q]
    );
    return paginate(rows, params.page, params.limit);
  }

  async getSubjectById(id: string) {
    const { rows } = await this.pool.query(
      `SELECT s.*, st."nameEn" AS "standardNameEn",
        (SELECT COUNT(*)::int FROM "Chapter" c WHERE c."subjectId" = s."id") AS "chapterCount",
        (SELECT COUNT(*)::int FROM "Question" qn JOIN "Chapter" c ON c."id" = qn."chapterId" WHERE c."subjectId" = s."id") AS "questionCount"
       FROM "Subject" s JOIN "Standard" st ON st."id" = s."standardId" WHERE s."id" = $1`,
      [id]
    );
    return rows[0] ?? null;
  }

  async createSubject(data: Omit<SubjectRecord, 'id'>) {
    const id = cuid();
    const { rows } = await this.pool.query(
      `INSERT INTO "Subject" ("id","standardId","order","nameEn","nameHi","nameGu","nameMr","icon","color","isPublished")
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [id, data.standardId, data.order, data.nameEn, data.nameHi, data.nameGu, data.nameMr, data.icon, data.color, data.isPublished]
    );
    return rows[0];
  }

  async updateSubject(id: string, patch: Partial<Omit<SubjectRecord, 'id'>>) {
    const cur = await this.getSubjectById(id);
    if (!cur) return null;
    const { rows } = await this.pool.query(
      `UPDATE "Subject" SET "standardId"=$2,"order"=$3,"nameEn"=$4,"nameHi"=$5,"nameGu"=$6,"nameMr"=$7,"icon"=$8,"color"=$9,"isPublished"=$10
       WHERE "id"=$1 RETURNING *`,
      [
        id,
        patch.standardId ?? cur.standardId,
        patch.order ?? cur.order,
        patch.nameEn ?? cur.nameEn,
        patch.nameHi ?? cur.nameHi,
        patch.nameGu ?? cur.nameGu,
        patch.nameMr ?? cur.nameMr,
        patch.icon ?? cur.icon,
        patch.color ?? cur.color,
        patch.isPublished ?? cur.isPublished,
      ]
    );
    return rows[0];
  }

  async deleteSubject(id: string) {
    const info = await this.getSubjectById(id);
    if (!info) return { deleted: false, chapterCount: 0, questionCount: 0 };
    await this.pool.query(`DELETE FROM "Subject" WHERE "id" = $1`, [id]);
    return { deleted: true, chapterCount: info.chapterCount, questionCount: info.questionCount };
  }

  async reorderSubjects(orderedIds: string[]) {
    await this.withTx(async (client) => {
      for (let i = 0; i < orderedIds.length; i++) {
        await client.query(`UPDATE "Subject" SET "order" = $2 WHERE "id" = $1`, [orderedIds[i], i + 1]);
      }
    });
  }

  // Chapters
  async listPublishedChaptersForSubject(subjectId: string) {
    const { rows } = await this.pool.query(
      `SELECT * FROM "Chapter" WHERE "subjectId" = $1 AND "isPublished" = true ORDER BY "order" ASC`,
      [subjectId]
    );
    return rows;
  }

  async listChaptersAdmin(params: { page: number; limit: number; q?: string; standardId?: string; subjectId?: string }) {
    const q = params.q?.trim() ? `%${params.q.trim()}%` : null;
    const { rows } = await this.pool.query(
      `SELECT c.*, s."nameEn" AS "subjectNameEn", s."standardId", st."nameEn" AS "standardNameEn",
        (SELECT COUNT(*)::int FROM "Question" qn WHERE qn."chapterId" = c."id") AS "questionCount"
       FROM "Chapter" c
       JOIN "Subject" s ON s."id" = c."subjectId"
       JOIN "Standard" st ON st."id" = s."standardId"
       WHERE ($1::text IS NULL OR s."standardId" = $1)
         AND ($2::text IS NULL OR c."subjectId" = $2)
         AND ($3::text IS NULL OR c."nameEn" ILIKE $3 OR c."nameHi" ILIKE $3 OR c."nameGu" ILIKE $3 OR c."nameMr" ILIKE $3)
       ORDER BY c."order" ASC`,
      [params.standardId ?? null, params.subjectId ?? null, q]
    );
    return paginate(rows, params.page, params.limit);
  }

  async getChapterById(id: string) {
    const { rows } = await this.pool.query(
      `SELECT c.*, s."nameEn" AS "subjectNameEn", s."standardId", st."nameEn" AS "standardNameEn",
        (SELECT COUNT(*)::int FROM "Question" qn WHERE qn."chapterId" = c."id") AS "questionCount"
       FROM "Chapter" c
       JOIN "Subject" s ON s."id" = c."subjectId"
       JOIN "Standard" st ON st."id" = s."standardId"
       WHERE c."id" = $1`,
      [id]
    );
    return rows[0] ?? null;
  }

  async createChapter(data: Omit<ChapterRecord, 'id'>) {
    const id = cuid();
    const { rows } = await this.pool.query(
      `INSERT INTO "Chapter" ("id","subjectId","order","nameEn","nameHi","nameGu","nameMr","descriptionEn","isPublished","requireLesson")
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [
        id,
        data.subjectId,
        data.order,
        data.nameEn,
        data.nameHi,
        data.nameGu,
        data.nameMr,
        data.descriptionEn,
        data.isPublished,
        Boolean(data.requireLesson),
      ]
    );
    return rows[0];
  }

  async updateChapter(id: string, patch: Partial<Omit<ChapterRecord, 'id'>>) {
    const cur = await this.getChapterById(id);
    if (!cur) return null;
    const { rows } = await this.pool.query(
      `UPDATE "Chapter" SET "subjectId"=$2,"order"=$3,"nameEn"=$4,"nameHi"=$5,"nameGu"=$6,"nameMr"=$7,"descriptionEn"=$8,"isPublished"=$9,"requireLesson"=$10
       WHERE "id"=$1 RETURNING *`,
      [
        id,
        patch.subjectId ?? cur.subjectId,
        patch.order ?? cur.order,
        patch.nameEn ?? cur.nameEn,
        patch.nameHi ?? cur.nameHi,
        patch.nameGu ?? cur.nameGu,
        patch.nameMr ?? cur.nameMr,
        patch.descriptionEn !== undefined ? patch.descriptionEn : cur.descriptionEn,
        patch.isPublished ?? cur.isPublished,
        patch.requireLesson !== undefined ? patch.requireLesson : Boolean(cur.requireLesson),
      ]
    );
    return rows[0];
  }

  async deleteChapter(id: string) {
    const info = await this.getChapterById(id);
    if (!info) return { deleted: false, questionCount: 0 };
    await this.pool.query(`DELETE FROM "Chapter" WHERE "id" = $1`, [id]);
    return { deleted: true, questionCount: info.questionCount };
  }

  async reorderChapters(orderedIds: string[]) {
    await this.withTx(async (client) => {
      for (let i = 0; i < orderedIds.length; i++) {
        await client.query(`UPDATE "Chapter" SET "order" = $2 WHERE "id" = $1`, [orderedIds[i], i + 1]);
      }
    });
  }

  // Questions
  private mapQuestion(r: Record<string, unknown>): QuestionRecord {
    return {
      ...(r as unknown as QuestionRecord),
      difficulty: r.difficulty as Difficulty,
      createdAt: this.mapIso(r.createdAt),
      updatedAt: this.mapIso(r.updatedAt),
    };
  }

  async listPublishedQuestionsForChapter(chapterId: string) {
    const { rows } = await this.pool.query(
      `SELECT * FROM "Question" WHERE "chapterId" = $1 AND "isPublished" = true ORDER BY "order" ASC`,
      [chapterId]
    );
    return rows.map((r) => this.mapQuestion(r));
  }

  async listQuestionsAdmin(params: {
    page: number;
    limit: number;
    q?: string;
    chapterId?: string;
    difficulty?: Difficulty;
    isPublished?: boolean;
  }) {
    const q = params.q?.trim() ? `%${params.q.trim()}%` : null;
    const { rows } = await this.pool.query(
      `SELECT * FROM "Question"
       WHERE ($1::text IS NULL OR "chapterId" = $1)
         AND ($2::text IS NULL OR "difficulty" = $2)
         AND ($3::boolean IS NULL OR "isPublished" = $3)
         AND ($4::text IS NULL OR "topic" ILIKE $4 OR "textEn" ILIKE $4 OR "textHi" ILIKE $4 OR "textGu" ILIKE $4 OR "textMr" ILIKE $4 OR "keyIdeas" ILIKE $4)
       ORDER BY "order" ASC, "createdAt" ASC`,
      [params.chapterId ?? null, params.difficulty ?? null, params.isPublished ?? null, q]
    );
    return paginate(rows.map((r) => this.mapQuestion(r)), params.page, params.limit);
  }

  async getQuestionById(id: string) {
    const { rows } = await this.pool.query(`SELECT * FROM "Question" WHERE "id" = $1`, [id]);
    return rows[0] ? this.mapQuestion(rows[0]) : null;
  }

  async createQuestion(data: Omit<QuestionRecord, 'id' | 'createdAt' | 'updatedAt'>) {
    const id = cuid();
    const { rows } = await this.pool.query(
      `INSERT INTO "Question" ("id","chapterId","order","topic","textEn","textHi","textGu","textMr","modelAnswerEn","modelAnswerHi","modelAnswerGu","modelAnswerMr","keyIdeas","difficulty","isPublished","updatedAt")
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,NOW()) RETURNING *`,
      [
        id,
        data.chapterId,
        data.order,
        data.topic,
        data.textEn,
        data.textHi,
        data.textGu,
        data.textMr,
        data.modelAnswerEn,
        data.modelAnswerHi,
        data.modelAnswerGu,
        data.modelAnswerMr,
        data.keyIdeas,
        data.difficulty,
        data.isPublished,
      ]
    );
    return this.mapQuestion(rows[0]);
  }

  async createQuestionsBatch(rowsData: Array<Omit<QuestionRecord, 'id' | 'createdAt' | 'updatedAt'>>) {
    return this.withTx(async (client) => {
      const created: QuestionRecord[] = [];
      for (const data of rowsData) {
        const id = cuid();
        const { rows } = await client.query(
          `INSERT INTO "Question" ("id","chapterId","order","topic","textEn","textHi","textGu","textMr","modelAnswerEn","modelAnswerHi","modelAnswerGu","modelAnswerMr","keyIdeas","difficulty","isPublished","updatedAt")
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,NOW()) RETURNING *`,
          [
            id,
            data.chapterId,
            data.order,
            data.topic,
            data.textEn,
            data.textHi,
            data.textGu,
            data.textMr,
            data.modelAnswerEn,
            data.modelAnswerHi,
            data.modelAnswerGu,
            data.modelAnswerMr,
            data.keyIdeas,
            data.difficulty,
            data.isPublished,
          ]
        );
        created.push(this.mapQuestion(rows[0]));
      }
      return created;
    });
  }

  async updateQuestion(id: string, patch: Partial<Omit<QuestionRecord, 'id' | 'createdAt' | 'updatedAt'>>) {
    const cur = await this.getQuestionById(id);
    if (!cur) return null;
    const { rows } = await this.pool.query(
      `UPDATE "Question"
       SET "chapterId"=$2,"order"=$3,"topic"=$4,"textEn"=$5,"textHi"=$6,"textGu"=$7,"textMr"=$8,
           "modelAnswerEn"=$9,"modelAnswerHi"=$10,"modelAnswerGu"=$11,"modelAnswerMr"=$12,
           "keyIdeas"=$13,"difficulty"=$14,"isPublished"=$15,"updatedAt"=NOW()
       WHERE "id"=$1 RETURNING *`,
      [
        id,
        patch.chapterId ?? cur.chapterId,
        patch.order ?? cur.order,
        patch.topic ?? cur.topic,
        patch.textEn ?? cur.textEn,
        patch.textHi ?? cur.textHi,
        patch.textGu ?? cur.textGu,
        patch.textMr ?? cur.textMr,
        patch.modelAnswerEn ?? cur.modelAnswerEn,
        patch.modelAnswerHi ?? cur.modelAnswerHi,
        patch.modelAnswerGu ?? cur.modelAnswerGu,
        patch.modelAnswerMr ?? cur.modelAnswerMr,
        patch.keyIdeas ?? cur.keyIdeas,
        patch.difficulty ?? cur.difficulty,
        patch.isPublished ?? cur.isPublished,
      ]
    );
    return this.mapQuestion(rows[0]);
  }

  async deleteQuestion(id: string) {
    const res = await this.pool.query(`DELETE FROM "Question" WHERE "id" = $1`, [id]);
    return (res.rowCount ?? 0) > 0;
  }

  async bulkQuestions(ids: string[], action: 'publish' | 'unpublish' | 'delete') {
    if (ids.length === 0) return 0;
    return this.withTx(async (client) => {
      if (action === 'delete') {
        const res = await client.query(`DELETE FROM "Question" WHERE "id" = ANY($1::text[])`, [ids]);
        return res.rowCount ?? 0;
      }
      const res = await client.query(
        `UPDATE "Question" SET "isPublished" = $2, "updatedAt" = NOW() WHERE "id" = ANY($1::text[])`,
        [ids, action === 'publish']
      );
      return res.rowCount ?? 0;
    });
  }

  async reorderQuestions(orderedIds: string[]) {
    await this.withTx(async (client) => {
      for (let i = 0; i < orderedIds.length; i++) {
        await client.query(`UPDATE "Question" SET "order" = $2, "updatedAt" = NOW() WHERE "id" = $1`, [
          orderedIds[i],
          i + 1,
        ]);
      }
    });
  }

  // Profiles
  private mapProfile(r: Record<string, unknown>): ProfileRecord {
    return {
      ...(r as unknown as ProfileRecord),
      language: r.language as LanguageCode,
      lockedUntil: this.mapNullableIso(r.lockedUntil),
      createdAt: this.mapIso(r.createdAt),
    };
  }

  async listProfilesByDevice(deviceId: string) {
    const { rows } = await this.pool.query(
      `SELECT * FROM "Profile" WHERE "deviceId" = $1 AND "isGuest" = false ORDER BY "createdAt" ASC`,
      [deviceId]
    );
    return rows.map((r) => this.mapProfile(r));
  }

  async getProfileById(id: string) {
    const { rows } = await this.pool.query(`SELECT * FROM "Profile" WHERE "id" = $1`, [id]);
    return rows[0] ? this.mapProfile(rows[0]) : null;
  }

  async findProfileByNameAndStandard(name: string, standardId: string) {
    const norm = name.trim().toLowerCase().replace(/\s+/g, ' ');
    const { rows } = await this.pool.query(
      `SELECT * FROM "Profile" WHERE "standardId" = $1 AND "isGuest" = false`,
      [standardId]
    );
    const match = rows.find((r) => String(r.name).trim().toLowerCase().replace(/\s+/g, ' ') === norm);
    return match ? this.mapProfile(match) : null;
  }

  async createProfile(data: {
    deviceId: string;
    name: string;
    avatar: string;
    standardId: string;
    language: LanguageCode;
    pinHash: string;
    isGuest?: boolean;
  }) {
    const id = cuid();
    const { rows } = await this.pool.query(
      `INSERT INTO "Profile" ("id","deviceId","name","avatar","standardId","language","pinHash","isGuest")
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [id, data.deviceId, data.name, data.avatar, data.standardId, data.language, data.pinHash, Boolean(data.isGuest)]
    );
    return this.mapProfile(rows[0]);
  }

  async updateProfile(id: string, patch: Partial<ProfileRecord>) {
    const cur = await this.getProfileById(id);
    if (!cur) return null;
    const { rows } = await this.pool.query(
      `UPDATE "Profile"
       SET "name"=$2,"avatar"=$3,"standardId"=$4,"language"=$5,"pinHash"=$6,
           "failedAttempts"=$7,"lockedUntil"=$8,"streak"=$9,"lastPracticeDate"=$10
       WHERE "id"=$1 RETURNING *`,
      [
        id,
        patch.name ?? cur.name,
        patch.avatar ?? cur.avatar,
        patch.standardId ?? cur.standardId,
        patch.language ?? cur.language,
        patch.pinHash ?? cur.pinHash,
        patch.failedAttempts ?? cur.failedAttempts,
        patch.lockedUntil !== undefined ? patch.lockedUntil : cur.lockedUntil,
        patch.streak ?? cur.streak,
        patch.lastPracticeDate !== undefined ? patch.lastPracticeDate : cur.lastPracticeDate,
      ]
    );
    return this.mapProfile(rows[0]);
  }

  async deleteProfile(id: string) {
    const res = await this.pool.query(`DELETE FROM "Profile" WHERE "id" = $1`, [id]);
    return (res.rowCount ?? 0) > 0;
  }

  async listStudentsAdmin(params: { page: number; limit: number; q?: string; standardId?: string }) {
    const q = params.q?.trim() ? `%${params.q.trim()}%` : null;
    const { rows } = await this.pool.query(
      `SELECT p."id", p."name", p."avatar", p."standardId", st."nameEn" AS "standardNameEn",
        p."language", p."streak", p."createdAt",
        (SELECT COUNT(*)::int FROM "QuizSession" qs WHERE qs."profileId" = p."id" AND qs."finishedAt" IS NOT NULL) AS "quizzesCompleted",
        (SELECT MAX(qs."finishedAt") FROM "QuizSession" qs WHERE qs."profileId" = p."id" AND qs."finishedAt" IS NOT NULL) AS "lastActiveAt"
       FROM "Profile" p
       JOIN "Standard" st ON st."id" = p."standardId"
       WHERE p."isGuest" = false
         AND ($1::text IS NULL OR p."standardId" = $1)
         AND ($2::text IS NULL OR p."name" ILIKE $2)
       ORDER BY COALESCE((SELECT MAX(qs."finishedAt") FROM "QuizSession" qs WHERE qs."profileId" = p."id" AND qs."finishedAt" IS NOT NULL), p."createdAt") DESC`,
      [params.standardId ?? null, q]
    );
    const mapped: StudentListItem[] = rows.map((r) => ({
      id: r.id,
      name: r.name,
      avatar: r.avatar,
      standardId: r.standardId,
      standardNameEn: r.standardNameEn,
      language: r.language as LanguageCode,
      streak: r.streak,
      quizzesCompleted: r.quizzesCompleted,
      lastActiveAt: this.mapNullableIso(r.lastActiveAt) ?? this.mapIso(r.createdAt),
      createdAt: this.mapIso(r.createdAt),
    }));
    return paginate(mapped, params.page, params.limit);
  }

  async getStudentDetailAdmin(id: string): Promise<StudentDetailStats | null> {
    const profile = await this.getProfileById(id);
    if (!profile) return null;
    const std = await this.getStandardById(profile.standardId);
    const { pinHash: _pin, ...safeProfile } = profile;

    const chapRes = await this.pool.query(
      `SELECT qs."chapterId", c."nameEn" AS "chapterNameEn", s."nameEn" AS "subjectNameEn",
        COUNT(*)::int AS "attempts", MAX(qs."score")::int AS "bestScore", MAX(qs."total")::int AS "total",
        MAX(qs."finishedAt") AS "lastAttemptAt"
       FROM "QuizSession" qs
       JOIN "Chapter" c ON c."id" = qs."chapterId"
       JOIN "Subject" s ON s."id" = c."subjectId"
       WHERE qs."profileId" = $1 AND qs."finishedAt" IS NOT NULL
       GROUP BY qs."chapterId", c."nameEn", s."nameEn"
       ORDER BY MAX(qs."finishedAt") DESC`,
      [id]
    );

    const weakRes = await this.pool.query(
      `SELECT ts."questionId", q."topic", q."textEn", c."nameEn" AS "chapterNameEn", ts."wrongCount"
       FROM "TopicStat" ts
       JOIN "Question" q ON q."id" = ts."questionId"
       JOIN "Chapter" c ON c."id" = q."chapterId"
       WHERE ts."profileId" = $1 AND ts."weak" = true
       ORDER BY ts."wrongCount" DESC`,
      [id]
    );

    return {
      profile: { ...safeProfile, standardNameEn: std?.nameEn ?? '' },
      chapterScores: chapRes.rows.map((r) => ({
        ...r,
        lastAttemptAt: this.mapIso(r.lastAttemptAt),
      })),
      weakTopics: weakRes.rows,
    };
  }

  // Sessions & Answers
  private mapSession(r: Record<string, unknown>): QuizSessionRecord {
    return {
      ...(r as unknown as QuizSessionRecord),
      startedAt: this.mapIso(r.startedAt),
      finishedAt: this.mapNullableIso(r.finishedAt),
    };
  }

  async createQuizSession(data: { profileId: string; chapterId: string; questionIds: string[]; total: number }) {
    const id = cuid();
    const { rows } = await this.pool.query(
      `INSERT INTO "QuizSession" ("id","profileId","chapterId","questionIds","total")
       VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [id, data.profileId, data.chapterId, data.questionIds, data.total]
    );
    return this.mapSession(rows[0]);
  }

  async getQuizSessionById(id: string) {
    const { rows } = await this.pool.query(`SELECT * FROM "QuizSession" WHERE "id" = $1`, [id]);
    return rows[0] ? this.mapSession(rows[0]) : null;
  }

  async finishQuizSession(id: string, data: { score: number; parentNote: string; finishedAt: string }) {
    const { rows } = await this.pool.query(
      `UPDATE "QuizSession" SET "score"=$2,"parentNote"=$3,"finishedAt"=$4 WHERE "id"=$1 RETURNING *`,
      [id, data.score, data.parentNote, data.finishedAt]
    );
    return rows[0] ? this.mapSession(rows[0]) : null;
  }

  async listSessionsForProfile(profileId: string) {
    const { rows } = await this.pool.query(
      `SELECT * FROM "QuizSession" WHERE "profileId" = $1 ORDER BY "startedAt" DESC`,
      [profileId]
    );
    return rows.map((r) => this.mapSession(r));
  }

  async createAnswer(data: Omit<AnswerRecord, 'id' | 'createdAt'>) {
    const id = cuid();
    const { rows } = await this.pool.query(
      `INSERT INTO "Answer" ("id","sessionId","questionId","attempt","transcript","verdict","misconception","feedback","hint")
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [id, data.sessionId, data.questionId, data.attempt, data.transcript, data.verdict, data.misconception, data.feedback, data.hint]
    );
    return { ...rows[0], verdict: rows[0].verdict as Verdict, createdAt: this.mapIso(rows[0].createdAt) };
  }

  async listAnswersForSession(sessionId: string) {
    const { rows } = await this.pool.query(
      `SELECT * FROM "Answer" WHERE "sessionId" = $1 ORDER BY "createdAt" ASC`,
      [sessionId]
    );
    return rows.map((r) => ({ ...r, verdict: r.verdict as Verdict, createdAt: this.mapIso(r.createdAt) }));
  }

  async listTopicStatsForProfile(profileId: string) {
    const { rows } = await this.pool.query(`SELECT * FROM "TopicStat" WHERE "profileId" = $1`, [profileId]);
    return rows.map((r) => ({ ...r, updatedAt: this.mapIso(r.updatedAt) }));
  }

  async upsertTopicStat(profileId: string, questionId: string, wrongDelta: number, weak: boolean) {
    const id = cuid();
    const { rows } = await this.pool.query(
      `INSERT INTO "TopicStat" ("id","profileId","questionId","wrongCount","weak","updatedAt")
       VALUES ($1,$2,$3,GREATEST(0,$4),$5,NOW())
       ON CONFLICT ("profileId","questionId")
       DO UPDATE SET "wrongCount" = GREATEST(0, "TopicStat"."wrongCount" + $4), "weak" = $5, "updatedAt" = NOW()
       RETURNING *`,
      [id, profileId, questionId, wrongDelta, weak]
    );
    return { ...rows[0], updatedAt: this.mapIso(rows[0].updatedAt) };
  }

  async getAdminDashboardStats(): Promise<AdminDashboardStats> {
    const [kpis, sessions14, hardest, recent] = await Promise.all([
      this.pool.query(`
        SELECT
          (SELECT COUNT(*)::int FROM "Profile" WHERE "isGuest" = false) AS "totalStudents",
          (SELECT COUNT(DISTINCT "profileId")::int FROM "QuizSession" WHERE "finishedAt" >= NOW() - INTERVAL '7 days') AS "activeThisWeek",
          (SELECT COUNT(*)::int FROM "QuizSession" WHERE "finishedAt" IS NOT NULL) AS "quizzesCompleted",
          (SELECT COUNT(*)::int FROM "Question") AS "totalQuestions"
      `),
      this.pool.query(`
        SELECT "finishedAt" FROM "QuizSession"
        WHERE "finishedAt" IS NOT NULL AND "finishedAt" >= NOW() - INTERVAL '15 days'
      `),
      this.pool.query(`
        SELECT a."questionId", q."topic", q."textEn", c."nameEn" AS "chapterNameEn",
          COUNT(*)::int AS "attempts",
          ROUND(100.0 * SUM(CASE WHEN a."verdict" = 'correct' THEN 1 ELSE 0 END) / GREATEST(COUNT(*), 1))::int AS "correctRate"
        FROM "Answer" a
        JOIN "Question" q ON q."id" = a."questionId"
        JOIN "Chapter" c ON c."id" = q."chapterId"
        GROUP BY a."questionId", q."topic", q."textEn", c."nameEn"
        ORDER BY "correctRate" ASC, "attempts" DESC
        LIMIT 6
      `),
      this.pool.query(`
        SELECT qs."id" AS "sessionId", p."name" AS "studentName", p."avatar" AS "studentAvatar",
          c."nameEn" AS "chapterNameEn", qs."score", qs."total", qs."finishedAt"
        FROM "QuizSession" qs
        JOIN "Profile" p ON p."id" = qs."profileId"
        JOIN "Chapter" c ON c."id" = qs."chapterId"
        WHERE qs."finishedAt" IS NOT NULL
        ORDER BY qs."finishedAt" DESC
        LIMIT 8
      `),
    ]);

    const dayCounts = new Map<string, number>();
    for (const day of last14DaysKeys()) dayCounts.set(day, 0);
    for (const row of sessions14.rows) {
      const key = toIstDateString(this.mapIso(row.finishedAt));
      if (dayCounts.has(key)) dayCounts.set(key, (dayCounts.get(key) ?? 0) + 1);
    }

    return {
      totalStudents: kpis.rows[0].totalStudents,
      activeThisWeek: kpis.rows[0].activeThisWeek,
      quizzesCompleted: kpis.rows[0].quizzesCompleted,
      totalQuestions: kpis.rows[0].totalQuestions,
      quizzesPerDay: Array.from(dayCounts.entries()).map(([date, count]) => ({ date, count })),
      hardestQuestions: hardest.rows,
      recentActivity: recent.rows.map((r) => ({
        ...r,
        finishedAt: this.mapIso(r.finishedAt),
      })),
    };
  }
}

let cachedRepo: BoloRepository | null = null;
let initPromise: Promise<BoloRepository> | null = null;

export async function getRepository(): Promise<BoloRepository> {
  if (cachedRepo) return cachedRepo;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const dbUrl = process.env.DATABASE_URL?.trim();
    if (dbUrl && !dbUrl.includes('USER:PASSWORD')) {
      try {
        const pgRepo = new PgRepository(dbUrl);
        await pgRepo.seedDefaults();
        cachedRepo = pgRepo;
        console.log('[Bolo DB] Connected to PostgreSQL via DATABASE_URL');
        return pgRepo;
      } catch (err) {
        console.warn('[Bolo DB] PostgreSQL unavailable, using seeded in-memory store:', err instanceof Error ? err.message : err);
      }
    }
    const mem = new MemoryRepository();
    await mem.seedDefaults();
    cachedRepo = mem;
    console.log('[Bolo DB] Running with seeded in-memory repository (set DATABASE_URL for Neon PostgreSQL)');
    return mem;
  })();

  return initPromise;
}
