import { useCallback, useEffect, useState } from 'react';
import { LifeBuoy, Plus } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/AuthContext';
import { Modal, ErrorBanner, EmptyState, Spinner, useToast } from '@/components/ui';
import { TICKET_PRIORITY_LABELS, TICKET_STATUS_LABELS, type SupportTicket, type TicketStatus } from '@/lib/types';

export function TicketsScreen() {
  const { profile } = useAuth();
  const toast = useToast();
  const isPlatform = profile?.role === 'platform_owner';

  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | TicketStatus>('all');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState({ subject: '', message: '', priority: 'normal' });

  const load = useCallback(async () => {
    setError(null);
    try {
      const path = isPlatform ? '/platform/tickets/' : '/salon/tickets/';
      setTickets(await api.get<SupportTicket[]>(path));
    } catch {
      setError('Could not load support tickets.');
    } finally {
      setLoading(false);
    }
  }, [isPlatform]);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setBusy(true);
    try {
      await api.post('/salon/tickets/', { subject: form.subject.trim(), message: form.message.trim(), priority: form.priority });
      setOpen(false);
      setForm({ subject: '', message: '', priority: 'normal' });
      toast.show('Support ticket opened');
      void load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Could not open ticket.');
    } finally {
      setBusy(false);
    }
  };

  const setStatus = async (t: SupportTicket, status: TicketStatus) => {
    try {
      await api.patch(`/platform/tickets/${t.id}/`, { status });
      toast.show(`Ticket marked ${TICKET_STATUS_LABELS[status].toLowerCase()}`);
      void load();
    } catch {
      toast.show('Could not update ticket.', 'err');
    }
  };

  if (loading) return <Spinner label="Loading support tickets…" />;
  const filtered = filter === 'all' ? tickets : tickets.filter((t) => t.status === filter);

  return (
    <div className="space-y-4">
      {toast.node}
      {error && <ErrorBanner message={error} />}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <p className="text-sm text-stone-500">
          {isPlatform ? `${tickets.filter((t) => t.status !== 'resolved').length} open ticket(s).` : 'Need help? Open a ticket for the BeautyOS platform team.'}
        </p>
        <div className="flex gap-2 sm:ml-auto">
          <select className="input !w-36" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}>
            <option value="all">All</option><option value="open">Open</option><option value="in_progress">In Progress</option><option value="resolved">Resolved</option>
          </select>
          {!isPlatform && (
            <button className="btn-primary" onClick={() => { setFormError(null); setOpen(true); }}>
              <Plus size={16} /> Open ticket
            </button>
          )}
        </div>
      </div>

      <div className="card overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState icon={<LifeBuoy size={28} />} title="No support tickets" />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-stone-200">
              <thead className="bg-stone-50">
                <tr>
                  <th className="table-head">Subject</th>
                  {isPlatform && <th className="table-head">Salon</th>}
                  <th className="table-head">Priority</th>
                  <th className="table-head">Status</th>
                  <th className="table-head">Opened</th>
                  {isPlatform && <th className="table-head">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 bg-white">
                {filtered.map((t) => (
                  <tr key={t.id} className="hover:bg-stone-50">
                    <td className="table-cell"><span className="font-medium text-stone-900">{t.subject}</span><span className="block max-w-md truncate text-xs text-stone-400">{t.message}</span></td>
                    {isPlatform && <td className="table-cell">{t.tenant_name ?? 'Platform'}</td>}
                    <td className="table-cell"><span className={`badge ${t.priority === 'high' ? 'bg-red-50 text-red-700' : t.priority === 'low' ? 'bg-stone-100 text-stone-500' : 'bg-amber-50 text-amber-700'}`}>{TICKET_PRIORITY_LABELS[t.priority]}</span></td>
                    <td className="table-cell"><span className={`badge ${t.status === 'resolved' ? 'bg-emerald-50 text-emerald-700' : t.status === 'in_progress' ? 'bg-blue-50 text-blue-700' : 'bg-amber-50 text-amber-700'}`}>{TICKET_STATUS_LABELS[t.status]}</span></td>
                    <td className="table-cell text-xs">{new Date(t.created_at).toLocaleDateString()}</td>
                    {isPlatform && (
                      <td className="table-cell">
                        <div className="flex gap-2 text-xs font-medium">
                          {t.status === 'open' && <button className="brand-text hover:underline" onClick={() => setStatus(t, 'in_progress')}>Start</button>}
                          {t.status !== 'resolved' && <button className="text-emerald-700 hover:underline" onClick={() => setStatus(t, 'resolved')}>Resolve</button>}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Open a support ticket">
        <form onSubmit={submit} className="space-y-4">
          {formError && <ErrorBanner message={formError} />}
          <div><label className="label">Subject</label><input required className="input" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} /></div>
          <div><label className="label">Priority</label><select className="input" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option></select></div>
          <div><label className="label">Message</label><textarea required rows={4} className="input" value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} /></div>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Sending…' : 'Open ticket'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
