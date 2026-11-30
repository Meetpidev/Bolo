import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BarChart3,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  FileText,
  History,
  Languages,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiRequest, ApiError } from '../../lib/api.ts';
import type {
  AdminGlossaryTerm,
  AdminLessonBundle,
  AdminLessonCard,
  AdminLessonSource,
  AdminLessonVersion,
  ChapterItem,
  GeneratedDraft,
  LanguageCode,
  LearnCard,
  LearnGlossaryTerm,
  LessonAnalyticsResult,
  LessonCardKind,
  LessonJobState,
  ReadingLevel,
} from '../../types.ts';
import { LearnPlayer } from '../../components/student/LearnPlayer.tsx';
import { Button } from '../../components/ui/Button.tsx';
import { Card } from '../../components/ui/Card.tsx';
import { Select, Switch } from '../../components/ui/Controls.tsx';
import { Modal } from '../../components/ui/Modal.tsx';
import { useToast } from '../../components/ui/Toast.tsx';

type TopTab = 'studio' | 'versions' | 'analytics';
type StepNumber = 1 | 2 | 3 | 4;

const MAX_CHARS = 20000;
const MAX_BYTES = 2 * 1024 * 1024;

const LANG_TABS: Array<{ code: LanguageCode; label: string }> = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'हिन्दी' },
  { code: 'gu', label: 'ગુજરાતી' },
  { code: 'mr', label: 'मराठी' },
];

function statusChipStyle(status?: string): string {
  if (status === 'PUBLISHED') return 'bg-emerald-100 text-emerald-900 border-emerald-700';
  if (status === 'IN_REVIEW') return 'bg-amber-100 text-amber-950 border-amber-700';
  if (status === 'ARCHIVED') return 'bg-stone-200 text-stone-700 border-stone-500';
  return 'bg-[#e0e9ff] text-[#0b3fd9] border-[#0b3fd9]';
}

function localizePreviewCard(card: AdminLessonCard, lang: LanguageCode): LearnCard {
  const cap = lang === 'hi' ? 'Hi' : lang === 'gu' ? 'Gu' : lang === 'mr' ? 'Mr' : 'En';
  return {
    id: card.id,
    order: card.order,
    kind: card.kind,
    emoji: card.emoji || '🌱',
    title: (card[`title${cap}` as keyof AdminLessonCard] as string) || card.titleEn,
    body: (card[`body${cap}` as keyof AdminLessonCard] as string) || card.bodyEn,
    simpler: (card[`simpler${cap}` as keyof AdminLessonCard] as string) || card.simplerEn,
    example: (card[`example${cap}` as keyof AdminLessonCard] as string) || card.exampleEn,
    checkQuestion: (card[`checkQuestion${cap}` as keyof AdminLessonCard] as string) || card.checkQuestionEn,
    checkModelAnswer: (card[`checkModelAnswer${cap}` as keyof AdminLessonCard] as string) || card.checkModelAnswerEn,
  };
}

function localizePreviewGlossary(items: AdminGlossaryTerm[], lang: LanguageCode): LearnGlossaryTerm[] {
  const cap = lang === 'hi' ? 'Hi' : lang === 'gu' ? 'Gu' : lang === 'mr' ? 'Mr' : 'En';
  return items.map((g, i) => ({
    id: g.id || `g-${i}`,
    term: g.term,
    meaning: (g[`meaning${cap}` as keyof AdminGlossaryTerm] as string) || g.meaningEn,
    example: (g[`example${cap}` as keyof AdminGlossaryTerm] as string) || g.exampleEn,
  }));
}

function renderHighlightedSource(rawText: string, excerpt: string) {
  if (!rawText) return <p className="text-sm text-[#17181a]/60 italic">No source text saved.</p>;
  const trimmed = (excerpt || '').trim();
  if (!trimmed || trimmed.length < 8) {
    return <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#17181a]/85">{rawText}</p>;
  }
  const idx = rawText.toLowerCase().indexOf(trimmed.toLowerCase());
  if (idx === -1) {
    // Try matching first 35 chars of excerpt
    const shortSnippet = trimmed.slice(0, 35);
    const shortIdx = rawText.toLowerCase().indexOf(shortSnippet.toLowerCase());
    if (shortIdx === -1) {
      return <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#17181a]/85">{rawText}</p>;
    }
    return (
      <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#17181a]/85">
        {rawText.slice(0, shortIdx)}
        <mark className="bg-amber-200 text-[#17181a] rounded px-1 font-bold">
          {rawText.slice(shortIdx, shortIdx + trimmed.length)}
        </mark>
        {rawText.slice(shortIdx + trimmed.length)}
      </p>
    );
  }
  return (
    <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#17181a]/85">
      {rawText.slice(0, idx)}
      <mark className="bg-amber-200 text-[#17181a] rounded px-1 font-bold">
        {rawText.slice(idx, idx + trimmed.length)}
      </mark>
      {rawText.slice(idx + trimmed.length)}
    </p>
  );
}

