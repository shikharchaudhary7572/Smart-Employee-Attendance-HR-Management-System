import { useEffect, useState } from 'react';
import { Menu, LogOut, Clock, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { Avatar, StatusBadge } from './UI.jsx';

export default function Layout({ navItems, activeTab, onTabChange, pageTitle, children }) {
  const { user, settings, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [clock, setClock] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const formattedClock = clock.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const formattedDate = clock.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const primaryItems = navItems.filter((item) => item.section !== 'personal');
  const personalItems = navItems.filter((item) => item.section === 'personal');

  const renderNavButton = (item) => {
    const Icon = item.icon;
    const isActive = activeTab === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => {
          onTabChange(item.id);
          setSidebarOpen(false);
        }}
        className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
          isActive
            ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/20'
            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
        }`}
      >
        <span className="flex items-center gap-3">
          <Icon className={`h-4 w-4 ${isActive ? 'text-white' : 'text-slate-400'}`} />
          {item.label}
        </span>
        {item.badge > 0 && (
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
              isActive ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-700'
            }`}
          >
            {item.badge}
          </span>
        )}
      </button>
    );
  };

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-xs lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-68 flex-col border-r border-slate-200/80 bg-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-100 px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 font-display text-sm font-bold text-white shadow-xs">
              N
            </div>
            <div>
              <p className="font-display text-sm font-bold text-slate-900">
                {settings?.company_name ? 'NexaHR' : 'NexaHR'}
              </p>
              <p className="text-[11px] text-slate-400">{settings?.company_name || 'Smart Attendance'}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3.5 py-4">
          <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Workspace
          </p>
          {primaryItems.map(renderNavButton)}

          {personalItems.length > 0 && (
            <>
              <p className="px-3 pt-4 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Personal
              </p>
              {personalItems.map(renderNavButton)}
            </>
          )}
        </nav>

        <div className="border-t border-slate-100 p-4">
          <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-2.5">
            <Avatar name={user?.full_name} color={user?.avatar_color} size="md" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-slate-900">{user?.full_name}</p>
              <p className="truncate text-[11px] text-slate-500">{user?.employee_code} · {user?.department_code || 'HQ'}</p>
              <div className="mt-1">
                <StatusBadge value={user?.role} />
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={logout}
            className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h1 className="font-display text-lg font-bold text-slate-900">{pageTitle}</h1>
              <p className="hidden text-xs text-slate-500 sm:block">
                Shift: {settings?.start_time || '09:30'} – {settings?.end_time || '18:30'} (Grace {settings?.grace_period_minutes ?? 15}m)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 sm:flex">
              <Clock className="h-3.5 w-3.5 text-indigo-600" />
              <span className="font-mono text-xs font-semibold text-slate-800">{formattedClock}</span>
              <span className="text-slate-300">|</span>
              <span className="text-xs text-slate-500">{formattedDate}</span>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
