import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarDays,
  ShoppingCart,
  Wallet,
  Users,
  TrendingUp,
  AlertTriangle,
  ChevronRight,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/AuthContext';
import { useBranding } from '@/lib/branding';
import { formatMoney, type Appointment } from '@/lib/types';
import { ErrorBanner, Spinner } from '@/components/ui';

interface DashboardPayload {
  today_revenue: number;
  month_revenue: number;
  month_invoiced: number;
  month_expenses: number;
  gross_margin: number;
  outstanding_balance: number;
  today_orders_count: number;
  pending_orders_count: number;
  completed_orders_count: number;
  today_appointments_count: number;
  low_stock_count: number;
  customers_count: number;
  today_appointments: Appointment[];
  upcoming_appointments: Appointment[];
}

export function DashboardScreen() {
  const { profile } = useAuth();
  const { currency } = useBranding();
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<DashboardPayload>('/salon/dashboard/')
      .then(setData)
      .catch(() => setError('Could not load the dashboard. Please refresh.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Spinner label="Loading your business overview…" />;
  if (error) return <ErrorBanner message={error} />;
  if (!data) return null;

  const firstName = profile?.full_name?.split(' ')[0] ?? 'there';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-stone-900">Good day, {firstName}</h2>
          <p className="text-sm text-stone-500">
            {new Date().toLocaleDateString(undefined, {
              weekday: 'long',
              year: 'numeric',
              month: 'long',
              day: 'numeric',
            })}
          </p>
        </div>
        {data.low_stock_count > 0 && (
          <Link
            to="/inventory"
            className="inline-flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100"
          >
            <AlertTriangle size={14} />
            {data.low_stock_count} item{data.low_stock_count > 1 ? 's' : ''} low on stock
          </Link>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={<Wallet size={18} />}
          label="Collected this month"
          value={formatMoney(data.month_revenue, currency)}
          hint={`Today: ${formatMoney(data.today_revenue, currency)}`}
          tone="brand"
        />
        <StatCard
          icon={<TrendingUp size={18} />}
          label="Invoiced this month"
          value={formatMoney(data.month_invoiced, currency)}
          hint={`Outstanding: ${formatMoney(data.outstanding_balance, currency)}`}
        />
        <StatCard
          icon={<CalendarDays size={18} />}
          label="Appointments today"
          value={String(data.today_appointments_count)}
          hint={`${data.upcoming_appointments.length} upcoming`}
        />
        <StatCard
          icon={<ShoppingCart size={18} />}
          label="Orders this month"
          value={`${data.pending_orders_count} open · ${data.completed_orders_count} done`}
          hint={`${data.today_orders_count} placed today`}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="card lg:col-span-2">
          <div className="flex items-center justify-between border-b border-stone-100 px-5 py-4">
            <h3 className="text-sm font-semibold text-stone-900">Today&apos;s schedule</h3>
            <Link to="/appointments" className="text-xs font-medium brand-text hover:underline">
              Open calendar
            </Link>
          </div>
          {data.today_appointments.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-stone-400">
              No appointments booked for today.
            </p>
          ) : (
            <ul className="divide-y divide-stone-100">
              {data.today_appointments.map((a) => (
                <li key={a.id} className="flex items-center gap-4 px-5 py-3">
                  <div className="w-16 text-sm font-semibold tabular-nums text-stone-900">
                    {a.start_time.slice(0, 5)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-stone-900">
                      {a.customer_name} {a.service_name ? `· ${a.service_name}` : ''}
                    </p>
                    <p className="text-xs capitalize text-stone-500">
                      {a.status.replace('_', ' ')} · {a.appointment_number}
                      {a.employee_name ? ` · ${a.employee_name}` : ' · Unassigned'}
                    </p>
                  </div>
                  <ChevronRight size={16} className="text-stone-300" />
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="space-y-6">
          <div className="card p-5">
            <h3 className="text-sm font-semibold text-stone-900">Cash position (month)</h3>
            <dl className="mt-3 space-y-3 text-sm">
              <div className="flex justify-between">
                <dt className="text-stone-500">Collected payments</dt>
                <dd className="font-medium text-emerald-700">{formatMoney(data.month_revenue, currency)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-stone-500">Expenses</dt>
                <dd className="font-medium text-red-600">-{formatMoney(data.month_expenses, currency)}</dd>
              </div>
              <div className="flex justify-between border-t border-stone-100 pt-3">
                <dt className="font-medium text-stone-700">Net cash margin</dt>
                <dd className={`font-bold ${data.gross_margin >= 0 ? 'text-stone-900' : 'text-red-600'}`}>
                  {formatMoney(data.gross_margin, currency)}
                </dd>
              </div>
              <div className="flex items-center justify-between border-t border-stone-100 pt-3 text-xs text-stone-500">
                <span className="inline-flex items-center gap-1.5">
                  <Users size={14} /> Active clients
                </span>
                <span className="font-semibold text-stone-800">{data.customers_count}</span>
              </div>
            </dl>
          </div>

          <div className="card">
            <div className="border-b border-stone-100 px-5 py-4">
              <h3 className="text-sm font-semibold text-stone-900">Upcoming appointments</h3>
            </div>
            {data.upcoming_appointments.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-stone-400">Nothing coming up.</p>
            ) : (
              <ul className="divide-y divide-stone-100">
                {data.upcoming_appointments.map((a) => (
                  <li key={a.id} className="px-5 py-3">
                    <p className="text-sm font-medium text-stone-900">{a.customer_name}</p>
                    <p className="text-xs text-stone-500">
                      {a.scheduled_date} at {a.start_time.slice(0, 5)}
                      {a.service_name ? ` · ${a.service_name}` : ''}
                    </p>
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

function StatCard({
  icon,
  label,
  value,
  hint,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  hint?: string;
  tone?: 'brand';
}) {
  return (
    <div className="card p-5">
      <div className="flex items-center gap-3">
        <div
          className={`flex h-9 w-9 items-center justify-center rounded-lg ${
            tone === 'brand' ? 'brand-bg text-white' : 'bg-stone-100 text-stone-600'
          }`}
        >
          {icon}
        </div>
        <p className="text-sm text-stone-500">{label}</p>
      </div>
      <p className="mt-3 text-xl font-bold text-stone-900">{value}</p>
      {hint && <p className="mt-1 text-xs text-stone-400">{hint}</p>}
    </div>
  );
}
