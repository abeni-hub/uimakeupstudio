import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Scissors } from 'lucide-react';
import { ApiError } from '@/lib/api';
import { useAuth } from '@/lib/AuthContext';
import { ErrorBanner } from '@/components/ui';

export function SignupScreen() {
  const { registerSalon, acceptInvite } = useAuth();
  const [params] = useSearchParams();
  const initialToken = params.get('invite') ?? '';

  const [mode, setMode] = useState<'create' | 'invite'>(initialToken ? 'invite' : 'create');
  const [salonName, setSalonName] = useState('');
  const [slug, setSlug] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [currency, setCurrency] = useState('ETB');
  const [inviteToken, setInviteToken] = useState(initialToken);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === 'invite') {
        await acceptInvite({
          token: inviteToken.trim(),
          password,
          full_name: fullName.trim() || undefined,
          phone: phone.trim() || undefined,
        });
      } else {
        await registerSalon({
          salon_name: salonName.trim(),
          slug: slug.trim().toLowerCase(),
          full_name: fullName.trim(),
          email: email.trim(),
          password,
          phone: phone.trim() || undefined,
          currency,
        });
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not complete registration.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-gradient-to-br from-[#070402] via-[#160d06] to-[#070402] px-4 py-12">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#B4854C]/20 ring-1 ring-[#B4854C]/40">
            <Scissors className="h-6 w-6 text-[#e8bd7c]" />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-[#f6ecdf]">
            {mode === 'create' ? 'Launch your salon workspace' : 'Accept your staff invite'}
          </h1>
          <p className="mt-1 text-sm text-[#c9b9a3]">
            {mode === 'create'
              ? '14-day free trial — no credit card needed'
              : 'Join your team securely using the invite token from your manager'}
          </p>
        </div>

        <form onSubmit={submit} className="space-y-4 rounded-2xl bg-white p-6 shadow-2xl sm:p-8">
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-stone-100 p-1 text-xs font-medium">
            <button
              type="button"
              onClick={() => { setMode('create'); setError(null); }}
              className={`rounded-md py-1.5 transition ${mode === 'create' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-500'}`}
            >
              New salon
            </button>
            <button
              type="button"
              onClick={() => { setMode('invite'); setError(null); }}
              className={`rounded-md py-1.5 transition ${mode === 'invite' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-500'}`}
            >
              Join with invite
            </button>
          </div>

          {error && <ErrorBanner message={error} />}

          {mode === 'create' ? (
            <>
              <div>
                <label className="label">Salon name</label>
                <input required className="input" placeholder="e.g. Selam Beauty Studio" value={salonName} onChange={(e) => setSalonName(e.target.value)} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Workspace address</label>
                  <input required className="input" placeholder="selamstudio" value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase())} />
                </div>
                <div>
                  <label className="label">Currency</label>
                  <select className="input" value={currency} onChange={(e) => setCurrency(e.target.value)}>
                    {['ETB', 'USD', 'KES', 'NGN', 'GBP', 'EUR'].map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="label">Your full name</label>
                <input required className="input" placeholder="e.g. Selamawit Bekele" value={fullName} onChange={(e) => setFullName(e.target.value)} />
              </div>
              <div>
                <label className="label">Work email</label>
                <input required type="email" className="input" placeholder="owner@yoursalon.com" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              <div>
                <label className="label">Phone (optional)</label>
                <input className="input" placeholder="+251 9..." value={phone} onChange={(e) => setPhone(e.target.value)} />
              </div>
              <div>
                <label className="label">Password</label>
                <input required type="password" minLength={8} className="input" placeholder="At least 8 characters" value={password} onChange={(e) => setPassword(e.target.value)} />
              </div>
            </>
          ) : (
            <>
              <div>
                <label className="label">Invite token</label>
                <input required className="input font-mono text-xs" placeholder="Paste token from your invite link" value={inviteToken} onChange={(e) => setInviteToken(e.target.value)} />
              </div>
              <div>
                <label className="label">Your full name (optional override)</label>
                <input className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} />
              </div>
              <div>
                <label className="label">Phone (optional)</label>
                <input className="input" placeholder="+251 9..." value={phone} onChange={(e) => setPhone(e.target.value)} />
              </div>
              <div>
                <label className="label">Choose password</label>
                <input required type="password" minLength={8} className="input" placeholder="At least 8 characters" value={password} onChange={(e) => setPassword(e.target.value)} />
              </div>
            </>
          )}

          <button type="submit" disabled={busy} className="btn-primary w-full">
            {busy ? 'Creating…' : mode === 'create' ? 'Create salon workspace' : 'Join workspace'}
          </button>

          <p className="text-center text-sm text-stone-500">
            Already have an account?{' '}
            <Link to="/login" className="font-medium brand-text hover:underline">
              Sign in
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}
