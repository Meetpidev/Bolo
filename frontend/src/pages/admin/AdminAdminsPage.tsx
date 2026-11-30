import React, { useCallback, useEffect, useState } from 'react';
import { KeyRound, Plus, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiRequest, ApiError } from '../../lib/api.ts';
import type { AdminRole, AdminUser, PaginatedResponse } from '../../types.ts';
import { Button } from '../../components/ui/Button.tsx';
import { Card } from '../../components/ui/Card.tsx';
import { Pagination, Select, Switch, TableSkeleton } from '../../components/ui/Controls.tsx';
import { Modal } from '../../components/ui/Modal.tsx';
import { useToast } from '../../components/ui/Toast.tsx';

export function AdminAdminsPage() {
  const { adminToken, admin: currentAdmin } = useAuth();
  const { toast } = useToast();

  const [data, setData] = useState<PaginatedResponse<AdminUser>>({
    items: [],
    total: 0,
    page: 1,
    limit: 20,
    totalPages: 1,
  });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'ADMIN' as AdminRole });
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [resetTarget, setResetTarget] = useState<AdminUser | null>(null);
  const [newPassword, setNewPassword] = useState('');

  const fetchList = useCallback(async () => {
    if (!adminToken) return;
    setLoading(true);
    try {
      const res = await apiRequest<PaginatedResponse<AdminUser>>(`/api/admin/admins?page=${page}&limit=20`, {
        token: adminToken,
      });
      setData(res);
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed to load admins', 'error');
    } finally {
      setLoading(false);
    }
  }, [adminToken, page, toast]);

  useEffect(() => {
    fetchList();
  }, [fetchList]);

  if (currentAdmin?.role !== 'SUPER_ADMIN') {
    return (
      <Card surface="white" padding="lg">
        <p className="text-base font-bold text-rose-700">Only Super Admins can manage admin accounts.</p>
      </Card>
    );
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      await apiRequest('/api/admin/admins', {
        method: 'POST',
        token: adminToken,
        body: form,
      });
      toast('Admin account created');
      setCreateOpen(false);
      setForm({ name: '', email: '', password: '', role: 'ADMIN' });
      fetchList();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Could not create admin');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (target: AdminUser, next: boolean) => {
    try {
      await apiRequest(`/api/admin/admins/${target.id}`, {
        method: 'PATCH',
        token: adminToken,
        body: { isActive: next },
      });
      toast(next ? 'Admin activated' : 'Admin deactivated');
      fetchList();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Action blocked', 'error');
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setSaving(true);
    try {
      await apiRequest(`/api/admin/admins/${resetTarget.id}`, {
        method: 'PATCH',
        token: adminToken,
        body: { newPassword },
      });
      toast(`Password updated for ${resetTarget.name}`);
      setResetTarget(null);
      setNewPassword('');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Reset failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">Access control</p>
          <h1 className="text-3xl font-extrabold tracking-tight text-[#17181a]">Admins</h1>
        </div>
        <Button
          variant="primary"
          size="admin"
          onClick={() => {
            setFormError('');
            setCreateOpen(true);
          }}
        >
          <Plus className="w-4 h-4" /> Create admin
        </Button>
      </div>

      {loading ? (
        <TableSkeleton rows={4} cols={5} />
      ) : (
        <div className="rounded-[24px] border-[1.5px] border-[#17181a] bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#fffde8] border-b-[1.5px] border-[#17181a]">
                <tr className="text-xs font-extrabold uppercase tracking-wider text-[#17181a]/75">
                  <th className="py-3.5 px-4">Name & Email</th>
                  <th className="py-3.5 px-4">Role</th>
                  <th className="py-3.5 px-4">Active</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#17181a]/10">
                {data.items.map((a) => {
                  const isSelf = a.id === currentAdmin.id;
                  return (
                    <tr key={a.id}>
                      <td className="py-3.5 px-4">
                        <p className="font-extrabold text-[#17181a]">
                          {a.name} {isSelf && <span className="text-xs text-[#0b3fd9]">(You)</span>}
                        </p>
                        <p className="text-xs text-[#17181a]/65">{a.email}</p>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#0b3fd9]">
                          <ShieldCheck className="w-4 h-4" /> {a.role}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <Switch
                          checked={a.isActive}
                          disabled={isSelf}
                          onChange={(v) => toggleActive(a, v)}
                          ariaLabel={`Toggle active status for ${a.email}`}
                        />
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setResetTarget(a);
                            setNewPassword('');
                          }}
                        >
                          <KeyRound className="w-3.5 h-3.5" /> Reset password
                        </Button>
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

      {/* Create Admin Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create admin"
        maxWidth="sm"
        footer={
          <>
            <Button variant="outline" size="admin" onClick={() => setCreateOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button variant="primary" size="admin" onClick={handleCreate} loading={saving}>
              Create admin
            </Button>
          </>
        }
      >
        <form onSubmit={handleCreate} className="space-y-4">
          {formError && (
            <div className="rounded-2xl border-[1.5px] border-rose-700 bg-rose-50 px-4 py-2.5 text-sm font-bold text-rose-900">
              {formError}
            </div>
          )}
          <div className="space-y-1">
            <label className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">Name *</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full min-h-[44px] rounded-2xl border-[1.5px] border-[#17181a] bg-white px-3.5 text-sm font-semibold"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">Email *</label>
            <input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full min-h-[44px] rounded-2xl border-[1.5px] border-[#17181a] bg-white px-3.5 text-sm font-semibold"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
              Password (min 8 chars) *
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className="w-full min-h-[44px] rounded-2xl border-[1.5px] border-[#17181a] bg-white px-3.5 text-sm font-semibold"
            />
          </div>
          <Select
            label="Role"
            value={form.role}
            onChange={(e) => setForm({ ...form, role: e.target.value as AdminRole })}
            options={[
              { value: 'ADMIN', label: 'Admin' },
              { value: 'SUPER_ADMIN', label: 'Super Admin' },
            ]}
          />
        </form>
      </Modal>

      {/* Reset Password Modal */}
      <Modal
        open={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        title={`Reset password for ${resetTarget?.name}`}
        maxWidth="sm"
        footer={
          <>
            <Button variant="outline" size="admin" onClick={() => setResetTarget(null)} disabled={saving}>
              Cancel
            </Button>
            <Button variant="brand" size="admin" onClick={handleResetPassword} loading={saving}>
              Update password
            </Button>
          </>
        }
      >
        <form onSubmit={handleResetPassword} className="space-y-3">
          <label className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
            New password (min 8 chars)
          </label>
          <input
            type="password"
            required
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full min-h-[44px] rounded-2xl border-[1.5px] border-[#17181a] bg-white px-3.5 text-sm font-semibold"
          />
        </form>
      </Modal>
    </div>
  );
}
