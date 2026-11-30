import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Flame, KeyRound, Search, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiRequest, ApiError } from '../../lib/api.ts';
import type { PaginatedResponse, StandardItem, StudentListItem } from '../../types.ts';
import { Avatar } from '../../components/ui/Avatar.tsx';
import { Button } from '../../components/ui/Button.tsx';
import { Card } from '../../components/ui/Card.tsx';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.tsx';
import { Pagination, Select, TableSkeleton } from '../../components/ui/Controls.tsx';
import { Modal } from '../../components/ui/Modal.tsx';
import { useToast } from '../../components/ui/Toast.tsx';

export function AdminStudentsPage() {
  const navigate = useNavigate();
  const { adminToken } = useAuth();
  const { toast } = useToast();

  const [standards, setStandards] = useState<StandardItem[]>([]);
  const [stdFilter, setStdFilter] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [data, setData] = useState<PaginatedResponse<StudentListItem>>({
    items: [],
    total: 0,
    page: 1,
    limit: 20,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);

  const [pinResult, setPinResult] = useState<{ studentName: string; newPin: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StudentListItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!adminToken) return;
    apiRequest<PaginatedResponse<StandardItem>>('/api/admin/standards?limit=100', { token: adminToken })
      .then((res) => setStandards(res.items))
      .catch(() => {});
  }, [adminToken]);

  const fetchList = useCallback(async () => {
    if (!adminToken) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (stdFilter) params.set('standardId', stdFilter);
      if (search.trim()) params.set('q', search.trim());
      const res = await apiRequest<PaginatedResponse<StudentListItem>>(`/api/admin/students?${params}`, {
        token: adminToken,
      });
      setData(res);
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed to load students', 'error');
    } finally {
      setLoading(false);
    }
  }, [adminToken, page, stdFilter, search, toast]);

  useEffect(() => {
    fetchList();
  }, [fetchList]);

  const handleResetPin = async (student: StudentListItem) => {
    try {
      const res = await apiRequest<{ newPin: string }>(`/api/admin/students/${student.id}/reset-pin`, {
        method: 'POST',
        token: adminToken,
      });
      setPinResult({ studentName: student.name, newPin: res.newPin });
    } catch {
      toast('Could not reset PIN', 'error');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/api/admin/students/${deleteTarget.id}`, {
        method: 'DELETE',
        token: adminToken,
      });
      toast('Student profile deleted');
      setDeleteTarget(null);
      fetchList();
    } catch {
      toast('Delete failed', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">Learners</p>
        <h1 className="text-3xl font-extrabold tracking-tight text-[#17181a]">Students</h1>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="w-52">
          <Select
            label="Standard"
            value={stdFilter}
            onChange={(e) => {
              setStdFilter(e.target.value);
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
            placeholder="Search student name..."
            className="w-full min-h-[44px] rounded-full border-[1.5px] border-[#17181a] bg-white pl-10 pr-4 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#0b3fd9]"
          />
        </div>
      </div>

      {loading ? (
        <TableSkeleton rows={5} cols={6} />
      ) : data.items.length === 0 ? (
        <Card surface="white" padding="lg" className="text-center">
          <p className="text-base font-bold text-[#17181a]">No students registered yet.</p>
          <p className="text-sm text-[#17181a]/65 mt-1">
            Learners who sign up on the student app will appear here automatically.
          </p>
        </Card>
      ) : (
        <div className="rounded-[24px] border-[1.5px] border-[#17181a] bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#fffde8] border-b-[1.5px] border-[#17181a]">
                <tr className="text-xs font-extrabold uppercase tracking-wider text-[#17181a]/75">
                  <th className="py-3.5 px-4">Student</th>
                  <th className="py-3.5 px-4">Standard</th>
                  <th className="py-3.5 px-4">Language</th>
                  <th className="py-3.5 px-4 text-right">Streak</th>
                  <th className="py-3.5 px-4 text-right">Quizzes</th>
                  <th className="py-3.5 px-4">Last active</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#17181a]/10">
                {data.items.map((s) => (
                  <tr
                    key={s.id}
                    onClick={() => navigate(`/admin/students/${s.id}`)}
                    className="hover:bg-[#e0e9ff]/40 cursor-pointer"
                  >
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <Avatar avatar={s.avatar} size="sm" />
                        <span className="font-extrabold text-[#17181a]">{s.name}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-semibold">{s.standardNameEn}</td>
                    <td className="py-3.5 px-4 uppercase text-xs font-bold">{s.language}</td>
                    <td className="py-3.5 px-4 text-right font-bold tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Flame className="w-4 h-4 text-amber-600" /> {s.streak}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right font-bold tabular-nums">{s.quizzesCompleted}</td>
                    <td className="py-3.5 px-4 text-xs text-[#17181a]/70 tabular-nums">
                      {s.lastActiveAt ? new Date(s.lastActiveAt).toLocaleDateString() : '—'}
                    </td>
                    <td
                      className="py-3.5 px-4 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleResetPin(s)}
                          title="Reset PIN"
                          aria-label={`Reset PIN for ${s.name}`}
                          className="min-h-[38px] px-3 rounded-full border border-[#17181a] bg-white hover:bg-[#e0e9ff] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <KeyRound className="w-3.5 h-3.5" /> Reset PIN
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(s)}
                          aria-label={`Delete ${s.name}`}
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

      {/* One-time PIN display modal */}
      <Modal
        open={Boolean(pinResult)}
        onClose={() => setPinResult(null)}
        title="New student PIN generated"
        subtitle="Share this 4-digit PIN with the student. It will not be shown again."
        maxWidth="sm"
        footer={
          <Button variant="primary" size="admin" onClick={() => setPinResult(null)}>
            Done
          </Button>
        }
      >
        {pinResult && (
          <div className="text-center space-y-3 py-3">
            <p className="text-sm font-bold text-[#17181a]/70">{pinResult.studentName}</p>
            <div className="rounded-2xl border-[1.5px] border-[#17181a] bg-[#e0e9ff] py-5 text-4xl font-extrabold tracking-[0.35em] text-[#0b3fd9] tabular-nums">
              {pinResult.newPin}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title={`Delete student "${deleteTarget?.name}"?`}
        description="All quiz sessions and progress for this learner will be permanently deleted."
        confirmLabel="Delete student"
      />
    </div>
  );
}
