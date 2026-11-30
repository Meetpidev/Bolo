import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowDown, ArrowUp, BookOpen, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiRequest, ApiError } from '../../lib/api.ts';
import type { ChapterItem, PaginatedResponse, StandardItem, SubjectItem } from '../../types.ts';
import { Button } from '../../components/ui/Button.tsx';
import { Card } from '../../components/ui/Card.tsx';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.tsx';
import { Pagination, Select, Switch, TableSkeleton } from '../../components/ui/Controls.tsx';
import { Modal } from '../../components/ui/Modal.tsx';
import { useToast } from '../../components/ui/Toast.tsx';

interface ChapterForm {
  subjectId: string;
  order: number;
  nameEn: string;
  nameHi: string;
  nameGu: string;
  nameMr: string;
  descriptionEn: string;
  isPublished: boolean;
  requireLesson: boolean;
}

function lessonStatusChip(status?: ChapterItem['lessonStatus']) {
  if (status === 'PUBLISHED') {
    return { label: 'Published', cls: 'bg-emerald-100 text-emerald-900 border-emerald-700' };
  }
  if (status === 'IN_REVIEW') {
    return { label: 'In review', cls: 'bg-amber-100 text-amber-950 border-amber-700' };
  }
  if (status === 'DRAFT') {
    return { label: 'Draft', cls: 'bg-[#e0e9ff] text-[#0b3fd9] border-[#0b3fd9]' };
  }
  return { label: 'None', cls: 'bg-[#fbf8ef] text-[#17181a]/70 border-[#17181a]/30' };
}

