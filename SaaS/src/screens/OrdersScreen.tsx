import { useCallback, useEffect, useMemo, useState } from 'react';
import { ShoppingCart, Plus, Receipt, Trash2, Printer } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useBranding } from '@/lib/branding';
import { Modal, ErrorBanner, EmptyState, Spinner, useToast } from '@/components/ui';
import {
  formatMoney,
  ORDER_STATUS_LABELS,
  ORDER_TYPE_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  type Branch,
  type Customer,
  type InventoryItem,
  type Order,
  type OrderStatus,
  type OrderType,
  type PaymentMethod,
  type Service,
  type StaffMember,
} from '@/lib/types';

interface ItemLine {
  kind: 'service' | 'product';
  id: string;
  name: string;
  price: number;
  quantity: number;
  employee_id?: string;
}

export function OrdersScreen() {
  const { currency, name: salonName } = useBranding();
  const toast = useToast();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [payFilter, setPayFilter] = useState<'all' | 'unpaid'>('all');

  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [branchId, setBranchId] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [orderType, setOrderType] = useState<OrderType>('walk_in');
  const [discount, setDiscount] = useState('0');
  const [tax, setTax] = useState('0');
  const [lines, setLines] = useState<ItemLine[]>([]);

  const [payOrder, setPayOrder] = useState<Order | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('cash');
  const [payRef, setPayRef] = useState('');
  const [payError, setPayError] = useState<string | null>(null);
  const [payBusy, setPayBusy] = useState(false);

  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);

  const [branches, setBranches] = useState<Branch[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [products, setProducts] = useState<InventoryItem[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);

  const loadOrders = useCallback(async () => {
    setError(null);
    const qs = new URLSearchParams();
    if (statusFilter !== 'all') qs.set('status', statusFilter);
    if (payFilter === 'unpaid') qs.set('payment', 'unpaid');
    try {
      const data = await api.get<Order[]>(`/salon/orders/${qs.toString() ? `?${qs}` : ''}`);
      setOrders(data);
    } catch {
      setError('Could not load orders.');
    }
  }, [statusFilter, payFilter]);

  useEffect(() => {
    Promise.all([
      api.get<Branch[]>('/salon/branches/'),
      api.get<Customer[]>('/salon/customers/'),
      api.get<Service[]>('/salon/services/?is_active=true'),
      api.get<InventoryItem[]>('/salon/inventory/?is_active=true'),
      api.get<{ staff: StaffMember[] }>('/salon/staff/'),
    ])
      .then(([b, c, s, p, st]) => {
        setBranches(b);
        setBranchId(b[0]?.id ?? '');
        setCustomers(c);
        setServices(s);
        setProducts(p);
        setStaff(st.staff.filter((x) => x.is_active));
      })
      .catch(() => setError('Could not load order data.'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const linesSubtotal = useMemo(() => lines.reduce((s, l) => s + l.price * l.quantity, 0), [lines]);
  const linesTotal = useMemo(() => Math.max(0, Math.round((linesSubtotal - (Number(discount) || 0) + (Number(tax) || 0)) * 100) / 100), [linesSubtotal, discount, tax]);

  const addLine = (kind: 'service' | 'product', id: string) => {
    if (!id) return;
    const src = kind === 'service' ? services.find((s) => s.id === id) : products.find((p) => p.id === id);
    if (!src) return;
    const price = kind === 'service' ? (src as Service).price : (src as InventoryItem).selling_price;
    setLines((prev) => {
      const existing = prev.find((l) => l.kind === kind && l.id === id);
      if (existing) return prev.map((l) => (l === existing ? { ...l, quantity: l.quantity + 1 } : l));
      return [...prev, { kind, id, name: src.name, price, quantity: 1 }];
    });
  };

  const submitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (lines.length === 0) {
      setFormError('Add at least one service or product.');
      return;
    }
    setBusy(true);
    try {
      const created = await api.post<Order>('/salon/orders/', {
        branch_id: branchId,
        customer_id: customerId || null,
        order_type: orderType,
        items: lines.map((l) => ({
          kind: l.kind,
          id: l.id,
          quantity: l.quantity,
          employee_id: l.employee_id || null,
        })),
        discount: Number(discount) || 0,
        tax: Number(tax) || 0,
        status: 'confirmed',
      });
      setOpen(false);
      setLines([]);
      setDiscount('0');
      setTax('0');
      toast.show(`Order ${created.order_number} created`);
      void loadOrders();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Could not create order.');
    } finally {
      setBusy(false);
    }
  };

  const advanceStatus = async (o: Order) => {
    const flow: Record<string, OrderStatus> = {
      draft: 'pending',
      pending: 'confirmed',
      confirmed: 'in_progress',
      in_progress: 'completed',
      completed: 'closed',
    };
    const next = flow[o.status];
    if (!next) return;
    try {
      await api.post(`/salon/orders/${o.id}/set-status/`, { status: next });
      toast.show(`Order moved to ${ORDER_STATUS_LABELS[next]}`);
      void loadOrders();
    } catch (err) {
      toast.show(err instanceof ApiError ? err.message : 'Status update failed', 'err');
    }
  };

  const submitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payOrder) return;
    setPayError(null);
    setPayBusy(true);
    try {
      await api.post(`/salon/orders/${payOrder.id}/payments/`, {
        amount: Number(payAmount),
        method: payMethod,
        reference: payRef.trim() || null,
      });
      setPayOrder(null);
      setPayAmount('');
      setPayRef('');
      toast.show('Payment recorded');
      void loadOrders();
    } catch (err) {
      setPayError(err instanceof ApiError ? err.message : 'Could not record payment.');
    } finally {
      setPayBusy(false);
    }
  };

  if (loading) return <Spinner label="Loading orders…" />;

  return (
    <div className="space-y-4">
      {toast.node}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <select className="input sm:w-44" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}>
          <option value="all">All statuses</option>
          {(Object.keys(ORDER_STATUS_LABELS) as OrderStatus[]).map((s) => (
            <option key={s} value={s}>{ORDER_STATUS_LABELS[s]}</option>
          ))}
        </select>
        <select className="input sm:w-44" value={payFilter} onChange={(e) => setPayFilter(e.target.value as typeof payFilter)}>
          <option value="all">All payments</option>
          <option value="unpaid">Unpaid / Partial</option>
        </select>
        <button className="btn-primary sm:ml-auto" onClick={() => { setFormError(null); setOpen(true); }}>
          <Plus size={16} /> New order / POS
        </button>
      </div>

      {error && <ErrorBanner message={error} />}

      <div className="card overflow-hidden">
        {orders.length === 0 ? (
          <EmptyState icon={<ShoppingCart size={28} />} title="No orders yet" hint="Create a walk-in or pre-booked order to start tracking revenue." />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-stone-200">
              <thead className="bg-stone-50">
                <tr>
                  <th className="table-head">Order</th>
                  <th className="table-head">Customer</th>
                  <th className="table-head">Total</th>
                  <th className="table-head">Balance</th>
                  <th className="table-head">Status</th>
                  <th className="table-head">Payment</th>
                  <th className="table-head">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 bg-white">
                {orders.map((o) => (
                  <tr key={o.id} className="hover:bg-stone-50">
                    <td className="table-cell font-medium">
                      #{o.order_number}
                      <span className="block text-xs text-stone-400">{ORDER_TYPE_LABELS[o.order_type]}</span>
                    </td>
                    <td className="table-cell">{o.customer_name ?? 'Walk-in guest'}</td>
                    <td className="table-cell font-semibold">{formatMoney(o.total, currency)}</td>
                    <td className="table-cell text-xs">{o.balance_due > 0 ? formatMoney(o.balance_due, currency) : '—'}</td>
                    <td className="table-cell">
                      <span className="badge bg-blue-50 text-blue-700">{ORDER_STATUS_LABELS[o.status]}</span>
                    </td>
                    <td className="table-cell">
                      <span
                        className={`badge ${
                          o.payment_status === 'paid'
                            ? 'bg-emerald-50 text-emerald-700'
                            : o.payment_status === 'partially_paid'
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-red-50 text-red-700'
                        }`}
                      >
                        {PAYMENT_STATUS_LABELS[o.payment_status]}
                      </span>
                    </td>
                    <td className="table-cell">
                      <div className="flex flex-wrap gap-2 text-xs font-medium">
                        {o.balance_due > 0 && o.status !== 'cancelled' && (
                          <button
                            className="text-emerald-700 hover:underline"
                            onClick={() => {
                              setPayOrder(o);
                              setPayAmount(String(o.balance_due));
                              setPayError(null);
                            }}
                          >
                            Pay
                          </button>
                        )}
                        {['draft', 'pending', 'confirmed', 'in_progress', 'completed'].includes(o.status) && (
                          <button className="brand-text hover:underline" onClick={() => advanceStatus(o)}>Advance</button>
                        )}
                        <button className="text-stone-600 hover:underline" onClick={() => setReceiptOrder(o)}>
                          <Receipt size={14} className="inline" /> Receipt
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

      <Modal open={open} onClose={() => setOpen(false)} title="New order / POS" wide>
        <form onSubmit={submitOrder} className="space-y-4">
          {formError && <ErrorBanner message={formError} />}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="label">Branch</label>
              <select required className="input" value={branchId} onChange={(e) => setBranchId(e.target.value)}>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Customer</label>
              <select className="input" value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                <option value="">Walk-in guest</option>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.full_name}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Order type</label>
              <select className="input" value={orderType} onChange={(e) => setOrderType(e.target.value as OrderType)}>
                {(Object.keys(ORDER_TYPE_LABELS) as OrderType[]).map((t) => (
                  <option key={t} value={t}>{ORDER_TYPE_LABELS[t]}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="label">Add service</label>
              <select className="input" defaultValue="" onChange={(e) => { addLine('service', e.target.value); e.target.value = ''; }}>
                <option value="">Choose service…</option>
                {services.map((s) => <option key={s.id} value={s.id}>{s.name} · {formatMoney(s.price, currency)}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Add retail product</label>
              <select className="input" defaultValue="" onChange={(e) => { addLine('product', e.target.value); e.target.value = ''; }}>
                <option value="">Choose product…</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({p.stock_quantity} left) · {formatMoney(p.selling_price, currency)}</option>
                ))}
              </select>
            </div>
          </div>

          {lines.length > 0 && (
            <div className="space-y-2 rounded-lg border border-stone-200 p-3">
              {lines.map((l, idx) => (
                <div key={`${l.kind}-${l.id}`} className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="min-w-32 flex-1 font-medium">{l.name}</span>
                  {l.kind === 'service' && (
                    <select
                      className="input !w-36 !py-1 text-xs"
                      value={l.employee_id ?? ''}
                      onChange={(e) => setLines(lines.map((x, i) => (i === idx ? { ...x, employee_id: e.target.value } : x)))}
                    >
                      <option value="">No stylist</option>
                      {staff.map((st) => <option key={st.id} value={st.id}>{st.full_name}</option>)}
                    </select>
                  )}
                  <input
                    type="number"
                    min="1"
                    className="input !w-16 !py-1 text-center"
                    value={l.quantity}
                    onChange={(e) => setLines(lines.map((x, i) => (i === idx ? { ...x, quantity: Math.max(1, Number(e.target.value) || 1) } : x)))}
                  />
                  <span className="w-24 text-right font-medium">{formatMoney(l.price * l.quantity, currency)}</span>
                  <button type="button" className="p-1 text-stone-400 hover:text-red-600" onClick={() => setLines(lines.filter((_, i) => i !== idx))}>
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Discount ({currency})</label>
              <input type="number" min="0" step="0.01" className="input" value={discount} onChange={(e) => setDiscount(e.target.value)} />
            </div>
            <div>
              <label className="label">Tax ({currency})</label>
              <input type="number" min="0" step="0.01" className="input" value={tax} onChange={(e) => setTax(e.target.value)} />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg bg-stone-50 px-4 py-3 text-sm">
            <span>Subtotal {formatMoney(linesSubtotal, currency)}</span>
            <span className="text-base font-bold text-stone-900">Total {formatMoney(linesTotal, currency)}</span>
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Creating…' : 'Create order'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={!!payOrder} onClose={() => setPayOrder(null)} title={payOrder ? `Payment — #${payOrder.order_number}` : ''}>
        {payOrder && (
          <form onSubmit={submitPayment} className="space-y-4">
            {payError && <ErrorBanner message={payError} />}
            <p className="text-sm text-stone-600">
              Remaining balance: <strong>{formatMoney(payOrder.balance_due, currency)}</strong>
            </p>
            <div>
              <label className="label">Amount ({currency})</label>
              <input type="number" min="0.01" step="0.01" max={payOrder.balance_due} required className="input" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
            </div>
            <div>
              <label className="label">Method</label>
              <select className="input" value={payMethod} onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}>
                {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((m) => (
                  <option key={m} value={m}>{PAYMENT_METHOD_LABELS[m]}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Reference (optional)</label>
              <input className="input" value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="Telebirr / bank ref…" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => setPayOrder(null)}>Cancel</button>
              <button type="submit" className="btn-primary" disabled={payBusy}>{payBusy ? 'Saving…' : 'Record payment'}</button>
            </div>
          </form>
        )}
      </Modal>

      <Modal open={!!receiptOrder} onClose={() => setReceiptOrder(null)} title={receiptOrder ? `Receipt #${receiptOrder.order_number}` : ''}>
        {receiptOrder && (
          <div className="space-y-4 text-sm">
            <div className="border-b border-stone-200 pb-3 text-center">
              <p className="text-base font-bold text-stone-900">{salonName}</p>
              <p className="text-xs text-stone-500">{new Date(receiptOrder.created_at).toLocaleString()}</p>
              <p className="text-xs text-stone-500">Order #{receiptOrder.order_number} · {receiptOrder.branch_name}</p>
            </div>
            <ul className="space-y-1.5">
              {receiptOrder.order_items.map((li) => (
                <li key={li.id} className="flex justify-between">
                  <span>{li.quantity}× {li.name}</span>
                  <span className="font-medium">{formatMoney(li.total_line, currency)}</span>
                </li>
              ))}
            </ul>
            <dl className="space-y-1 border-t border-stone-200 pt-3">
              <div className="flex justify-between text-stone-500"><dt>Subtotal</dt><dd>{formatMoney(receiptOrder.subtotal, currency)}</dd></div>
              {receiptOrder.discount > 0 && <div className="flex justify-between text-stone-500"><dt>Discount</dt><dd>-{formatMoney(receiptOrder.discount, currency)}</dd></div>}
              {receiptOrder.tax > 0 && <div className="flex justify-between text-stone-500"><dt>Tax</dt><dd>{formatMoney(receiptOrder.tax, currency)}</dd></div>}
              <div className="flex justify-between text-base font-bold text-stone-900"><dt>Total</dt><dd>{formatMoney(receiptOrder.total, currency)}</dd></div>
              <div className="flex justify-between text-xs text-emerald-700"><dt>Paid</dt><dd>{formatMoney(receiptOrder.paid_total, currency)}</dd></div>
              <div className="flex justify-between text-xs text-stone-500"><dt>Balance due</dt><dd>{formatMoney(receiptOrder.balance_due, currency)}</dd></div>
            </dl>
            <button type="button" className="btn-secondary w-full" onClick={() => window.print()}>
              <Printer size={15} /> Print receipt
            </button>
          </div>
        )}
      </Modal>
    </div>
  );
}
