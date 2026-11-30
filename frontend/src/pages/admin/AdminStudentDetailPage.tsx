import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Flame, KeyRound, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiRequest } from '../../lib/api.ts';
import type { StudentDetailResponse } from '../../types.ts';
import { Avatar } from '../../components/ui/Avatar.tsx';
import { Button } from '../../components/ui/Button.tsx';
import { Card } from '../../components/ui/Card.tsx';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.tsx';
import { Modal } from '../../components/ui/Modal.tsx';
import { useToast } from '../../components/ui/Toast.tsx';

export function AdminStudentDetailPage() {
  const { studentId } = useParams<{ studentId: string }>();
  const navigate = useNavigate();
  const { adminToken } = useAuth();
  const { toast } = useToast();

  const [detail, setDetail] = useState<StudentDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [newPin, setNewPin] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!adminToken || !studentId) return;
    setLoading(true);
    apiRequest<StudentDetailResponse>(`/api/admin/students/${encodeURIComponent(studentId)}`, {
      token: adminToken,
    })
      .then(setDetail)
      .catch(() => navigate('/admin/students', { replace: true }))
      .finally(() => setLoading(false));
  }, [adminToken, studentId, navigate]);

  const handleResetPin = async () => {
    if (!studentId) return;
    try {
      const res = await apiRequest<{ newPin: string }>(`/api/admin/students/${studentId}/reset-pin`, {
        method: 'POST',
        token: adminToken,
      });
      setNewPin(res.newPin);
    } catch {
      toast('Failed to reset PIN', 'error');
    }
  };

  const handleDelete = async () => {
    if (!studentId) return;
    setDeleting(true);
    try {
      await apiRequest(`/api/admin/students/${studentId}`, { method: 'DELETE', token: adminToken });
      toast('Student deleted');
      navigate('/admin/students', { replace: true });
    } catch {
      toast('Delete failed', 'error');
      setDeleting(false);
    }
  };

  if (loading || !detail) {
    return <div className="h-48 rounded-[24px] bg-white border-[1.5px] border-[#17181a]/20 animate-pulse" />;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <Button variant="outline" size="admin" onClick={() => navigate('/admin/students')}>
          <ArrowLeft className="w-4 h-4" /> Back to students
        </Button>
        <div className="flex items-center gap-2">
          <Button variant="mist" size="admin" onClick={handleResetPin}>
            <KeyRound className="w-4 h-4" /> Reset PIN
          </Button>
          <Button variant="danger" size="admin" onClick={() => setDeleteOpen(true)}>
            <Trash2 className="w-4 h-4" /> Delete student
          </Button>
        </div>
      </div>

      {/* Student header card */}
      <Card surface="cream" padding="md" className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Avatar avatar={detail.profile.avatar} size="lg" />
          <div>
            <p className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">
              {detail.profile.standardNameEn} · {detail.profile.language.toUpperCase()}
            </p>
            <h1 className="text-2xl font-extrabold text-[#17181a]">{detail.profile.name}</h1>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-full border-[1.5px] border-[#17181a] bg-amber-100 px-4 py-2 font-extrabold tabular-nums">
          <Flame className="w-5 h-5 text-amber-700" />
          {detail.profile.streak} day streak
        </div>
      </Card>

      {/* Chapter scores */}
      <Card surface="white" padding="md" className="space-y-4">
        <h2 className="text-lg font-extrabold text-[#17181a]">Per-chapter scores</h2>
        {detail.chapterScores.length === 0 ? (
          <p className="text-sm text-[#17181a]/65">No completed quizzes yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#17181a]/15 text-xs uppercase tracking-wider text-[#17181a]/65">
                <tr>
                  <th className="py-2 pr-3">Chapter</th>
                  <th className="py-2 px-3">Subject</th>
                  <th className="py-2 px-3 text-right">Attempts</th>
                  <th className="py-2 px-3 text-right">Best score</th>
                  <th className="py-2 pl-3 text-right">Last practised</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#17181a]/10">
                {detail.chapterScores.map((c) => (
                  <tr key={c.chapterId}>
                    <td className="py-2.5 pr-3 font-bold">{c.chapterNameEn}</td>
                    <td className="py-2.5 px-3">{c.subjectNameEn}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums">{c.attempts}</td>
                    <td className="py-2.5 px-3 text-right font-extrabold text-[#0b3fd9] tabular-nums">
                      {c.bestScore} / {c.total}
                    </td>
                    <td className="py-2.5 pl-3 text-right text-xs text-[#17181a]/65 tabular-nums">
                      {new Date(c.lastAttemptAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Weak topics */}
      <Card surface="white" padding="md" className="space-y-3">
        <h2 className="text-lg font-extrabold text-[#17181a]">Weak topics needing revision</h2>
        {detail.weakTopics.length === 0 ? (
          <p className="text-sm text-emerald-700 font-bold">No weak topics flagged right now.</p>
        ) : (
          <div className="divide-y divide-[#17181a]/10">
            {detail.weakTopics.map((wt) => (
              <div key={wt.questionId} className="py-3 flex items-center justify-between gap-3">
                <div>
                  <p className="font-bold text-[#17181a]">{wt.topic}</p>
                  <p className="text-xs text-[#17181a]/65">
                    {wt.chapterNameEn} · {wt.textEn}
                  </p>
                </div>
                <span className="text-xs font-extrabold text-rose-700 tabular-nums shrink-0">
                  {wt.wrongCount} miss{wt.wrongCount === 1 ? '' : 'es'}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal
        open={Boolean(newPin)}
        onClose={() => setNewPin(null)}
        title="New student PIN"
        subtitle="Shown once — share this 4-digit PIN with the learner."
        maxWidth="sm"
        footer={
          <Button variant="primary" size="admin" onClick={() => setNewPin(null)}>
            Done
          </Button>
        }
      >
        <div className="rounded-2xl border-[1.5px] border-[#17181a] bg-[#e0e9ff] py-5 text-center text-4xl font-extrabold tracking-[0.35em] text-[#0b3fd9] tabular-nums">
          {newPin}
        </div>
      </Modal>

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
        loading={deleting}
        title={`Delete "${detail.profile.name}"?`}
        description="This permanently removes the student profile and all quiz records."
        confirmLabel="Delete"
      />
    </div>
  );
}
