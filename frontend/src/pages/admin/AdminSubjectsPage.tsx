import React, { useCallback, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiRequest, ApiError } from '../../lib/api.ts';
import type { PaginatedResponse, StandardItem, SubjectItem } from '../../types.ts';
import { SUBJECT_COLORS, SUBJECT_ICONS, SubjectIconBadge } from '../../components/ui/Avatar.tsx';
import { Button } from '../../components/ui/Button.tsx';
import { Card } from '../../components/ui/Card.tsx';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.tsx';
import { Pagination, Select, Switch, TableSkeleton } from '../../components/ui/Controls.tsx';
import { Modal } from '../../components/ui/Modal.tsx';
import { useToast } from '../../components/ui/Toast.tsx';

interface SubjectForm {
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

export function AdminSubjectsPage() {
  const { adminToken } = useAuth();
  const { toast } = useToast();

  const [standards, setStandards] = useState<StandardItem[]>([]);
  const [filterStdId, setFilterStdId] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [data, setData] = useState<PaginatedResponse<SubjectItem>>({
    items: [],
    total: 0,
    page: 1,
    limit: 20,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SubjectItem | null>(null);
  const [form, setForm] = useState<SubjectForm>({
    standardId: '',
    order: 1,
    nameEn: '',
    nameHi: '',
    nameGu: '',
    nameMr: '',
    icon: 'BookOpen',
    color: 'blue',
    isPublished: true,
  });
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<SubjectItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!adminToken) return;
    apiRequest<PaginatedResponse<StandardItem>>('/api/admin/standards?limit=100', { token: adminToken })
      .then((res) => setStandards(res.items))
      .catch(() => setStandards([]));
  }, [adminToken]);

