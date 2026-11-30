import React, { useCallback, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiRequest, ApiError } from '../../lib/api.ts';
import type { PaginatedResponse, StandardItem } from '../../types.ts';
import { Button } from '../../components/ui/Button.tsx';
import { Card } from '../../components/ui/Card.tsx';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.tsx';
import { Pagination, Switch, TableSkeleton } from '../../components/ui/Controls.tsx';
import { Modal } from '../../components/ui/Modal.tsx';
import { useToast } from '../../components/ui/Toast.tsx';

interface StandardFormState {
  key: string;
  order: number;
  nameEn: string;
  nameHi: string;
  nameGu: string;
  nameMr: string;
  isPublished: boolean;
}

const EMPTY_FORM: StandardFormState = {
  key: '',
  order: 1,
  nameEn: '',
  nameHi: '',
  nameGu: '',
  nameMr: '',
  isPublished: true,
};

export function AdminStandardsPage() {
  const { adminToken } = useAuth();
  const { toast } = useToast();

  const [data, setData] = useState<PaginatedResponse<StandardItem>>({
    items: [],
    total: 0,
    page: 1,
    limit: 20,
    totalPages: 1,
  });
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StandardItem | null>(null);
  const [form, setForm] = useState<StandardFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<StandardItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchList = useCallback(async () => {
    if (!adminToken) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (search.trim()) params.set('q', search.trim());
      const res = await apiRequest<PaginatedResponse<StandardItem>>(`/api/admin/standards?${params}`, {
        token: adminToken,
      });
      setData(res);
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed to load standards', 'error');
    } finally {
      setLoading(false);
    }
  }, [adminToken, page, search, toast]);

  useEffect(() => {
    fetchList();
  }, [fetchList]);

  const openAdd = () => {
    setEditing(null);
    setForm({ ...EMPTY_FORM, order: data.total + 1 });
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (item: StandardItem) => {
    setEditing(item);
    setForm({
      key: item.key,
      order: item.order,
      nameEn: item.nameEn,
      nameHi: item.nameHi,
      nameGu: item.nameGu,
      nameMr: item.nameMr,
      isPublished: item.isPublished,
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.key.trim() || !form.nameEn.trim() || !form.nameHi.trim() || !form.nameGu.trim() || !form.nameMr.trim()) {
      setFormError('Please fill the key and names in all 4 languages.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      if (editing) {
        await apiRequest(`/api/admin/standards/${editing.id}`, {
          method: 'PATCH',
          token: adminToken,
          body: form,
        });
        toast('Standard updated');
      } else {
        await apiRequest('/api/admin/standards', {
          method: 'POST',
          token: adminToken,
          body: form,
        });
        toast('Standard created');
      }
      setModalOpen(false);
      fetchList();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Could not save standard');
    } finally {
      setSaving(false);
    }
  };

  const togglePublish = async (item: StandardItem, next: boolean) => {
    try {
      await apiRequest(`/api/admin/standards/${item.id}`, {
        method: 'PATCH',
        token: adminToken,
        body: { isPublished: next },
      });
      toast(next ? 'Standard published' : 'Standard unpublished (hidden from students)');
      fetchList();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed to update status', 'error');
    }
  };

  const handleReorder = async (index: number, dir: -1 | 1) => {
    const targetIdx = index + dir;
    if (targetIdx < 0 || targetIdx >= data.items.length) return;
    const reordered = [...data.items];
    [reordered[index], reordered[targetIdx]] = [reordered[targetIdx], reordered[index]];
    try {
      await apiRequest('/api/admin/standards/reorder', {
        method: 'POST',
        token: adminToken,
        body: { ids: reordered.map((x) => x.id) },
      });
      fetchList();
    } catch {
      toast('Failed to reorder', 'error');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/api/admin/standards/${deleteTarget.id}`, {
        method: 'DELETE',
        token: adminToken,
      });
      toast('Standard deleted');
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
          <h1 className="text-3xl font-extrabold tracking-tight text-[#17181a]">Standards</h1>
        </div>
        <Button variant="primary" size="admin" onClick={openAdd}>
          <Plus className="w-4 h-4" /> Add standard
        </Button>
      </div>

      {/* Search bar */}
      <div className="relative max-w-sm">
        <Search className="w-4 h-4 text-[#17181a]/50 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Search standards..."
          className="w-full min-h-[44px] rounded-full border-[1.5px] border-[#17181a] bg-white pl-10 pr-4 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#0b3fd9]"
        />
      </div>

      {/* Table */}
      {loading ? (
        <TableSkeleton rows={5} cols={6} />
      ) : data.items.length === 0 ? (
        <Card surface="white" padding="lg" className="text-center space-y-3">
          <p className="text-base font-bold text-[#17181a]">No standards found.</p>
          <Button variant="brand" size="admin" onClick={openAdd}>
            <Plus className="w-4 h-4" /> Add your first standard
          </Button>
        </Card>
      ) : (
        <div className="rounded-[24px] border-[1.5px] border-[#17181a] bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#fffde8] border-b-[1.5px] border-[#17181a]">
                <tr className="text-xs font-extrabold uppercase tracking-wider text-[#17181a]/75">
                  <th className="py-3.5 px-4">Order</th>
                  <th className="py-3.5 px-4">Key</th>
                  <th className="py-3.5 px-4">Names (EN / HI / GU / MR)</th>
                  <th className="py-3.5 px-4 text-right">Subjects</th>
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
                    <td className="py-3.5 px-4 font-mono text-xs font-bold">{item.key}</td>
                    <td className="py-3.5 px-4">
                      <p className="font-extrabold text-[#17181a]">{item.nameEn}</p>
                      <p className="text-xs text-[#17181a]/65">
                        {item.nameHi} · {item.nameGu} · {item.nameMr}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-right font-bold tabular-nums">{item.subjectCount ?? 0}</td>
                    <td className="py-3.5 px-4">
                      <Switch
                        checked={item.isPublished}
                        onChange={(next) => togglePublish(item, next)}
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
        title={editing ? 'Edit standard' : 'Add standard'}
        subtitle="Enter the standard name in all 4 languages."
        footer={
          <>
            <Button variant="outline" size="admin" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button variant="primary" size="admin" onClick={handleSave} loading={saving}>
              {editing ? 'Save changes' : 'Create standard'}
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
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">Key *</label>
              <input
                type="text"
                value={form.key}
                onChange={(e) => setForm({ ...form, key: e.target.value })}
                placeholder="e.g. 8, 10, NIOS"
                className="w-full min-h-[44px] rounded-2xl border-[1.5px] border-[#17181a] bg-white px-3.5 text-sm font-semibold"
              />
            </div>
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

          {(
            [
              ['nameEn', 'English name *', 'Class 8'],
              ['nameHi', 'Hindi name (हिन्दी) *', 'कक्षा 8'],
              ['nameGu', 'Gujarati name (ગુજરાતી) *', 'ધોરણ 8'],
              ['nameMr', 'Marathi name (मराठी) *', 'इयत्ता 8'],
            ] as const
          ).map(([field, label, ph]) => (
            <div key={field} className="space-y-1">
              <label className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">{label}</label>
              <input
                type="text"
                value={form[field]}
                onChange={(e) => setForm({ ...form, [field]: e.target.value })}
                placeholder={ph}
                className="w-full min-h-[44px] rounded-2xl border-[1.5px] border-[#17181a] bg-white px-3.5 text-sm font-semibold"
              />
            </div>
          ))}

          <div className="pt-1">
            <Switch
              checked={form.isPublished}
              onChange={(v) => setForm({ ...form, isPublished: v })}
              label="Published (visible to students)"
            />
          </div>
        </form>
      </Modal>

      {/* Cascade Delete Confirm */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title={`Delete "${deleteTarget?.nameEn}"?`}
        description="Tip: Consider toggling Published off instead of permanently deleting."
        cascadeWarning={
          deleteTarget
            ? `This will permanently delete ${deleteTarget.subjectCount ?? 0} subject(s), ${deleteTarget.chapterCount ?? 0} chapter(s), and ${deleteTarget.questionCount ?? 0} question(s).`
            : undefined
        }
        confirmLabel="Delete permanently"
      />
    </div>
  );
}
