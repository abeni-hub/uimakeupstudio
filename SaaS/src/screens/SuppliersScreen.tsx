import { useCallback, useEffect, useState } from 'react';
import { Truck, Plus, PackageCheck, XCircle } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/AuthContext';
import { useBranding } from '@/lib/branding';
import { Modal, ErrorBanner, EmptyState, Spinner, useToast } from '@/components/ui';
import {
  formatMoney,
  PO_STATUS_LABELS,
  type Branch,
  type InventoryItem,
  type PurchaseOrder,
  type Supplier,
} from '@/lib/types';

export function SuppliersScreen() {
  const { profile } = useAuth();
  const { currency } = useBranding();
  const toast = useToast();

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const canManage = ['salon_owner', 'general_manager', 'branch_manager', 'inventory_manager'].includes(profile?.role ?? '');

  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [form, setForm] = useState({ name: '', phone: '', email: '', address: '', notes: '' });

  const [poOpen, setPoOpen] = useState(false);
  const [poSupplier, setPoSupplier] = useState('');
  const [poBranch, setPoBranch] = useState('');
  const [poExpected, setPoExpected] = useState('');
  const [poNotes, setPoNotes] = useState('');
  const [poLines, setPoLines] = useState<{ inventory_item_id: string; quantity: string }[]>([{ inventory_item_id: '', quantity: '1' }]);
  const [poBusy, setPoBusy] = useState(false);
  const [poError, setPoError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [s, po, inv, br] = await Promise.all([
        api.get<Supplier[]>('/salon/suppliers/'),
        api.get<PurchaseOrder[]>('/salon/purchase-orders/'),
        api.get<InventoryItem[]>('/salon/inventory/?is_active=true'),
        api.get<Branch[]>('/salon/branches/'),
      ]);
      setSuppliers(s);
      setOrders(po);
      setItems(inv);
      setBranches(br);
    } catch {
      setError('Could not load purchasing data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const submitSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setBusy(true);
    const payload = {
      name: form.name.trim(),
      phone: form.phone.trim() || null,
      email: form.email.trim() || null,
      address: form.address.trim() || null,
      notes: form.notes.trim() || null,
    };
    try {
      if (editing) await api.patch(`/salon/suppliers/${editing.id}/`, payload);
      else await api.post('/salon/suppliers/', payload);
      setOpen(false);
      toast.show(editing ? 'Supplier updated' : 'Supplier added');
      void load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Could not save supplier.');
    } finally {
      setBusy(false);
    }
  };

  const submitPo = async (e: React.FormEvent) => {
    e.preventDefault();
    setPoError(null);
    const lines = poLines
      .filter((l) => l.inventory_item_id)
      .map((l) => ({ inventory_item_id: l.inventory_item_id, quantity: Number(l.quantity) }));
    if (lines.length === 0) {
      setPoError('Add at least one product.');
      return;
    }
    setPoBusy(true);
    try {
      const po = await api.post<PurchaseOrder>('/salon/purchase-orders/', {
        supplier_id: poSupplier,
        branch_id: poBranch || null,
        expected_date: poExpected || null,
        notes: poNotes.trim() || null,
        items: lines,
      });
      setPoOpen(false);
      toast.show(`Purchase order ${po.po_number} created`);
      void load();
    } catch (err) {
      setPoError(err instanceof ApiError ? err.message : 'Could not create purchase order.');
    } finally {
      setPoBusy(false);
    }
  };

  const receivePo = async (po: PurchaseOrder) => {
    try {
      await api.post(`/salon/purchase-orders/${po.id}/receive/`);
      toast.show(`${po.po_number} received — stock updated`);
      void load();
    } catch (err) {
      toast.show(err instanceof ApiError ? err.message : 'Receive failed', 'err');
    }
  };

  const cancelPo = async (po: PurchaseOrder) => {
    try {
      await api.post(`/salon/purchase-orders/${po.id}/cancel/`);
      toast.show('Purchase order cancelled');
      void load();
    } catch (err) {
      toast.show(err instanceof ApiError ? err.message : 'Cancel failed', 'err');
    }
  };

  if (loading) return <Spinner label="Loading purchasing…" />;

  return (
    <div className="space-y-6">
      {toast.node}
      {error && <ErrorBanner message={error} />}

      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm text-stone-500">
          {orders.filter((o) => o.status === 'draft' || o.status === 'submitted').length} open purchase order(s)
        </p>
        {canManage && (
          <div className="ml-auto flex gap-2">
            <button className="btn-secondary" onClick={() => { setEditing(null); setForm({ name: '', phone: '', email: '', address: '', notes: '' }); setFormError(null); setOpen(true); }}>
              <Plus size={16} /> Add supplier
            </button>
            <button className="btn-primary" disabled={suppliers.length === 0 || items.length === 0} onClick={() => {
              setPoSupplier(suppliers[0]?.id ?? '');
              setPoBranch('');
              setPoExpected('');
              setPoNotes('');
              setPoLines([{ inventory_item_id: '', quantity: '1' }]);
              setPoError(null);
              setPoOpen(true);
            }}>
              <Truck size={16} /> New PO
            </button>
          </div>
        )}
      </div>

      <section className="card overflow-hidden">
        <div className="border-b border-stone-100 px-5 py-3.5"><h3 className="text-sm font-semibold text-stone-900">Purchase orders</h3></div>
        {orders.length === 0 ? (
          <EmptyState icon={<Truck size={26} />} title="No purchase orders yet" hint="Create a PO to restock products through the inventory ledger." />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-stone-200">
              <thead className="bg-stone-50">
                <tr>
                  <th className="table-head">PO #</th>
                  <th className="table-head">Supplier</th>
                  <th className="table-head">Total</th>
                  <th className="table-head">Status</th>
                  <th className="table-head">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 bg-white">
                {orders.map((po) => (
                  <tr key={po.id} className="hover:bg-stone-50">
                    <td className="table-cell font-medium">{po.po_number}</td>
                    <td className="table-cell">{po.supplier_name}</td>
                    <td className="table-cell font-semibold">{formatMoney(po.total, currency)}</td>
                    <td className="table-cell">
                      <span className={`badge ${po.status === 'received' ? 'bg-emerald-50 text-emerald-700' : po.status === 'cancelled' ? 'bg-red-50 text-red-700' : 'bg-blue-50 text-blue-700'}`}>
                        {PO_STATUS_LABELS[po.status]}
                      </span>
                    </td>
                    <td className="table-cell">
                      {canManage && ['draft', 'submitted'].includes(po.status) && (
                        <div className="flex gap-3 text-xs font-medium">
                          <button className="inline-flex items-center gap-1 text-emerald-700 hover:underline" onClick={() => receivePo(po)}>
                            <PackageCheck size={14} /> Receive
                          </button>
                          <button className="inline-flex items-center gap-1 text-red-600 hover:underline" onClick={() => cancelPo(po)}>
                            <XCircle size={14} /> Cancel
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card overflow-hidden">
        <div className="border-b border-stone-100 px-5 py-3.5"><h3 className="text-sm font-semibold text-stone-900">Suppliers</h3></div>
        {suppliers.length === 0 ? (
          <p className="p-6 text-center text-sm text-stone-400">No suppliers added yet.</p>
        ) : (
          <ul className="divide-y divide-stone-100">
            {suppliers.map((s) => (
              <li key={s.id} className="flex items-center justify-between px-5 py-3 text-sm">
                <div>
                  <p className="font-medium text-stone-900">{s.name}</p>
                  <p className="text-xs text-stone-500">{[s.phone, s.address].filter(Boolean).join(' · ') || 'No contact info'}</p>
                </div>
                {canManage && (
                  <button className="text-xs font-medium brand-text hover:underline" onClick={() => {
                    setEditing(s);
                    setForm({ name: s.name, phone: s.phone ?? '', email: s.email ?? '', address: s.address ?? '', notes: s.notes ?? '' });
                    setFormError(null);
                    setOpen(true);
                  }}>Edit</button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? 'Edit supplier' : 'Add supplier'}>
        <form onSubmit={submitSupplier} className="space-y-4">
          {formError && <ErrorBanner message={formError} />}
          <div><label className="label">Name</label><input required className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-4">
            <div><label className="label">Phone</label><input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
            <div><label className="label">Email</label><input type="email" className="input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
          </div>
          <div><label className="label">Address</label><input className="input" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></div>
          <div><label className="label">Notes</label><textarea className="input" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save supplier'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={poOpen} onClose={() => setPoOpen(false)} title="New purchase order" wide>
        <form onSubmit={submitPo} className="space-y-4">
          {poError && <ErrorBanner message={poError} />}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="label">Supplier</label>
              <select required className="input" value={poSupplier} onChange={(e) => setPoSupplier(e.target.value)}>
                {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Branch</label>
              <select className="input" value={poBranch} onChange={(e) => setPoBranch(e.target.value)}>
                <option value="">Central</option>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Expected date</label>
              <input type="date" className="input" value={poExpected} onChange={(e) => setPoExpected(e.target.value)} />
            </div>
          </div>
          <div className="space-y-2">
            <label className="label">Items</label>
            {poLines.map((line, i) => (
              <div key={i} className="flex gap-2">
                <select className="input flex-1" value={line.inventory_item_id} onChange={(e) => setPoLines(poLines.map((x, j) => (j === i ? { ...x, inventory_item_id: e.target.value } : x)))}>
                  <option value="">Choose product…</option>
                  {items.map((it) => <option key={it.id} value={it.id}>{it.name} ({it.unit})</option>)}
                </select>
                <input type="number" min="0.01" step="0.01" className="input !w-24" value={line.quantity} onChange={(e) => setPoLines(poLines.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)))} />
              </div>
            ))}
            <button type="button" className="text-xs font-medium brand-text hover:underline" onClick={() => setPoLines([...poLines, { inventory_item_id: '', quantity: '1' }])}>
              + Add line
            </button>
          </div>
          <div><label className="label">Notes</label><textarea className="input" rows={2} value={poNotes} onChange={(e) => setPoNotes(e.target.value)} /></div>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setPoOpen(false)}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={poBusy}>{poBusy ? 'Creating…' : 'Create PO'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
