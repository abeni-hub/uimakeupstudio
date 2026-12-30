import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarDays, Plus } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useBranding } from '@/lib/branding';
import { Modal, ErrorBanner, EmptyState, Spinner, useToast } from '@/components/ui';
import {
  APPOINTMENT_STATUS_LABELS,
  formatMoney,
  type Appointment,
  type AppointmentSource,
  type AppointmentStatus,
  type Branch,
  type Customer,
  type Service,
  type StaffMember,
} from '@/lib/types';

export function AppointmentsScreen() {
  const { currency } = useBranding();
  const toast = useToast();
  const [rows, setRows] = useState<Appointment[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dateFilter, setDateFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | AppointmentStatus>('all');
  const [form, setForm] = useState({
    customer_id: '',
    employee_id: '',
    service_id: '',
    branch_id: '',
    scheduled_date: new Date().toISOString().slice(0, 10),
    start_time: '09:00',
    source: 'reception' as AppointmentSource,
    deposit: '0',
    notes: '',
  });

  const loadAppointments = useCallback(async () => {
    setError(null);
    const qs = new URLSearchParams();
    if (dateFilter) qs.set('scheduled_date', dateFilter);
    if (statusFilter !== 'all') qs.set('status', statusFilter);
    try {
      const data = await api.get<Appointment[]>(`/salon/appointments/${qs.toString() ? `?${qs}` : ''}`);
      setRows(data);
    } catch {
      setError('Could not load appointments.');
    }
  }, [dateFilter, statusFilter]);

  useEffect(() => {
    Promise.all([
      api.get<Customer[]>('/salon/customers/'),
      api.get<{ staff: StaffMember[] }>('/salon/staff/'),
      api.get<Service[]>('/salon/services/?is_active=true'),
      api.get<Branch[]>('/salon/branches/'),
    ])
      .then(([c, st, sv, b]) => {
        setCustomers(c);
        setStaff(st.staff.filter((x) => x.is_active));
        setServices(sv);
        setBranches(b);
        setForm((prev) => ({ ...prev, branch_id: b[0]?.id ?? '' }));
      })
      .catch(() => setError('Could not load booking data.'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    void loadAppointments();
  }, [loadAppointments]);

  const selectedService = useMemo(() => services.find((s) => s.id === form.service_id), [services, form.service_id]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setBusy(true);
    try {
      await api.post('/salon/appointments/', {
        ...form,
        employee_id: form.employee_id || null,
        deposit: Number(form.deposit) || 0,
      });
      setOpen(false);
      toast.show('Appointment booked');
      void loadAppointments();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Could not book appointment.');
    } finally {
      setBusy(false);
    }
  };

  const changeStatus = async (id: string, status: AppointmentStatus) => {
    try {
      await api.post(`/salon/appointments/${id}/set-status/`, { status });
      toast.show('Appointment updated');
      void loadAppointments();
    } catch (err) {
      toast.show(err instanceof ApiError ? err.message : 'Update failed', 'err');
    }
  };

  if (loading) return <Spinner label="Loading appointments…" />;

  return (
    <div className="space-y-4">
      {toast.node}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <input type="date" className="input sm:w-44" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} />
        <select className="input sm:w-44" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}>
          <option value="all">All statuses</option>
          {(Object.keys(APPOINTMENT_STATUS_LABELS) as AppointmentStatus[]).map((s) => (
            <option key={s} value={s}>{APPOINTMENT_STATUS_LABELS[s]}</option>
          ))}
        </select>
        {dateFilter && (
          <button type="button" className="text-xs font-medium text-stone-500 hover:underline" onClick={() => setDateFilter('')}>
            Show all dates
          </button>
        )}
        <button className="btn-primary sm:ml-auto" onClick={() => { setFormError(null); setOpen(true); }}>
          <Plus size={16} /> New appointment
        </button>
      </div>

      {error && <ErrorBanner message={error} />}

      <div className="card overflow-hidden">
        {rows.length === 0 ? (
          <EmptyState icon={<CalendarDays size={28} />} title="No appointments for this view" hint="Try another date or create a new booking." />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-stone-200">
              <thead className="bg-stone-50">
                <tr>
                  <th className="table-head">Date &amp; time</th>
                  <th className="table-head">Customer</th>
                  <th className="table-head">Service</th>
                  <th className="table-head">Staff</th>
                  <th className="table-head">Status</th>
                  <th className="table-head">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 bg-white">
                {rows.map((a) => (
                  <tr key={a.id} className="hover:bg-stone-50">
                    <td className="table-cell font-medium tabular-nums">
                      {a.scheduled_date}
                      <span className="block text-xs text-stone-500">
                        {a.start_time.slice(0, 5)}–{a.end_time.slice(0, 5)}
                      </span>
                    </td>
                    <td className="table-cell">
                      {a.customer_name}
                      <span className="block text-xs text-stone-400">
                        {a.appointment_number} · {a.source}
                      </span>
                    </td>
                    <td className="table-cell">{a.service_name ?? '—'}</td>
                    <td className="table-cell">{a.employee_name ?? <span className="text-amber-600">Unassigned</span>}</td>
                    <td className="table-cell">
                      <span
                        className={`badge ${
                          a.status === 'completed'
                            ? 'bg-emerald-50 text-emerald-700'
                            : a.status === 'cancelled' || a.status === 'no_show'
                              ? 'bg-red-50 text-red-700'
                              : 'bg-blue-50 text-blue-700'
                        }`}
                      >
                        {APPOINTMENT_STATUS_LABELS[a.status]}
                      </span>
                    </td>
                    <td className="table-cell">
                      <div className="flex flex-wrap gap-2 text-xs font-medium">
                        {a.status === 'scheduled' && (
                          <button className="brand-text hover:underline" onClick={() => changeStatus(a.id, 'confirmed')}>Confirm</button>
                        )}
                        {a.status === 'confirmed' && (
                          <button className="brand-text hover:underline" onClick={() => changeStatus(a.id, 'in_progress')}>Start</button>
                        )}
                        {(a.status === 'in_progress' || a.status === 'confirmed') && (
                          <button className="text-emerald-700 hover:underline" onClick={() => changeStatus(a.id, 'completed')}>Complete</button>
                        )}
                        {!['completed', 'cancelled', 'no_show'].includes(a.status) && (
                          <button className="text-red-600 hover:underline" onClick={() => changeStatus(a.id, 'cancelled')}>Cancel</button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="New appointment" wide>
        <form onSubmit={submit} className="space-y-4">
          {formError && <ErrorBanner message={formError} />}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Customer</label>
              <select required className="input" value={form.customer_id} onChange={(e) => setForm({ ...form, customer_id: e.target.value })}>
                <option value="">Select customer…</option>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.full_name}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Service</label>
              <select required className="input" value={form.service_id} onChange={(e) => setForm({ ...form, service_id: e.target.value })}>
                <option value="">Select service…</option>
                {services.map((s) => (
                  <option key={s.id} value={s.id}>{s.name} · {formatMoney(s.price, currency)}</option>
                ))}
              </select>
              {selectedService && (
                <p className="mt-1 text-xs text-stone-500">
                  {selectedService.duration_minutes} min + {selectedService.prep_minutes} prep + {selectedService.cleanup_minutes} cleanup
                </p>
              )}
            </div>
            <div>
              <label className="label">Staff member (optional)</label>
              <select className="input" value={form.employee_id} onChange={(e) => setForm({ ...form, employee_id: e.target.value })}>
                <option value="">Assign later</option>
                {staff.map((e2) => (
                  <option key={e2.id} value={e2.id}>{e2.full_name} ({e2.position})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Branch</label>
              <select required className="input" value={form.branch_id} onChange={(e) => setForm({ ...form, branch_id: e.target.value })}>
                <option value="">Select branch…</option>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Date</label>
              <input type="date" required className="input" value={form.scheduled_date} onChange={(e) => setForm({ ...form, scheduled_date: e.target.value })} />
            </div>
            <div>
              <label className="label">Start time</label>
              <input type="time" required className="input" value={form.start_time} onChange={(e) => setForm({ ...form, start_time: e.target.value })} />
            </div>
            <div>
              <label className="label">Booking source</label>
              <select className="input" value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value as AppointmentSource })}>
                <option value="reception">Reception</option>
                <option value="phone">Phone</option>
                <option value="walk_in">Walk-in</option>
                <option value="online">Online</option>
                <option value="telegram">Telegram</option>
              </select>
            </div>
            <div>
              <label className="label">Deposit ({currency})</label>
              <input type="number" min="0" step="0.01" className="input" value={form.deposit} onChange={(e) => setForm({ ...form, deposit: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="label">Notes</label>
            <textarea className="input" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Booking…' : 'Book appointment'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
