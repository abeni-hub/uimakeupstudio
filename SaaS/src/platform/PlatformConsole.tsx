import { useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Building2,
  CreditCard,
  History,
  Layers,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Network,
  Plus,
  Power,
  Search,
  ShieldCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/AuthContext';
import { AreaChart, BarList, DonutChart, labelForMonth } from '@/platform/charts';
import { TicketsScreen } from '@/platform/TicketsScreen';
import { usePlatformData } from '@/platform/usePlatformData';
import { EmptyState, ErrorBanner, Modal, Spinner, useToast } from '@/components/ui';
import {
  formatMoney,
  ROLE_LABELS,
  type Plan,
  type PlatformTenantRow,
  type ProfileRole,
} from '@/lib/types';

type Section = 'overview' | 'salons' | 'branches' | 'users' | 'plans' | 'analytics' | 'audit' | 'tickets';

const NAV: { key: Section; label: string; icon: typeof LayoutDashboard }[] = [
  { key: 'overview', label: 'Dashboard', icon: LayoutDashboard },
  { key: 'salons', label: 'Salon Businesses', icon: Building2 },
  { key: 'branches', label: 'Branches', icon: Network },
  { key: 'users', label: 'Platform Users', icon: Users },
  { key: 'plans', label: 'Subscription Plans', icon: Layers },
  { key: 'analytics', label: 'Growth & MRR', icon: BarChart3 },
  { key: 'audit', label: 'Audit Logs', icon: History },
  { key: 'tickets', label: 'Support Tickets', icon: LifeBuoy },
];

export function PlatformConsole() {
  const [months, setMonths] = useState(6);
  const data = usePlatformData(months);
  const { profile, signOut } = useAuth();
  const toast = useToast();
  const [section, setSection] = useState<Section>('overview');
  const [search, setSearch] = useState('');

  // Create salon modal
  const [createOpen, setCreateOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [salonForm, setSalonForm] = useState({
    name: '', slug: '', owner_email: '', phone: '', address: '', currency: 'ETB',
    primary_color: '#B4854C', secondary_color: '#8A5F2C', accent_color: '#D97706', login_tagline: '', plan_id: '',
  });

  // Subscription renewal modal
  const [subTenant, setSubTenant] = useState<PlatformTenantRow | null>(null);
  const [subPlan, setSubPlan] = useState('');
  const [subEnds, setSubEnds] = useState('');

  // Plan modal
  const [planOpen, setPlanOpen] = useState(false);
  const [planForm, setPlanForm] = useState({ code: '', name: '', price: '29', max_branches: '1', max_staff: '10', max_services: '50' });

  const filteredTenants = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return data.tenants;
    return data.tenants.filter(
      (t) => t.name.toLowerCase().includes(q) || t.slug.toLowerCase().includes(q) || (t.owner_email ?? '').toLowerCase().includes(q)
    );
  }, [data.tenants, search]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return data.users;
    return data.users.filter(
      (u) => u.full_name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q) || (u.tenant_name ?? '').toLowerCase().includes(q)
    );
  }, [data.users, search]);

  if (data.loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#faf8f5]">
        <Spinner label="Loading platform console…" />
      </div>
    );
  }

  const createSalon = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setBusy(true);
    try {
      await api.post('/platform/tenants/', { ...salonForm, plan_id: salonForm.plan_id || null });
      setCreateOpen(false);
      setSalonForm({ name: '', slug: '', owner_email: '', phone: '', address: '', currency: 'ETB', primary_color: '#B4854C', secondary_color: '#8A5F2C', accent_color: '#D97706', login_tagline: '', plan_id: '' });
      toast.show('Salon provisioned');
      void data.reload();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Failed to create salon.');
    } finally {
      setBusy(false);
    }
  };

  const toggleTenantStatus = async (t: PlatformTenantRow) => {
    const next = t.status === 'suspended' ? 'active' : 'suspended';
    try {
      await api.post(`/platform/tenants/${t.id}/status/`, { status: next });
      toast.show(`${t.name} marked ${next}`);
      void data.reload();
    } catch (err) {
      toast.show(err instanceof ApiError ? err.message : 'Status update failed', 'err');
    }
  };

  const saveSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subTenant) return;
    setBusy(true);
    try {
      await api.post(`/platform/tenants/${subTenant.id}/subscription/`, {
        plan_id: subPlan || null,
        subscription_ends_at: subEnds || null,
      });
      setSubTenant(null);
      toast.show('Subscription updated');
      void data.reload();
    } catch (err) {
      toast.show(err instanceof ApiError ? err.message : 'Failed to update subscription', 'err');
    } finally {
      setBusy(false);
    }
  };

  const savePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post('/platform/plans/', {
        code: planForm.code.trim().toLowerCase(),
        name: planForm.name.trim(),
        price_monthly: Math.round((Number(planForm.price) || 0) * 100),
        max_branches: Number(planForm.max_branches) || 1,
        max_staff: Number(planForm.max_staff) || 5,
        max_services: Number(planForm.max_services) || 30,
      });
      setPlanOpen(false);
      toast.show('Plan saved');
      void data.reload();
    } catch (err) {
      toast.show(err instanceof ApiError ? err.message : 'Failed to save plan', 'err');
    } finally {
      setBusy(false);
    }
  };

  const openEditPlan = (p: Plan) => {
    setPlanForm({
      code: p.code,
      name: p.name,
      price: String(p.price_monthly_major),
      max_branches: String(p.max_branches),
      max_staff: String(p.max_staff),
      max_services: String(p.max_services),
    });
    setPlanOpen(true);
  };

  const { stats } = data;
  const openTickets = data.tickets.filter((t) => t.status !== 'resolved').length;

  return (
    <div className="min-h-screen bg-[#faf8f5]">
      {toast.node}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-[#120a05] lg:flex">
        <div className="flex items-center gap-3 border-b border-white/10 px-5 py-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#B4854C]/25">
            <ShieldCheck size={18} className="text-[#e8bd7c]" />
          </div>
          <div>
            <p className="text-sm font-semibold text-white">BeautyOS Platform</p>
            <p className="text-xs text-stone-400">Super Admin</p>
          </div>
        </div>
        <nav className="flex-1 space-y-0.5 px-3 py-4">
          {NAV.map((item) => (
            <button
              key={item.key}
              onClick={() => { setSection(item.key); setSearch(''); }}
              className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                section === item.key ? 'bg-white/10 text-white' : 'text-stone-400 hover:bg-white/5 hover:text-white'
              }`}
            >
              <item.icon size={18} />
              <span>{item.label}</span>
              {item.key === 'tickets' && openTickets > 0 && (
                <span className="ml-auto rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-[#120a05]">{openTickets}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="border-t border-white/10 p-3">
          <div className="flex items-center gap-3 px-2 py-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-xs font-semibold text-white">
              {(profile?.full_name ?? 'A').slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-white">{profile?.full_name}</p>
              <p className="truncate text-xs text-stone-400">{profile?.email}</p>
            </div>
            <button onClick={signOut} title="Sign out" className="rounded-lg p-2 text-stone-400 hover:bg-white/10 hover:text-white">
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-stone-200 bg-white/90 px-4 backdrop-blur lg:px-8">
          <h1 className="text-sm font-semibold text-stone-900">{NAV.find((n) => n.key === section)?.label}</h1>
          <button onClick={signOut} className="ml-auto text-xs font-medium text-stone-500 hover:underline lg:hidden">Sign out</button>
        </header>

        <main className="space-y-6 p-4 lg:p-8">
          {data.error && <ErrorBanner message={data.error} />}

          {section === 'overview' && (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <Kpi label="Total salons" value={String(stats.total_tenants)} hint={`${stats.active_tenants} active · ${stats.trial_tenants} trial`} icon={<Building2 size={18} />} />
                <Kpi label="MRR (USD)" value={formatMoney(stats.monthly_revenue, 'USD')} hint="Active paid plans (exact major USD)" icon={<Wallet size={18} />} tone="green" />
                <Kpi label="Total staff" value={String(stats.total_staff)} hint={`${data.branches.length} branches`} icon={<Users size={18} />} />
                <Kpi label="Open tickets" value={String(openTickets)} hint={`${stats.suspended_tenants} suspended salons`} icon={<Activity size={18} />} />
              </div>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                <div className="card p-5 lg:col-span-2">
                  <h2 className="mb-3 text-sm font-semibold text-stone-900">MRR trend (last {months} months)</h2>
                  <AreaChart data={data.mrr_history.map((m) => ({ label: labelForMonth(m.month), value: m.mrr }))} color="#B4854C" format={(v) => formatMoney(v, 'USD')} />
                </div>
                <div className="card p-5">
                  <h2 className="mb-3 text-sm font-semibold text-stone-900">Salon statuses</h2>
                  <DonutChart
                    data={[
                      { label: 'Active', value: stats.active_tenants },
                      { label: 'Trial', value: stats.trial_tenants },
                      { label: 'Suspended', value: stats.suspended_tenants },
                    ]}
                    colors={['#059669', '#D97706', '#DC2626']}
                  />
                </div>
              </div>
            </>
          )}

          {section === 'salons' && (
            <div className="space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="relative sm:w-80">
                  <Search size={16} className="absolute left-3 top-2.5 text-stone-400" />
                  <input className="input pl-9" placeholder="Search name, slug, or owner email…" value={search} onChange={(e) => setSearch(e.target.value)} />
                </div>
                <button className="btn-primary sm:ml-auto" onClick={() => { setFormError(null); setCreateOpen(true); }}>
                  <Plus size={16} /> Register salon
                </button>
              </div>
              <div className="card overflow-hidden">
                {filteredTenants.length === 0 ? (
                  <EmptyState icon={<Building2 size={28} />} title="No salons found" />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-stone-200">
                      <thead className="bg-stone-50">
                        <tr><th className="table-head">Salon</th><th className="table-head">Plan</th><th className="table-head">Status</th><th className="table-head">Branches / Staff</th><th className="table-head">Actions</th></tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100 bg-white">
                        {filteredTenants.map((t) => (
                          <tr key={t.id} className="hover:bg-stone-50">
                            <td className="table-cell font-medium">
                              <span className="inline-flex items-center gap-2">
                                <span className="h-3 w-3 rounded-full" style={{ backgroundColor: t.primary_color }} />
                                {t.name}
                              </span>
                              <span className="block text-xs text-stone-400">{t.slug} · {t.currency} · {t.owner_email ?? '—'}</span>
                            </td>
                            <td className="table-cell">{t.plan_name ?? '—'}</td>
                            <td className="table-cell">
                              <span className={`badge capitalize ${t.status === 'active' ? 'bg-emerald-50 text-emerald-700' : t.status === 'trial' ? 'bg-amber-50 text-amber-700' : 'bg-red-50 text-red-700'}`}>
                                {t.status}
                              </span>
                            </td>
                            <td className="table-cell text-xs">{t.branch_count} / {t.staff_count}</td>
                            <td className="table-cell">
                              <div className="flex flex-wrap gap-3 text-xs font-medium">
                                <button className="inline-flex items-center gap-1 brand-text hover:underline" onClick={() => { setSubTenant(t); setSubPlan(t.plan_id ?? ''); setSubEnds(t.subscription_ends_at ?? ''); }}>
                                  <CreditCard size={13} /> Subscription
                                </button>
                                <button className={`inline-flex items-center gap-1 hover:underline ${t.status === 'suspended' ? 'text-emerald-700' : 'text-red-600'}`} onClick={() => toggleTenantStatus(t)}>
                                  <Power size={13} /> {t.status === 'suspended' ? 'Activate' : 'Suspend'}
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {section === 'branches' && (
            <div className="card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-stone-200">
                  <thead className="bg-stone-50"><tr><th className="table-head">Branch</th><th className="table-head">Salon</th><th className="table-head">Phone</th><th className="table-head">Status</th></tr></thead>
                  <tbody className="divide-y divide-stone-100 bg-white">
                    {data.branches.map((b) => (
                      <tr key={b.id}><td className="table-cell font-medium">{b.name}</td><td className="table-cell">{b.tenant_name}</td><td className="table-cell text-xs">{b.phone ?? '—'}</td><td className="table-cell"><span className={`badge ${b.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-stone-100 text-stone-500'}`}>{b.is_active ? 'Active' : 'Inactive'}</span></td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {section === 'users' && (
            <div className="space-y-4">
              <div className="relative sm:w-80">
                <Search size={16} className="absolute left-3 top-2.5 text-stone-400" />
                <input className="input pl-9" placeholder="Search users…" value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
              <div className="card overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-stone-200">
                    <thead className="bg-stone-50"><tr><th className="table-head">User</th><th className="table-head">Salon</th><th className="table-head">Role</th><th className="table-head">Status</th></tr></thead>
                    <tbody className="divide-y divide-stone-100 bg-white">
                      {filteredUsers.map((u) => (
                        <tr key={u.id}>
                          <td className="table-cell font-medium">{u.full_name}<span className="block text-xs text-stone-400">{u.email}</span></td>
                          <td className="table-cell">{u.tenant_name ?? 'Platform'}</td>
                          <td className="table-cell"><span className="badge bg-blue-50 text-blue-700">{ROLE_LABELS[u.role as ProfileRole] ?? u.role}</span></td>
                          <td className="table-cell capitalize text-xs">{u.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {section === 'plans' && (
            <div className="space-y-4">
              <div className="flex justify-end">
                <button className="btn-primary" onClick={() => { setPlanForm({ code: '', name: '', price: '29', max_branches: '1', max_staff: '10', max_services: '50' }); setPlanOpen(true); }}>
                  <Plus size={16} /> New plan
                </button>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {data.plans.map((p) => (
                  <div key={p.id} className="card flex flex-col gap-3 p-5">
                    <p className="font-semibold text-stone-900">{p.name}</p>
                    <p className="text-2xl font-bold text-stone-900">
                      {p.price_monthly === 0 ? 'Free' : formatMoney(p.price_monthly_major, 'USD')}
                      {p.price_monthly > 0 && <span className="text-xs font-normal text-stone-400"> / mo</span>}
                    </p>
                    <p className="text-xs text-stone-500">Up to {p.max_branches} branch(es), {p.max_staff} staff, {p.max_services} services</p>
                    <button className="btn-secondary mt-auto !py-1.5 text-xs" onClick={() => openEditPlan(p)}>Edit plan</button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {section === 'analytics' && (
            <div className="space-y-6">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-stone-500">Window:</span>
                {[3, 6, 12].map((m) => (
                  <button key={m} onClick={() => setMonths(m)} className={`rounded-lg px-3 py-1 text-xs font-medium ${months === m ? 'brand-bg text-white' : 'bg-white border border-stone-200 text-stone-600'}`}>
                    {m}m
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <div className="card p-5">
                  <h2 className="mb-3 text-sm font-semibold text-stone-900">Cumulative salon growth</h2>
                  <AreaChart data={data.growth.map((g) => ({ label: labelForMonth(g.month), value: g.cumulative_tenants }))} color="#0F766E" format={(v) => String(Math.round(v))} />
                </div>
                <div className="card p-5">
                  <h2 className="mb-3 text-sm font-semibold text-stone-900">MRR by salon (USD)</h2>
                  <BarList
                    data={data.tenants
                      .filter((t) => t.status === 'active')
                      .map((t) => ({
                        label: t.name,
                        value: data.plans.find((p) => p.id === t.plan_id)?.price_monthly_major ?? 0,
                      }))}
                    color="#B4854C"
                    format={(v) => formatMoney(v, 'USD')}
                  />
                </div>
              </div>
            </div>
          )}

          {section === 'audit' && (
            <div className="card overflow-hidden">
              <ul className="divide-y divide-stone-100 text-sm">
                {data.activity.map((a) => (
                  <li key={a.id} className="flex items-center justify-between px-5 py-3">
                    <div>
                      <p className="font-medium text-stone-900">{a.action}</p>
                      <p className="text-xs text-stone-500">{a.actor_name ?? 'System'} · {a.tenant_name ?? 'Platform'}</p>
                    </div>
                    <span className="text-xs text-stone-400">{new Date(a.created_at).toLocaleString()}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {section === 'tickets' && <TicketsScreen />}
        </main>
      </div>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Register salon business" wide>
        <form onSubmit={createSalon} className="space-y-4">
          {formError && <ErrorBanner message={formError} />}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div><label className="label">Salon name</label><input required className="input" value={salonForm.name} onChange={(e) => setSalonForm({ ...salonForm, name: e.target.value })} /></div>
            <div><label className="label">Workspace slug</label><input required className="input" value={salonForm.slug} onChange={(e) => setSalonForm({ ...salonForm, slug: e.target.value.toLowerCase() })} /></div>
            <div><label className="label">Owner email</label><input type="email" className="input" value={salonForm.owner_email} onChange={(e) => setSalonForm({ ...salonForm, owner_email: e.target.value })} /></div>
            <div><label className="label">Currency</label><select className="input" value={salonForm.currency} onChange={(e) => setSalonForm({ ...salonForm, currency: e.target.value })}>{['ETB', 'USD', 'KES', 'NGN', 'GBP', 'EUR'].map((c) => <option key={c}>{c}</option>)}</select></div>
            <div><label className="label">Plan</label><select className="input" value={salonForm.plan_id} onChange={(e) => setSalonForm({ ...salonForm, plan_id: e.target.value })}><option value="">Default (Trial)</option>{data.plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
            <div><label className="label">Primary color</label><input type="color" className="h-10 w-full cursor-pointer rounded border border-stone-300" value={salonForm.primary_color} onChange={(e) => setSalonForm({ ...salonForm, primary_color: e.target.value })} /></div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setCreateOpen(false)}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Creating…' : 'Create salon'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={!!subTenant} onClose={() => setSubTenant(null)} title={subTenant ? `Subscription — ${subTenant.name}` : ''}>
        <form onSubmit={saveSubscription} className="space-y-4">
          <div>
            <label className="label">Plan</label>
            <select className="input" value={subPlan} onChange={(e) => setSubPlan(e.target.value)}>
              {data.plans.map((p) => <option key={p.id} value={p.id}>{p.name} ({formatMoney(p.price_monthly_major, 'USD')}/mo)</option>)}
            </select>
          </div>
          <div><label className="label">Subscription ends at</label><input type="date" className="input" value={subEnds} onChange={(e) => setSubEnds(e.target.value)} /></div>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setSubTenant(null)}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save subscription'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={planOpen} onClose={() => setPlanOpen(false)} title="Save subscription plan">
        <form onSubmit={savePlan} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div><label className="label">Code</label><input required className="input" value={planForm.code} onChange={(e) => setPlanForm({ ...planForm, code: e.target.value })} /></div>
            <div><label className="label">Name</label><input required className="input" value={planForm.name} onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })} /></div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div><label className="label">Price (USD / mo)</label><input required type="number" min="0" step="0.01" className="input" value={planForm.price} onChange={(e) => setPlanForm({ ...planForm, price: e.target.value })} /></div>
            <div><label className="label">Max branches</label><input required type="number" min="1" className="input" value={planForm.max_branches} onChange={(e) => setPlanForm({ ...planForm, max_branches: e.target.value })} /></div>
            <div><label className="label">Max staff</label><input required type="number" min="1" className="input" value={planForm.max_staff} onChange={(e) => setPlanForm({ ...planForm, max_staff: e.target.value })} /></div>
            <div><label className="label">Max services</label><input required type="number" min="1" className="input" value={planForm.max_services} onChange={(e) => setPlanForm({ ...planForm, max_services: e.target.value })} /></div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setPlanOpen(false)}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save plan'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function Kpi({ label, value, hint, icon, tone }: { label: string; value: string; hint?: string; icon: React.ReactNode; tone?: 'green' }) {
  return (
    <div className="card p-5">
      <div className="flex items-center gap-3 text-stone-500">
        <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${tone === 'green' ? 'bg-emerald-50 text-emerald-700' : 'bg-stone-100 text-stone-600'}`}>{icon}</span>
        <span className="text-sm">{label}</span>
      </div>
      <p className="mt-3 text-2xl font-bold text-stone-900">{value}</p>
      {hint && <p className="mt-1 text-xs text-stone-400">{hint}</p>}
    </div>
  );
}
