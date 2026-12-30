import { useCallback, useEffect, useState } from 'react';
import { BarChart3, Download } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useBranding } from '@/lib/branding';
import { ErrorBanner, Spinner, EmptyState } from '@/components/ui';
import { formatMoney, PAYMENT_METHOD_LABELS, type PaymentMethod } from '@/lib/types';

interface ReportPayload {
  from: string;
  to: string;
  orders_count: number;
  invoiced: number;
  collected: number;
  expenses: number;
  net: number;
  by_item: { name: string; kind: string; qty: number; total: number }[];
  by_employee: { name: string; total: number; commission: number; items: number }[];
  by_payment_method: { method: PaymentMethod; total: number; count: number }[];
  appointments_total: number;
  appointments_by_status: { status: string; count: number }[];
}

function downloadCsv(filename: string, rows: (string | number)[][]) {
  const csv = rows
    .map((row) =>
      row
        .map((cell) => {
          const s = String(cell ?? '');
          return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        })
        .join(',')
    )
    .join('\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function ReportsScreen() {
  const { currency } = useBranding();
  const [from, setFrom] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
  });
  const [to, setTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [report, setReport] = useState<ReportPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setReport(await api.get<ReportPayload>(`/salon/reports/?from=${from}&to=${to}`));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load report.');
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <Spinner label="Generating report…" />;
  if (error) return <ErrorBanner message={error} />;
  if (!report) return null;

  const exportCsv = () => {
    downloadCsv(`beautyos-report-${report.from}-to-${report.to}.csv`, [
      ['Metric', 'Value'],
      ['Orders', report.orders_count],
      ['Invoiced', report.invoiced],
      ['Collected Payments', report.collected],
      ['Expenses', report.expenses],
      ['Net Cash Flow', report.net],
      [],
      ['Item', 'Type', 'Qty', 'Total'],
      ...report.by_item.map((i) => [i.name, i.kind, i.qty, i.total]),
      [],
      ['Staff', 'Revenue', 'Commission', 'Items'],
      ...report.by_employee.map((e) => [e.name, e.total, e.commission, e.items]),
    ]);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2">
          <input type="date" className="input sm:w-40" value={from} onChange={(e) => setFrom(e.target.value)} />
          <span className="text-xs text-stone-400">to</span>
          <input type="date" className="input sm:w-40" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        <button className="btn-secondary sm:ml-auto" onClick={exportCsv}>
          <Download size={16} /> Export CSV
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="card p-5"><p className="text-sm text-stone-500">Collected payments</p><p className="mt-2 text-xl font-bold text-emerald-700">{formatMoney(report.collected, currency)}</p></div>
        <div className="card p-5"><p className="text-sm text-stone-500">Invoiced ({report.orders_count} orders)</p><p className="mt-2 text-xl font-bold text-stone-900">{formatMoney(report.invoiced, currency)}</p></div>
        <div className="card p-5"><p className="text-sm text-stone-500">Expenses</p><p className="mt-2 text-xl font-bold text-red-600">{formatMoney(report.expenses, currency)}</p></div>
        <div className="card p-5"><p className="text-sm text-stone-500">Net cash</p><p className={`mt-2 text-xl font-bold ${report.net >= 0 ? 'text-stone-900' : 'text-red-600'}`}>{formatMoney(report.net, currency)}</p></div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="card overflow-hidden">
          <div className="border-b border-stone-100 px-5 py-3.5"><h3 className="text-sm font-semibold text-stone-900">Top services &amp; products</h3></div>
          {report.by_item.length === 0 ? (
            <EmptyState icon={<BarChart3 size={24} />} title="No sales in this range" />
          ) : (
            <table className="min-w-full text-sm">
              <thead className="bg-stone-50"><tr><th className="table-head">Item</th><th className="table-head">Qty</th><th className="table-head text-right">Revenue</th></tr></thead>
              <tbody className="divide-y divide-stone-100">
                {report.by_item.map((i) => (
                  <tr key={`${i.kind}-${i.name}`}><td className="table-cell font-medium">{i.name} <span className="text-xs capitalize text-stone-400">({i.kind})</span></td><td className="table-cell">{i.qty}</td><td className="table-cell text-right font-medium">{formatMoney(i.total, currency)}</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="space-y-6">
          <div className="card overflow-hidden">
            <div className="border-b border-stone-100 px-5 py-3.5"><h3 className="text-sm font-semibold text-stone-900">Staff performance</h3></div>
            {report.by_employee.length === 0 ? (
              <p className="p-6 text-center text-sm text-stone-400">Assign staff on order lines to track performance &amp; commissions.</p>
            ) : (
              <table className="min-w-full text-sm">
                <thead className="bg-stone-50"><tr><th className="table-head">Staff</th><th className="table-head text-right">Sales</th><th className="table-head text-right">Comm.</th></tr></thead>
                <tbody className="divide-y divide-stone-100">
                  {report.by_employee.map((e) => (
                    <tr key={e.name}><td className="table-cell font-medium">{e.name}</td><td className="table-cell text-right">{formatMoney(e.total, currency)}</td><td className="table-cell text-right text-emerald-700">{formatMoney(e.commission, currency)}</td></tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="card p-5">
            <h3 className="mb-3 text-sm font-semibold text-stone-900">Payments by method</h3>
            {report.by_payment_method.length === 0 ? (
              <p className="text-sm text-stone-400">No payments in this period.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {report.by_payment_method.map((m) => (
                  <li key={m.method} className="flex justify-between">
                    <span className="text-stone-600">{PAYMENT_METHOD_LABELS[m.method] ?? m.method} ({m.count})</span>
                    <span className="font-semibold text-stone-900">{formatMoney(m.total, currency)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
