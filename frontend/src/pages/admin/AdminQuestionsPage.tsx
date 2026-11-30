import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Languages,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiRequest, ApiError, getApiUrl } from '../../lib/api.ts';
import type {
  ChapterItem,
  Difficulty,
  GeneratedDraft,
  PaginatedResponse,
  QuestionItem,
  StandardItem,
  SubjectItem,
} from '../../types.ts';
import { Button } from '../../components/ui/Button.tsx';
import { Card } from '../../components/ui/Card.tsx';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.tsx';
import { ChipInput, Pagination, Select, Switch, TableSkeleton } from '../../components/ui/Controls.tsx';
import { Modal } from '../../components/ui/Modal.tsx';
import { useToast } from '../../components/ui/Toast.tsx';

type LangTab = 'en' | 'hi' | 'gu' | 'mr';

interface QuestionForm {
  topic: string;
  order: number;
  difficulty: Difficulty;
  keyIdeas: string;
  isPublished: boolean;
  textEn: string;
  textHi: string;
  textGu: string;
  textMr: string;
  modelAnswerEn: string;
  modelAnswerHi: string;
  modelAnswerGu: string;
  modelAnswerMr: string;
}

const EMPTY_Q: QuestionForm = {
  topic: '',
  order: 1,
  difficulty: 'EASY',
  keyIdeas: '',
  isPublished: true,
  textEn: '',
  textHi: '',
  textGu: '',
  textMr: '',
  modelAnswerEn: '',
  modelAnswerHi: '',
  modelAnswerGu: '',
  modelAnswerMr: '',
};

interface CsvPreviewRow {
  rowNumber: number;
  valid: boolean;
  errors: string[];
  data: {
    topic: string;
    textEn: string;
    difficulty: Difficulty;
    keyIdeas: string;
  };
}

