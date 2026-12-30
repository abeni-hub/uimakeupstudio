import { useCallback, useEffect, useState } from 'react';
import { Wallet, Plus } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useBranding } from '@/lib/branding';
import { Modal, ErrorBanner, Spinner, useToast, EmptyState } from '@/components/ui';
import { formatMoney, PAYMENT_METHOD_LABELS, type Branch, type Expense, type Payment } from '@/lib/types';

interface FinanceData {
  from: string;
  to: string;
  collected: number;
  expenses_total: number;
  net: number;
  outstanding: number;
  payments: Payment[];
  expenses: Expense[];
  branches: Branch[];
}

export function FinanceScreen() {
  const { currency } = useBranding();
  const toast = useToast();
  const [data, setData] = useState<FinanceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [from, setFrom] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
  });
  const [to, setTo] = useState(() => new Date().toISOString().slice(0, 10));

  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState({
    category: 'supplies',
    description: '',
    amount: '',
    paid_to: '',
    branch_id: '',
    expense_date: new Date().toISOString().slice(0, 10),
  });

  const load = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await api.get<FinanceData>(`/salon/finance/?from=${from}&to=${to}`);
      setData(res);
    } catch {
      setError('Could not load finance data.');
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setBusy(true);
    try {
      await api.post('/salon/expenses/', {
        category: form.category,
        description: form.description.trim(),
        amount: Number(form.amount),
        paid_to: form.paid_to.trim() || null,
        branch_id: form.branch_id || null,
        expense_date: form.expense_date,
      });
      setOpen(false);
      setForm({ ...form, description: '', amount: '', paid_to: '' });
      toast.show('Expense recorded');
      void load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Could not record expense.');
    } finally {
      setBusy(false);
    }
  };

  if (loading || !data) return <Spinner label="Loading finance…" />;

  return (
    <div className="space-y-4">
      {toast.node}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2">
          <input type="date" className="input sm:w-40" value={from} onChange={(e) => setFrom(e.target.value)} />
          <span className="text-xs text-stone-400">to</span>
          <input type="date" className="input sm:w-40" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        <button className="btn-primary sm:ml-auto" onClick={() => { setFormError(null); setOpen(true); }}>
          <Plus size={16} /> Record expense
        </button>
      </div>

      {error && <ErrorBanner message={error} />}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MoneyCard label="Collected this period" value={data.collected} currency={currency} tone="green" />
        <MoneyCard label="Expenses this period" value={data.expenses_total} currency={currency} tone="red" />
        <MoneyCard label="Net cash flow" value={data.net} currency={currency} tone={data.net >= 0 ? 'gray' : 'red'} />
        <MoneyCard label="Outstanding balances" value={data.outstanding} currency={currency} tone="amber" />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="card">
          <div className="border-b border-stone-100 px-5 py-4"><h3 className="text-sm font-semibold text-stone-900">Recent payments</h3></div>
          {data.payments.length === 0 ? (
            <EmptyState icon={<Wallet size={24} />} title="No payments in this period" />
          ) : (
            <ul className="divide-y divide-stone-100">
              {data.payments.slice(0, 15).map((p) => (
                <li key={p.id} className="flex items-center justify-between px-5 py-3 text-sm">
                  <div>
                    <p className="font-medium text-stone-900">#{p.order_number} · {PAYMENT_METHOD_LABELS[p.method]}</p>
                    <p className="text-xs text-stone-400">{new Date(p.received_at).toLocaleString()}</p>
                  </div>
                  <span className="font-semibold text-emerald-700">+{formatMoney(p.amount, currency)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="card">
          <div className="border-b border-stone-100 px-5 py-4"><h3 className="text-sm font-semibold text-stone-900">Expenses</h3></div>
          {data.expenses.length === 0 ? (
            <EmptyState icon={<Wallet size={24} />} title="No expenses in this period" />
          ) : (
            <ul className="divide-y divide-stone-100">
              {data.expenses.slice(0, 15).map((x) => (
                <li key={x.id} className="flex items-center justify-between px-5 py-3 text-sm">
                  <div>
                    <p className="font-medium text-stone-900">{x.description}</p>
                    <p className="text-xs capitalize text-stone-400">
                      {x.category} · {x.expense_date}{x.branch_name ? ` · ${x.branch_name}` : ''}{x.paid_to ? ` · ${x.paid_to}` : ''}
                    </p>
                  </div>
                  <span className="font-semibold text-red-600">-{formatMoney(x.amount, currency)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Record expense">
        <form onSubmit={submit} className="space-y-4">
          {formError && <ErrorBanner message={formError} />}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Category</label>
              <select className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {['rent', 'power', 'supplies', 'salaries', 'marketing', 'maintenance', 'transport', 'internet', 'cleaning', 'general'].map((c) => (
                  <option key={c} value={c} className="capitalize">{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Amount ({currency})</label>
              <input required type="number" min="0.01" step="0.01" className="input" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
            </div>
          </div>
          <div><label className="label">Description</label><input required className="input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-4">
            <div><label className="label">Date</label><input type="date" required className="input" value={form.expense_date} onChange={(e) => setForm({ ...form, expense_date: e.target.value })} /></div>
            <div><label className="label">Paid to</label><input className="input" value={form.paid_to} onChange={(e) => setForm({ ...form, paid_to: e.target.value })} /></div>
          </div>
          <div>
            <label className="label">Branch (optional)</label>
            <select className="input" value={form.branch_id} onChange={(e) => setForm({ ...form, branch_id: e.target.value })}>
              <option value="">All branches / central</option>
              {data.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Record expense'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function MoneyCard({ label, value, currency, tone }: { label: string; value: number; currency: string; tone: 'green' | 'red' | 'gray' | 'amber' }) {
  const colors = { green: 'text-emerald-700', red: 'text-red-600', gray: 'text-stone-900', amber: 'text-amber-700' };
  return (
    <div className="card p-5">
      <p className="text-sm text-stone-500">{label}</p>
      <p className={`mt-2 text-xl font-bold ${colors[tone]}`}>{formatMoney(value, currency)}</p>
    </div>
  );
}
