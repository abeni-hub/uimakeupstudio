import { useCallback, useEffect, useState } from 'react';
import { Users, Plus, Search } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useBranding } from '@/lib/branding';
import { Modal, ErrorBanner, EmptyState, Spinner, useToast } from '@/components/ui';
import { formatMoney, type Customer, type Order } from '@/lib/types';

export function CustomersScreen() {
  const { currency } = useBranding();
  const toast = useToast();
  const [rows, setRows] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [detail, setDetail] = useState<Customer | null>(null);
  const [detailOrders, setDetailOrders] = useState<Order[]>([]);
  const [form, setForm] = useState({
    full_name: '',
    phone: '',
    email: '',
    birthday: '',
    gender: 'female',
    notes: '',
    photo_consent: false,
  });

  const load = useCallback(async () => {
    setError(null);
    try {
      const data = await api.get<Customer[]>('/salon/customers/');
      setRows(data);
    } catch {
      setError('Could not load customers.');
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
    try {
      await api.post('/salon/customers/', {
        full_name: form.full_name.trim(),
        phone: form.phone.trim() || null,
        email: form.email.trim() || null,
        birthday: form.birthday || null,
        gender: form.gender || null,
        notes: form.notes.trim() || null,
        photo_consent: form.photo_consent,
      });
      setOpen(false);
      setForm({ full_name: '', phone: '', email: '', birthday: '', gender: 'female', notes: '', photo_consent: false });
      toast.show('Customer added');
      void load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Could not save customer.');
    } finally {
      setBusy(false);
    }
  };

  const openDetail = async (c: Customer) => {
    setDetail(c);
    setDetailOrders([]);
    try {
      const orders = await api.get<Order[]>(`/salon/customers/${c.id}/orders/`);
      setDetailOrders(orders);
    } catch {
      // ignore
    }
  };

  const filtered = rows.filter((r) =>
    search.trim() === ''
      ? true
      : r.full_name.toLowerCase().includes(search.toLowerCase()) ||
        (r.phone ?? '').includes(search)
  );

  if (loading) return <Spinner label="Loading customers…" />;

  return (
    <div className="space-y-4">
      {toast.node}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative sm:w-72">
          <Search size={16} className="absolute left-3 top-2.5 text-stone-400" />
          <input className="input pl-9" placeholder="Search name or phone…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <button className="btn-primary sm:ml-auto" onClick={() => { setFormError(null); setOpen(true); }}>
          <Plus size={16} /> Add customer
        </button>
      </div>

      {error && <ErrorBanner message={error} />}

      <div className="card overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState icon={<Users size={28} />} title={search ? 'No matches' : 'No customers yet'} hint={search ? 'Try a different search.' : 'Add your first customer to start tracking visits and loyalty.'} />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-stone-200">
              <thead className="bg-stone-50">
                <tr>
                  <th className="table-head">Name</th>
                  <th className="table-head">Phone</th>
                  <th className="table-head">Loyalty points</th>
                  <th className="table-head">Visits</th>
                  <th className="table-head"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 bg-white">
                {filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-stone-50">
                    <td className="table-cell font-medium">
                      {c.full_name}
                      {c.notes && <span className="block max-w-xs truncate text-xs text-stone-400">{c.notes}</span>}
                    </td>
                    <td className="table-cell">{c.phone ?? '—'}</td>
                    <td className="table-cell">
                      <span className="badge bg-amber-50 text-amber-700">{c.loyalty_points}</span>
                    </td>
                    <td className="table-cell">{c.orders_count}</td>
                    <td className="table-cell text-right">
                      <button className="text-xs font-medium brand-text hover:underline" onClick={() => openDetail(c)}>View profile</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Add customer">
        <form onSubmit={submit} className="space-y-4">
          {formError && <ErrorBanner message={formError} />}
          <div>
            <label className="label">Full name</label>
            <input required className="input" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Phone</label>
              <input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+251 9…" />
            </div>
            <div>
              <label className="label">Birthday</label>
              <input type="date" className="input" value={form.birthday} onChange={(e) => setForm({ ...form, birthday: e.target.value })} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Email</label>
              <input type="email" className="input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div>
              <label className="label">Gender</label>
              <select className="input" value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}>
                <option value="female">Female</option>
                <option value="male">Male</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>
          <div>
            <label className="label">Notes (preferences, allergies…)</label>
            <textarea className="input" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </div>
          <label className="flex items-center gap-2 text-sm text-stone-700">
            <input type="checkbox" checked={form.photo_consent} onChange={(e) => setForm({ ...form, photo_consent: e.target.checked })} />
            Customer has given consent for before/after photos
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save customer'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={!!detail} onClose={() => setDetail(null)} title={detail?.full_name ?? ''} wide>
        {detail && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3 text-stone-600">
              <p>Phone: <span className="text-stone-900">{detail.phone ?? '—'}</span></p>
              <p>Email: <span className="text-stone-900">{detail.email ?? '—'}</span></p>
              <p>Birthday: <span className="text-stone-900">{detail.birthday ?? '—'}</span></p>
              <p>Loyalty points: <span className="text-stone-900">{detail.loyalty_points}</span></p>
            </div>
            {detail.notes && <p className="rounded-lg bg-amber-50 p-3 text-amber-800">{detail.notes}</p>}
            <div>
              <h4 className="mb-2 font-semibold text-stone-900">Recent orders</h4>
              {detailOrders.length === 0 ? (
                <p className="text-stone-400">No orders yet.</p>
              ) : (
                <ul className="divide-y divide-stone-100 rounded-lg border border-stone-200">
                  {detailOrders.map((o) => (
                    <li key={o.id} className="flex items-center justify-between px-3 py-2">
                      <span className="text-stone-700">#{o.order_number}</span>
                      <span className="text-xs text-stone-500">{new Date(o.created_at).toLocaleDateString()}</span>
                      <span className="font-medium">{formatMoney(o.total, currency)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