  const fetchList = useCallback(async () => {
    if (!adminToken) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (filterStdId) params.set('standardId', filterStdId);
      if (search.trim()) params.set('q', search.trim());
      const res = await apiRequest<PaginatedResponse<SubjectItem>>(`/api/admin/subjects?${params}`, {
        token: adminToken,
      });
      setData(res);
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed to load subjects', 'error');
    } finally {
      setLoading(false);
    }
  }, [adminToken, page, filterStdId, search, toast]);

  useEffect(() => {
    fetchList();
  }, [fetchList]);

  const openAdd = () => {
    setEditing(null);
    setForm({
      standardId: filterStdId || standards[0]?.id || '',
      order: data.total + 1,
      nameEn: '',
      nameHi: '',
      nameGu: '',
      nameMr: '',
      icon: 'BookOpen',
      color: 'blue',
      isPublished: true,
    });
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (item: SubjectItem) => {
    setEditing(item);
    setForm({
      standardId: item.standardId,
      order: item.order,
      nameEn: item.nameEn,
      nameHi: item.nameHi,
      nameGu: item.nameGu,
      nameMr: item.nameMr,
      icon: item.icon,
      color: item.color,
      isPublished: item.isPublished,
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.standardId || !form.nameEn.trim() || !form.nameHi.trim() || !form.nameGu.trim() || !form.nameMr.trim()) {
      setFormError('Select a standard and fill names in all 4 languages.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      if (editing) {
        await apiRequest(`/api/admin/subjects/${editing.id}`, {
          method: 'PATCH',
          token: adminToken,
          body: form,
        });
        toast('Subject updated');
      } else {
        await apiRequest('/api/admin/subjects', {
          method: 'POST',
          token: adminToken,
          body: form,
        });
        toast('Subject created');
      }
      setModalOpen(false);
      fetchList();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Could not save subject');
    } finally {
      setSaving(false);
    }
  };

  const togglePublish = async (item: SubjectItem, next: boolean) => {
    try {
      await apiRequest(`/api/admin/subjects/${item.id}`, {
        method: 'PATCH',
        token: adminToken,
        body: { isPublished: next },
      });
      toast(next ? 'Subject published' : 'Subject unpublished');
      fetchList();
    } catch {
      toast('Failed to update status', 'error');
    }
  };

  const handleReorder = async (index: number, dir: -1 | 1) => {
    const targetIdx = index + dir;
    if (targetIdx < 0 || targetIdx >= data.items.length) return;
    const reordered = [...data.items];
    [reordered[index], reordered[targetIdx]] = [reordered[targetIdx], reordered[index]];
    try {
      await apiRequest('/api/admin/subjects/reorder', {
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
      await apiRequest(`/api/admin/subjects/${deleteTarget.id}`, {
        method: 'DELETE',
        token: adminToken,
      });
      toast('Subject deleted');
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
          <h1 className="text-3xl font-extrabold tracking-tight text-[#17181a]">Subjects</h1>
        </div>
        <Button variant="primary" size="admin" onClick={openAdd}>
          <Plus className="w-4 h-4" /> Add subject
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-56">
          <Select
            label="Filter by standard"
            value={filterStdId}
            onChange={(e) => {
              setFilterStdId(e.target.value);
              setPage(1);
            }}
            placeholder="All standards"
            options={standards.map((s) => ({ value: s.id, label: s.nameEn }))}
          />
        </div>
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-4 h-4 text-[#17181a]/50 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search subjects..."
            className="w-full min-h-[44px] rounded-full border-[1.5px] border-[#17181a] bg-white pl-10 pr-4 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#0b3fd9]"
          />
        </div>
      </div>

      {/* Table */}
      {loading ? (
        <TableSkeleton rows={5} cols={6} />
      ) : data.items.length === 0 ? (
        <Card surface="white" padding="lg" className="text-center space-y-3">
          <p className="text-base font-bold text-[#17181a]">No subjects found.</p>
          <Button variant="brand" size="admin" onClick={openAdd}>
            <Plus className="w-4 h-4" /> Add subject
          </Button>
        </Card>
      ) : (
        <div className="rounded-[24px] border-[1.5px] border-[#17181a] bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#fffde8] border-b-[1.5px] border-[#17181a]">
                <tr className="text-xs font-extrabold uppercase tracking-wider text-[#17181a]/75">
                  <th className="py-3.5 px-4">Order</th>
                  <th className="py-3.5 px-4">Subject</th>
                  <th className="py-3.5 px-4">Standard</th>
                  <th className="py-3.5 px-4 text-right">Chapters</th>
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
                      <div className="flex items-center gap-3">
                        <SubjectIconBadge icon={item.icon} color={item.color} size="sm" />
                        <div>
                          <p className="font-extrabold text-[#17181a]">{item.nameEn}</p>
                          <p className="text-xs text-[#17181a]/65">
                            {item.nameHi} · {item.nameGu} · {item.nameMr}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-semibold">{item.standardNameEn}</td>
                    <td className="py-3.5 px-4 text-right font-bold tabular-nums">{item.chapterCount ?? 0}</td>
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

      {/* Add/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit subject' : 'Add subject'}
        footer={
          <>
            <Button variant="outline" size="admin" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button variant="primary" size="admin" onClick={handleSave} loading={saving}>
              {editing ? 'Save changes' : 'Create subject'}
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
              label="Standard *"
              value={form.standardId}
              onChange={(e) => setForm({ ...form, standardId: e.target.value })}
              placeholder="Choose standard"
              options={standards.map((s) => ({ value: s.id, label: s.nameEn }))}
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

          {/* Icon picker */}
          <div className="space-y-2">
            <p className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">Icon</p>
            <div className="flex flex-wrap gap-2">
              {SUBJECT_ICONS.map(({ name, Icon }) => {
                const active = form.icon === name;
                return (
                  <button
                    key={name}
                    type="button"
                    onClick={() => setForm({ ...form, icon: name })}
                    aria-label={name}
                    className={`w-11 h-11 rounded-xl border-[1.5px] border-[#17181a] flex items-center justify-center cursor-pointer ${
                      active ? 'bg-[#0b3fd9] text-white' : 'bg-white text-[#17181a] hover:bg-[#e0e9ff]'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Color picker */}
          <div className="space-y-2">
            <p className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">Color</p>
            <div className="flex flex-wrap gap-2">
              {SUBJECT_COLORS.map((c) => {
                const active = form.color === c.name;
                return (
                  <button
                    key={c.name}
                    type="button"
                    onClick={() => setForm({ ...form, color: c.name })}
                    className={`min-h-[38px] px-3.5 rounded-full border-[1.5px] border-[#17181a] text-xs font-bold capitalize cursor-pointer ${c.bg} ${c.text} ${
                      active ? 'ring-2 ring-[#0b3fd9] ring-offset-2' : ''
                    }`}
                  >
                    {c.name}
                  </button>
                );
              })}
            </div>
          </div>

          <Switch
            checked={form.isPublished}
            onChange={(v) => setForm({ ...form, isPublished: v })}
            label="Published (visible to students)"
          />
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title={`Delete "${deleteTarget?.nameEn}"?`}
        description="Tip: Unpublishing hides the subject from students without erasing its data."
        cascadeWarning={
          deleteTarget
            ? `This will permanently delete ${deleteTarget.chapterCount ?? 0} chapter(s) and ${deleteTarget.questionCount ?? 0} question(s).`
            : undefined
        }
        confirmLabel="Delete permanently"
      />
    </div>
  );
}
