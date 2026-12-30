import { useCallback, useEffect, useState } from 'react';
import { BanknoteIcon, Play, CheckCircle2 } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/AuthContext';
import { useBranding } from '@/lib/branding';
import { Modal, ErrorBanner, EmptyState, Spinner, useToast } from '@/components/ui';
import { formatMoney, PAYROLL_STATUS_LABELS, type PayrollEntry, type PayrollPeriod } from '@/lib/types';

export function PayrollScreen() {
  const { profile } = useAuth();
  const { currency } = useBranding();
  const toast = useToast();

  const [periods, setPeriods] = useState<PayrollPeriod[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [open, setOpen] = useState(false);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [detail, setDetail] = useState<PayrollPeriod | null>(null);

  const canRun = ['salon_owner', 'general_manager', 'hr_manager'].includes(profile?.role ?? '');
  const canPay = ['salon_owner', 'general_manager', 'accountant'].includes(profile?.role ?? '');

  const load = useCallback(async () => {
    setError(null);
    try {
      setPeriods(await api.get<PayrollPeriod[]>('/salon/payroll/'));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load payroll.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const runPayroll = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setBusy(true);
    try {
      const period = await api.post<PayrollPeriod>('/salon/payroll/run/', { period_start: start, period_end: end });
      setOpen(false);
      toast.show(`Payroll drafted (${period.payroll_entries.length} staff)`);
      void load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Could not run payroll.');
    } finally {
      setBusy(false);
    }
  };

  const approve = async (p: PayrollPeriod) => {
    try {
      await api.post(`/salon/payroll/${p.id}/approve/`);
      toast.show('Payroll approved');
      setDetail(null);
      void load();
    } catch (err) {
      toast.show(err instanceof ApiError ? err.message : 'Approve failed', 'err');
    }
  };

  const pay = async (p: PayrollPeriod) => {
    try {
      await api.post(`/salon/payroll/${p.id}/pay/`);
      toast.show('Payroll marked paid & posted to Finance expenses');
      setDetail(null);
      void load();
    } catch (err) {
      toast.show(err instanceof ApiError ? err.message : 'Payment failed', 'err');
    }
  };

  const adjustEntry = async (entry: PayrollEntry, patch: { bonus_amount?: number; deduction_amount?: number }) => {
    try {
      await api.patch(`/salon/payroll/entries/${entry.id}/`, patch);
      const updatedList = await api.get<PayrollPeriod[]>('/salon/payroll/');
      setPeriods(updatedList);
      setDetail(updatedList.find((x) => x.id === detail?.id) ?? null);
      toast.show('Entry updated');
    } catch (err) {
      toast.show(err instanceof ApiError ? err.message : 'Update failed', 'err');
    }
  };

  if (loading) return <Spinner label="Loading payroll…" />;

  return (
    <div className="space-y-4">
      {toast.node}
      {error && <ErrorBanner message={error} />}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <p className="text-sm text-stone-500">
          Calculates monthly, daily, hourly, and commission-only pay automatically. Marking paid logs a salaries expense in Finance.
        </p>
        {canRun && (
          <button
            className="btn-primary sm:ml-auto"
            onClick={() => {
              const now = new Date();
              setStart(new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10));
              setEnd(now.toISOString().slice(0, 10));
              setFormError(null);
              setOpen(true);
            }}
          >
            <Play size={16} /> Run payroll
          </button>
        )}
      </div>

      <div className="card overflow-hidden">
        {periods.length === 0 ? (
          <EmptyState icon={<BanknoteIcon size={28} />} title="No payroll runs yet" hint="Draft a payroll period to review salaries and commissions." />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-stone-200">
              <thead className="bg-stone-50">
                <tr><th className="table-head">Period</th><th className="table-head">Total</th><th className="table-head">Status</th><th className="table-head">Paid at</th><th className="table-head">Actions</th></tr>
              </thead>
              <tbody className="divide-y divide-stone-100 bg-white">
                {periods.map((p) => (
                  <tr key={p.id} className="hover:bg-stone-50">
                    <td className="table-cell font-medium">{p.period_start} → {p.period_end}</td>
                    <td className="table-cell font-semibold">{formatMoney(p.total, currency)}</td>
                    <td className="table-cell">
                      <span className={`badge ${p.status === 'paid' ? 'bg-emerald-50 text-emerald-700' : p.status === 'approved' ? 'bg-blue-50 text-blue-700' : 'bg-stone-100 text-stone-600'}`}>
                        {PAYROLL_STATUS_LABELS[p.status]}
                      </span>
                    </td>
                    <td className="table-cell text-xs">{p.paid_at ? new Date(p.paid_at).toLocaleDateString() : '—'}</td>
                    <td className="table-cell">
                      <div className="flex flex-wrap gap-3 text-xs font-medium">
                        <button className="text-stone-600 hover:underline" onClick={() => setDetail(p)}>View</button>
                        {canRun && p.status === 'draft' && <button className="brand-text hover:underline" onClick={() => approve(p)}>Approve</button>}
                        {canPay && p.status === 'approved' && <button className="text-emerald-700 hover:underline" onClick={() => pay(p)}>Mark paid</button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Run payroll">
        <form onSubmit={runPayroll} className="space-y-4">
          {formError && <ErrorBanner message={formError} />}
          <div className="grid grid-cols-2 gap-4">
            <div><label className="label">From</label><input type="date" required className="input" value={start} onChange={(e) => setStart(e.target.value)} /></div>
            <div><label className="label">To</label><input type="date" required className="input" value={end} onChange={(e) => setEnd(e.target.value)} /></div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Calculating…' : 'Draft payroll'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={!!detail} onClose={() => setDetail(null)} title={detail ? `Payroll ${detail.period_start} → ${detail.period_end}` : ''} wide>
        {detail && (
          <div className="space-y-4">
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr><th className="table-head">Staff</th><th className="table-head">Base</th><th className="table-head">Comm.</th><th className="table-head">Bonus</th><th className="table-head">Deduct.</th><th className="table-head">Net</th></tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {detail.payroll_entries.map((e) => (
                    <tr key={e.id}>
                      <td className="table-cell font-medium">
                        {e.employee_name}
                        <span className="block text-xs capitalize text-stone-400">{e.salary_type} · {e.position}</span>
                      </td>
                      <td className="table-cell">{formatMoney(e.salary_amount, currency)}</td>
                      <td className="table-cell">{formatMoney(e.commission_amount, currency)}</td>
                      <td className="table-cell">
                        {detail.status === 'draft' && canRun ? (
                          <input
                            type="number"
                            min="0"
                            className="input !w-20 !py-1 text-xs"
                            defaultValue={e.bonus_amount}
                            onBlur={(ev) => {
                              const val = Number(ev.target.value) || 0;
                              if (val !== e.bonus_amount) void adjustEntry(e, { bonus_amount: val });
                            }}
                          />
                        ) : formatMoney(e.bonus_amount, currency)}
                      </td>
                      <td className="table-cell">
                        {detail.status === 'draft' && canRun ? (
                          <input
                            type="number"
                            min="0"
                            className="input !w-20 !py-1 text-xs"
                            defaultValue={e.deduction_amount}
                            onBlur={(ev) => {
                              const val = Number(ev.target.value) || 0;
                              if (val !== e.deduction_amount) void adjustEntry(e, { deduction_amount: val });
                            }}
                          />
                        ) : formatMoney(e.deduction_amount, currency)}
                      </td>
                      <td className="table-cell font-semibold">{formatMoney(e.net_amount, currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-right text-sm font-semibold">Total: {formatMoney(detail.total, currency)}</p>
            {canRun && detail.status === 'draft' && (
              <button className="btn-primary w-full" onClick={() => approve(detail)}>
                <CheckCircle2 size={16} /> Approve payroll
              </button>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
