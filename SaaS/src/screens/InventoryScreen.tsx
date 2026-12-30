import { useCallback, useEffect, useState } from 'react';
import { Package, Plus, AlertTriangle } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useBranding } from '@/lib/branding';
import { Modal, ErrorBanner, EmptyState, Spinner, useToast } from '@/components/ui';
import { formatMoney, type InventoryItem, type StockMovement } from '@/lib/types';

export function InventoryScreen() {
  const { currency } = useBranding();
  const toast = useToast();
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [editing, setEditing] = useState<InventoryItem | null>(null);
  const [form, setForm] = useState({ name: '', sku: '', category: '', unit: 'pcs', purchase_price: '', selling_price: '', min_stock: '5', expiry_date: '' });

  const [moveItem, setMoveItem] = useState<InventoryItem | null>(null);
  const [moveType, setMoveType] = useState<'purchase' | 'adjustment' | 'damage' | 'transfer_out'>('purchase');
  const [moveQty, setMoveQty] = useState('');
  const [moveRef, setMoveRef] = useState('');
  const [moveBusy, setMoveBusy] = useState(false);
  const [moveError, setMoveError] = useState<string | null>(null);

  const [historyItem, setHistoryItem] = useState<InventoryItem | null>(null);
  const [history, setHistory] = useState<StockMovement[]>([]);

  const load = useCallback(async () => {
    setError(null);
    try {
      setItems(await api.get<InventoryItem[]>('/salon/inventory/'));
    } catch {
      setError('Could not load inventory.');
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
      sku: form.sku.trim() || null,
      category: form.category.trim() || null,
      unit: form.unit.trim() || 'pcs',
      purchase_price: Number(form.purchase_price) || 0,
      selling_price: Number(form.selling_price) || 0,
      min_stock_level: Number(form.min_stock) || 0,
      expiry_date: form.expiry_date || null,
    };
    try {
      if (editing) await api.patch(`/salon/inventory/${editing.id}/`, payload);
      else await api.post('/salon/inventory/', payload);
      setOpen(false);
      toast.show(editing ? 'Product updated' : 'Product added');
      void load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Could not save product.');
    } finally {
      setBusy(false);
    }
  };

  const submitMove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moveItem) return;
    setMoveError(null);
    setMoveBusy(true);
    const qty = Number(moveQty);
    const signed = moveType === 'purchase' ? Math.abs(qty) : moveType === 'damage' || moveType === 'transfer_out' ? -Math.abs(qty) : qty;
    try {
      await api.post(`/salon/inventory/${moveItem.id}/move/`, {
        movement_type: moveType,
        quantity: signed,
        reference: moveRef.trim() || null,
      });
      setMoveItem(null);
      setMoveQty('');
      setMoveRef('');
      toast.show('Stock updated');
      void load();
    } catch (err) {
      setMoveError(err instanceof ApiError ? err.message : 'Stock update failed.');
    } finally {
      setMoveBusy(false);
    }
  };

  const openHistory = async (item: InventoryItem) => {
    setHistoryItem(item);
    setHistory([]);
    try {
      setHistory(await api.get<StockMovement[]>(`/salon/inventory/${item.id}/movements/`));
    } catch {
      // ignore
    }
  };

  if (loading) return <Spinner label="Loading inventory…" />;
  const lowStock = items.filter((i) => i.stock_quantity <= i.min_stock_level);

  return (
    <div className="space-y-4">
      {toast.node}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        {lowStock.length > 0 && (
          <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
            <AlertTriangle size={16} />
            {lowStock.length} product{lowStock.length > 1 ? 's' : ''} low on stock
          </div>
        )}
        <button
          className="btn-primary sm:ml-auto"
          onClick={() => {
            setEditing(null);
            setForm({ name: '', sku: '', category: '', unit: 'pcs', purchase_price: '', selling_price: '', min_stock: '5', expiry_date: '' });
            setFormError(null);
            setOpen(true);
          }}
        >
          <Plus size={16} /> Add product
        </button>
      </div>
      {error && <ErrorBanner message={error} />}
      <div className="card overflow-hidden">
        {items.length === 0 ? (
          <EmptyState icon={<Package size={28} />} title="No products yet" hint="Register products to track stock levels and sales." />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-stone-200">
              <thead className="bg-stone-50">
                <tr>
                  <th className="table-head">Product</th>
                  <th className="table-head">SKU</th>
                  <th className="table-head">Stock</th>
                  <th className="table-head">Cost</th>
                  <th className="table-head">Retail</th>
                  <th className="table-head">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 bg-white">
                {items.map((i) => {
                  const low = i.stock_quantity <= i.min_stock_level;
                  return (
                    <tr key={i.id} className={`hover:bg-stone-50 ${low ? 'bg-amber-50/40' : ''}`}>
                      <td className="table-cell font-medium">{i.name}<span className="block text-xs text-stone-400">{i.category}</span></td>
                      <td className="table-cell text-xs">{i.sku ?? '—'}</td>
                      <td className="table-cell">
                        <span className={low ? 'font-semibold text-amber-700' : ''}>{i.stock_quantity} {i.unit}</span>
                        <span className="block text-xs text-stone-400">min {i.min_stock_level}</span>
                      </td>
                      <td className="table-cell">{formatMoney(i.purchase_price, currency)}</td>
                      <td className="table-cell">{formatMoney(i.selling_price, currency)}</td>
                      <td className="table-cell">
                        <div className="flex flex-wrap gap-2 text-xs font-medium">
                          <button className="brand-text hover:underline" onClick={() => { setMoveItem(i); setMoveError(null); }}>Adjust</button>
                          <button className="text-stone-600 hover:underline" onClick={() => openHistory(i)}>History</button>
                          <button className="text-stone-600 hover:underline" onClick={() => {
                            setEditing(i);
                            setForm({
                              name: i.name, sku: i.sku ?? '', category: i.category ?? '', unit: i.unit,
                              purchase_price: String(i.purchase_price), selling_price: String(i.selling_price),
                              min_stock: String(i.min_stock_level), expiry_date: i.expiry_date ?? '',
                            });
                            setFormError(null);
                            setOpen(true);
                          }}>Edit</button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? 'Edit product' : 'Add product'}>
        <form onSubmit={submit} className="space-y-4">
          {formError && <ErrorBanner message={formError} />}
          <div><label className="label">Name</label><input required className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-4">
            <div><label className="label">SKU</label><input className="input" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} /></div>
            <div><label className="label">Category</label><input className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="Makeup, Hair, Nails…" /></div>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <div><label className="label">Unit</label><input className="input" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} /></div>
            <div><label className="label">Cost ({currency})</label><input type="number" step="0.01" min="0" className="input" value={form.purchase_price} onChange={(e) => setForm({ ...form, purchase_price: e.target.value })} /></div>
            <div><label className="label">Retail ({currency})</label><input type="number" step="0.01" min="0" className="input" value={form.selling_price} onChange={(e) => setForm({ ...form, selling_price: e.target.value })} /></div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div><label className="label">Min stock alert</label><input type="number" min="0" className="input" value={form.min_stock} onChange={(e) => setForm({ ...form, min_stock: e.target.value })} /></div>
            <div><label className="label">Expiry date</label><input type="date" className="input" value={form.expiry_date} onChange={(e) => setForm({ ...form, expiry_date: e.target.value })} /></div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save product'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={!!moveItem} onClose={() => setMoveItem(null)} title={moveItem ? `Stock movement — ${moveItem.name}` : ''}>
        <form onSubmit={submitMove} className="space-y-4">
          {moveError && <ErrorBanner message={moveError} />}
          <div>
            <label className="label">Movement type</label>
            <select className="input" value={moveType} onChange={(e) => setMoveType(e.target.value as typeof moveType)}>
              <option value="purchase">Purchase (+)</option>
              <option value="adjustment">Adjustment (+/-)</option>
              <option value="damage">Damage (-)</option>
              <option value="transfer_out">Transfer out (-)</option>
            </select>
          </div>
          <div><label className="label">Quantity</label><input required type="number" step="0.01" className="input" value={moveQty} onChange={(e) => setMoveQty(e.target.value)} /></div>
          <div><label className="label">Reference</label><input className="input" value={moveRef} onChange={(e) => setMoveRef(e.target.value)} placeholder="Invoice no, reason…" /></div>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setMoveItem(null)}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={moveBusy}>{moveBusy ? 'Saving…' : 'Record movement'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={!!historyItem} onClose={() => setHistoryItem(null)} title={historyItem ? `Stock history — ${historyItem.name}` : ''} wide>
        {history.length === 0 ? (
          <p className="py-6 text-center text-sm text-stone-400">No stock movements recorded yet.</p>
        ) : (
          <ul className="divide-y divide-stone-100 text-sm">
            {history.map((m) => (
              <li key={m.id} className="flex items-center justify-between py-2.5">
                <div>
                  <p className="font-medium capitalize">{m.movement_type.replace('_', ' ')}</p>
                  <p className="text-xs text-stone-400">{m.reference ?? '—'} · {new Date(m.created_at).toLocaleString()}</p>
                </div>
                <span className={`font-semibold ${m.quantity > 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                  {m.quantity > 0 ? `+${m.quantity}` : m.quantity} {m.inventory_item_unit}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Modal>
    </div>
  );
}
