import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Scissors, ShieldCheck, Building2, Sparkles } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/AuthContext';
import { ErrorBanner } from '@/components/ui';

interface DemoAccount {
  email: string;
  label: string;
  detail: string;
  role: string;
}

const DEMO_ENABLED = import.meta.env.VITE_ENABLE_DEMO_LOGIN === 'true';

export function LoginScreen() {
  const { login, demoLogin } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [demoAccounts, setDemoAccounts] = useState<DemoAccount[]>([]);
  const [demoBusy, setDemoBusy] = useState<string | null>(null);

  useEffect(() => {
    if (!DEMO_ENABLED) return;
    api
      .get<DemoAccount[]>('/auth/demo-accounts/', { auth: false })
      .then((rows) => setDemoAccounts(rows))
      .catch(() => setDemoAccounts([]));
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await login(email.trim(), password);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Sign in failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleDemo = async (mail: string) => {
    setError(null);
    setDemoBusy(mail);
    try {
      await demoLogin(mail);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Demo login unavailable.');
    } finally {
      setDemoBusy(null);
    }
  };

  const showDemo = DEMO_ENABLED && demoAccounts.length > 0;

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#070402] via-[#160d06] to-[#070402] px-4 py-12">
      <div className={`mx-auto w-full ${showDemo ? 'max-w-4xl' : 'max-w-md'}`}>
        <div className="mb-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#B4854C]/20 ring-1 ring-[#B4854C]/40">
            <Scissors className="h-7 w-7 text-[#e8bd7c]" />
          </div>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-[#f6ecdf]">BeautyOS</h1>
          <p className="mt-1 text-sm text-[#c9b9a3]">
            Salon &amp; makeup studio platform · Powered by Django REST &amp; PostgreSQL
          </p>
        </div>

        <div className={`grid grid-cols-1 gap-6 ${showDemo ? 'lg:grid-cols-2' : ''}`}>
          <form onSubmit={submit} className="space-y-4 self-start rounded-2xl bg-white p-6 shadow-2xl sm:p-8">
            <h2 className="text-base font-semibold text-stone-900">Sign in to your workspace</h2>
            {error && <ErrorBanner message={error} />}
            <div>
              <label className="label" htmlFor="email">Email address</label>
              <input
                id="email"
                type="email"
                required
                autoComplete="email"
                className="input"
                placeholder="you@yoursalon.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div>
              <label className="label" htmlFor="password">Password</label>
              <input
                id="password"
                type="password"
                required
                autoComplete="current-password"
                className="input"
                placeholder="Your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <button type="submit" disabled={busy} className="btn-primary w-full">
              {busy ? 'Signing in…' : 'Sign in'}
            </button>
            <p className="text-center text-sm text-stone-500">
              Starting a new salon or have an invite?{' '}
              <Link to="/signup" className="font-medium brand-text hover:underline">
                Create account
              </Link>
            </p>
          </form>

          {showDemo && (
            <div className="self-start rounded-2xl bg-white/5 p-6 shadow-xl ring-1 ring-[#B4854C]/25 backdrop-blur sm:p-8">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-[#f6ecdf]">Dev demo accounts</h2>
                <span className="badge bg-[#B4854C]/20 text-[#e8bd7c]">Dev only</span>
              </div>
              <p className="mt-1 text-xs text-[#c9b9a3]">
                Explore each role using seeded PostgreSQL data. Disabled automatically in production.
              </p>
              <ul className="mt-4 space-y-2">
                {demoAccounts.map((a) => {
                  const Icon =
                    a.role === 'platform_owner' ? ShieldCheck : a.role === 'makeup_artist' ? Sparkles : Building2;
                  return (
                    <li key={a.email}>
                      <button
                        type="button"
                        onClick={() => void handleDemo(a.email)}
                        disabled={demoBusy !== null}
                        className="flex w-full items-center gap-3 rounded-xl bg-white/5 px-4 py-3 text-left ring-1 ring-white/10 transition hover:bg-white/10 disabled:opacity-50"
                      >
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#B4854C]/20">
                          <Icon size={15} className="text-[#e8bd7c]" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium text-[#f6ecdf]">
                            {a.label}
                            {demoBusy === a.email && (
                              <span className="ml-2 text-xs font-normal text-[#c9b9a3]">signing in…</span>
                            )}
                          </span>
                          <span className="block truncate text-xs text-[#c9b9a3]">
                            {a.detail} · {a.email}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