export function AdminQuestionsPage() {
  const { adminToken } = useAuth();
  const { toast } = useToast();

  // Hierarchy selectors
  const [standards, setStandards] = useState<StandardItem[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [chapters, setChapters] = useState<ChapterItem[]>([]);
  const [stdId, setStdId] = useState('');
  const [subId, setSubId] = useState('');
  const [chapId, setChapId] = useState('');

  // Filters & list
  const [search, setSearch] = useState('');
  const [diffFilter, setDiffFilter] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<PaginatedResponse<QuestionItem>>({
    items: [],
    total: 0,
    page: 1,
    limit: 20,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(false);

  // Selection for bulk actions
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);

  // Add/Edit Question Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<QuestionItem | null>(null);
  const [langTab, setLangTab] = useState<LangTab>('en');
  const [form, setForm] = useState<QuestionForm>(EMPTY_Q);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [translating, setTranslating] = useState(false);

  // Single Delete
  const [deleteTarget, setDeleteTarget] = useState<QuestionItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  // AI Generate Drafts
  const [genModalOpen, setGenModalOpen] = useState(false);
  const [genCount, setGenCount] = useState(3);
  const [generating, setGenerating] = useState(false);
  const [drafts, setDrafts] = useState<GeneratedDraft[]>([]);
  const [savingDraftIdx, setSavingDraftIdx] = useState<number | null>(null);

  // CSV Import
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [csvPreview, setCsvPreview] = useState<{
    totalRows: number;
    validCount: number;
    errorCount: number;
    rows: CsvPreviewRow[];
  } | null>(null);
  const [csvBusy, setCsvBusy] = useState(false);

  // Load initial standards -> subjects -> chapters chain
  useEffect(() => {
    if (!adminToken) return;
    apiRequest<PaginatedResponse<StandardItem>>('/api/admin/standards?limit=100', { token: adminToken })
      .then((res) => {
        setStandards(res.items);
        if (res.items[0]) setStdId(res.items[0].id);
      })
      .catch(() => {});
  }, [adminToken]);

  useEffect(() => {
    if (!adminToken || !stdId) {
      setSubjects([]);
      setSubId('');
      return;
    }
    apiRequest<PaginatedResponse<SubjectItem>>(`/api/admin/subjects?standardId=${stdId}&limit=100`, {
      token: adminToken,
    })
      .then((res) => {
        setSubjects(res.items);
        setSubId(res.items[0]?.id ?? '');
      })
      .catch(() => {
        setSubjects([]);
        setSubId('');
      });
  }, [adminToken, stdId]);

  useEffect(() => {
    if (!adminToken || !subId) {
      setChapters([]);
      setChapId('');
      return;
    }
    apiRequest<PaginatedResponse<ChapterItem>>(`/api/admin/chapters?subjectId=${subId}&limit=100`, {
      token: adminToken,
    })
      .then((res) => {
        setChapters(res.items);
        setChapId(res.items[0]?.id ?? '');
      })
      .catch(() => {
        setChapters([]);
        setChapId('');
      });
  }, [adminToken, subId]);

  const fetchQuestions = useCallback(async () => {
    if (!adminToken || !chapId) {
      setData({ items: [], total: 0, page: 1, limit: 20, totalPages: 1 });
      return;
    }
    setLoading(true);
    try {
      const params = new URLSearchParams({ chapterId: chapId, page: String(page), limit: '20' });
      if (search.trim()) params.set('q', search.trim());
      if (diffFilter) params.set('difficulty', diffFilter);
      const res = await apiRequest<PaginatedResponse<QuestionItem>>(`/api/admin/questions?${params}`, {
        token: adminToken,
      });
      setData(res);
      setSelectedIds([]);
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed to load questions', 'error');
    } finally {
      setLoading(false);
    }
  }, [adminToken, chapId, page, search, diffFilter, toast]);

  useEffect(() => {
    fetchQuestions();
  }, [fetchQuestions]);

  // Modal helpers
  const openAdd = () => {
    setEditing(null);
    setLangTab('en');
    setForm({ ...EMPTY_Q, order: data.total + 1 });
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (q: QuestionItem) => {
    setEditing(q);
    setLangTab('en');
    setForm({
      topic: q.topic,
      order: q.order,
      difficulty: q.difficulty,
      keyIdeas: q.keyIdeas,
      isPublished: q.isPublished,
      textEn: q.textEn,
      textHi: q.textHi,
      textGu: q.textGu,
      textMr: q.textMr,
      modelAnswerEn: q.modelAnswerEn,
      modelAnswerHi: q.modelAnswerHi,
      modelAnswerGu: q.modelAnswerGu,
      modelAnswerMr: q.modelAnswerMr,
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chapId) return;
    if (!form.topic.trim() || !form.textEn.trim() || !form.modelAnswerEn.trim() || !form.keyIdeas.trim()) {
      setFormError('Topic, English question, English model answer, and key ideas are required.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      const payload = { ...form, chapterId: chapId };
      if (editing) {
        await apiRequest(`/api/admin/questions/${editing.id}`, {
          method: 'PATCH',
          token: adminToken,
          body: payload,
        });
        toast('Question updated');
      } else {
        await apiRequest('/api/admin/questions', {
          method: 'POST',
          token: adminToken,
          body: payload,
        });
        toast('Question created');
      }
      setModalOpen(false);
      fetchQuestions();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Failed to save question');
    } finally {
      setSaving(false);
    }
  };

  const handleTranslateMissing = async () => {
    if (!form.textEn.trim() || !form.modelAnswerEn.trim()) {
      setFormError('Fill English question and English model answer first so AI can translate.');
      return;
    }
    setTranslating(true);
    setFormError('');
    try {
      const res = await apiRequest<{
        textHi: string;
        textGu: string;
        textMr: string;
        modelAnswerHi: string;
        modelAnswerGu: string;
        modelAnswerMr: string;
      }>('/api/admin/ai/translate', {
        method: 'POST',
        token: adminToken,
        body: {
          textEn: form.textEn,
          modelAnswerEn: form.modelAnswerEn,
          textHi: form.textHi,
          textGu: form.textGu,
          textMr: form.textMr,
          modelAnswerHi: form.modelAnswerHi,
          modelAnswerGu: form.modelAnswerGu,
          modelAnswerMr: form.modelAnswerMr,
        },
      });
      setForm((prev) => ({
        ...prev,
        textHi: prev.textHi.trim() || res.textHi,
        textGu: prev.textGu.trim() || res.textGu,
        textMr: prev.textMr.trim() || res.textMr,
        modelAnswerHi: prev.modelAnswerHi.trim() || res.modelAnswerHi,
        modelAnswerGu: prev.modelAnswerGu.trim() || res.modelAnswerGu,
        modelAnswerMr: prev.modelAnswerMr.trim() || res.modelAnswerMr,
      }));
      toast('Missing fields translated — please review before saving', 'info');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'AI translation failed. Please retry.', 'error');
    } finally {
      setTranslating(false);
    }
  };

  const handleDuplicate = async (q: QuestionItem) => {
    try {
      await apiRequest('/api/admin/questions', {
        method: 'POST',
        token: adminToken,
        body: {
          chapterId: q.chapterId,
          order: data.total + 1,
          topic: `${q.topic} (copy)`,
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
          isPublished: false,
        },
      });
      toast('Question duplicated as draft');
      fetchQuestions();
    } catch {
      toast('Failed to duplicate question', 'error');
    }
  };

  const handleTogglePublish = async (q: QuestionItem, next: boolean) => {
    try {
      await apiRequest(`/api/admin/questions/${q.id}`, {
        method: 'PATCH',
        token: adminToken,
        body: { isPublished: next },
      });
      toast(next ? 'Question published' : 'Question unpublished');
      fetchQuestions();
    } catch {
      toast('Update failed', 'error');
    }
  };

  const handleSingleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/api/admin/questions/${deleteTarget.id}`, {
        method: 'DELETE',
        token: adminToken,
      });
      toast('Question deleted');
      setDeleteTarget(null);
      fetchQuestions();
    } catch {
      toast('Delete failed', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleBulk = async (action: 'publish' | 'unpublish' | 'delete') => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      const res = await apiRequest<{ affected: number }>('/api/admin/questions/bulk', {
        method: 'POST',
        token: adminToken,
        body: { ids: selectedIds, action },
      });
      toast(`${res.affected} question(s) updated`);
      setBulkDeleteOpen(false);
      fetchQuestions();
    } catch {
      toast('Bulk action failed', 'error');
    } finally {
      setBulkBusy(false);
    }
  };

  // AI Generate Questions (unsaved drafts)
  const handleGenerateDrafts = async () => {
    if (!chapId) return;
    setGenerating(true);
    try {
      const res = await apiRequest<{ drafts: GeneratedDraft[] }>('/api/admin/ai/generate-questions', {
        method: 'POST',
        token: adminToken,
        body: { chapterId: chapId, count: genCount },
      });
      setDrafts(res.drafts);
      setGenModalOpen(false);
      toast(`Generated ${res.drafts.length} draft(s). Review and accept below.`, 'info');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'AI generation failed. Please retry.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const acceptDraft = async (idx: number) => {
    const draft = drafts[idx];
    if (!draft || !chapId) return;
    setSavingDraftIdx(idx);
    try {
      await apiRequest('/api/admin/questions', {
        method: 'POST',
        token: adminToken,
        body: {
          chapterId: chapId,
          order: data.total + 1,
          ...draft,
          isPublished: true,
        },
      });
      setDrafts((prev) => prev.filter((_, i) => i !== idx));
      toast('Draft saved to chapter');
      fetchQuestions();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not save draft', 'error');
    } finally {
      setSavingDraftIdx(null);
    }
  };

  // CSV Export & Sample Template
  const downloadSampleCsv = () => {
    const sample = [
      'order,topic,difficulty,isPublished,keyIdeas,textEn,textHi,textGu,textMr,modelAnswerEn,modelAnswerHi,modelAnswerGu,modelAnswerMr',
      '1,Photosynthesis,EASY,true,"sunlight, water, air","What do plants need to make food?","पौधों को भोजन बनाने के लिए क्या चाहिए?","છોડને ખોરાક બનાવવા શું જોઈએ?","वनस्पतींना अन्न तयार करण्यासाठी काय लागते?","Plants need sunlight, water, and air.","पौधों को सूरज की रोशनी, पानी और हवा चाहिए।","છોડને સૂર્યપ્રકાશ, પાણી અને હવા જોઈએ.","वनस्पतींना सूर्यप्रकाश, पाणी आणि हवा लागते."',
    ].join('\n');
    const blob = new Blob(['\uFEFF' + sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'bolo-questions-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = async () => {
    if (!chapId || !adminToken) return;
    try {
      const res = await fetch(getApiUrl(`/api/admin/questions/export?chapterId=${encodeURIComponent(chapId)}`), {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `bolo-questions-${chapId}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast('CSV export failed', 'error');
    }
  };

  const handleCsvDryRun = async (file: File) => {
    if (!chapId) return;
    setCsvFile(file);
    setCsvBusy(true);
    setCsvPreview(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('chapterId', chapId);
      const res = await apiRequest<{
        totalRows: number;
        validCount: number;
        errorCount: number;
        rows: CsvPreviewRow[];
      }>(`/api/admin/questions/import?dryRun=true&chapterId=${encodeURIComponent(chapId)}`, {
        method: 'POST',
        token: adminToken,
        body: fd,
        isFormData: true,
      });
      setCsvPreview(res);
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed to parse CSV', 'error');
    } finally {
      setCsvBusy(false);
    }
  };

  const handleCsvCommit = async () => {
    if (!csvFile || !chapId) return;
    setCsvBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', csvFile);
      fd.append('chapterId', chapId);
      const res = await apiRequest<{ importedCount: number }>(
        `/api/admin/questions/import?chapterId=${encodeURIComponent(chapId)}`,
        {
          method: 'POST',
          token: adminToken,
          body: fd,
          isFormData: true,
        }
      );
      toast(`Imported ${res.importedCount} question(s)`);
      setCsvModalOpen(false);
      setCsvFile(null);
      setCsvPreview(null);
      fetchQuestions();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Import failed', 'error');
    } finally {
      setCsvBusy(false);
    }
  };

  const allChecked = data.items.length > 0 && selectedIds.length === data.items.length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">Chapter Q&A Studio</p>
          <h1 className="text-3xl font-extrabold tracking-tight text-[#17181a]">Questions</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="mist" size="admin" disabled={!chapId} onClick={() => setGenModalOpen(true)}>
            <Sparkles className="w-4 h-4" /> Generate with AI
          </Button>
          <Button
            variant="outline"
            size="admin"
            disabled={!chapId}
            onClick={() => {
              setCsvFile(null);
              setCsvPreview(null);
              setCsvModalOpen(true);
            }}
          >
            <Upload className="w-4 h-4" /> Import CSV
          </Button>
          <Button variant="outline" size="admin" disabled={!chapId} onClick={handleExportCsv}>
            <Download className="w-4 h-4" /> Export CSV
          </Button>
          <Button variant="primary" size="admin" disabled={!chapId} onClick={openAdd}>
            <Plus className="w-4 h-4" /> Add question
          </Button>
        </div>
      </div>

      {/* Standard -> Subject -> Chapter Picker */}
      <Card surface="cream" padding="md">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Select
            label="1. Standard"
            value={stdId}
            onChange={(e) => {
              setStdId(e.target.value);
              setPage(1);
            }}
            placeholder="Choose standard"
            options={standards.map((s) => ({ value: s.id, label: s.nameEn }))}
          />
          <Select
            label="2. Subject"
            value={subId}
            onChange={(e) => {
              setSubId(e.target.value);
              setPage(1);
            }}
            placeholder="Choose subject"
            options={subjects.map((s) => ({ value: s.id, label: s.nameEn }))}
          />
          <Select
            label="3. Chapter"
            value={chapId}
            onChange={(e) => {
              setChapId(e.target.value);
              setPage(1);
            }}
            placeholder="Choose chapter"
            options={chapters.map((c) => ({ value: c.id, label: c.nameEn }))}
          />
        </div>
      </Card>

      {/* Unsaved AI Draft Cards */}
      {drafts.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold uppercase tracking-widest text-[#0b3fd9]">
              Unsaved AI Drafts ({drafts.length}) — edit, accept, or discard
            </h2>
            <Button variant="outline" size="sm" onClick={() => setDrafts([])}>
              Discard all
            </Button>
          </div>
          <div className="grid grid-cols-1 gap-4">
            {drafts.map((d, idx) => (
              <Card key={idx} surface="mist" padding="md" className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                    <input
                      type="text"
                      value={d.topic}
                      onChange={(e) =>
                        setDrafts((prev) => prev.map((x, i) => (i === idx ? { ...x, topic: e.target.value } : x)))
                      }
                      className="rounded-xl border border-[#17181a] bg-white px-3 py-1.5 text-sm font-extrabold flex-1"
                    />
                    <select
                      value={d.difficulty}
                      onChange={(e) =>
                        setDrafts((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, difficulty: e.target.value as Difficulty } : x))
                        )
                      }
                      className="rounded-xl border border-[#17181a] bg-white px-2.5 py-1.5 text-xs font-bold"
                    >
                      <option value="EASY">EASY</option>
                      <option value="MEDIUM">MEDIUM</option>
                      <option value="HARD">HARD</option>
                    </select>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setDrafts((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <X className="w-3.5 h-3.5" /> Discard
                    </Button>
                    <Button
                      variant="brand"
                      size="sm"
                      loading={savingDraftIdx === idx}
                      onClick={() => acceptDraft(idx)}
                    >
                      <Check className="w-3.5 h-3.5" /> Accept & Save
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="space-y-1">
                    <label className="font-bold text-[#17181a]/70">Question (EN)</label>
                    <textarea
                      rows={2}
                      value={d.textEn}
                      onChange={(e) =>
                        setDrafts((prev) => prev.map((x, i) => (i === idx ? { ...x, textEn: e.target.value } : x)))
                      }
                      className="w-full rounded-xl border border-[#17181a] bg-white p-2.5 text-sm font-semibold"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-[#17181a]/70">Model Answer (EN)</label>
                    <textarea
                      rows={2}
                      value={d.modelAnswerEn}
                      onChange={(e) =>
                        setDrafts((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, modelAnswerEn: e.target.value } : x))
                        )
                      }
                      className="w-full rounded-xl border border-[#17181a] bg-white p-2.5 text-sm font-semibold"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-[#17181a]/70">Hindi / Gujarati / Marathi preview</label>
                    <div className="rounded-xl border border-[#17181a]/30 bg-white/80 p-2.5 space-y-1">
                      <p><strong>HI:</strong> {d.textHi}</p>
                      <p><strong>GU:</strong> {d.textGu}</p>
                      <p><strong>MR:</strong> {d.textMr}</p>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-[#17181a]/70">Key ideas (comma-separated)</label>
                    <input
                      type="text"
                      value={d.keyIdeas}
                      onChange={(e) =>
                        setDrafts((prev) => prev.map((x, i) => (i === idx ? { ...x, keyIdeas: e.target.value } : x)))
                      }
                      className="w-full rounded-xl border border-[#17181a] bg-white px-3 py-2 text-sm font-semibold"
                    />
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Search + Difficulty + Bulk Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-[#17181a]/50 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search topic, question, key ideas..."
              className="w-full min-h-[44px] rounded-full border-[1.5px] border-[#17181a] bg-white pl-10 pr-4 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#0b3fd9]"
            />
          </div>
          <select
            value={diffFilter}
            onChange={(e) => {
              setDiffFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by difficulty"
            className="min-h-[44px] rounded-full border-[1.5px] border-[#17181a] bg-white px-4 text-sm font-semibold"
          >
            <option value="">All difficulties</option>
            <option value="EASY">EASY</option>
            <option value="MEDIUM">MEDIUM</option>
            <option value="HARD">HARD</option>
          </select>
        </div>

        {selectedIds.length > 0 && (
          <div className="flex items-center gap-2 rounded-full border-[1.5px] border-[#17181a] bg-[#e0e9ff] px-3 py-1.5">
            <span className="text-xs font-extrabold px-2 tabular-nums">{selectedIds.length} selected</span>
            <Button variant="outline" size="sm" loading={bulkBusy} onClick={() => handleBulk('publish')}>
              Publish
            </Button>
            <Button variant="outline" size="sm" loading={bulkBusy} onClick={() => handleBulk('unpublish')}>
              Unpublish
            </Button>
            <Button variant="danger" size="sm" loading={bulkBusy} onClick={() => setBulkDeleteOpen(true)}>
              Delete
            </Button>
          </div>
        )}
      </div>

      {/* Table */}
      {!chapId ? (
        <Card surface="white" padding="lg" className="text-center">
          <p className="text-base font-bold text-[#17181a]">Select a Standard, Subject, and Chapter above to manage questions.</p>
        </Card>
      ) : loading ? (
        <TableSkeleton rows={5} cols={6} />
      ) : data.items.length === 0 ? (
        <Card surface="white" padding="lg" className="text-center space-y-3">
          <p className="text-base font-bold text-[#17181a]">No questions in this chapter yet.</p>
          <div className="flex items-center justify-center gap-3 flex-wrap">
            <Button variant="brand" size="admin" onClick={openAdd}>
              <Plus className="w-4 h-4" /> Add first question
            </Button>
            <Button variant="mist" size="admin" onClick={() => setGenModalOpen(true)}>
              <Sparkles className="w-4 h-4" /> Generate with AI
            </Button>
          </div>
        </Card>
      ) : (
        <div className="rounded-[24px] border-[1.5px] border-[#17181a] bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#fffde8] border-b-[1.5px] border-[#17181a]">
                <tr className="text-xs font-extrabold uppercase tracking-wider text-[#17181a]/75">
                  <th className="py-3.5 px-4 w-10">
                    <input
                      type="checkbox"
                      checked={allChecked}
                      onChange={(e) => setSelectedIds(e.target.checked ? data.items.map((x) => x.id) : [])}
                      aria-label="Select all questions"
                      className="w-4 h-4 accent-[#0b3fd9]"
                    />
                  </th>
                  <th className="py-3.5 px-4">Question & Topic</th>
                  <th className="py-3.5 px-4">Key ideas</th>
                  <th className="py-3.5 px-4">Difficulty</th>
                  <th className="py-3.5 px-4">Published</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#17181a]/10">
                {data.items.map((q) => {
                  const checked = selectedIds.includes(q.id);
                  return (
                    <tr key={q.id} className="hover:bg-[#fbf8ef]/70">
                      <td className="py-3.5 px-4">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setSelectedIds((prev) =>
                              e.target.checked ? [...prev, q.id] : prev.filter((id) => id !== q.id)
                            )
                          }
                          aria-label={`Select ${q.topic}`}
                          className="w-4 h-4 accent-[#0b3fd9]"
                        />
                      </td>
                      <td className="py-3.5 px-4 max-w-md">
                        <p className="text-xs font-extrabold uppercase tracking-wider text-[#0b3fd9]">{q.topic}</p>
                        <p className="font-bold text-[#17181a] mt-0.5">{q.textEn}</p>
                        <p className="text-xs text-[#17181a]/60 mt-0.5 truncate">{q.textHi || q.textGu || q.textMr}</p>
                      </td>
                      <td className="py-3.5 px-4 text-xs font-semibold text-[#17181a]/80 max-w-[200px]">
                        {q.keyIdeas}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`text-xs font-extrabold ${
                            q.difficulty === 'HARD'
                              ? 'text-rose-700'
                              : q.difficulty === 'MEDIUM'
                                ? 'text-amber-700'
                                : 'text-emerald-700'
                          }`}
                        >
                          {q.difficulty}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <Switch
                          checked={q.isPublished}
                          onChange={(v) => handleTogglePublish(q, v)}
                          ariaLabel={`Toggle publish for ${q.topic}`}
                        />
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEdit(q)}
                            aria-label="Edit question"
                            className="min-h-[38px] min-w-[38px] rounded-full border border-[#17181a] bg-white hover:bg-[#e0e9ff] flex items-center justify-center cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDuplicate(q)}
                            aria-label="Duplicate question"
                            className="min-h-[38px] min-w-[38px] rounded-full border border-[#17181a] bg-white hover:bg-[#e0e9ff] flex items-center justify-center cursor-pointer"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(q)}
                            aria-label="Delete question"
                            className="min-h-[38px] min-w-[38px] rounded-full border border-rose-700 bg-rose-50 text-rose-700 hover:bg-rose-100 flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Pagination page={data.page} totalPages={data.totalPages} total={data.total} onPageChange={setPage} />

      {/* Large Add/Edit Question Modal with 4 Language Tabs + AI Translate */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit question' : 'Add question'}
        subtitle="Enter question text and spoken model answer across all 4 languages."
        maxWidth="lg"
        footer={
          <>
            <Button
              variant="mist"
              size="admin"
              loading={translating}
              onClick={handleTranslateMissing}
              className="mr-auto"
            >
              <Languages className="w-4 h-4" /> Translate missing fields with AI
            </Button>
            <Button variant="outline" size="admin" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button variant="primary" size="admin" onClick={handleSave} loading={saving}>
              {editing ? 'Save question' : 'Create question'}
            </Button>
          </>
        }
      >
        <form onSubmit={handleSave} className="space-y-5">
          {formError && (
            <div className="rounded-2xl border-[1.5px] border-rose-700 bg-rose-50 px-4 py-2.5 text-sm font-bold text-rose-900">
              {formError}
            </div>
          )}

          {/* Metadata row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-1 space-y-1">
              <label className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">Topic *</label>
              <input
                type="text"
                value={form.topic}
                onChange={(e) => setForm({ ...form, topic: e.target.value })}
                placeholder="e.g. Chlorophyll role"
                className="w-full min-h-[44px] rounded-2xl border-[1.5px] border-[#17181a] bg-white px-3.5 text-sm font-semibold"
              />
            </div>
            <Select
              label="Difficulty"
              value={form.difficulty}
              onChange={(e) => setForm({ ...form, difficulty: e.target.value as Difficulty })}
              options={[
                { value: 'EASY', label: 'Easy' },
                { value: 'MEDIUM', label: 'Medium' },
                { value: 'HARD', label: 'Hard' },
              ]}
            />
            <div className="space-y-1">
              <label className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">Order</label>
              <input
                type="number"
                min={0}
                value={form.order}
                onChange={(e) => setForm({ ...form, order: Number(e.target.value) })}
                className="w-full min-h-[44px] rounded-2xl border-[1.5px] border-[#17181a] bg-white px-3.5 text-sm font-semibold"
              />
            </div>
          </div>

          <ChipInput
            label="Expected key ideas for AI grading *"
            value={form.keyIdeas}
            onChange={(next) => setForm({ ...form, keyIdeas: next })}
            placeholder="Type idea like 'sunlight' and press Enter..."
          />

          {/* 4-Language Tabs */}
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['en', 'English *'],
                  ['hi', 'हिन्दी'],
                  ['gu', 'ગુજરાતી'],
                  ['mr', 'मराठी'],
                ] as Array<[LangTab, string]>
              ).map(([code, label]) => {
                const active = langTab === code;
                const filled =
                  code === 'en'
                    ? Boolean(form.textEn.trim() && form.modelAnswerEn.trim())
                    : code === 'hi'
                      ? Boolean(form.textHi.trim() && form.modelAnswerHi.trim())
                      : code === 'gu'
                        ? Boolean(form.textGu.trim() && form.modelAnswerGu.trim())
                        : Boolean(form.textMr.trim() && form.modelAnswerMr.trim());
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setLangTab(code)}
                    className={`min-h-[40px] px-4 rounded-full border-[1.5px] border-[#17181a] text-sm font-bold cursor-pointer inline-flex items-center gap-1.5 ${
                      active ? 'bg-[#0b3fd9] text-white' : 'bg-white text-[#17181a] hover:bg-[#e0e9ff]'
                    }`}
                  >
                    {label}
                    {filled && <Check className="w-3.5 h-3.5" />}
                  </button>
                );
              })}
            </div>

            {langTab === 'en' && (
              <div className="space-y-3">
                <div className="space-y-1">
                  <label className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
                    Question (English) *
                  </label>
                  <textarea
                    rows={2}
                    value={form.textEn}
                    onChange={(e) => setForm({ ...form, textEn: e.target.value })}
                    className="w-full rounded-2xl border-[1.5px] border-[#17181a] bg-white p-3.5 text-sm font-semibold"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
                    Model answer / spoken explanation (English) *
                  </label>
                  <textarea
                    rows={2}
                    value={form.modelAnswerEn}
                    onChange={(e) => setForm({ ...form, modelAnswerEn: e.target.value })}
                    className="w-full rounded-2xl border-[1.5px] border-[#17181a] bg-white p-3.5 text-sm font-semibold"
                  />
                </div>
              </div>
            )}

            {langTab === 'hi' && (
              <div className="space-y-3">
                <div className="space-y-1">
                  <label className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
                    Question (हिन्दी)
                  </label>
                  <textarea
                    rows={2}
                    value={form.textHi}
                    onChange={(e) => setForm({ ...form, textHi: e.target.value })}
                    className="w-full rounded-2xl border-[1.5px] border-[#17181a] bg-white p-3.5 text-base font-semibold"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
                    Model answer (हिन्दी)
                  </label>
                  <textarea
                    rows={2}
                    value={form.modelAnswerHi}
                    onChange={(e) => setForm({ ...form, modelAnswerHi: e.target.value })}
                    className="w-full rounded-2xl border-[1.5px] border-[#17181a] bg-white p-3.5 text-base font-semibold"
                  />
                </div>
              </div>
            )}

            {langTab === 'gu' && (
              <div className="space-y-3">
                <div className="space-y-1">
                  <label className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
                    Question (ગુજરાતી)
                  </label>
                  <textarea
                    rows={2}
                    value={form.textGu}
                    onChange={(e) => setForm({ ...form, textGu: e.target.value })}
                    className="w-full rounded-2xl border-[1.5px] border-[#17181a] bg-white p-3.5 text-base font-semibold"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
                    Model answer (ગુજરાતી)
                  </label>
                  <textarea
                    rows={2}
                    value={form.modelAnswerGu}
                    onChange={(e) => setForm({ ...form, modelAnswerGu: e.target.value })}
                    className="w-full rounded-2xl border-[1.5px] border-[#17181a] bg-white p-3.5 text-base font-semibold"
                  />
                </div>
              </div>
            )}

            {langTab === 'mr' && (
              <div className="space-y-3">
                <div className="space-y-1">
                  <label className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
                    Question (मराठी)
                  </label>
                  <textarea
                    rows={2}
                    value={form.textMr}
                    onChange={(e) => setForm({ ...form, textMr: e.target.value })}
                    className="w-full rounded-2xl border-[1.5px] border-[#17181a] bg-white p-3.5 text-base font-semibold"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
                    Model answer (मराठी)
                  </label>
                  <textarea
                    rows={2}
                    value={form.modelAnswerMr}
                    onChange={(e) => setForm({ ...form, modelAnswerMr: e.target.value })}
                    className="w-full rounded-2xl border-[1.5px] border-[#17181a] bg-white p-3.5 text-base font-semibold"
                  />
                </div>
              </div>
            )}
          </div>

          <Switch
            checked={form.isPublished}
            onChange={(v) => setForm({ ...form, isPublished: v })}
            label="Published (visible to students)"
          />
        </form>
      </Modal>

      {/* AI Generate Modal */}
      <Modal
        open={genModalOpen}
        onClose={() => setGenModalOpen(false)}
        title="Generate questions with AI"
        subtitle="Gemini will draft new questions in all 4 languages. Nothing is saved until you accept each card."
        maxWidth="sm"
        footer={
          <>
            <Button variant="outline" size="admin" onClick={() => setGenModalOpen(false)} disabled={generating}>
              Cancel
            </Button>
            <Button variant="brand" size="admin" onClick={handleGenerateDrafts} loading={generating}>
              <Sparkles className="w-4 h-4" /> Generate drafts
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <label className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
            How many questions? (1–10)
          </label>
          <input
            type="number"
            min={1}
            max={10}
            value={genCount}
            onChange={(e) => setGenCount(Math.max(1, Math.min(10, Number(e.target.value) || 1)))}
            className="w-full min-h-[46px] rounded-2xl border-[1.5px] border-[#17181a] bg-white px-4 text-base font-bold tabular-nums"
          />
        </div>
      </Modal>

      {/* CSV Import Modal */}
      <Modal
        open={csvModalOpen}
        onClose={() => setCsvModalOpen(false)}
        title="Import questions from CSV"
        subtitle="Upload up to 500 rows (max 1MB). Preview errors before confirming import."
        maxWidth="lg"
        footer={
          <>
            <Button variant="outline" size="admin" onClick={downloadSampleCsv} className="mr-auto">
              <Download className="w-4 h-4" /> Sample CSV template
            </Button>
            <Button variant="outline" size="admin" onClick={() => setCsvModalOpen(false)} disabled={csvBusy}>
              Close
            </Button>
            <Button
              variant="brand"
              size="admin"
              disabled={!csvPreview || csvPreview.errorCount > 0 || csvPreview.validCount === 0}
              loading={csvBusy}
              onClick={handleCsvCommit}
            >
              Confirm import ({csvPreview?.validCount ?? 0})
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleCsvDryRun(f);
            }}
            className="block w-full text-sm font-semibold file:mr-4 file:py-2.5 file:px-4 file:rounded-full file:border-[1.5px] file:border-[#17181a] file:bg-[#e0e9ff] file:text-[#0b3fd9] file:font-bold cursor-pointer"
          />

          {csvPreview && (
            <div className="space-y-3">
              <div className="flex items-center gap-4 text-sm font-bold">
                <span>Total rows: {csvPreview.totalRows}</span>
                <span className="text-emerald-700">Valid: {csvPreview.validCount}</span>
                <span className={csvPreview.errorCount > 0 ? 'text-rose-700' : 'text-[#17181a]/60'}>
                  Errors: {csvPreview.errorCount}
                </span>
              </div>

              <div className="max-h-64 overflow-y-auto rounded-2xl border-[1.5px] border-[#17181a] bg-white">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#fffde8] border-b border-[#17181a]/20 sticky top-0">
                    <tr>
                      <th className="py-2 px-3">Row</th>
                      <th className="py-2 px-3">Topic</th>
                      <th className="py-2 px-3">Question (EN)</th>
                      <th className="py-2 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#17181a]/10">
                    {csvPreview.rows.map((r) => (
                      <tr key={r.rowNumber} className={r.valid ? '' : 'bg-rose-50'}>
                        <td className="py-2 px-3 font-mono font-bold">{r.rowNumber}</td>
                        <td className="py-2 px-3 font-bold">{r.data.topic || '—'}</td>
                        <td className="py-2 px-3 truncate max-w-[240px]">{r.data.textEn || '—'}</td>
                        <td className="py-2 px-3 font-bold">
                          {r.valid ? (
                            <span className="text-emerald-700">Valid</span>
                          ) : (
                            <span className="text-rose-700">{r.errors.join('; ')}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleSingleDelete}
        loading={deleting}
        title="Delete this question?"
        description={`"${deleteTarget?.textEn ?? ''}" will be permanently removed.`}
        confirmLabel="Delete"
      />

      <ConfirmDialog
        open={bulkDeleteOpen}
        onClose={() => setBulkDeleteOpen(false)}
        onConfirm={() => handleBulk('delete')}
        loading={bulkBusy}
        title={`Delete ${selectedIds.length} selected question(s)?`}
        description="This action permanently deletes the selected questions and cannot be undone."
        confirmLabel="Delete selected"
      />
    </div>
  );
}
