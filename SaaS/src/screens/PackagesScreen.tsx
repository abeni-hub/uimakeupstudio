import { useCallback, useEffect, useState } from 'react';
import { Gift, Plus, Ticket } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/AuthContext';
import { useBranding } from '@/lib/branding';
import { Modal, ErrorBanner, EmptyState, Spinner, useToast } from '@/components/ui';
import {
  formatMoney,
  PAYMENT_METHOD_LABELS,
  type Customer,
  type CustomerPackage,
  type Package,
  type PaymentMethod,
} from '@/lib/types';

export function PackagesScreen() {
  const { profile } = useAuth();
  const { currency } = useBranding();
  const toast = useToast();

  const [packages, setPackages] = useState<Package[]>([]);
  const [sold, setSold] = useState<CustomerPackage[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const canManage = ['salon_owner', 'general_manager', 'branch_manager'].includes(profile?.role ?? '');
  const canSell = ['salon_owner', 'general_manager', 'branch_manager', 'receptionist'].includes(profile?.role ?? '');

  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Package | null>(null);
  const [form, setForm] = useState({ name: '', price: '', sessions_total: '5', validity_days: '90', description: '' });

  const [sellPkg, setSellPkg] = useState<Package | null>(null);
  const [sellCustomer, setSellCustomer] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('cash');
  const [sellBusy, setSellBusy] = useState(false);
  const [sellError, setSellError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [p, s, c] = await Promise.all([
        api.get<Package[]>('/salon/packages/'),
        api.get<CustomerPackage[]>('/salon/customer-packages/'),
        api.get<Customer[]>('/salon/customers/'),
      ]);
      setPackages(p);
      setSold(s);
      setCustomers(c);
    } catch {
      setError('Could not load packages.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setBusy(true);
    const payload = {
      name: form.name.trim(),
      price: Number(form.price) || 0,
      sessions_total: Number(form.sessions_total) || 1,
      validity_days: Number(form.validity_days) || 90,
      description: form.description.trim() || null,
    };
    try {
      if (editing) await api.patch(`/salon/packages/${editing.id}/`, payload);
      else await api.post('/salon/packages/', payload);
      setOpen(false);
      toast.show(editing ? 'Package updated' : 'Package created');
      void load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Could not save package.');
    } finally {
      setBusy(false);
    }
  };

  const sell = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sellPkg) return;
    setSellError(null);
    setSellBusy(true);
    try {
      const cp = await api.post<CustomerPackage>(`/salon/packages/${sellPkg.id}/sell/`, {
        customer_id: sellCustomer,
        payment_method: payMethod,
        paid_now: true,
      });
      setSellPkg(null);
      toast.show(`Package sold — Order #${cp.order_number} recorded`);
      void load();
    } catch (err) {
      setSellError(err instanceof ApiError ? err.message : 'Sale failed.');
    } finally {
      setSellBusy(false);
    }
  };

  const redeem = async (cp: CustomerPackage) => {
    try {
      const res = await api.post<CustomerPackage>(`/salon/customer-packages/${cp.id}/redeem/`);
      toast.show(`Session redeemed — ${res.sessions_left} left`);
      void load();
    } catch (err) {
      toast.show(err instanceof ApiError ? err.message : 'Redeem failed', 'err');
      void load();
    }
  };

  if (loading) return <Spinner label="Loading packages…" />;

  return (
    <div className="space-y-6">
      {toast.node}
      {error && <ErrorBanner message={error} />}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <p className="text-sm text-stone-500">
          Prepaid bundles automatically create a completed Order &amp; Payment so revenue flows into Finance and Reports.
        </p>
        {canManage && (
          <button className="btn-primary sm:ml-auto" onClick={() => { setEditing(null); setForm({ name: '', price: '', sessions_total: '5', validity_days: '90', description: '' }); setFormError(null); setOpen(true); }}>
            <Plus size={16} /> New package
          </button>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {packages.length === 0 ? (
          <div className="card sm:col-span-2 lg:col-span-3">
            <EmptyState icon={<Gift size={28} />} title="No packages yet" hint="Create bridal or blowout bundles." />
          </div>
        ) : (
          packages.map((p) => (
            <div key={p.id} className="card flex flex-col gap-2 p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-stone-900">{p.name}</p>
                  <p className="text-xs text-stone-500">{p.sessions_total} sessions · valid {p.validity_days} days</p>
                </div>
                <span className={`badge ${p.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-stone-100 text-stone-500'}`}>{p.is_active ? 'Active' : 'Inactive'}</span>
              </div>
              {p.description && <p className="text-sm text-stone-500">{p.description}</p>}
              <p className="text-lg font-semibold brand-text">{formatMoney(p.price, currency)}</p>
              <div className="mt-auto flex flex-wrap gap-2 pt-2">
                {canSell && p.is_active && (
                  <button className="btn-primary !py-1.5 !text-xs" disabled={customers.length === 0} onClick={() => { setSellPkg(p); setSellCustomer(customers[0]?.id ?? ''); setSellError(null); }}>
                    <Ticket size={14} /> Sell package
                  </button>
                )}
                {canManage && (
                  <button className="btn-secondary !py-1.5 !text-xs" onClick={() => { setEditing(p); setForm({ name: p.name, price: String(p.price), sessions_total: String(p.sessions_total), validity_days: String(p.validity_days), description: p.description ?? '' }); setFormError(null); setOpen(true); }}>
                    Edit
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {sold.length > 0 && (
        <section className="card overflow-hidden">
          <div className="border-b border-stone-100 px-5 py-3.5"><h3 className="text-sm font-semibold text-stone-900">Sold customer packages</h3></div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-stone-200">
              <thead className="bg-stone-50">
                <tr><th className="table-head">Customer</th><th className="table-head">Package</th><th className="table-head">Order</th><th className="table-head">Remaining</th><th className="table-head">Status</th><th className="table-head"></th></tr>
              </thead>
              <tbody className="divide-y divide-stone-100 bg-white">
                {sold.map((cp) => (
                  <tr key={cp.id} className="hover:bg-stone-50">
                    <td className="table-cell font-medium">{cp.customer_name}</td>
                    <td className="table-cell">{cp.package_name}</td>
                    <td className="table-cell text-xs">{cp.order_number ? `#${cp.order_number}` : '—'}</td>
                    <td className="table-cell">{cp.sessions_left} left</td>
                    <td className="table-cell"><span className={`badge capitalize ${cp.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-stone-100 text-stone-500'}`}>{cp.status.replace('_', ' ')}</span></td>
                    <td className="table-cell text-right">
                      {canSell && cp.status === 'active' && (
                        <button className="text-xs font-medium brand-text hover:underline" onClick={() => redeem(cp)}>Redeem 1</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? 'Edit package' : 'New package'}>
        <form onSubmit={submit} className="space-y-4">
          {formError && <ErrorBanner message={formError} />}
          <div><label className="label">Name</label><input required className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div className="grid grid-cols-3 gap-4">
            <div><label className="label">Price ({currency})</label><input required type="number" min="0" step="0.01" className="input" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} /></div>
            <div><label className="label">Sessions</label><input required type="number" min="1" className="input" value={form.sessions_total} onChange={(e) => setForm({ ...form, sessions_total: e.target.value })} /></div>
            <div><label className="label">Valid (days)</label><input required type="number" min="1" className="input" value={form.validity_days} onChange={(e) => setForm({ ...form, validity_days: e.target.value })} /></div>
          </div>
          <div><label className="label">Description</label><textarea className="input" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save package'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={!!sellPkg} onClose={() => setSellPkg(null)} title={sellPkg ? `Sell — ${sellPkg.name}` : ''}>
        {sellPkg && (
          <form onSubmit={sell} className="space-y-4">
            {sellError && <ErrorBanner message={sellError} />}
            <p className="text-sm text-stone-600">Price: <strong>{formatMoney(sellPkg.price, currency)}</strong> (recorded as paid Order &amp; Payment).</p>
            <div>
              <label className="label">Customer</label>
              <select required className="input" value={sellCustomer} onChange={(e) => setSellCustomer(e.target.value)}>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.full_name}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Payment method</label>
              <select className="input" value={payMethod} onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}>
                {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((m) => <option key={m} value={m}>{PAYMENT_METHOD_LABELS[m]}</option>)}
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => setSellPkg(null)}>Cancel</button>
              <button type="submit" className="btn-primary" disabled={sellBusy}>{sellBusy ? 'Processing…' : 'Complete sale'}</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