export function AdminChaptersPage() {
  const navigate = useNavigate();
  const { adminToken } = useAuth();
  const { toast } = useToast();

  const [standards, setStandards] = useState<StandardItem[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [allSubjects, setAllSubjects] = useState<SubjectItem[]>([]);

  const [filterStdId, setFilterStdId] = useState('');
  const [filterSubId, setFilterSubId] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [data, setData] = useState<PaginatedResponse<ChapterItem>>({
    items: [],
    total: 0,
    page: 1,
    limit: 20,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ChapterItem | null>(null);
  const [form, setForm] = useState<ChapterForm>({
    subjectId: '',
    order: 1,
    nameEn: '',
    nameHi: '',
    nameGu: '',
    nameMr: '',
    descriptionEn: '',
    isPublished: true,
    requireLesson: false,
  });
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<ChapterItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!adminToken) return;
    Promise.all([
      apiRequest<PaginatedResponse<StandardItem>>('/api/admin/standards?limit=100', { token: adminToken }),
      apiRequest<PaginatedResponse<SubjectItem>>('/api/admin/subjects?limit=100', { token: adminToken }),
    ])
      .then(([stdRes, subRes]) => {
        setStandards(stdRes.items);
        setAllSubjects(subRes.items);
        setSubjects(subRes.items);
      })
      .catch(() => {
        // ignore
      });
  }, [adminToken]);

  useEffect(() => {
    if (!filterStdId) {
      setSubjects(allSubjects);
    } else {
      const filtered = allSubjects.filter((s) => s.standardId === filterStdId);
      setSubjects(filtered);
      if (filterSubId && !filtered.some((s) => s.id === filterSubId)) {
        setFilterSubId('');
      }
    }
  }, [filterStdId, allSubjects, filterSubId]);

  const fetchList = useCallback(async () => {
    if (!adminToken) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (filterStdId) params.set('standardId', filterStdId);
      if (filterSubId) params.set('subjectId', filterSubId);
      if (search.trim()) params.set('q', search.trim());
      const res = await apiRequest<PaginatedResponse<ChapterItem>>(`/api/admin/chapters?${params}`, {
        token: adminToken,
      });
      setData(res);
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed to load chapters', 'error');
    } finally {
      setLoading(false);
    }
  }, [adminToken, page, filterStdId, filterSubId, search, toast]);

  useEffect(() => {
    fetchList();
  }, [fetchList]);

  const openAdd = () => {
    setEditing(null);
    setForm({
      subjectId: filterSubId || subjects[0]?.id || '',
      order: data.total + 1,
      nameEn: '',
      nameHi: '',
      nameGu: '',
      nameMr: '',
      descriptionEn: '',
      isPublished: true,
      requireLesson: false,
    });
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (item: ChapterItem) => {
    setEditing(item);
    setForm({
      subjectId: item.subjectId,
      order: item.order,
      nameEn: item.nameEn,
      nameHi: item.nameHi,
      nameGu: item.nameGu,
      nameMr: item.nameMr,
      descriptionEn: item.descriptionEn ?? '',
      isPublished: item.isPublished,
      requireLesson: Boolean(item.requireLesson),
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.subjectId || !form.nameEn.trim() || !form.nameHi.trim() || !form.nameGu.trim() || !form.nameMr.trim()) {
      setFormError('Select a subject and enter chapter names in all 4 languages.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      const payload = {
        ...form,
        descriptionEn: form.descriptionEn.trim() || null,
      };
      if (editing) {
        await apiRequest(`/api/admin/chapters/${editing.id}`, {
          method: 'PATCH',
          token: adminToken,
          body: payload,
        });
        toast('Chapter updated');
      } else {
        await apiRequest('/api/admin/chapters', {
          method: 'POST',
          token: adminToken,
          body: payload,
        });
        toast('Chapter created');
      }
      setModalOpen(false);
      fetchList();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const togglePublish = async (item: ChapterItem, next: boolean) => {
    try {
      await apiRequest(`/api/admin/chapters/${item.id}`, {
        method: 'PATCH',
        token: adminToken,
        body: { isPublished: next },
      });
      toast(next ? 'Chapter published' : 'Chapter unpublished');
      fetchList();
    } catch {
      toast('Failed to update publish state', 'error');
    }
  };

  const handleReorder = async (index: number, dir: -1 | 1) => {
    const targetIdx = index + dir;
    if (targetIdx < 0 || targetIdx >= data.items.length) return;
    const reordered = [...data.items];
    [reordered[index], reordered[targetIdx]] = [reordered[targetIdx], reordered[index]];
    try {
      await apiRequest('/api/admin/chapters/reorder', {
        method: 'POST',
        token: adminToken,
        body: { ids: reordered.map((x) => x.id) },
      });
      fetchList();
    } catch {
      toast('Reorder failed', 'error');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/api/admin/chapters/${deleteTarget.id}`, {
        method: 'DELETE',
        token: adminToken,
      });
      toast('Chapter deleted');
      setDeleteTarget(null);
      fetchList();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Delete failed', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">Curriculum</p>
          <h1 className="text-3xl font-extrabold tracking-tight text-[#17181a]">Chapters</h1>
        </div>
        <Button variant="primary" size="admin" onClick={openAdd}>
          <Plus className="w-4 h-4" /> Add chapter
        </Button>
      </div>

      {/* Cascading filters */}
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-48">
          <Select
            label="Standard"
            value={filterStdId}
            onChange={(e) => {
              setFilterStdId(e.target.value);
              setPage(1);
            }}
            placeholder="All standards"
            options={standards.map((s) => ({ value: s.id, label: s.nameEn }))}
          />
        </div>
        <div className="w-52">
          <Select
            label="Subject"
            value={filterSubId}
            onChange={(e) => {
              setFilterSubId(e.target.value);
              setPage(1);
            }}
            placeholder="All subjects"
            options={subjects.map((s) => ({ value: s.id, label: `${s.nameEn} (${s.standardNameEn ?? ''})` }))}
          />
        </div>
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="w-4 h-4 text-[#17181a]/50 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search chapters..."
            className="w-full min-h-[44px] rounded-full border-[1.5px] border-[#17181a] bg-white pl-10 pr-4 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#0b3fd9]"
          />
        </div>
      </div>

      {/* Table */}
      {loading ? (
        <TableSkeleton rows={5} cols={6} />
      ) : data.items.length === 0 ? (
        <Card surface="white" padding="lg" className="text-center space-y-3">
          <p className="text-base font-bold text-[#17181a]">No chapters match these filters.</p>
          <Button variant="brand" size="admin" onClick={openAdd}>
            <Plus className="w-4 h-4" /> Add chapter
          </Button>
        </Card>
      ) : (
        <div className="rounded-[24px] border-[1.5px] border-[#17181a] bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#fffde8] border-b-[1.5px] border-[#17181a]">
                <tr className="text-xs font-extrabold uppercase tracking-wider text-[#17181a]/75">
                  <th className="py-3.5 px-4">Order</th>
                  <th className="py-3.5 px-4">Chapter</th>
                  <th className="py-3.5 px-4">Standard / Subject</th>
                  <th className="py-3.5 px-4">Lesson</th>
                  <th className="py-3.5 px-4 text-right">Questions</th>
                  <th className="py-3.5 px-4">Published</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#17181a]/10">
                {data.items.map((item, idx) => (
                  <tr key={item.id} className="hover:bg-[#fbf8ef]/70">
                    <td className="py-3.5 px-4 tabular-nums">
                      <div className="flex items-center gap-1">
                        <span className="font-bold w-6">{item.order}</span>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleReorder(idx, -1)}
                          aria-label="Move up"
                          className="p-1 rounded-lg hover:bg-[#e0e9ff] disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === data.items.length - 1}
                          onClick={() => handleReorder(idx, 1)}
                          aria-label="Move down"
                          className="p-1 rounded-lg hover:bg-[#e0e9ff] disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-extrabold text-[#17181a]">{item.nameEn}</p>
                      <p className="text-xs text-[#17181a]/65">
                        {item.nameHi} · {item.nameGu} · {item.nameMr}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-xs font-semibold text-[#17181a]/75">
                      {item.standardNameEn} / {item.subjectNameEn}
                    </td>
                    <td className="py-3.5 px-4">
                      {(() => {
                        const chip = lessonStatusChip(item.lessonStatus);
                        return (
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-extrabold ${chip.cls}`}
                            >
                              {chip.label}
                            </span>
                            <button
                              type="button"
                              onClick={() => navigate(`/admin/chapters/${item.id}/lesson`)}
                              className="inline-flex items-center gap-1 rounded-full border border-[#17181a] bg-[#fffde8] hover:bg-[#e0e9ff] px-3 py-1 text-xs font-extrabold text-[#17181a] cursor-pointer"
                            >
                              <BookOpen className="w-3.5 h-3.5 text-[#0b3fd9]" />
                              Open Lesson Studio
                            </button>
                          </div>
                        );
                      })()}
                    </td>
                    <td className="py-3.5 px-4 text-right font-extrabold tabular-nums">{item.questionCount ?? 0}</td>
                    <td className="py-3.5 px-4">
                      <Switch
                        checked={item.isPublished}
                        onChange={(v) => togglePublish(item, v)}
                        ariaLabel={`Toggle publish for ${item.nameEn}`}
                      />
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          aria-label={`Edit ${item.nameEn}`}
                          className="min-h-[38px] min-w-[38px] rounded-full border border-[#17181a] bg-white hover:bg-[#e0e9ff] flex items-center justify-center cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          aria-label={`Delete ${item.nameEn}`}
                          className="min-h-[38px] min-w-[38px] rounded-full border border-rose-700 bg-rose-50 text-rose-700 hover:bg-rose-100 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Pagination page={data.page} totalPages={data.totalPages} total={data.total} onPageChange={setPage} />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit chapter' : 'Add chapter'}
        footer={
          <>
            <Button variant="outline" size="admin" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button variant="primary" size="admin" onClick={handleSave} loading={saving}>
              {editing ? 'Save changes' : 'Create chapter'}
            </Button>
          </>
        }
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="rounded-2xl border-[1.5px] border-rose-700 bg-rose-50 px-4 py-2.5 text-sm font-bold text-rose-900">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Subject *"
              value={form.subjectId}
              onChange={(e) => setForm({ ...form, subjectId: e.target.value })}
              placeholder="Choose subject"
              options={allSubjects.map((s) => ({ value: s.id, label: `${s.standardNameEn} — ${s.nameEn}` }))}
            />
            <div className="space-y-1.5">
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(
              [
                ['nameEn', 'English name *'],
                ['nameHi', 'Hindi name (हिन्दी) *'],
                ['nameGu', 'Gujarati name (ગુજરાતી) *'],
                ['nameMr', 'Marathi name (मराठी) *'],
              ] as const
            ).map(([field, label]) => (
              <div key={field} className="space-y-1">
                <label className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">{label}</label>
                <input
                  type="text"
                  value={form[field]}
                  onChange={(e) => setForm({ ...form, [field]: e.target.value })}
                  className="w-full min-h-[44px] rounded-2xl border-[1.5px] border-[#17181a] bg-white px-3.5 text-sm font-semibold"
                />
              </div>
            ))}
          </div>

          <div className="space-y-1">
            <label className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
              Description (English, optional)
            </label>
            <textarea
              rows={2}
              value={form.descriptionEn}
              onChange={(e) => setForm({ ...form, descriptionEn: e.target.value })}
              placeholder="Short syllabus summary used by AI question generator..."
              className="w-full rounded-2xl border-[1.5px] border-[#17181a] bg-white p-3.5 text-sm font-medium"
            />
          </div>

          <div className="space-y-3">
            <Switch
              checked={form.isPublished}
              onChange={(v) => setForm({ ...form, isPublished: v })}
              label="Published (visible to students)"
            />
            <Switch
              checked={form.requireLesson}
              onChange={(v) => setForm({ ...form, requireLesson: v })}
              label="Require lesson before quiz (students finish Learn Mode first)"
            />
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title={`Delete "${deleteTarget?.nameEn}"?`}
        description="Tip: Consider unpublishing instead so student history stays intact."
        cascadeWarning={
          deleteTarget
            ? `This will permanently delete ${deleteTarget.questionCount ?? 0} question(s) in this chapter.`
            : undefined
        }
        confirmLabel="Delete permanently"
      />
    </div>
  );
}