export function AdminLessonStudioPage() {
  const { chapterId } = useParams<{ chapterId: string }>();
  const navigate = useNavigate();
  const { adminToken } = useAuth();
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [chapter, setChapter] = useState<ChapterItem | null>(null);
  const [versions, setVersions] = useState<AdminLessonVersion[]>([]);
  const [latestSource, setLatestSource] = useState<AdminLessonSource | null>(null);
  const [bundle, setBundle] = useState<AdminLessonBundle | null>(null);

  const [topTab, setTopTab] = useState<TopTab>('studio');
  const [step, setStep] = useState<StepNumber>(1);

  // Step 1: Source input state
  const [sourceTitle, setSourceTitle] = useState('');
  const [rawText, setRawText] = useState('');
  const [sourceLanguage, setSourceLanguage] = useState<LanguageCode>('en');
  const [readingLevel, setReadingLevel] = useState<ReadingLevel>('VERY_SIMPLE');
  const [teacherNotes, setTeacherNotes] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [uploadingFile, setUploadingFile] = useState(false);
  const [startingGen, setStartingGen] = useState(false);

  // Step 2: Background job polling
  const [job, setJob] = useState<LessonJobState | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Step 3: Split-view review & edit
  const [selectedCardId, setSelectedCardId] = useState<string>('');
  const [editorLang, setEditorLang] = useState<LanguageCode>('en');
  const [dirtyCardIds, setDirtyCardIds] = useState<Set<string>>(new Set());
  const [glossaryDirty, setGlossaryDirty] = useState(false);
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'unsaved'>('saved');
  const [showGlossaryPanel, setShowGlossaryPanel] = useState(false);

  // Per-card AI action state
  const [aiBusy, setAiBusy] = useState<string | null>(null);
  const [regenModalOpen, setRegenModalOpen] = useState(false);
  const [regenInstruction, setRegenInstruction] = useState('');

  // Student preview modal
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewLang, setPreviewLang] = useState<LanguageCode>('hi');

  // Step 4: Publish & Quiz draft state
  const [statusBusy, setStatusBusy] = useState(false);
  const [draftsOpen, setDraftsOpen] = useState(false);
  const [draftsLoading, setDraftsLoading] = useState(false);
  const [drafts, setDrafts] = useState<GeneratedDraft[]>([]);
  const [savingDraftIdx, setSavingDraftIdx] = useState<number | null>(null);
  const [savingAllDrafts, setSavingAllDrafts] = useState(false);

  // Analytics tab
  const [analytics, setAnalytics] = useState<LessonAnalyticsResult | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);

  const loadLessonBundle = useCallback(
    async (lessonId: string) => {
      if (!adminToken) return;
      const res = await apiRequest<AdminLessonBundle>(`/api/admin/lessons/${lessonId}`, {
        token: adminToken,
      });
      setBundle(res);
      if (res.chapter) setChapter(res.chapter);
      if (res.source) {
        setLatestSource(res.source);
        setSourceTitle(res.source.title);
        setRawText(res.source.rawText);
        setSourceLanguage(res.source.sourceLanguage);
        setTeacherNotes(res.source.teacherNotes ?? '');
      }
      setReadingLevel(res.lesson.readingLevel);
      setSelectedCardId((prev) =>
        res.cards.some((c) => c.id === prev) ? prev : res.cards[0]?.id ?? ''
      );
      setDirtyCardIds(new Set());
      setGlossaryDirty(false);
      setSaveState('saved');
    },
    [adminToken]
  );

  const loadChapterData = useCallback(async () => {
    if (!adminToken || !chapterId) return;
    setLoading(true);
    try {
      const res = await apiRequest<{
        chapter: ChapterItem;
        versions: AdminLessonVersion[];
        latestSource: AdminLessonSource | null;
      }>(`/api/admin/lessons/chapter/${encodeURIComponent(chapterId)}/versions`, {
        token: adminToken,
      });
      setChapter(res.chapter);
      setVersions(res.versions);
      setLatestSource(res.latestSource);

      if (res.latestSource) {
        setSourceTitle(res.latestSource.title);
        setRawText(res.latestSource.rawText);
        setSourceLanguage(res.latestSource.sourceLanguage);
        setTeacherNotes(res.latestSource.teacherNotes ?? '');
      } else {
        setSourceTitle(`${res.chapter.nameEn} Source`);
      }

      if (res.versions.length > 0) {
        // Prefer latest draft/in_review or published version
        const preferred =
          res.versions.find((v) => v.status === 'DRAFT' || v.status === 'IN_REVIEW') ||
          res.versions.find((v) => v.status === 'PUBLISHED') ||
          res.versions[0];
        await loadLessonBundle(preferred.id);
        setStep(3);
      } else {
        setBundle(null);
        setStep(1);
      }
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed to load Lesson Studio', 'error');
      navigate('/admin/chapters');
    } finally {
      setLoading(false);
    }
  }, [adminToken, chapterId, loadLessonBundle, navigate, toast]);

  useEffect(() => {
    loadChapterData();
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [loadChapterData]);

  // Load analytics when switching to Analytics tab
  const loadAnalytics = useCallback(async () => {
    if (!adminToken || !bundle?.lesson.id) return;
    setAnalyticsLoading(true);
    try {
      const res = await apiRequest<{ analytics: LessonAnalyticsResult }>(
        `/api/admin/lessons/${bundle.lesson.id}/analytics`,
        { token: adminToken }
      );
      setAnalytics(res.analytics);
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed to load analytics', 'error');
    } finally {
      setAnalyticsLoading(false);
    }
  }, [adminToken, bundle?.lesson.id, toast]);

  useEffect(() => {
    if (topTab === 'analytics' && bundle?.lesson.id) {
      loadAnalytics();
    }
  }, [topTab, bundle?.lesson.id, loadAnalytics]);

  // Auto-save dirty cards & glossary every 10s
  const saveChanges = useCallback(async () => {
    if (!adminToken || !bundle) return;
    if (dirtyCardIds.size === 0 && !glossaryDirty) return;

    setSaveState('saving');
    try {
      const idsToSave = Array.from(dirtyCardIds);
      for (const cid of idsToSave) {
        const card = bundle.cards.find((c) => c.id === cid);
        if (!card) continue;
        await apiRequest(`/api/admin/lessons/${bundle.lesson.id}/cards/${cid}`, {
          method: 'PATCH',
          token: adminToken,
          body: {
            kind: card.kind,
            emoji: card.emoji,
            titleEn: card.titleEn,
            titleHi: card.titleHi,
            titleGu: card.titleGu,
            titleMr: card.titleMr,
            bodyEn: card.bodyEn,
            bodyHi: card.bodyHi,
            bodyGu: card.bodyGu,
            bodyMr: card.bodyMr,
            simplerEn: card.simplerEn,
            simplerHi: card.simplerHi,
            simplerGu: card.simplerGu,
            simplerMr: card.simplerMr,
            exampleEn: card.exampleEn,
            exampleHi: card.exampleHi,
            exampleGu: card.exampleGu,
            exampleMr: card.exampleMr,
            checkQuestionEn: card.checkQuestionEn,
            checkQuestionHi: card.checkQuestionHi,
            checkQuestionGu: card.checkQuestionGu,
            checkQuestionMr: card.checkQuestionMr,
            checkKeyIdeas: card.checkKeyIdeas,
            checkModelAnswerEn: card.checkModelAnswerEn,
            checkModelAnswerHi: card.checkModelAnswerHi,
            checkModelAnswerGu: card.checkModelAnswerGu,
            checkModelAnswerMr: card.checkModelAnswerMr,
            warnings: card.warnings,
          },
        });
      }

      if (glossaryDirty) {
        const validGlossary = bundle.glossary.filter((g) => g.term.trim() && g.meaningEn.trim());
        await apiRequest(`/api/admin/lessons/${bundle.lesson.id}`, {
          method: 'PATCH',
          token: adminToken,
          body: { glossary: validGlossary },
        });
      }

      setDirtyCardIds(new Set());
      setGlossaryDirty(false);
      setSaveState('saved');
    } catch (err) {
      setSaveState('unsaved');
      toast(err instanceof ApiError ? err.message : 'Auto-save failed', 'error');
    }
  }, [adminToken, bundle, dirtyCardIds, glossaryDirty, toast]);

  useEffect(() => {
    if (dirtyCardIds.size === 0 && !glossaryDirty) return;
    setSaveState('unsaved');
    const timer = setTimeout(() => {
      saveChanges();
    }, 10_000);
    return () => clearTimeout(timer);
  }, [dirtyCardIds, glossaryDirty, saveChanges]);

  // Step 1: File upload handler
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !chapterId || !adminToken) return;
    setUploadError('');

    if (file.size > MAX_BYTES) {
      setUploadError('File exceeds 2 MB. Please upload a smaller file or paste text directly.');
      return;
    }

    setUploadingFile(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('chapterId', chapterId);
      formData.append('sourceLanguage', sourceLanguage);
      if (teacherNotes.trim()) formData.append('teacherNotes', teacherNotes.trim());

      const res = await apiRequest<{ source: AdminLessonSource }>('/api/admin/lessons/sources', {
        method: 'POST',
        token: adminToken,
        body: formData,
      });

      setLatestSource(res.source);
      setSourceTitle(res.source.title);
      setRawText(res.source.rawText);
      toast(`Extracted ${res.source.rawText.length.toLocaleString()} characters from ${file.name}`);
    } catch (err) {
      setUploadError(err instanceof ApiError ? err.message : 'Could not extract text from file.');
    } finally {
      setUploadingFile(false);
    }
  };

  // Start polling a generation job
  const beginPollingJob = useCallback(
    (initialJob: LessonJobState) => {
      setJob(initialJob);
      setStep(2);
      if (pollRef.current) clearInterval(pollRef.current);

      pollRef.current = setInterval(async () => {
        if (!adminToken) return;
        try {
          const res = await apiRequest<{ job: LessonJobState }>(
            `/api/admin/lessons/jobs/${encodeURIComponent(initialJob.jobId)}`,
            { token: adminToken }
          );
          setJob(res.job);

          if (res.job.status === 'COMPLETED' || res.job.status === 'PARTIAL' || res.job.status === 'FAILED') {
            if (pollRef.current) {
              clearInterval(pollRef.current);
              pollRef.current = null;
            }
            if (res.job.lessonId) {
              // Refresh versions list + load bundle
              const verRes = await apiRequest<{
                chapter: ChapterItem;
                versions: AdminLessonVersion[];
                latestSource: AdminLessonSource | null;
              }>(`/api/admin/lessons/chapter/${encodeURIComponent(chapterId!)}/versions`, {
                token: adminToken,
              });
              setVersions(verRes.versions);
              await loadLessonBundle(res.job.lessonId);
              if (res.job.status === 'COMPLETED') {
                toast('Simple lesson generated! Review and edit cards below.');
                setStep(3);
              }
            }
          }
        } catch {
          // Keep polling quietly on transient glitch
        }
      }, 1200);
    },
    [adminToken, chapterId, loadLessonBundle, toast]
  );

  // Step 1 -> Step 2: Save source & start AI generation
  const handleStartGenerate = async () => {
    if (!adminToken || !chapterId) return;
    setUploadError('');
    const trimmed = rawText.trim();
    if (trimmed.length < 20) {
      setUploadError('Please paste at least 20 characters of chapter text or upload a file.');
      return;
    }
    if (trimmed.length > MAX_CHARS) {
      setUploadError(`Text exceeds ${MAX_CHARS.toLocaleString()} characters. Please shorten it.`);
      return;
    }

    setStartingGen(true);
    try {
      // Save source snapshot first if changed or not saved yet
      let sourceId = latestSource?.id;
      const sourceChanged =
        !latestSource ||
        latestSource.rawText !== trimmed ||
        latestSource.sourceLanguage !== sourceLanguage ||
        (latestSource.teacherNotes ?? '') !== teacherNotes.trim() ||
        latestSource.title !== sourceTitle.trim();

      if (sourceChanged || !sourceId) {
        const srcRes = await apiRequest<{ source: AdminLessonSource }>('/api/admin/lessons/sources', {
          method: 'POST',
          token: adminToken,
          body: {
            chapterId,
            title: sourceTitle.trim() || `${chapter?.nameEn || 'Chapter'} Source`,
            rawText: trimmed,
            sourceLanguage,
            teacherNotes: teacherNotes.trim() || null,
          },
        });
        setLatestSource(srcRes.source);
        sourceId = srcRes.source.id;
      }

      const genRes = await apiRequest<{ jobId: string; job: LessonJobState }>(
        `/api/admin/lessons/${encodeURIComponent(chapterId)}/generate`,
        {
          method: 'POST',
          token: adminToken,
          body: { sourceId, readingLevel },
        }
      );

      beginPollingJob(genRes.job);
    } catch (err) {
      setUploadError(err instanceof ApiError ? err.message : 'Failed to start generation.');
    } finally {
      setStartingGen(false);
    }
  };

  const handleRetryFailedCards = async () => {
    const lid = job?.lessonId || bundle?.lesson.id;
    if (!lid || !adminToken) return;
    try {
      const res = await apiRequest<{ jobId: string; job: LessonJobState }>(
        `/api/admin/lessons/${lid}/retry-failed`,
        { method: 'POST', token: adminToken }
      );
      beginPollingJob(res.job);
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Retry failed', 'error');
    }
  };

  // Step 3: Card mutation helpers
  const activeCard = useMemo(
    () => bundle?.cards.find((c) => c.id === selectedCardId) ?? bundle?.cards[0] ?? null,
    [bundle, selectedCardId]
  );

  const updateLocalCard = (cardId: string, patch: Partial<AdminLessonCard>) => {
    setBundle((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        cards: prev.cards.map((c) => (c.id === cardId ? { ...c, ...patch } : c)),
      };
    });
    setDirtyCardIds((prev) => new Set(prev).add(cardId));
  };

  const handleAddCard = async () => {
    if (!bundle || !adminToken) return;
    await saveChanges();
    try {
      const res = await apiRequest<{ card: AdminLessonCard }>(
        `/api/admin/lessons/${bundle.lesson.id}/cards`,
        {
          method: 'POST',
          token: adminToken,
          body: {
            order: bundle.cards.length + 1,
            kind: 'CONCEPT',
            emoji: '💡',
            titleEn: 'New Idea',
            bodyEn: 'Write 2 or 3 very short sentences here.',
            simplerEn: 'An even simpler explanation.',
            exampleEn: 'An everyday example from home or market.',
          },
        }
      );
      setBundle((prev) => (prev ? { ...prev, cards: [...prev.cards, res.card] } : prev));
      setSelectedCardId(res.card.id);
      toast('Card added');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed to add card', 'error');
    }
  };

  const handleDuplicateCard = async (cardId: string) => {
    if (!bundle || !adminToken) return;
    await saveChanges();
    try {
      const res = await apiRequest<{ card: AdminLessonCard }>(
        `/api/admin/lessons/${bundle.lesson.id}/cards/${cardId}/duplicate`,
        { method: 'POST', token: adminToken }
      );
      setBundle((prev) => (prev ? { ...prev, cards: [...prev.cards, res.card] } : prev));
      setSelectedCardId(res.card.id);
      toast('Card duplicated');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed to duplicate card', 'error');
    }
  };

  const handleDeleteCard = async (cardId: string) => {
    if (!bundle || !adminToken) return;
    try {
      await apiRequest(`/api/admin/lessons/${bundle.lesson.id}/cards/${cardId}`, {
        method: 'DELETE',
        token: adminToken,
      });
      await loadLessonBundle(bundle.lesson.id);
      toast('Card deleted');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed to delete card', 'error');
    }
  };

  const handleReorderCard = async (index: number, dir: -1 | 1) => {
    if (!bundle || !adminToken) return;
    const targetIdx = index + dir;
    if (targetIdx < 0 || targetIdx >= bundle.cards.length) return;
    const next = [...bundle.cards];
    [next[index], next[targetIdx]] = [next[targetIdx], next[index]];
    const normalized = next.map((c, i) => ({ ...c, order: i + 1 }));
    setBundle({ ...bundle, cards: normalized });
    try {
      await apiRequest(`/api/admin/lessons/${bundle.lesson.id}/reorder`, {
        method: 'POST',
        token: adminToken,
        body: { ids: normalized.map((c) => c.id) },
      });
    } catch {
      toast('Reorder failed', 'error');
      await loadLessonBundle(bundle.lesson.id);
    }
  };

  const handleCardAiAction = async (
    cardId: string,
    action: 'regenerate' | 'simplify' | 'translate-missing',
    instruction?: string
  ) => {
    if (!adminToken || !bundle) return;
    await saveChanges();
    setAiBusy(action);
    try {
      const res = await apiRequest<{ card: AdminLessonCard }>(
        `/api/admin/lessons/cards/${cardId}/${action}`,
        {
          method: 'POST',
          token: adminToken,
          body: instruction ? { instruction } : {},
        }
      );
      setBundle((prev) =>
        prev
          ? { ...prev, cards: prev.cards.map((c) => (c.id === cardId ? res.card : c)) }
          : prev
      );
      setRegenModalOpen(false);
      setRegenInstruction('');
      toast(
        action === 'regenerate'
          ? 'Card regenerated'
          : action === 'simplify'
            ? 'Card simplified'
            : 'Missing translations filled'
      );
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'AI action failed', 'error');
    } finally {
      setAiBusy(null);
    }
  };

  // Step 4: Publish checklist & actions
  const checklist = useMemo(() => {
    const cards = bundle?.cards ?? [];
    const hasEnoughCards = cards.length >= 3;
    const missingLangCard = cards.find(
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
    const unresolvedWarningCard = cards.find((c) => c.warnings.some((w) => !w.dismissed));
    return {
      hasEnoughCards,
      allLanguagesFilled: cards.length > 0 && !missingLangCard,
      missingLangCard,
      noWarnings: !unresolvedWarningCard,
      unresolvedWarningCard,
      readyToPublish: hasEnoughCards && !missingLangCard && !unresolvedWarningCard,
    };
  }, [bundle]);

  const handleUpdateLessonStatus = async (status: 'DRAFT' | 'IN_REVIEW' | 'PUBLISHED') => {
    if (!bundle || !adminToken) return;
    await saveChanges();
    setStatusBusy(true);
    try {
      await apiRequest(`/api/admin/lessons/${bundle.lesson.id}/status`, {
        method: 'POST',
        token: adminToken,
        body: { status },
      });
      toast(
        status === 'PUBLISHED'
          ? 'Lesson published! Students can now learn this chapter.'
          : status === 'IN_REVIEW'
            ? 'Marked as In Review'
            : 'Saved as Draft'
      );
      await loadChapterData();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Status update failed', 'error');
    } finally {
      setStatusBusy(false);
    }
  };

  const handleToggleRequireLesson = async (next: boolean) => {
    if (!bundle || !adminToken) return;
    try {
      const res = await apiRequest<AdminLessonBundle>(`/api/admin/lessons/${bundle.lesson.id}`, {
        method: 'PATCH',
        token: adminToken,
        body: { requireLesson: next },
      });
      if (res.chapter) setChapter(res.chapter);
      toast(next ? 'Students must complete this lesson before the quiz' : 'Quiz unlocked freely');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Update failed', 'error');
    }
  };

  const handleChangeCheckEvery = async (val: number) => {
    if (!bundle || !adminToken) return;
    try {
      const res = await apiRequest<AdminLessonBundle>(`/api/admin/lessons/${bundle.lesson.id}`, {
        method: 'PATCH',
        token: adminToken,
        body: { checkEveryCards: val },
      });
      setBundle(res);
      toast(`Understanding check set to every ${val} card(s)`);
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Update failed', 'error');
    }
  };

  // Auto-draft quiz questions from lesson
  const handleAutoDraftQuiz = async () => {
    if (!bundle || !adminToken) return;
    await saveChanges();
    setDraftsLoading(true);
    setDrafts([]);
    setDraftsOpen(true);
    try {
      const res = await apiRequest<{ drafts: GeneratedDraft[] }>(
        `/api/admin/lessons/${bundle.lesson.id}/draft-questions`,
        {
          method: 'POST',
          token: adminToken,
          body: { count: 6 },
        }
      );
      setDrafts(res.drafts);
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not draft quiz questions', 'error');
      setDraftsOpen(false);
    } finally {
      setDraftsLoading(false);
    }
  };

  const handleAcceptDraft = async (index: number) => {
    if (!chapterId || !adminToken) return;
    const d = drafts[index];
    if (!d) return;
    setSavingDraftIdx(index);
    try {
      await apiRequest('/api/admin/questions', {
        method: 'POST',
        token: adminToken,
        body: {
          chapterId,
          order: index + 1,
          ...d,
          isPublished: true,
        },
      });
      setDrafts((prev) => prev.filter((_, i) => i !== index));
      toast(`Added "${d.topic}" to chapter quiz`);
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed to save question', 'error');
    } finally {
      setSavingDraftIdx(null);
    }
  };

  const handleAcceptAllDrafts = async () => {
    if (!chapterId || !adminToken || drafts.length === 0) return;
    setSavingAllDrafts(true);
    let saved = 0;
    try {
      for (let i = 0; i < drafts.length; i++) {
        await apiRequest('/api/admin/questions', {
          method: 'POST',
          token: adminToken,
          body: {
            chapterId,
            order: i + 1,
            ...drafts[i],
            isPublished: true,
          },
        });
        saved += 1;
      }
      setDrafts([]);
      setDraftsOpen(false);
      toast(`Added ${saved} quiz question(s) to chapter`);
    } catch (err) {
      toast(err instanceof ApiError ? err.message : `Saved ${saved}, error on next question`, 'error');
    } finally {
      setSavingAllDrafts(false);
    }
  };

  // Restore older version
  const handleRestoreVersion = async (lessonId: string) => {
    if (!adminToken) return;
    try {
      const restored = await apiRequest<AdminLessonBundle>(
        `/api/admin/lessons/${lessonId}/restore`,
        { method: 'POST', token: adminToken }
      );
      toast(`Restored as new draft v${restored.lesson.version}`);
      await loadChapterData();
      setTopTab('studio');
      setStep(3);
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Restore failed', 'error');
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-3">
        <Loader2 className="w-8 h-8 text-[#0b3fd9] animate-spin" />
        <p className="text-sm font-bold text-[#17181a]/70">Loading Lesson Studio...</p>
      </div>
    );
  }

  const capLang = editorLang === 'hi' ? 'Hi' : editorLang === 'gu' ? 'Gu' : editorLang === 'mr' ? 'Mr' : 'En';

  return (
    <div className="space-y-6 pb-12">
      {/* Top Studio Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <Button variant="outline" size="admin" onClick={() => navigate('/admin/chapters')}>
              <ArrowLeft className="w-4 h-4" /> Chapters
            </Button>
            {bundle && (
              <span
                className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-extrabold ${statusChipStyle(
                  bundle.lesson.status
                )}`}
              >
                v{bundle.lesson.version} · {bundle.lesson.status}
              </span>
            )}
            {bundle?.lesson.readabilityAvgWords != null && (
              <span className="inline-flex items-center rounded-full border border-[#17181a]/40 bg-white px-3 py-1 text-xs font-bold text-[#17181a] tabular-nums">
                Readability: {bundle.lesson.readabilityAvgWords.toFixed(1)} words/sent ·{' '}
                {bundle.lesson.readabilityLongWordPct ?? 0}% long words
              </span>
            )}
            {bundle && (
              <span className="text-xs font-bold text-[#17181a]/60">
                {saveState === 'saving' ? 'Saving...' : saveState === 'unsaved' ? 'Unsaved edits' : 'Saved'}
              </span>
            )}
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#17181a] pt-1">
            Lesson Studio — {chapter?.nameEn}
          </h1>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {bundle && (
            <>
              <Button variant="outline" size="admin" onClick={() => saveChanges()} disabled={saveState === 'saving'}>
                <Save className="w-4 h-4" /> Save
              </Button>
              <Button variant="mist" size="admin" onClick={() => setPreviewOpen(true)}>
                <Eye className="w-4 h-4" /> Student preview
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Top Mode Switcher: Studio / Versions / Analytics */}
      <div className="flex items-center gap-2 flex-wrap border-b border-[#17181a]/15 pb-3">
        {(
          [
            ['studio', 'Lesson Studio', BookOpen],
            ['versions', `Versions (${versions.length})`, History],
            ['analytics', 'Where students struggle', BarChart3],
          ] as const
        ).map(([id, label, Icon]) => {
          const active = topTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTopTab(id)}
              className={`min-h-[42px] rounded-full border-[1.5px] border-[#17181a] px-4 py-2 text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer transition-colors ${
                active ? 'bg-[#17181a] text-white' : 'bg-white text-[#17181a] hover:bg-[#e0e9ff]'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          );
        })}
      </div>

      {/* ================================================================
          TAB 1: 4-STEP LESSON STUDIO
         ================================================================ */}
      {topTab === 'studio' && (
        <div className="space-y-6">
          {/* Stepper Pills */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {(
              [
                [1, '1. Source text'],
                [2, '2. AI generate'],
                [3, '3. Review & edit'],
                [4, '4. Publish & quiz'],
              ] as const
            ).map(([num, label]) => {
              const active = step === num;
              const disabled = (num === 3 || num === 4) && !bundle;
              return (
                <button
                  key={num}
                  type="button"
                  disabled={disabled}
                  onClick={() => setStep(num)}
                  className={`min-h-[44px] rounded-2xl border-[1.5px] border-[#17181a] px-3.5 py-2 text-xs sm:text-sm font-extrabold text-left cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    active ? 'bg-[#0b3fd9] text-white' : 'bg-[#fffde8] text-[#17181a] hover:bg-[#e0e9ff]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {/* ------------------------------------------------------------
              STEP 1: PASTE OR UPLOAD TEXTBOOK SOURCE
             ------------------------------------------------------------ */}
          {step === 1 && (
            <Card surface="white" padding="lg" className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-extrabold text-[#17181a]">Paste or upload chapter text</h2>
                  <p className="text-sm text-[#17181a]/70">
                    Bolo turns textbook text into short, spoken-friendly micro-cards with glossary and everyday Indian examples.
                  </p>
                </div>

                <label className="min-h-[44px] px-4 py-2 rounded-full border-[1.5px] border-[#17181a] bg-[#fffde8] hover:bg-[#e0e9ff] text-sm font-extrabold text-[#17181a] inline-flex items-center gap-2 cursor-pointer shrink-0">
                  {uploadingFile ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                  {uploadingFile ? 'Extracting...' : 'Upload .txt / .md / .docx / .pdf'}
                  <input
                    type="file"
                    accept=".txt,.md,.docx,.pdf"
                    onChange={handleFileUpload}
                    disabled={uploadingFile}
                    className="hidden"
                  />
                </label>
              </div>

              {uploadError && (
                <div className="rounded-2xl border-[1.5px] border-rose-700 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-900 flex items-start gap-2">
                  <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                  <span>{uploadError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
                    Source title
                  </label>
                  <input
                    type="text"
                    value={sourceTitle}
                    onChange={(e) => setSourceTitle(e.target.value)}
                    placeholder="e.g. NCERT Class 8 Ch. 1"
                    className="w-full min-h-[44px] rounded-2xl border-[1.5px] border-[#17181a] bg-white px-3.5 text-sm font-semibold"
                  />
                </div>

                <Select
                  label="Source language"
                  value={sourceLanguage}
                  onChange={(e) => setSourceLanguage(e.target.value as LanguageCode)}
                  options={[
                    { value: 'en', label: 'English' },
                    { value: 'hi', label: 'Hindi (हिन्दी)' },
                    { value: 'gu', label: 'Gujarati (ગુજરાતી)' },
                    { value: 'mr', label: 'Marathi (मराठी)' },
                  ]}
                />

                <Select
                  label="Target reading level"
                  value={readingLevel}
                  onChange={(e) => setReadingLevel(e.target.value as ReadingLevel)}
                  options={[
                    { value: 'VERY_SIMPLE', label: 'Very simple (6–10 word sentences)' },
                    { value: 'SIMPLE', label: 'Simple (clear school level)' },
                  ]}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
                    Chapter source text *
                  </label>
                  <span
                    className={`text-xs font-extrabold tabular-nums ${
                      rawText.length > MAX_CHARS ? 'text-rose-700' : 'text-[#17181a]/65'
                    }`}
                  >
                    {rawText.length.toLocaleString()} / {MAX_CHARS.toLocaleString()} chars
                  </span>
                </div>
                <textarea
                  rows={10}
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  placeholder="Paste textbook paragraphs here (up to 20,000 characters), or upload a file above..."
                  className="w-full rounded-2xl border-[1.5px] border-[#17181a] bg-[#fbf8ef] p-4 text-sm font-medium text-[#17181a] leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#0b3fd9]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
                  Teacher notes (optional)
                </label>
                <input
                  type="text"
                  value={teacherNotes}
                  onChange={(e) => setTeacherNotes(e.target.value)}
                  placeholder="e.g. Focus on how sunlight and chlorophyll work; use farming examples..."
                  className="w-full min-h-[44px] rounded-2xl border-[1.5px] border-[#17181a] bg-white px-3.5 text-sm font-semibold"
                />
              </div>

              <div className="flex items-center justify-between gap-3 flex-wrap pt-2">
                {bundle && (
                  <Button variant="outline" size="admin" onClick={() => setStep(3)}>
                    Back to existing editor
                  </Button>
                )}
                <Button
                  variant="brand"
                  size="student"
                  loading={startingGen}
                  disabled={rawText.trim().length < 20 || rawText.length > MAX_CHARS}
                  onClick={handleStartGenerate}
                >
                  <Sparkles className="w-5 h-5" />
                  Generate simple lesson
                </Button>
              </div>
            </Card>
          )}

          {/* ------------------------------------------------------------
              STEP 2: AI PIPELINE LIVE PROGRESS
             ------------------------------------------------------------ */}
          {step === 2 && (
            <Card surface="cream" padding="lg" className="max-w-2xl mx-auto space-y-6">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl border-[1.5px] border-[#17181a] bg-[#0b3fd9] text-white flex items-center justify-center shrink-0">
                  {job?.status === 'RUNNING' || job?.status === 'PENDING' ? (
                    <Loader2 className="w-6 h-6 animate-spin" />
                  ) : job?.status === 'COMPLETED' ? (
                    <CheckCircle2 className="w-6 h-6" />
                  ) : (
                    <AlertTriangle className="w-6 h-6" />
                  )}
                </div>
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
                    AI Lesson Pipeline
                  </p>
                  <h2 className="text-xl font-extrabold text-[#17181a]">
                    {job?.currentPass || 'Preparing generation...'}
                  </h2>
                </div>
              </div>

              {/* Progress bar */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-extrabold">
                  <span>Status: {job?.status ?? 'IDLE'}</span>
                  <span className="tabular-nums">{job?.progress ?? 0}%</span>
                </div>
                <div className="h-3 w-full rounded-full bg-white border-[1.5px] border-[#17181a] overflow-hidden">
                  <div
                    className="h-full bg-[#0b3fd9] transition-all duration-300"
                    style={{ width: `${job?.progress ?? 0}%` }}
                  />
                </div>
              </div>

              {/* Pipeline Passes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm font-bold">
                {[
                  { idx: 1, label: 'Pass A: Plan micro-lesson cards' },
                  { idx: 2, label: 'Pass B: Write simple cards & examples' },
                  { idx: 3, label: 'Pass C: Build plain-language glossary' },
                  { idx: 4, label: 'Pass D & E: Translate (hi/gu/mr) & quality check' },
                ].map((p) => {
                  const done = (job?.passIndex ?? 0) > p.idx || job?.status === 'COMPLETED';
                  const current = (job?.passIndex ?? 0) === p.idx && job?.status === 'RUNNING';
                  return (
                    <div
                      key={p.idx}
                      className={`rounded-2xl border-[1.5px] border-[#17181a] px-3.5 py-2.5 flex items-center gap-2 ${
                        done ? 'bg-emerald-50' : current ? 'bg-[#e0e9ff]' : 'bg-white'
                      }`}
                    >
                      {done ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                      ) : current ? (
                        <Loader2 className="w-4 h-4 text-[#0b3fd9] animate-spin shrink-0" />
                      ) : (
                        <span className="w-4 h-4 rounded-full border border-[#17181a]/30 shrink-0" />
                      )}
                      <span>{p.label}</span>
                    </div>
                  );
                })}
              </div>

              {job && job.errors.length > 0 && (
                <div className="rounded-2xl border-[1.5px] border-amber-700 bg-amber-50 p-4 space-y-1.5">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-amber-900">
                    Notes / partial issues
                  </p>
                  {job.errors.map((err, i) => (
                    <p key={i} className="text-sm font-semibold text-amber-950">
                      • {err}
                    </p>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between gap-3 flex-wrap pt-1">
                <Button variant="outline" size="admin" onClick={() => setStep(1)}>
                  Back to source text
                </Button>
                <div className="flex items-center gap-2">
                  {(job?.status === 'PARTIAL' || (job?.failedCardOrders?.length ?? 0) > 0) && (
                    <Button variant="mist" size="admin" onClick={handleRetryFailedCards}>
                      <RefreshCw className="w-4 h-4" /> Retry failed cards
                    </Button>
                  )}
                  {(bundle || job?.lessonId) && (
                    <Button variant="primary" size="admin" onClick={() => setStep(3)}>
                      Open draft in editor
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          )}

          {/* ------------------------------------------------------------
              STEP 3: SPLIT-VIEW REVIEW & EDIT
             ------------------------------------------------------------ */}
          {step === 3 && bundle && (
            <div className="space-y-5">
              {/* Partial failure banner if any cards failed */}
              {bundle.cards.some((c) => c.generationFailed) && (
                <div className="rounded-2xl border-[1.5px] border-amber-700 bg-amber-50 px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
                  <p className="text-sm font-bold text-amber-950">
                    Some cards had partial generation issues. You can edit them manually or retry failed cards.
                  </p>
                  <Button variant="mist" size="admin" onClick={handleRetryFailedCards}>
                    <RefreshCw className="w-4 h-4" /> Retry failed cards
                  </Button>
                </div>
              )}

              {/* Split Layout: Left Source / Right Cards Editor */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* LEFT PANE: Original Textbook Source + Card List */}
                <div className="lg:col-span-4 space-y-4">
                  {/* Cards Navigator */}
                  <Card surface="cream" padding="md" className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
                        Lesson Cards ({bundle.cards.length})
                      </h3>
                      <Button variant="primary" size="admin" onClick={handleAddCard} className="min-h-[36px] px-3 text-xs">
                        <Plus className="w-3.5 h-3.5" /> Add card
                      </Button>
                    </div>

                    <div className="space-y-2 max-h-[320px] overflow-y-auto pr-1">
                      {bundle.cards.map((c, idx) => {
                        const selected = activeCard?.id === c.id;
                        const warnCount = c.warnings.filter((w) => !w.dismissed).length;
                        return (
                          <div
                            key={c.id}
                            className={`rounded-2xl border-[1.5px] border-[#17181a] p-2.5 flex items-center justify-between gap-2 transition-colors ${
                              selected ? 'bg-[#0b3fd9] text-white' : 'bg-white text-[#17181a] hover:bg-[#e0e9ff]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => setSelectedCardId(c.id)}
                              className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                            >
                              <span className="text-lg shrink-0">{c.emoji || '🌱'}</span>
                              <div className="min-w-0">
                                <p className="text-xs font-extrabold truncate">
                                  {idx + 1}. {c.titleEn}
                                </p>
                                <p className={`text-[11px] font-semibold ${selected ? 'text-white/80' : 'text-[#17181a]/60'}`}>
                                  {c.kind}
                                  {warnCount > 0 ? ` · ⚠ ${warnCount}` : ''}
                                </p>
                              </div>
                            </button>

                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => handleReorderCard(idx, -1)}
                                aria-label="Move card up"
                                className="p-1 rounded hover:bg-black/10 disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === bundle.cards.length - 1}
                                onClick={() => handleReorderCard(idx, 1)}
                                aria-label="Move card down"
                                className="p-1 rounded hover:bg-black/10 disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowGlossaryPanel((v) => !v)}
                      className={`w-full min-h-[40px] rounded-full border-[1.5px] border-[#17181a] px-4 py-1.5 text-xs font-extrabold flex items-center justify-between cursor-pointer ${
                        showGlossaryPanel ? 'bg-[#17181a] text-white' : 'bg-white text-[#17181a] hover:bg-[#e0e9ff]'
                      }`}
                    >
                      <span>Glossary terms ({bundle.glossary.length})</span>
                      <span>{showGlossaryPanel ? 'Editing' : 'Edit'}</span>
                    </button>
                  </Card>

                  {/* Source Text Viewer (highlighted excerpt) */}
                  <Card surface="white" padding="md" className="space-y-2.5">
                    <div className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-[#0b3fd9]" />
                      <h3 className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
                        Original Source Text
                      </h3>
                    </div>
                    <div className="max-h-[380px] overflow-y-auto rounded-2xl border border-[#17181a]/15 bg-[#fbf8ef] p-3.5">
                      {renderHighlightedSource(bundle.source?.rawText || rawText, activeCard?.sourceExcerpt || '')}
                    </div>
                  </Card>
                </div>

                {/* RIGHT PANE: Card Editor OR Glossary Editor */}
                <div className="lg:col-span-8 space-y-4">
                  {showGlossaryPanel ? (
                    <Card surface="white" padding="lg" className="space-y-4">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div>
                          <p className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
                            Plain-language Dictionary
                          </p>
                          <h2 className="text-xl font-extrabold text-[#17181a]">Glossary Terms</h2>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            variant="outline"
                            size="admin"
                            onClick={() => setShowGlossaryPanel(false)}
                          >
                            Back to cards
                          </Button>
                          <Button
                            variant="primary"
                            size="admin"
                            onClick={() => {
                              setBundle((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      glossary: [
                                        ...prev.glossary,
                                        {
                                          term: '',
                                          meaningEn: '',
                                          meaningHi: '',
                                          meaningGu: '',
                                          meaningMr: '',
                                          exampleEn: '',
                                          exampleHi: '',
                                          exampleGu: '',
                                          exampleMr: '',
                                        },
                                      ],
                                    }
                                  : prev
                              );
                              setGlossaryDirty(true);
                            }}
                          >
                            <Plus className="w-4 h-4" /> Add term
                          </Button>
                        </div>
                      </div>

                      {/* Language tabs */}
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {LANG_TABS.map((lt) => (
                          <button
                            key={lt.code}
                            type="button"
                            onClick={() => setEditorLang(lt.code)}
                            className={`rounded-full border border-[#17181a] px-3.5 py-1.5 text-xs font-extrabold cursor-pointer ${
                              editorLang === lt.code ? 'bg-[#0b3fd9] text-white' : 'bg-[#fbf8ef] text-[#17181a]'
                            }`}
                          >
                            {lt.label}
                          </button>
                        ))}
                      </div>

                      {bundle.glossary.length === 0 ? (
                        <p className="text-sm font-semibold text-[#17181a]/65 py-4">
                          No glossary terms yet. Add hard words students can tap for a simple meaning.
                        </p>
                      ) : (
                        <div className="space-y-3">
                          {bundle.glossary.map((g, gIdx) => (
                            <div
                              key={g.id || gIdx}
                              className="rounded-2xl border-[1.5px] border-[#17181a] bg-[#fbf8ef] p-4 space-y-3"
                            >
                              <div className="flex items-center gap-2">
                                <input
                                  type="text"
                                  value={g.term}
                                  onChange={(e) => {
                                    const next = [...bundle.glossary];
                                    next[gIdx] = { ...g, term: e.target.value };
                                    setBundle({ ...bundle, glossary: next });
                                    setGlossaryDirty(true);
                                  }}
                                  placeholder="Hard word (e.g. photosynthesis)"
                                  className="flex-1 min-h-[40px] rounded-xl border border-[#17181a] bg-white px-3 text-sm font-extrabold"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    setBundle({
                                      ...bundle,
                                      glossary: bundle.glossary.filter((_, i) => i !== gIdx),
                                    });
                                    setGlossaryDirty(true);
                                  }}
                                  aria-label="Delete term"
                                  className="min-h-[40px] min-w-[40px] rounded-full border border-rose-700 bg-rose-50 text-rose-700 flex items-center justify-center cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div className="space-y-1">
                                  <label className="text-[11px] font-extrabold uppercase tracking-wider text-[#0b3fd9]">
                                    Meaning ({editorLang.toUpperCase()})
                                  </label>
                                  <input
                                    type="text"
                                    value={(g[`meaning${capLang}` as keyof AdminGlossaryTerm] as string) || ''}
                                    onChange={(e) => {
                                      const next = [...bundle.glossary];
                                      next[gIdx] = { ...g, [`meaning${capLang}`]: e.target.value };
                                      setBundle({ ...bundle, glossary: next });
                                      setGlossaryDirty(true);
                                    }}
                                    className="w-full min-h-[40px] rounded-xl border border-[#17181a] bg-white px-3 text-sm font-semibold"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[11px] font-extrabold uppercase tracking-wider text-[#0b3fd9]">
                                    Example ({editorLang.toUpperCase()})
                                  </label>
                                  <input
                                    type="text"
                                    value={(g[`example${capLang}` as keyof AdminGlossaryTerm] as string) || ''}
                                    onChange={(e) => {
                                      const next = [...bundle.glossary];
                                      next[gIdx] = { ...g, [`example${capLang}`]: e.target.value };
                                      setBundle({ ...bundle, glossary: next });
                                      setGlossaryDirty(true);
                                    }}
                                    className="w-full min-h-[40px] rounded-xl border border-[#17181a] bg-white px-3 text-sm font-semibold"
                                  />
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </Card>
                  ) : activeCard ? (
                    <Card surface="white" padding="lg" className="space-y-5">
                      {/* Card Top Toolbar */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#17181a]/15 pb-4">
                        <div className="flex items-center gap-2 flex-wrap">
                          <input
                            type="text"
                            value={activeCard.emoji}
                            onChange={(e) => updateLocalCard(activeCard.id, { emoji: e.target.value })}
                            aria-label="Card emoji"
                            className="w-14 h-11 rounded-2xl border-[1.5px] border-[#17181a] bg-[#fffde8] text-center text-2xl"
                          />
                          <select
                            value={activeCard.kind}
                            onChange={(e) =>
                              updateLocalCard(activeCard.id, { kind: e.target.value as LessonCardKind })
                            }
                            aria-label="Card kind"
                            className="min-h-[44px] rounded-2xl border-[1.5px] border-[#17181a] bg-white px-3 text-sm font-extrabold"
                          >
                            <option value="INTRO">INTRO</option>
                            <option value="CONCEPT">CONCEPT</option>
                            <option value="EXAMPLE">EXAMPLE</option>
                            <option value="SUMMARY">SUMMARY</option>
                          </select>
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Button
                            variant="outline"
                            size="admin"
                            disabled={aiBusy !== null}
                            onClick={() => {
                              setRegenInstruction('');
                              setRegenModalOpen(true);
                            }}
                            className="min-h-[38px] px-3 text-xs"
                          >
                            <RefreshCw className={`w-3.5 h-3.5 ${aiBusy === 'regenerate' ? 'animate-spin' : ''}`} />
                            Regenerate
                          </Button>
                          <Button
                            variant="mist"
                            size="admin"
                            loading={aiBusy === 'simplify'}
                            disabled={aiBusy !== null}
                            onClick={() => handleCardAiAction(activeCard.id, 'simplify')}
                            className="min-h-[38px] px-3 text-xs"
                          >
                            <Wand2 className="w-3.5 h-3.5" /> Make simpler
                          </Button>
                          <Button
                            variant="outline"
                            size="admin"
                            loading={aiBusy === 'translate-missing'}
                            disabled={aiBusy !== null}
                            onClick={() => handleCardAiAction(activeCard.id, 'translate-missing')}
                            className="min-h-[38px] px-3 text-xs"
                          >
                            <Languages className="w-3.5 h-3.5" /> Translate missing
                          </Button>
                          <button
                            type="button"
                            onClick={() => handleDuplicateCard(activeCard.id)}
                            aria-label="Duplicate card"
                            className="min-h-[38px] min-w-[38px] rounded-full border border-[#17181a] bg-white hover:bg-[#e0e9ff] flex items-center justify-center cursor-pointer"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCard(activeCard.id)}
                            aria-label="Delete card"
                            className="min-h-[38px] min-w-[38px] rounded-full border border-rose-700 bg-rose-50 text-rose-700 hover:bg-rose-100 flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Inline Amber Quality Warnings with Dismiss */}
                      {activeCard.warnings.filter((w) => !w.dismissed).length > 0 && (
                        <div className="space-y-2">
                          {activeCard.warnings
                            .filter((w) => !w.dismissed)
                            .map((w) => (
                              <div
                                key={w.id}
                                className="rounded-2xl border-[1.5px] border-amber-700 bg-amber-50 px-4 py-2.5 flex items-center justify-between gap-3"
                              >
                                <div className="flex items-start gap-2 text-sm font-bold text-amber-950">
                                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                                  <span>{w.message}</span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateLocalCard(activeCard.id, {
                                      warnings: activeCard.warnings.map((item) =>
                                        item.id === w.id ? { ...item, dismissed: true } : item
                                      ),
                                    })
                                  }
                                  className="rounded-full border border-amber-800 bg-white px-3 py-1 text-xs font-extrabold text-amber-950 hover:bg-amber-100 shrink-0 cursor-pointer"
                                >
                                  Dismiss
                                </button>
                              </div>
                            ))}
                        </div>
                      )}

                      {/* 4-Language Editor Tabs */}
                      <div className="flex items-center gap-2 flex-wrap">
                        {LANG_TABS.map((lt) => {
                          const cKey = lt.code === 'hi' ? 'Hi' : lt.code === 'gu' ? 'Gu' : lt.code === 'mr' ? 'Mr' : 'En';
                          const filled = Boolean(
                            (activeCard[`title${cKey}` as keyof AdminLessonCard] as string)?.trim() &&
                              (activeCard[`body${cKey}` as keyof AdminLessonCard] as string)?.trim()
                          );
                          return (
                            <button
                              key={lt.code}
                              type="button"
                              onClick={() => setEditorLang(lt.code)}
                              className={`min-h-[40px] rounded-full border-[1.5px] border-[#17181a] px-4 py-1.5 text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
                                editorLang === lt.code
                                  ? 'bg-[#0b3fd9] text-white'
                                  : 'bg-[#fbf8ef] text-[#17181a] hover:bg-[#e0e9ff]'
                              }`}
                            >
                              {lt.label}
                              {!filled && <span className="w-2 h-2 rounded-full bg-amber-400" title="Missing text" />}
                            </button>
                          );
                        })}
                      </div>

                      {/* Card Fields in Selected Language */}
                      <div className="space-y-4">
                        <div className="space-y-1">
                          <label className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
                            Title ({editorLang.toUpperCase()})
                          </label>
                          <input
                            type="text"
                            value={(activeCard[`title${capLang}` as keyof AdminLessonCard] as string) || ''}
                            onChange={(e) =>
                              updateLocalCard(activeCard.id, { [`title${capLang}`]: e.target.value })
                            }
                            className="w-full min-h-[44px] rounded-2xl border-[1.5px] border-[#17181a] bg-[#fbf8ef] px-4 text-base font-extrabold"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
                            Main spoken body — 2 to 4 short sentences ({editorLang.toUpperCase()})
                          </label>
                          <textarea
                            rows={3}
                            value={(activeCard[`body${capLang}` as keyof AdminLessonCard] as string) || ''}
                            onChange={(e) =>
                              updateLocalCard(activeCard.id, { [`body${capLang}`]: e.target.value })
                            }
                            className="w-full rounded-2xl border-[1.5px] border-[#17181a] bg-[#fbf8ef] p-3.5 text-sm font-semibold leading-relaxed"
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div className="space-y-1">
                            <label className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
                              Simpler version ({editorLang.toUpperCase()})
                            </label>
                            <textarea
                              rows={3}
                              value={(activeCard[`simpler${capLang}` as keyof AdminLessonCard] as string) || ''}
                              onChange={(e) =>
                                updateLocalCard(activeCard.id, { [`simpler${capLang}`]: e.target.value })
                              }
                              className="w-full rounded-2xl border-[1.5px] border-[#17181a] bg-white p-3 text-sm font-medium"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
                              Everyday Indian example ({editorLang.toUpperCase()})
                            </label>
                            <textarea
                              rows={3}
                              value={(activeCard[`example${capLang}` as keyof AdminLessonCard] as string) || ''}
                              onChange={(e) =>
                                updateLocalCard(activeCard.id, { [`example${capLang}`]: e.target.value })
                              }
                              className="w-full rounded-2xl border-[1.5px] border-[#17181a] bg-white p-3 text-sm font-medium"
                            />
                          </div>
                        </div>

                        <div className="rounded-2xl border-[1.5px] border-[#17181a]/20 bg-[#fffde8] p-4 space-y-3">
                          <p className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
                            Gentle Understanding Check
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="space-y-1">
                              <label className="text-[11px] font-extrabold uppercase text-[#17181a]/70">
                                Check question ({editorLang.toUpperCase()})
                              </label>
                              <input
                                type="text"
                                value={(activeCard[`checkQuestion${capLang}` as keyof AdminLessonCard] as string) || ''}
                                onChange={(e) =>
                                  updateLocalCard(activeCard.id, { [`checkQuestion${capLang}`]: e.target.value })
                                }
                                className="w-full min-h-[40px] rounded-xl border border-[#17181a] bg-white px-3 text-sm font-semibold"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[11px] font-extrabold uppercase text-[#17181a]/70">
                                Short model answer ({editorLang.toUpperCase()})
                              </label>
                              <input
                                type="text"
                                value={(activeCard[`checkModelAnswer${capLang}` as keyof AdminLessonCard] as string) || ''}
                                onChange={(e) =>
                                  updateLocalCard(activeCard.id, { [`checkModelAnswer${capLang}`]: e.target.value })
                                }
                                className="w-full min-h-[40px] rounded-xl border border-[#17181a] bg-white px-3 text-sm font-semibold"
                              />
                            </div>
                          </div>
                          <div className="space-y-1">
                            <label className="text-[11px] font-extrabold uppercase text-[#17181a]/70">
                              Key ideas to look for (English, comma-separated)
                            </label>
                            <input
                              type="text"
                              value={activeCard.checkKeyIdeas}
                              onChange={(e) =>
                                updateLocalCard(activeCard.id, { checkKeyIdeas: e.target.value })
                              }
                              className="w-full min-h-[40px] rounded-xl border border-[#17181a] bg-white px-3 text-sm font-semibold"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-2">
                        <Button variant="brand" size="admin" onClick={() => setStep(4)}>
                          Next: Publish & quiz →
                        </Button>
                      </div>
                    </Card>
                  ) : null}
                </div>
              </div>
            </div>
          )}

          {/* ------------------------------------------------------------
              STEP 4: PUBLISH CHECKLIST & QUIZ BRIDGE
             ------------------------------------------------------------ */}
          {step === 4 && bundle && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Publish Checklist Card */}
              <Card surface="cream" padding="lg" className="space-y-5">
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
                    Pre-publish checks
                  </p>
                  <h2 className="text-2xl font-extrabold text-[#17181a]">Ready to publish?</h2>
                </div>

                <div className="space-y-2.5">
                  {[
                    {
                      ok: checklist.hasEnoughCards,
                      label: `At least 3 cards (${bundle.cards.length} cards currently)`,
                    },
                    {
                      ok: checklist.allLanguagesFilled,
                      label: checklist.allLanguagesFilled
                        ? 'All 4 languages (en / hi / gu / mr) filled'
                        : `Missing language text on Card #${checklist.missingLangCard?.order}: "${checklist.missingLangCard?.titleEn}"`,
                    },
                    {
                      ok: checklist.noWarnings,
                      label: checklist.noWarnings
                        ? 'No undismissed quality warnings'
                        : `Unresolved warning on Card #${checklist.unresolvedWarningCard?.order}: "${checklist.unresolvedWarningCard?.titleEn}"`,
                    },
                  ].map((row, idx) => (
                    <div
                      key={idx}
                      className={`rounded-2xl border-[1.5px] border-[#17181a] px-4 py-3 flex items-center gap-3 text-sm font-bold ${
                        row.ok ? 'bg-emerald-50 text-emerald-950' : 'bg-amber-50 text-amber-950'
                      }`}
                    >
                      {row.ok ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
                      ) : (
                        <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0" />
                      )}
                      <span>{row.label}</span>
                    </div>
                  ))}
                </div>

                {/* Settings */}
                <div className="rounded-2xl border-[1.5px] border-[#17181a]/20 bg-white p-4 space-y-4">
                  <Switch
                    checked={Boolean(chapter?.requireLesson)}
                    onChange={handleToggleRequireLesson}
                    label="Require students to finish this lesson before taking the chapter quiz"
                  />

                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <label className="text-sm font-bold text-[#17181a]">
                      Ask understanding check every:
                    </label>
                    <select
                      value={bundle.lesson.checkEveryCards || 1}
                      onChange={(e) => handleChangeCheckEvery(Number(e.target.value))}
                      className="min-h-[40px] rounded-xl border-[1.5px] border-[#17181a] bg-[#fbf8ef] px-3 text-sm font-extrabold"
                    >
                      <option value={1}>Every 1 card</option>
                      <option value={2}>Every 2 cards</option>
                      <option value={3}>Every 3 cards</option>
                    </select>
                  </div>
                </div>

                {/* Status Action Buttons */}
                <div className="flex items-center gap-2.5 flex-wrap pt-1">
                  <Button
                    variant="outline"
                    size="admin"
                    loading={statusBusy}
                    onClick={() => handleUpdateLessonStatus('DRAFT')}
                  >
                    Save Draft
                  </Button>
                  <Button
                    variant="mist"
                    size="admin"
                    loading={statusBusy}
                    onClick={() => handleUpdateLessonStatus('IN_REVIEW')}
                  >
                    Send to Review
                  </Button>
                  <Button
                    variant="brand"
                    size="student"
                    loading={statusBusy}
                    disabled={!checklist.readyToPublish}
                    onClick={() => handleUpdateLessonStatus('PUBLISHED')}
                  >
                    <Send className="w-4 h-4" /> Publish Lesson v{bundle.lesson.version}
                  </Button>
                </div>
              </Card>

              {/* Quiz Bridge Card */}
              <Card surface="white" padding="lg" className="space-y-5 flex flex-col justify-between">
                <div className="space-y-3">
                  <p className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
                    Lesson → Quiz Bridge
                  </p>
                  <h2 className="text-2xl font-extrabold text-[#17181a]">
                    Auto-draft quiz questions from this lesson
                  </h2>
                  <p className="text-sm font-medium text-[#17181a]/75 leading-relaxed">
                    Generate 6 oral quiz questions directly grounded in these micro-lesson cards, in English, Hindi, Gujarati, and Marathi. Every draft stays unsaved until you review and approve it.
                  </p>
                </div>

                <div className="space-y-3 pt-2">
                  <Button
                    variant="primary"
                    size="student"
                    fullWidth
                    loading={draftsLoading}
                    onClick={handleAutoDraftQuiz}
                  >
                    <Sparkles className="w-5 h-5" /> Auto-draft quiz questions from this lesson
                  </Button>
                  <Button
                    variant="outline"
                    size="admin"
                    fullWidth
                    onClick={() => navigate('/admin/questions')}
                  >
                    Open Chapter Questions Bank
                  </Button>
                </div>
              </Card>
            </div>
          )}
        </div>
      )}

      {/* ================================================================
          TAB 2: VERSIONS HISTORY & RESTORE
         ================================================================ */}
      {topTab === 'versions' && (
        <Card surface="white" padding="md" className="space-y-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <h2 className="text-xl font-extrabold text-[#17181a]">Lesson Version History</h2>
              <p className="text-sm text-[#17181a]/70">
                Publishing a new version automatically archives the prior published version. Restore any version as a new draft.
              </p>
            </div>
            <Button
              variant="brand"
              size="admin"
              onClick={() => {
                setTopTab('studio');
                setStep(1);
              }}
            >
              <Plus className="w-4 h-4" /> New version from source
            </Button>
          </div>

          {versions.length === 0 ? (
            <p className="text-sm font-bold text-[#17181a]/65 py-6 text-center">No versions created yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#fffde8] border-y-[1.5px] border-[#17181a]">
                  <tr className="text-xs font-extrabold uppercase tracking-wider text-[#17181a]/75">
                    <th className="py-3 px-4">Version</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Level</th>
                    <th className="py-3 px-4">Created</th>
                    <th className="py-3 px-4">Published</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#17181a]/10">
                  {versions.map((v) => (
                    <tr key={v.id} className="hover:bg-[#fbf8ef]/70">
                      <td className="py-3 px-4 font-extrabold tabular-nums">v{v.version}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-extrabold ${statusChipStyle(
                            v.status
                          )}`}
                        >
                          {v.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs font-bold">{v.readingLevel}</td>
                      <td className="py-3 px-4 text-xs font-semibold text-[#17181a]/70">
                        {new Date(v.createdAt).toLocaleString()}
                        {v.createdByName ? ` · ${v.createdByName}` : ''}
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold text-[#17181a]/70">
                        {v.publishedAt ? new Date(v.publishedAt).toLocaleString() : '—'}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <Button
                            variant="outline"
                            size="admin"
                            onClick={async () => {
                              await loadLessonBundle(v.id);
                              setTopTab('studio');
                              setStep(3);
                            }}
                            className="min-h-[34px] px-3 text-xs"
                          >
                            Open
                          </Button>
                          <Button
                            variant="mist"
                            size="admin"
                            onClick={() => handleRestoreVersion(v.id)}
                            className="min-h-[34px] px-3 text-xs"
                          >
                            <RotateCcw className="w-3.5 h-3.5" /> Restore
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* ================================================================
          TAB 3: ANALYTICS ("WHERE STUDENTS STRUGGLE")
         ================================================================ */}
      {topTab === 'analytics' && (
        <div className="space-y-6">
          {!bundle ? (
            <Card surface="white" padding="lg" className="text-center">
              <p className="text-sm font-bold text-[#17181a]/70">Create and publish a lesson to view student analytics.</p>
            </Card>
          ) : analyticsLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-7 h-7 text-[#0b3fd9] animate-spin" />
            </div>
          ) : analytics ? (
            <>
              {/* Completion KPI row */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Card surface="cream" padding="md">
                  <p className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">Students started</p>
                  <p className="text-3xl font-extrabold text-[#17181a] mt-1 tabular-nums">{analytics.startedCount}</p>
                </Card>
                <Card surface="cream" padding="md">
                  <p className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">Students completed</p>
                  <p className="text-3xl font-extrabold text-[#17181a] mt-1 tabular-nums">{analytics.completedCount}</p>
                </Card>
                <Card surface="cream" padding="md">
                  <p className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">Completion rate</p>
                  <p className="text-3xl font-extrabold text-emerald-700 mt-1 tabular-nums">
                    {analytics.completionRate}%
                  </p>
                </Card>
              </div>

              {/* Per-card struggle table */}
              <Card surface="white" padding="md" className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-lg font-extrabold text-[#17181a]">Per-card struggle signals</h2>
                  <Button variant="outline" size="admin" onClick={loadAnalytics} className="min-h-[36px] text-xs">
                    <RefreshCw className="w-3.5 h-3.5" /> Refresh
                  </Button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-[#fffde8] border-y-[1.5px] border-[#17181a]">
                      <tr className="text-xs font-extrabold uppercase tracking-wider text-[#17181a]/75">
                        <th className="py-3 px-3">Card</th>
                        <th className="py-3 px-3 text-right">Viewed</th>
                        <th className="py-3 px-3 text-right">Replayed</th>
                        <th className="py-3 px-3 text-right">Simpler</th>
                        <th className="py-3 px-3 text-right">Word taps</th>
                        <th className="py-3 px-3 text-right">Doubts</th>
                        <th className="py-3 px-3 text-right">Check pass</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#17181a]/10">
                      {analytics.cards.map((c) => (
                        <tr key={c.cardId} className={c.isConfusing ? 'bg-rose-50' : 'hover:bg-[#fbf8ef]/70'}>
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-extrabold text-[#17181a]">
                                {c.order}. {c.emoji} {c.titleEn}
                              </span>
                              {c.isConfusing && (
                                <span className="rounded-full border border-rose-700 bg-rose-100 px-2.5 py-0.5 text-[11px] font-extrabold text-rose-900">
                                  Consider rewriting this card
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right font-bold tabular-nums">{c.viewed}</td>
                          <td className="py-3 px-3 text-right font-bold tabular-nums">{c.replayed}</td>
                          <td className="py-3 px-3 text-right font-extrabold tabular-nums text-amber-800">{c.simpler}</td>
                          <td className="py-3 px-3 text-right font-bold tabular-nums">{c.wordLookup}</td>
                          <td className="py-3 px-3 text-right font-extrabold tabular-nums text-rose-700">{c.doubts}</td>
                          <td className="py-3 px-3 text-right font-extrabold tabular-nums">
                            {c.checkPassRate != null ? `${c.checkPassRate}%` : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>

              {/* 20 most recent student doubts */}
              <Card surface="white" padding="md" className="space-y-3">
                <h2 className="text-lg font-extrabold text-[#17181a]">
                  Recent student doubts ({analytics.recentDoubts.length})
                </h2>
                {analytics.recentDoubts.length === 0 ? (
                  <p className="text-sm font-semibold text-[#17181a]/65 py-4">
                    No student doubts recorded for this lesson yet.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {analytics.recentDoubts.map((d) => (
                      <div
                        key={d.id}
                        className="rounded-2xl border border-[#17181a]/20 bg-[#fbf8ef] p-3.5 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#17181a]/65 flex-wrap">
                          <span>
                            {d.studentName || 'Student'}
                            {d.cardTitleEn ? ` · Card: ${d.cardTitleEn}` : ''}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                              d.inLesson ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-900'
                            }`}
                          >
                            {d.inLesson ? 'Answered from lesson' : 'Outside lesson — referred to teacher'}
                          </span>
                        </div>
                        <p className="text-sm font-extrabold text-[#17181a]">Q: {d.question}</p>
                        <p className="text-sm font-medium text-[#17181a]/85">A: {d.answer}</p>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </>
          ) : null}
        </div>
      )}

      {/* ================================================================
          MODAL: REGENERATE CARD WITH OPTIONAL INSTRUCTION
         ================================================================ */}
      <Modal
        open={regenModalOpen}
        onClose={() => setRegenModalOpen(false)}
        title="Regenerate this card"
        subtitle="Optionally tell Bolo how to improve it (e.g. 'use a village farming example')."
        maxWidth="sm"
        footer={
          <>
            <Button variant="outline" size="admin" onClick={() => setRegenModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="brand"
              size="admin"
              loading={aiBusy === 'regenerate'}
              onClick={() => activeCard && handleCardAiAction(activeCard.id, 'regenerate', regenInstruction.trim() || undefined)}
            >
              <RefreshCw className="w-4 h-4" /> Regenerate
            </Button>
          </>
        }
      >
        <textarea
          rows={3}
          value={regenInstruction}
          onChange={(e) => setRegenInstruction(e.target.value)}
          placeholder="Optional instruction (leave blank for a fresh simple rewrite)..."
          className="w-full rounded-2xl border-[1.5px] border-[#17181a] bg-white p-3.5 text-sm font-semibold"
        />
      </Modal>

      {/* ================================================================
          MODAL: LIVE STUDENT PREVIEW (ALL 4 LANGUAGES + AUDIO)
         ================================================================ */}
      {previewOpen && bundle && (
        <div
          className="fixed inset-0 z-50 bg-[#17181a]/65 backdrop-blur-[2px] flex flex-col overflow-hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Student preview"
        >
          <div className="bg-[#fffde8] border-b-[1.5px] border-[#17181a] px-4 sm:px-6 py-3 flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3 flex-wrap">
              <span className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
                Live Student Preview
              </span>
              <div className="flex items-center gap-1.5">
                {LANG_TABS.map((lt) => (
                  <button
                    key={lt.code}
                    type="button"
                    onClick={() => setPreviewLang(lt.code)}
                    className={`rounded-full border border-[#17181a] px-3 py-1 text-xs font-extrabold cursor-pointer ${
                      previewLang === lt.code ? 'bg-[#0b3fd9] text-white' : 'bg-white text-[#17181a]'
                    }`}
                  >
                    {lt.label}
                  </button>
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setPreviewOpen(false)}
              className="min-h-[38px] px-3.5 rounded-full border-[1.5px] border-[#17181a] bg-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <X className="w-4 h-4" /> Close preview
            </button>
          </div>
          <div className="flex-1 overflow-y-auto">
            <LearnPlayer
              key={`${previewLang}-${bundle.lesson.id}`}
              mode="preview"
              lessonId={bundle.lesson.id}
              chapterId={bundle.lesson.chapterId}
              chapterTitle={chapter?.nameEn || 'Preview'}
              language={previewLang}
              cards={bundle.cards.map((c) => localizePreviewCard(c, previewLang))}
              glossary={localizePreviewGlossary(bundle.glossary, previewLang)}
              checkEveryCards={bundle.lesson.checkEveryCards || 1}
              onClose={() => setPreviewOpen(false)}
              onTakeQuiz={() => setPreviewOpen(false)}
            />
          </div>
        </div>
      )}

      {/* ================================================================
          MODAL: AUTO-DRAFTED QUIZ QUESTIONS (UNSAVED UNTIL ACCEPTED)
         ================================================================ */}
      <Modal
        open={draftsOpen}
        onClose={() => setDraftsOpen(false)}
        title="Auto-drafted quiz questions"
        subtitle="Review, edit, and approve questions before adding them to this chapter's quiz."
        maxWidth="xl"
        footer={
          drafts.length > 0 ? (
            <>
              <Button variant="outline" size="admin" onClick={() => setDraftsOpen(false)}>
                Close
              </Button>
              <Button variant="brand" size="admin" loading={savingAllDrafts} onClick={handleAcceptAllDrafts}>
                <Check className="w-4 h-4" /> Add all {drafts.length} to chapter quiz
              </Button>
            </>
          ) : undefined
        }
      >
        {draftsLoading ? (
          <div className="flex flex-col items-center justify-center py-12 gap-3">
            <Loader2 className="w-8 h-8 text-[#0b3fd9] animate-spin" />
            <p className="text-sm font-bold text-[#17181a]">Drafting oral quiz questions from lesson cards...</p>
          </div>
        ) : drafts.length === 0 ? (
          <p className="text-sm font-bold text-center py-8 text-[#17181a]/70">
            All drafted questions have been added!
          </p>
        ) : (
          <div className="space-y-4">
            {drafts.map((d, idx) => (
              <div key={idx} className="rounded-2xl border-[1.5px] border-[#17181a] bg-white p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <input
                    type="text"
                    value={d.topic}
                    onChange={(e) => {
                      const next = [...drafts];
                      next[idx] = { ...d, topic: e.target.value };
                      setDrafts(next);
                    }}
                    className="font-extrabold text-sm rounded-xl border border-[#17181a] px-3 py-1.5 bg-[#fffde8]"
                  />
                  <div className="flex items-center gap-2">
                    <Button
                      variant="brand"
                      size="admin"
                      loading={savingDraftIdx === idx}
                      onClick={() => handleAcceptDraft(idx)}
                      className="min-h-[36px] px-3 text-xs"
                    >
                      <Check className="w-3.5 h-3.5" /> Accept & add
                    </Button>
                    <button
                      type="button"
                      onClick={() => setDrafts((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label="Discard draft"
                      className="min-h-[36px] min-w-[36px] rounded-full border border-rose-700 bg-rose-50 text-rose-700 flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="font-extrabold text-[#0b3fd9]">English Question</label>
                    <input
                      type="text"
                      value={d.textEn}
                      onChange={(e) => {
                        const next = [...drafts];
                        next[idx] = { ...d, textEn: e.target.value };
                        setDrafts(next);
                      }}
                      className="w-full mt-1 rounded-xl border border-[#17181a]/40 p-2 font-semibold"
                    />
                  </div>
                  <div>
                    <label className="font-extrabold text-[#0b3fd9]">Hindi Question</label>
                    <input
                      type="text"
                      value={d.textHi}
                      onChange={(e) => {
                        const next = [...drafts];
                        next[idx] = { ...d, textHi: e.target.value };
                        setDrafts(next);
                      }}
                      className="w-full mt-1 rounded-xl border border-[#17181a]/40 p-2 font-semibold"
                    />
                  </div>
                  <div>
                    <label className="font-extrabold text-[#0b3fd9]">Gujarati Question</label>
                    <input
                      type="text"
                      value={d.textGu}
                      onChange={(e) => {
                        const next = [...drafts];
                        next[idx] = { ...d, textGu: e.target.value };
                        setDrafts(next);
                      }}
                      className="w-full mt-1 rounded-xl border border-[#17181a]/40 p-2 font-semibold"
                    />
                  </div>
                  <div>
                    <label className="font-extrabold text-[#0b3fd9]">Marathi Question</label>
                    <input
                      type="text"
                      value={d.textMr}
                      onChange={(e) => {
                        const next = [...drafts];
                        next[idx] = { ...d, textMr: e.target.value };
                        setDrafts(next);
                      }}
                      className="w-full mt-1 rounded-xl border border-[#17181a]/40 p-2 font-semibold"
                    />
                  </div>
                </div>

                <div className="text-xs text-[#17181a]/80 bg-[#fbf8ef] rounded-xl p-2.5">
                  <span className="font-extrabold text-emerald-800">Model answer (EN): </span>
                  {d.modelAnswerEn} · <span className="font-extrabold">Key ideas: </span>
                  {d.keyIdeas}
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
