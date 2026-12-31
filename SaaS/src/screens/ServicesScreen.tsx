import { useCallback, useEffect, useState } from 'react';
import { Scissors, Plus, Globe } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useBranding } from '@/lib/branding';
import { Modal, ErrorBanner, EmptyState, Spinner, useToast } from '@/components/ui';
import { formatMoney, type Service, type ServiceCategory } from '@/lib/types';

export function ServicesScreen() {
  const { currency } = useBranding();
  const toast = useToast();
  const [rows, setRows] = useState<Service[]>([]);
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Service | null>(null);
  const [form, setForm] = useState({
    name: '',
    name_am: '',
    category_id: '',
    description: '',
    description_am: '',
    price: '',
    duration: '60',
    prep: '0',
    cleanup: '0',
    required_skill: '',
    sort_order: '0',
    show_on_website: true,
  });

  const load = useCallback(async () => {
    setError(null);
    try {
      const [sv, cats] = await Promise.all([
        api.get<Service[]>('/salon/services/'),
        api.get<ServiceCategory[]>('/salon/service-categories/'),
      ]);
      setRows(sv);
      setCategories(cats);
    } catch {
      setError('Could not load services.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openNew = () => {
    setEditing(null);
    setForm({
      name: '', name_am: '', category_id: categories[0]?.id ?? '',
      description: '', description_am: '', price: '', duration: '60',
      prep: '0', cleanup: '0', required_skill: '', sort_order: String(rows.length + 1), show_on_website: true,
    });
    setFormError(null);
    setOpen(true);
  };

  const openEdit = (s: Service) => {
    setEditing(s);
    setForm({
      name: s.name,
      name_am: s.name_am ?? '',
      category_id: s.category_id ?? '',
      description: s.description ?? '',
      description_am: s.description_am ?? '',
      price: String(s.price),
      duration: String(s.duration_minutes),
      prep: String(s.prep_minutes),
      cleanup: String(s.cleanup_minutes),
      required_skill: s.required_skill ?? '',
      sort_order: String(s.sort_order ?? 0),
      show_on_website: s.show_on_website,
    });
    setFormError(null);
    setOpen(true);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setBusy(true);
    const payload = {
      name: form.name.trim(),
      name_am: form.name_am.trim() || null,
      category_id: form.category_id || null,
      description: form.description.trim() || null,
      description_am: form.description_am.trim() || null,
      price: Number(form.price) || 0,
      duration_minutes: Number(form.duration) || 60,
      prep_minutes: Number(form.prep) || 0,
      cleanup_minutes: Number(form.cleanup) || 0,
      required_skill: form.required_skill.trim() || null,
      sort_order: Number(form.sort_order) || 0,
      show_on_website: form.show_on_website,
    };
    try {
      if (editing) await api.patch(`/salon/services/${editing.id}/`, payload);
      else await api.post('/salon/services/', payload);
      setOpen(false);
      toast.show(editing ? 'Service updated — live on website' : 'Service added — live on website');
      void load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Could not save the service.');
    } finally {
      setBusy(false);
    }
  };

  const toggleActive = async (s: Service) => {
    try {
      await api.patch(`/salon/services/${s.id}/`, { is_active: !s.is_active });
      toast.show(s.is_active ? 'Service deactivated' : 'Service activated');
      void load();
    } catch {
      toast.show('Could not update service.', 'err');
    }
  };

  if (loading) return <Spinner label="Loading services…" />;

  return (
    <div className="space-y-4">
      {toast.node}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <p className="text-sm text-stone-500">Manage English &amp; Amharic service details, prices, durations, and public website visibility.</p>
        <button className="btn-primary shrink-0 sm:ml-auto" onClick={openNew}>
          <Plus size={16} /> Add service
        </button>
      </div>
      {error && <ErrorBanner message={error} />}
      <div className="card overflow-hidden">
        {rows.length === 0 ? (
          <EmptyState icon={<Scissors size={28} />} title="No services yet" hint="Build your catalog: makeup, hair, nails, and more." />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-stone-200">
              <thead className="bg-stone-50">
                <tr>
                  <th className="table-head">Service</th>
                  <th className="table-head">Category</th>
                  <th className="table-head">Price</th>
                  <th className="table-head">Duration</th>
                  <th className="table-head">Status</th>
                  <th className="table-head">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 bg-white">
                {rows.map((s) => (
                  <tr key={s.id} className="hover:bg-stone-50">
                    <td className="table-cell font-medium">
                      {s.name}
                      {s.name_am && <span className="block text-xs text-stone-500">{s.name_am}</span>}
                      {s.description && <span className="block text-xs text-stone-400">{s.description}</span>}
                    </td>
                    <td className="table-cell">{s.category_name ?? '—'}</td>
                    <td className="table-cell font-medium">{formatMoney(s.price, currency)}</td>
                    <td className="table-cell text-xs">
                      {s.duration_minutes} min{s.prep_minutes > 0 ? ` (+${s.prep_minutes} prep)` : ''}{s.cleanup_minutes > 0 ? ` (+${s.cleanup_minutes} clean)` : ''}
                    </td>
                    <td className="table-cell">
                      <div className="flex flex-col gap-1">
                        <span className={`badge w-fit ${s.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-stone-100 text-stone-500'}`}>
                          {s.is_active ? 'Active' : 'Inactive'}
                        </span>
                        {s.show_on_website && s.is_active && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-700"><Globe size={11} /> Live</span>
                        )}
                      </div>
                    </td>
                    <td className="table-cell">
                      <div className="flex gap-2 text-xs font-medium">
                        <button className="brand-text hover:underline" onClick={() => openEdit(s)}>Edit</button>
                        <button className={s.is_active ? 'text-red-600 hover:underline' : 'text-emerald-700 hover:underline'} onClick={() => toggleActive(s)}>
                          {s.is_active ? 'Deactivate' : 'Activate'}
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

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? 'Edit service' : 'Add service'} wide>
        <form onSubmit={submit} className="space-y-4">
          {formError && <ErrorBanner message={formError} />}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div><label className="label">Name (English)</label><input required className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Bridal Makeup" /></div>
            <div><label className="label">Name (Amharic)</label><input className="input" value={form.name_am} onChange={(e) => setForm({ ...form, name_am: e.target.value })} placeholder="የሙሽራ ሜካፕ" /></div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div><label className="label">Description (English)</label><textarea className="input" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
            <div><label className="label">Description (Amharic)</label><textarea className="input" rows={2} value={form.description_am} onChange={(e) => setForm({ ...form, description_am: e.target.value })} /></div>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <div>
              <label className="label">Category</label>
              <select className="input" value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })}>
                <option value="">None</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div><label className="label">Price ({currency})</label><input required type="number" min="0" step="0.01" className="input" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} /></div>
            <div><label className="label">Display order</label><input type="number" className="input" value={form.sort_order} onChange={(e) => setForm({ ...form, sort_order: e.target.value })} /></div>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <div><label className="label">Duration (min)</label><input required type="number" min="1" className="input" value={form.duration} onChange={(e) => setForm({ ...form, duration: e.target.value })} /></div>
            <div><label className="label">Prep (min)</label><input type="number" min="0" className="input" value={form.prep} onChange={(e) => setForm({ ...form, prep: e.target.value })} /></div>
            <div><label className="label">Cleanup (min)</label><input type="number" min="0" className="input" value={form.cleanup} onChange={(e) => setForm({ ...form, cleanup: e.target.value })} /></div>
          </div>
          <div><label className="label">Required skill (optional)</label><input className="input" value={form.required_skill} onChange={(e) => setForm({ ...form, required_skill: e.target.value })} placeholder="e.g. makeup, bridal, nails" /></div>
          <label className="flex items-center gap-2 text-sm text-stone-700">
            <input type="checkbox" checked={form.show_on_website} onChange={(e) => setForm({ ...form, show_on_website: e.target.checked })} />
            Show on public website
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Add service'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
