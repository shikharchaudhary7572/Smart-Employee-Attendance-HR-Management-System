import { useState } from 'react';
import { Clock, ShieldCheck, Users, Building2, ArrowRight, Sparkles, Lock, Mail } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

const DEMO_ACCOUNTS = [
  {
    role: 'Employee',
    name: 'Aarav Sharma',
    title: 'Senior Software Engineer',
    email: 'aarav.sharma@nexacorp.in',
    password: 'Password@123',
    badge: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    icon: Clock,
  },
  {
    role: 'HR Manager',
    name: 'Priya Nair',
    title: 'HR Operations Manager',
    email: 'priya.nair@nexacorp.in',
    password: 'Password@123',
    badge: 'bg-sky-50 text-sky-700 border-sky-200',
    icon: Users,
  },
  {
    role: 'Administrator',
    name: 'Vikram Mehta',
    title: 'System Administrator',
    email: 'vikram.mehta@nexacorp.in',
    password: 'Password@123',
    badge: 'bg-violet-50 text-violet-700 border-violet-200',
    icon: ShieldCheck,
  },
];

export default function LoginPage() {
  const { login } = useAuth();
  const [email, setEmail] = useState('aarav.sharma@nexacorp.in');
  const [password, setPassword] = useState('Password@123');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(email, password);
    } catch (err) {
      setError(err.message || 'Login failed. Please check your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickLogin = async (demo) => {
    setEmail(demo.email);
    setPassword(demo.password);
    setError('');
    setSubmitting(true);
    try {
      await login(demo.email, demo.password);
    } catch (err) {
      setError(err.message || 'Quick login failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 lg:grid lg:grid-cols-12">
      {/* Left Brand / Overview Panel */}
      <div className="relative hidden overflow-hidden bg-slate-950 p-10 text-white lg:col-span-6 lg:flex lg:flex-col lg:justify-between xl:p-14">
        <div className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-indigo-600/25 blur-3xl" />
        <div className="absolute -bottom-24 -left-24 h-80 w-80 rounded-full bg-sky-500/20 blur-3xl" />

        <div className="relative z-10">
          <div className="inline-flex items-center gap-2.5 rounded-2xl border border-white/10 bg-white/5 px-3.5 py-2 backdrop-blur-xs">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 font-display text-sm font-bold text-white">
              N
            </div>
            <span className="font-display text-base font-bold tracking-tight">NexaHR</span>
            <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
              v2.0
            </span>
          </div>

          <h1 className="mt-10 font-display text-4xl font-extrabold leading-tight tracking-tight xl:text-5xl">
            Smart Employee Attendance &amp; HR Management
          </h1>
          <p className="mt-4 max-w-lg text-base text-slate-300">
            Track real-time check-ins, working hours, late arrivals, leave workflows, and organization analytics for
            100+ employees in one unified platform.
          </p>

          <div className="mt-10 grid grid-cols-2 gap-4">
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <Clock className="h-5 w-5 text-indigo-400" />
              <p className="mt-2.5 font-display text-sm font-semibold">Auto Time Engine</p>
              <p className="mt-1 text-xs text-slate-400">
                Automatic shift grace checks, working hours, overtime &amp; early exit logs.
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <Building2 className="h-5 w-5 text-sky-400" />
              <p className="mt-2.5 font-display text-sm font-semibold">3 Role Workspaces</p>
              <p className="mt-1 text-xs text-slate-400">
                Tailored dashboards for Employees, HR Managers, and Administrators.
              </p>
            </div>
          </div>
        </div>

        <div className="relative z-10 mt-10 flex items-center justify-between border-t border-white/10 pt-6 text-xs text-slate-400">
          <span>100 Employees · 6 Departments · Real-Time SQLite Backend</span>
          <span>NexaCorp Technologies</span>
        </div>
      </div>

      {/* Right Login Card */}
      <div className="flex min-h-screen items-center justify-center px-4 py-10 sm:px-8 lg:col-span-6">
        <div className="w-full max-w-md space-y-6">
          <div className="lg:hidden flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 font-display text-sm font-bold text-white">
              N
            </div>
            <span className="font-display text-xl font-bold text-slate-900">NexaHR</span>
          </div>

          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
              Sign in to your workspace
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Enter your corporate credentials or use one-click demo access below.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                {error}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700">Work Email</label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@nexacorp.in"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2.5 pl-10 pr-3.5 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/10"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Password</label>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2.5 pl-10 pr-3.5 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-4 focus:ring-indigo-500/10"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? 'Signing in...' : 'Sign In'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {/* One-click Demo Login Switcher */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
            <div className="mb-3 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
                Quick Demo Access (1-Click Login)
              </span>
              <span className="font-mono text-[11px] text-slate-400">Pass: Password@123</span>
            </div>
            <div className="grid gap-2.5">
              {DEMO_ACCOUNTS.map((demo) => {
                const Icon = demo.icon;
                return (
                  <button
                    key={demo.email}
                    type="button"
                    disabled={submitting}
                    onClick={() => handleQuickLogin(demo)}
                    className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/60 px-3.5 py-2.5 text-left transition hover:border-indigo-300 hover:bg-indigo-50/40"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-slate-700 shadow-xs ring-1 ring-slate-200/70">
                        <Icon className="h-4 w-4 text-indigo-600" />
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-slate-900">{demo.name}</p>
                        <p className="text-[11px] text-slate-500">{demo.title}</p>
                      </div>
                    </div>
                    <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${demo.badge}`}>
                      {demo.role}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
