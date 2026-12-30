import { useCallback, useEffect, useState } from 'react';
import { Building2, Plus, UserPlus, Copy, Trash2 } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/AuthContext';
import { useBranding } from '@/lib/branding';
import { Modal, ErrorBanner, EmptyState, Spinner, useToast } from '@/components/ui';
import { ROLE_LABELS, formatMoney, type Branch, type ProfileRole, type StaffInvite, type StaffMember } from '@/lib/types';

const INVITABLE: ProfileRole[] = [
  'receptionist',
  'general_manager',
  'branch_manager',
  'hair_stylist',
  'nail_technician',
  'makeup_artist',
  'inventory_manager',
  'accountant',
  'hr_manager',
];

export function BranchesScreen() {
  const { profile } = useAuth();
  const { currency } = useBranding();
  const toast = useToast();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [invites, setInvites] = useState<StaffInvite[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const canManageBranches = ['salon_owner', 'general_manager', 'branch_manager'].includes(profile?.role ?? '');
  const canManageStaff = ['salon_owner', 'general_manager', 'hr_manager'].includes(profile?.role ?? '');

  const [branchOpen, setBranchOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [bForm, setBForm] = useState({ name: '', address: '', phone: '' });

  const [staffOpen, setStaffOpen] = useState(false);
  const [staffMode, setStaffMode] = useState<'create' | 'invite'>('invite');
  const [sForm, setSForm] = useState({
    full_name: '', email: '', password: '', role: 'receptionist' as ProfileRole,
    position: '', phone: '', branch_id: '', salary_type: 'monthly', salary_amount: '0', commission_pct: '0',
  });
  const [inviteLink, setInviteLink] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [b, st] = await Promise.all([
        api.get<Branch[]>('/salon/branches/'),
        api.get<{ staff: StaffMember[]; invites: StaffInvite[] }>('/salon/staff/'),
      ]);
      setBranches(b);
      setStaff(st.staff);
      setInvites(st.invites);
    } catch {
      setError('Could not load branches and staff.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const submitBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setBusy(true);
    try {
      await api.post('/salon/branches/', {
        name: bForm.name.trim(),
        address: bForm.address.trim() || null,
        phone: bForm.phone.trim() || null,
      });
      setBranchOpen(false);
      setBForm({ name: '', address: '', phone: '' });
      toast.show('Branch created');
      void load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Could not create branch.');
    } finally {
      setBusy(false);
    }
  };

  const submitStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setInviteLink(null);
    setBusy(true);
    try {
      if (staffMode === 'invite') {
        const inv = await api.post<StaffInvite>('/salon/staff/invite/', {
          full_name: sForm.full_name.trim(),
          email: sForm.email.trim(),
          role: sForm.role,
          position: sForm.position.trim() || 'Staff',
          phone: sForm.phone.trim() || null,
          branch_id: sForm.branch_id || null,
        });
        const link = `${window.location.origin}/signup?invite=${inv.token}`;
        setInviteLink(link);
        toast.show('Invite created — share the link below');
      } else {
        await api.post('/salon/staff/', {
          full_name: sForm.full_name.trim(),
          email: sForm.email.trim(),
          password: sForm.password,
          role: sForm.role,
          position: sForm.position.trim() || 'Staff',
          phone: sForm.phone.trim() || null,
          branch_id: sForm.branch_id || null,
          salary_type: sForm.salary_type,
          salary_amount: Number(sForm.salary_amount) || 0,
          commission_pct: Number(sForm.commission_pct) || 0,
        });
        setStaffOpen(false);
        toast.show('Staff account created');
      }
      void load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  };

  const toggleStaff = async (s: StaffMember) => {
    try {
      await api.post(`/salon/staff/${s.id}/toggle-status/`);
      toast.show(s.is_active ? 'Staff member deactivated' : 'Staff member reactivated');
      void load();
    } catch (err) {
      toast.show(err instanceof ApiError ? err.message : 'Update failed', 'err');
    }
  };

  const revokeInvite = async (id: string) => {
    await api.del(`/salon/staff/invites/${id}/`);
    toast.show('Invite revoked');
    void load();
  };

  if (loading) return <Spinner label="Loading branches and staff…" />;

  return (
    <div className="space-y-6">
      {toast.node}
      {error && <ErrorBanner message={error} />}

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-stone-900">Branches</h3>
          {canManageBranches && (
            <button className="btn-primary" onClick={() => { setFormError(null); setBranchOpen(true); }}>
              <Plus size={16} /> Add branch
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {branches.map((b) => (
            <div key={b.id} className="card p-5">
              <div className="flex items-center gap-2">
                <Building2 size={18} className="text-stone-400" />
                <p className="font-semibold text-stone-900">{b.name}</p>
                {b.is_main && <span className="badge bg-amber-50 text-amber-700">Main</span>}
              </div>
              <p className="mt-2 text-sm text-stone-500">{b.address ?? 'No address'}</p>
              <p className="text-xs text-stone-400">{b.phone ?? ''}</p>
            </div>
          ))}
        </div>
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-stone-900">Staff &amp; roles</h3>
          {canManageStaff && (
            <button className="btn-primary" onClick={() => {
              setFormError(null);
              setInviteLink(null);
              setSForm({ full_name: '', email: '', password: '', role: 'receptionist', position: '', phone: '', branch_id: branches[0]?.id ?? '', salary_type: 'monthly', salary_amount: '0', commission_pct: '0' });
              setStaffOpen(true);
            }}>
              <UserPlus size={16} /> Add / invite staff
            </button>
          )}
        </div>
        <div className="card overflow-hidden">
          {staff.length === 0 ? (
            <EmptyState icon={<UserPlus size={28} />} title="No staff yet" />
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-stone-200">
                <thead className="bg-stone-50">
                  <tr>
                    <th className="table-head">Name</th>
                    <th className="table-head">Role</th>
                    <th className="table-head">Compensation</th>
                    <th className="table-head">Status</th>
                    <th className="table-head"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 bg-white">
                  {staff.map((s) => (
                    <tr key={s.id} className="hover:bg-stone-50">
                      <td className="table-cell font-medium">
                        {s.full_name}
                        <span className="block text-xs text-stone-400">{s.email} · {s.position}</span>
                      </td>
                      <td className="table-cell"><span className="badge bg-blue-50 text-blue-700">{ROLE_LABELS[s.role]}</span></td>
                      <td className="table-cell text-xs capitalize">
                        {s.salary_type} · {formatMoney(s.salary_amount, currency)}
                        {s.commission_pct > 0 ? ` + ${s.commission_pct}%` : ''}
                      </td>
                      <td className="table-cell">
                        <span className={`badge ${s.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-stone-100 text-stone-500'}`}>
                          {s.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="table-cell text-right">
                        {canManageStaff && s.role !== 'salon_owner' && s.user_id !== profile?.id && (
                          <button className={`text-xs font-medium hover:underline ${s.is_active ? 'text-red-600' : 'text-emerald-700'}`} onClick={() => toggleStaff(s)}>
                            {s.is_active ? 'Deactivate' : 'Reactivate'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {invites.length > 0 && (
        <section className="card overflow-hidden">
          <div className="border-b border-stone-100 px-5 py-3.5"><h3 className="text-sm font-semibold text-stone-900">Pending invites</h3></div>
          <ul className="divide-y divide-stone-100 text-sm">
            {invites.map((inv) => {
              const link = `${window.location.origin}/signup?invite=${inv.token}`;
              return (
                <li key={inv.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                  <div>
                    <p className="font-medium text-stone-900">{inv.full_name} ({inv.email})</p>
                    <p className="text-xs text-stone-500">{ROLE_LABELS[inv.role]} · expires {new Date(inv.expires_at).toLocaleDateString()}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <button type="button" className="inline-flex items-center gap-1 text-xs font-medium brand-text hover:underline" onClick={() => { void navigator.clipboard?.writeText(link); toast.show('Invite link copied'); }}>
                      <Copy size={13} /> Copy link
                    </button>
                    {canManageStaff && (
                      <button type="button" className="text-stone-400 hover:text-red-600" onClick={() => revokeInvite(inv.id)} aria-label="Revoke invite">
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <Modal open={branchOpen} onClose={() => setBranchOpen(false)} title="Add branch">
        <form onSubmit={submitBranch} className="space-y-4">
          {formError && <ErrorBanner message={formError} />}
          <div><label className="label">Branch name</label><input required className="input" value={bForm.name} onChange={(e) => setBForm({ ...bForm, name: e.target.value })} placeholder="e.g. Bole Studio" /></div>
          <div><label className="label">Address</label><input className="input" value={bForm.address} onChange={(e) => setBForm({ ...bForm, address: e.target.value })} /></div>
          <div><label className="label">Phone</label><input className="input" value={bForm.phone} onChange={(e) => setBForm({ ...bForm, phone: e.target.value })} /></div>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setBranchOpen(false)}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Create branch'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={staffOpen} onClose={() => setStaffOpen(false)} title="Add or invite staff" wide>
        <form onSubmit={submitStaff} className="space-y-4">
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-stone-100 p-1 text-xs font-medium">
            <button type="button" onClick={() => { setStaffMode('invite'); setInviteLink(null); }} className={`rounded-md py-1.5 ${staffMode === 'invite' ? 'bg-white shadow-sm' : 'text-stone-500'}`}>Send invite link</button>
            <button type="button" onClick={() => { setStaffMode('create'); setInviteLink(null); }} className={`rounded-md py-1.5 ${staffMode === 'create' ? 'bg-white shadow-sm' : 'text-stone-500'}`}>Create directly</button>
          </div>
          {formError && <ErrorBanner message={formError} />}
          {inviteLink && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
              <p className="font-semibold">Share this secure single-use invite link:</p>
              <p className="mt-1 break-all font-mono">{inviteLink}</p>
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div><label className="label">Full name</label><input required className="input" value={sForm.full_name} onChange={(e) => setSForm({ ...sForm, full_name: e.target.value })} /></div>
            <div><label className="label">Email</label><input required type="email" className="input" value={sForm.email} onChange={(e) => setSForm({ ...sForm, email: e.target.value })} /></div>
            <div>
              <label className="label">Role</label>
              <select className="input" value={sForm.role} onChange={(e) => setSForm({ ...sForm, role: e.target.value as ProfileRole })}>
                {INVITABLE.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
              </select>
            </div>
            <div><label className="label">Job title</label><input className="input" value={sForm.position} onChange={(e) => setSForm({ ...sForm, position: e.target.value })} placeholder="e.g. Stylist" /></div>
          </div>
          {staffMode === 'create' && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
              <div className="sm:col-span-2"><label className="label">Temporary password</label><input required type="password" minLength={8} className="input" value={sForm.password} onChange={(e) => setSForm({ ...sForm, password: e.target.value })} /></div>
              <div>
                <label className="label">Pay type</label>
                <select className="input" value={sForm.salary_type} onChange={(e) => setSForm({ ...sForm, salary_type: e.target.value })}>
                  <option value="monthly">Monthly</option><option value="daily">Daily</option><option value="hourly">Hourly</option><option value="commission">Commission only</option>
                </select>
              </div>
              <div><label className="label">Rate ({currency})</label><input type="number" min="0" className="input" value={sForm.salary_amount} onChange={(e) => setSForm({ ...sForm, salary_amount: e.target.value })} /></div>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setStaffOpen(false)}>Close</button>
            <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Working…' : staffMode === 'invite' ? 'Generate invite' : 'Create account'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
