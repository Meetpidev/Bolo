import React, { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  BookMarked,
  BookOpen,
  ExternalLink,
  GraduationCap,
  HelpCircle,
  Layers,
  LogOut,
  Menu,
  Mic,
  Settings,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';

export function AdminLayout() {
  const navigate = useNavigate();
  const { admin, logoutAdmin } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const navItems = [
    { to: '/admin', label: 'Dashboard', icon: BarChart3, end: true },
    { to: '/admin/standards', label: 'Standards', icon: GraduationCap },
    { to: '/admin/subjects', label: 'Subjects', icon: BookOpen },
    { to: '/admin/chapters', label: 'Chapters', icon: Layers },
    { to: '/admin/questions', label: 'Questions', icon: HelpCircle },
    { to: '/admin/students', label: 'Students', icon: Users },
    ...(admin?.role === 'SUPER_ADMIN'
      ? [{ to: '/admin/admins', label: 'Admins', icon: ShieldCheck }]
      : []),
    { to: '/admin/settings', label: 'Settings', icon: Settings },
  ];

  const handleLogout = () => {
    logoutAdmin();
    navigate('/admin/login');
  };

  const renderNavLinks = (onNavigate?: () => void) => (
    <nav className="space-y-1">
      {navItems.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={onNavigate}
            className={({ isActive }) =>
              `flex items-center gap-3 px-4 py-2.5 rounded-full text-sm font-bold transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-[#0b3fd9] text-white border-[1.5px] border-[#17181a]'
                  : 'text-[#17181a]/80 hover:bg-[#e0e9ff] hover:text-[#17181a]'
              }`
            }
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span>{item.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#fbf8ef] flex flex-col lg:flex-row">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 border-r-[1.5px] border-[#17181a] bg-[#fffde8] p-5 justify-between sticky top-0 h-screen">
        <div className="space-y-6">
          <div className="flex items-center gap-2.5 px-2">
            <div className="w-9 h-9 rounded-full bg-[#0b3fd9] border-[1.5px] border-[#17181a] flex items-center justify-center text-white">
              <Mic className="w-4 h-4" />
            </div>
            <div>
              <p className="text-base font-extrabold tracking-tight text-[#17181a] leading-none">Bolo Admin</p>
              <p className="text-[11px] font-bold text-[#0b3fd9] mt-0.5 truncate max-w-[140px]">
                {admin?.name}
              </p>
            </div>
          </div>

          {renderNavLinks()}
        </div>

        <div className="space-y-2 pt-4 border-t border-[#17181a]/15">
          <Link
            to="/"
            className="flex items-center gap-2.5 px-4 py-2.5 rounded-full text-sm font-semibold text-[#17181a]/75 hover:bg-[#e0e9ff]"
          >
            <ExternalLink className="w-4 h-4" />
            <span>Student app</span>
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-4 py-2.5 rounded-full text-sm font-bold text-rose-700 hover:bg-rose-50 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Mobile Top Header & Collapsible Drawer */}
      <header className="lg:hidden sticky top-0 z-30 border-b-[1.5px] border-[#17181a] bg-[#fffde8] px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-[#0b3fd9] border-[1.5px] border-[#17181a] flex items-center justify-center text-white">
            <BookMarked className="w-4 h-4" />
          </div>
          <span className="text-base font-extrabold text-[#17181a]">Bolo Admin</span>
        </div>

        <button
          type="button"
          onClick={() => setDrawerOpen((v) => !v)}
          aria-label="Toggle navigation menu"
          className="min-h-[44px] min-w-[44px] rounded-full border-[1.5px] border-[#17181a] bg-white flex items-center justify-center cursor-pointer"
        >
          {drawerOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </header>

      {drawerOpen && (
        <div className="lg:hidden border-b-[1.5px] border-[#17181a] bg-[#fffde8] px-4 py-4 space-y-4">
          {renderNavLinks(() => setDrawerOpen(false))}
          <div className="pt-3 border-t border-[#17181a]/15 flex items-center justify-between">
            <Link
              to="/"
              onClick={() => setDrawerOpen(false)}
              className="text-sm font-bold text-[#0b3fd9] inline-flex items-center gap-1.5"
            >
              <ExternalLink className="w-4 h-4" /> Student app
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="text-sm font-bold text-rose-700 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-4 h-4" /> Logout
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 bolo-mist-bg">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 py-7">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
