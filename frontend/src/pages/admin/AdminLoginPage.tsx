import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Mic, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiRequest, ApiError } from '../../lib/api.ts';
import type { AdminUser } from '../../types.ts';
import { Button } from '../../components/ui/Button.tsx';
import { Card } from '../../components/ui/Card.tsx';

export function AdminLoginPage() {
  const navigate = useNavigate();
  const { setAdminSession, adminToken } = useAuth();

  const [checkingSetup, setCheckingSetup] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);

  const [name, setName] = useState('Primary Admin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (adminToken) {
      navigate('/admin', { replace: true });
      return;
    }
    apiRequest<{ needsSetup: boolean }>('/api/admin/bootstrap-status')
      .then((res) => setNeedsSetup(res.needsSetup))
      .catch(() => setNeedsSetup(false))
      .finally(() => setCheckingSetup(false));
  }, [adminToken, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (needsSetup) {
        const res = await apiRequest<{ token: string; admin: AdminUser }>('/api/admin/bootstrap', {
          method: 'POST',
          body: { name: name.trim(), email: email.trim(), password },
        });
        setAdminSession(res.token, res.admin);
        navigate('/admin', { replace: true });
      } else {
        const res = await apiRequest<{ token: string; admin: AdminUser }>('/api/admin/login', {
          method: 'POST',
          body: { email: email.trim(), password },
        });
        setAdminSession(res.token, res.admin);
        navigate('/admin', { replace: true });
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to sign in');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bolo-mist-bg px-5 py-10 flex flex-col items-center justify-center">
      <div className="w-full max-w-md space-y-6">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-sm font-bold text-[#17181a]/75 hover:text-[#0b3fd9]"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Bolo Student App
        </Link>

        <Card surface="cream" padding="lg" className="space-y-6">
          <div className="space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-[#0b3fd9] border-[1.5px] border-[#17181a] flex items-center justify-center text-white">
              {needsSetup ? <ShieldCheck className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
            </div>
            <p className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
              {needsSetup ? 'First-Run Setup' : 'Bolo Curriculum Studio'}
            </p>
            <h1 className="text-3xl font-extrabold tracking-tight text-[#17181a]">
              {needsSetup ? 'Create Super Admin' : 'Admin Login'}
            </h1>
            <p className="text-sm text-[#17181a]/70">
              {needsSetup
                ? 'No admin account exists yet. Create the initial Super Admin to manage curriculum and learners.'
                : 'Sign in with your administrator email and password.'}
            </p>
          </div>

          {checkingSetup ? (
            <div className="h-36 rounded-2xl bg-white/60 animate-pulse" />
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="rounded-2xl border-[1.5px] border-rose-700 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-900">
                  {error}
                </div>
              )}

              {needsSetup && (
                <div className="space-y-1.5">
                  <label htmlFor="admin-name" className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
                    Full name
                  </label>
                  <input
                    id="admin-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full min-h-[46px] rounded-2xl border-[1.5px] border-[#17181a] bg-white px-4 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#0b3fd9]"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="admin-email" className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
                  Email address
                </label>
                <input
                  id="admin-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@bolo.edu"
                  className="w-full min-h-[46px] rounded-2xl border-[1.5px] border-[#17181a] bg-white px-4 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#0b3fd9]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="admin-password" className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
                  Password
                </label>
                <input
                  id="admin-password"
                  type="password"
                  required
                  minLength={needsSetup ? 8 : 1}
                  autoComplete={needsSetup ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={needsSetup ? 'At least 8 characters' : 'Enter password'}
                  className="w-full min-h-[46px] rounded-2xl border-[1.5px] border-[#17181a] bg-white px-4 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#0b3fd9]"
                />
              </div>

              <Button type="submit" variant="primary" size="admin" fullWidth loading={submitting}>
                {needsSetup ? 'Create Super Admin & Enter' : 'Sign in'}
              </Button>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
}
