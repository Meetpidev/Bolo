import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, CheckCircle2, HelpCircle, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiRequest } from '../../lib/api.ts';
import type { AdminDashboardStats } from '../../types.ts';
import { Avatar } from '../../components/ui/Avatar.tsx';
import { Card } from '../../components/ui/Card.tsx';
import { TableSkeleton } from '../../components/ui/Controls.tsx';

export function AdminDashboardPage() {
  const { adminToken } = useAuth();
  const [stats, setStats] = useState<AdminDashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!adminToken) return;
    setLoading(true);
    apiRequest<AdminDashboardStats>('/api/admin/stats', { token: adminToken })
      .then(setStats)
      .catch(() => setStats(null))
      .finally(() => setLoading(false));
  }, [adminToken]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-9 w-56 rounded-full bg-[#e0e9ff] animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 rounded-[24px] border-[1.5px] border-[#17181a]/20 bg-white animate-pulse" />
          ))}
        </div>
        <TableSkeleton rows={5} cols={4} />
      </div>
    );
  }

  if (!stats) {
    return (
      <Card surface="white" padding="lg">
        <p className="text-sm font-bold text-rose-700">Failed to load dashboard statistics.</p>
      </Card>
    );
  }

  const maxDayCount = Math.max(1, ...stats.quizzesPerDay.map((d) => d.count));

  const kpis = [
    { label: 'Total students', value: stats.totalStudents, icon: Users, bg: 'bg-[#e0e9ff]', text: 'text-[#0b3fd9]' },
    { label: 'Active this week', value: stats.activeThisWeek, icon: Activity, bg: 'bg-emerald-100', text: 'text-emerald-900' },
    { label: 'Quizzes completed', value: stats.quizzesCompleted, icon: CheckCircle2, bg: 'bg-amber-100', text: 'text-amber-900' },
    { label: 'Total questions', value: stats.totalQuestions, icon: HelpCircle, bg: 'bg-rose-100', text: 'text-rose-900' },
  ];

  return (
    <div className="space-y-7">
      <div>
        <p className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">Overview</p>
        <h1 className="text-3xl font-extrabold tracking-tight text-[#17181a] mt-1">Dashboard</h1>
      </div>

      {/* 4 KPI Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label} surface="cream" padding="md" className="flex items-center gap-4">
              <div className={`w-12 h-12 rounded-2xl border-[1.5px] border-[#17181a] ${kpi.bg} ${kpi.text} flex items-center justify-center shrink-0`}>
                <Icon className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#17181a]/65">{kpi.label}</p>
                <p className="text-3xl font-extrabold text-[#17181a] tabular-nums leading-tight">{kpi.value}</p>
              </div>
            </Card>
          );
        })}
      </div>

      {/* 14-day Quizzes Bar Chart (plain divs/SVG, zero chart library) */}
      <Card surface="white" padding="md" className="space-y-4">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">Activity trend</p>
            <h2 className="text-lg font-extrabold text-[#17181a]">Quizzes per day (last 14 days)</h2>
          </div>
          <span className="text-xs font-bold text-[#17181a]/60 tabular-nums">IST dates</span>
        </div>

        <div className="h-48 pt-6 flex items-end gap-2 sm:gap-3">
          {stats.quizzesPerDay.map((d) => {
            const pct = Math.max(4, Math.round((d.count / maxDayCount) * 100));
            return (
              <div key={d.date} className="flex-1 flex flex-col items-center gap-2 h-full justify-end min-w-0">
                <span className="text-[11px] font-bold text-[#17181a]/70 tabular-nums">
                  {d.count > 0 ? d.count : ''}
                </span>
                <div
                  title={`${d.date}: ${d.count} quizzes`}
                  className={`w-full max-w-[32px] rounded-t-xl border-[1.5px] border-[#17181a] transition-all ${
                    d.count > 0 ? 'bg-[#0b3fd9]' : 'bg-[#e0e9ff]/60'
                  }`}
                  style={{ height: `${d.count > 0 ? pct : 6}%` }}
                />
                <span className="text-[10px] font-bold text-[#17181a]/60 tabular-nums truncate max-w-full">
                  {d.date.slice(5)}
                </span>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Bottom 2-column grid: Hardest Questions + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Hardest Questions */}
        <Card surface="white" padding="md" className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">Insights</p>
              <h2 className="text-lg font-extrabold text-[#17181a]">Hardest questions</h2>
            </div>
            <Link to="/admin/questions" className="text-xs font-bold text-[#0b3fd9] hover:underline">
              Manage all
            </Link>
          </div>

          {stats.hardestQuestions.length === 0 ? (
            <p className="text-sm text-[#17181a]/65 py-6 text-center">
              No student quiz answers recorded yet. Once learners practise, the lowest correct-rate questions will appear here.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#17181a]/15 text-xs uppercase tracking-wider text-[#17181a]/60">
                    <th className="py-2 pr-3 font-bold">Topic / Question</th>
                    <th className="py-2 px-2 text-right font-bold">Attempts</th>
                    <th className="py-2 pl-2 text-right font-bold">Correct</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#17181a]/10">
                  {stats.hardestQuestions.map((hq) => (
                    <tr key={hq.questionId}>
                      <td className="py-2.5 pr-3">
                        <p className="font-bold text-[#17181a]">{hq.topic}</p>
                        <p className="text-xs text-[#17181a]/65 truncate max-w-[260px]">{hq.textEn}</p>
                      </td>
                      <td className="py-2.5 px-2 text-right font-semibold tabular-nums">{hq.attempts}</td>
                      <td className="py-2.5 pl-2 text-right font-extrabold tabular-nums">
                        <span
                          className={
                            hq.correctRate < 50
                              ? 'text-rose-700'
                              : hq.correctRate < 80
                                ? 'text-amber-700'
                                : 'text-emerald-700'
                          }
                        >
                          {hq.correctRate}%
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        {/* Recent Activity */}
        <Card surface="white" padding="md" className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-widest text-[#0b3fd9]">Live feed</p>
              <h2 className="text-lg font-extrabold text-[#17181a]">Recent activity</h2>
            </div>
            <Link to="/admin/students" className="text-xs font-bold text-[#0b3fd9] hover:underline">
              View students
            </Link>
          </div>

          {stats.recentActivity.length === 0 ? (
            <p className="text-sm text-[#17181a]/65 py-6 text-center">
              No completed quizzes yet.
            </p>
          ) : (
            <div className="divide-y divide-[#17181a]/10">
              {stats.recentActivity.map((act) => (
                <div key={act.sessionId} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar avatar={act.studentAvatar} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#17181a] truncate">{act.studentName}</p>
                      <p className="text-xs text-[#17181a]/65 truncate">{act.chapterNameEn}</p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-extrabold text-[#0b3fd9] tabular-nums">
                      {act.score} / {act.total}
                    </p>
                    <p className="text-[11px] text-[#17181a]/55 tabular-nums">
                      {new Date(act.finishedAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
