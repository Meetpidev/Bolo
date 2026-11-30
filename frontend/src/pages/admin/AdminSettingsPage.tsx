import React, { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiRequest, ApiError } from '../../lib/api.ts';
import { Button } from '../../components/ui/Button.tsx';
import { Card } from '../../components/ui/Card.tsx';
import { useToast } from '../../components/ui/Toast.tsx';

export function AdminSettingsPage() {
  const { admin, adminToken } = useAuth();
  const { toast } = useToast();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (newPassword !== confirmPassword) {
      setError('New passwords do not match.');
      return;
    }
    setSaving(true);
    try {
      await apiRequest('/api/admin/me/password', {
        method: 'PATCH',
        token: adminToken,
        body: { currentPassword, newPassword },
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast('Password changed successfully');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not change password');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-xl space-y-6">
      <div>
        <p className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">Account</p>
        <h1 className="text-3xl font-extrabold tracking-tight text-[#17181a]">Settings</h1>
      </div>

      <Card surface="cream" padding="md" className="space-y-1">
        <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
          <ShieldCheck className="w-4 h-4" />
          {admin?.role}
        </div>
        <p className="text-xl font-extrabold text-[#17181a]">{admin?.name}</p>
        <p className="text-sm text-[#17181a]/70">{admin?.email}</p>
      </Card>

      <Card surface="white" padding="md">
        <form onSubmit={handleSubmit} className="space-y-4">
          <h2 className="text-lg font-extrabold text-[#17181a]">Change password</h2>
          {error && (
            <div className="rounded-2xl border-[1.5px] border-rose-700 bg-rose-50 px-4 py-2.5 text-sm font-bold text-rose-900">
              {error}
            </div>
          )}
          <div className="space-y-1">
            <label className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">Current password</label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full min-h-[44px] rounded-2xl border-[1.5px] border-[#17181a] bg-white px-3.5 text-sm font-semibold"
            />
          </div>
          <div className="space-y-1">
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
          </div>
          <div className="space-y-1">
            <label className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
              Confirm new password
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full min-h-[44px] rounded-2xl border-[1.5px] border-[#17181a] bg-white px-3.5 text-sm font-semibold"
            />
          </div>
          <Button type="submit" variant="primary" size="admin" loading={saving}>
            Update password
          </Button>
        </form>
      </Card>
    </div>
  );
}
