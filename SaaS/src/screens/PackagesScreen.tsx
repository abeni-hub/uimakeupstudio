import { useCallback, useEffect, useState } from 'react';
import { Gift, Plus, Ticket, Trash2, Check, Globe, Upload } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/AuthContext';
import { useBranding } from '@/lib/branding';
import { Modal, ErrorBanner, EmptyState, Spinner, useToast } from '@/components/ui';
import {
  formatMoney,
  PAYMENT_METHOD_LABELS,
  type Customer,
  type CustomerPackage,
  type Package,
  type PaymentMethod,
} from '@/lib/types';

function ItemListEditor({
  label,
  items,
  placeholder,
  onChange,
}: {
  label: string;
  items: string[];
  placeholder: string;
  onChange: (next: string[]) => void;
}) {
  const [draft, setDraft] = useState('');

  const addDraft = () => {
    const clean = draft.trim();
    if (!clean) return;
    onChange([...items, clean]);
    setDraft('');
  };

  return (
    <div className="space-y-2">
      <label className="label">{label}</label>
      <div className="space-y-1.5">
        {items.map((item, idx) => (
          <div key={idx} className="flex items-center gap-2">
            <input
              className="input !py-1.5 text-sm"
              value={item}
              onChange={(e) => onChange(items.map((x, i) => (i === idx ? e.target.value : x)))}
            />
            <button
              type="button"
              onClick={() => onChange(items.filter((_, i) => i !== idx))}
              className="rounded-lg p-2 text-stone-400 hover:bg-red-50 hover:text-red-600"
              aria-label="Remove item"
            >
              <Trash2 size={15} />
            </button>
          </div>
        ))}
      </div>
      <div className="flex gap-2">
        <input
          className="input !py-1.5 text-sm"
          placeholder={placeholder}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addDraft();
            }
          }}
        />
        <button type="button" onClick={addDraft} className="btn-secondary shrink-0 !py-1.5 text-xs">
          <Plus size={14} /> Add item
        </button>
      </div>
    </div>
  );
}

const emptyForm = {
  name: '',
  name_am: '',
  price: '',
  sessions_total: '1',
  validity_days: '90',
  sort_order: '0',
  description: '',
  description_am: '',
  best_for: '',
  best_for_am: '',
  items: [] as string[],
  items_am: [] as string[],
  photo_urls_text: '',
  show_on_website: true,
  is_active: true,
};

export function PackagesScreen() {
  const { profile } = useAuth();
  const { currency } = useBranding();
  const toast = useToast();

  const [packages, setPackages] = useState<Package[]>([]);
  const [sold, setSold] = useState<CustomerPackage[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const canManage = ['salon_owner', 'general_manager', 'branch_manager'].includes(profile?.role ?? '');
  const canSell = ['salon_owner', 'general_manager', 'branch_manager', 'receptionist'].includes(profile?.role ?? '');

  const [open, setOpen] = useState(false);
  const [langTab, setLangTab] = useState<'en' | 'am'>('en');
  const [busy, setBusy] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Package | null>(null);
  const [form, setForm] = useState(emptyForm);

  const [sellPkg, setSellPkg] = useState<Package | null>(null);
  const [sellCustomer, setSellCustomer] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('cash');
  const [sellBusy, setSellBusy] = useState(false);
  const [sellError, setSellError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [p, s, c] = await Promise.all([
        api.get<Package[]>('/salon/packages/'),
        api.get<CustomerPackage[]>('/salon/customer-packages/'),
        api.get<Customer[]>('/salon/customers/'),
      ]);
      setPackages(p);
      setSold(s);
      setCustomers(c);
    } catch {
      setError('Could not load packages.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openNew = () => {
    setEditing(null);
    setLangTab('en');
    setForm({ ...emptyForm, sort_order: String(packages.length + 1) });
    setFormError(null);
    setOpen(true);
  };

  const openEdit = (p: Package) => {
    setEditing(p);
    setLangTab('en');
    setForm({
      name: p.name,
      name_am: p.name_am ?? '',
      price: String(p.price),
      sessions_total: String(p.sessions_total),
      validity_days: String(p.validity_days),
      sort_order: String(p.sort_order ?? 0),
      description: p.description ?? '',
      description_am: p.description_am ?? '',
      best_for: p.best_for ?? '',
      best_for_am: p.best_for_am ?? '',
      items: [...(p.items ?? [])],
      items_am: [...(p.items_am ?? [])],
      photo_urls_text: (p.photo_urls ?? []).join('\n'),
      show_on_website: p.show_on_website,
      is_active: p.is_active,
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
      price: Number(form.price) || 0,
      sessions_total: Number(form.sessions_total) || 1,
      validity_days: Number(form.validity_days) || 90,
      sort_order: Number(form.sort_order) || 0,
      description: form.description.trim() || null,
      description_am: form.description_am.trim() || null,
      best_for: form.best_for.trim() || null,
      best_for_am: form.best_for_am.trim() || null,
      items: form.items.map((x) => x.trim()).filter(Boolean),
      items_am: form.items_am.map((x) => x.trim()).filter(Boolean),
      photo_urls: form.photo_urls_text.split(/\r?\n/).map((x) => x.trim()).filter(Boolean),
      show_on_website: form.show_on_website,
      is_active: form.is_active,
    };
    try {
      if (editing) await api.patch(`/salon/packages/${editing.id}/`, payload);
      else await api.post('/salon/packages/', payload);
      setOpen(false);
      toast.show(editing ? 'Package updated — live on the website' : 'Package created — live on the website');
      void load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Could not save package.');
    } finally {
      setBusy(false);
    }
  };

  const toggleActive = async (p: Package) => {
    try {
      await api.patch(`/salon/packages/${p.id}/`, { is_active: !p.is_active });
      toast.show(p.is_active ? 'Package hidden & deactivated' : 'Package activated');
      void load();
    } catch {
      toast.show('Could not update package.', 'err');
    }
  };

  const sell = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sellPkg) return;
    setSellError(null);
    setSellBusy(true);
    try {
      const cp = await api.post<CustomerPackage>(`/salon/packages/${sellPkg.id}/sell/`, {
        customer_id: sellCustomer,
        payment_method: payMethod,
        paid_now: true,
      });
      setSellPkg(null);
      toast.show(`Package sold — Order #${cp.order_number} recorded`);
      void load();
    } catch (err) {
      setSellError(err instanceof ApiError ? err.message : 'Sale failed.');
    } finally {
      setSellBusy(false);
    }
  };

  const redeem = async (cp: CustomerPackage) => {
    try {
      const res = await api.post<CustomerPackage>(`/salon/customer-packages/${cp.id}/redeem/`);
      toast.show(`Session redeemed — ${res.sessions_left} left`);
      void load();
    } catch (err) {
      toast.show(err instanceof ApiError ? err.message : 'Redeem failed', 'err');
      void load();
    }
  };

  if (loading) return <Spinner label="Loading packages…" />;

  return (
    <div className="space-y-6">
      {toast.node}
      {error && <ErrorBanner message={error} />}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <p className="text-sm text-stone-500">
          Every package field — title, description, included checklist items, &ldquo;best for&rdquo;, Amharic copy, price &amp; photos — syncs live to your public website.
        </p>
        {canManage && (
          <button className="btn-primary shrink-0 sm:ml-auto" onClick={openNew}>
            <Plus size={16} /> New package
          </button>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {packages.length === 0 ? (
          <div className="card sm:col-span-2 lg:col-span-3">
            <EmptyState icon={<Gift size={28} />} title="No packages yet" hint="Create bridal or blowout bundles." />
          </div>
        ) : (
          packages.map((p) => (
            <div key={p.id} className="card flex flex-col gap-2.5 p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-stone-900">{p.name}</p>
                  {p.name_am && <p className="text-xs text-stone-500">{p.name_am}</p>}
                  <p className="mt-0.5 text-xs text-stone-400">
                    {p.sessions_total} session{p.sessions_total > 1 ? 's' : ''} · valid {p.validity_days} days · order #{p.sort_order}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span className={`badge ${p.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-stone-100 text-stone-500'}`}>
                    {p.is_active ? 'Active' : 'Inactive'}
                  </span>
                  {p.show_on_website && p.is_active && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-700">
                      <Globe size={11} /> Live
                    </span>
                  )}
                </div>
              </div>
              {p.description && <p className="text-sm text-stone-600">{p.description}</p>}
              {p.items && p.items.length > 0 && (
                <ul className="space-y-1 border-t border-stone-100 pt-2 text-xs text-stone-600">
                  {p.items.map((item, i) => (
                    <li key={i} className="flex items-start gap-1.5">
                      <Check size={13} className="mt-0.5 shrink-0 text-[#B4854C]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              )}
              {p.best_for && <p className="text-xs italic text-stone-500">{p.best_for}</p>}
              <p className="text-lg font-semibold brand-text">{formatMoney(p.price, currency)}</p>
              <div className="mt-auto flex flex-wrap gap-2 pt-2">
                {canSell && p.is_active && (
                  <button className="btn-primary !py-1.5 !text-xs" disabled={customers.length === 0} onClick={() => { setSellPkg(p); setSellCustomer(customers[0]?.id ?? ''); setSellError(null); }}>
                    <Ticket size={14} /> Sell
                  </button>
                )}
                {canManage && (
                  <>
                    <button className="btn-secondary !py-1.5 !text-xs" onClick={() => openEdit(p)}>Edit</button>
                    <button className="btn-secondary !py-1.5 !text-xs" onClick={() => toggleActive(p)}>
                      {p.is_active ? 'Deactivate' : 'Activate'}
                    </button>
                  </>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {sold.length > 0 && (
        <section className="card overflow-hidden">
          <div className="border-b border-stone-100 px-5 py-3.5"><h3 className="text-sm font-semibold text-stone-900">Sold customer packages</h3></div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-stone-200">
              <thead className="bg-stone-50">
                <tr><th className="table-head">Customer</th><th className="table-head">Package</th><th className="table-head">Order</th><th className="table-head">Remaining</th><th className="table-head">Status</th><th className="table-head"></th></tr>
              </thead>
              <tbody className="divide-y divide-stone-100 bg-white">
                {sold.map((cp) => (
                  <tr key={cp.id} className="hover:bg-stone-50">
                    <td className="table-cell font-medium">{cp.customer_name}</td>
                    <td className="table-cell">{cp.package_name}</td>
                    <td className="table-cell text-xs">{cp.order_number ? `#${cp.order_number}` : '—'}</td>
                    <td className="table-cell">{cp.sessions_left} left</td>
                    <td className="table-cell"><span className={`badge capitalize ${cp.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-stone-100 text-stone-500'}`}>{cp.status.replace('_', ' ')}</span></td>
                    <td className="table-cell text-right">
                      {canSell && cp.status === 'active' && (
                        <button className="text-xs font-medium brand-text hover:underline" onClick={() => redeem(cp)}>Redeem 1</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? `Edit — ${editing.name}` : 'New package'} wide>
        <form onSubmit={submit} className="space-y-4">
          {formError && <ErrorBanner message={formError} />}

          <div className="grid grid-cols-2 gap-1 rounded-lg bg-stone-100 p-1 text-xs font-medium">
            <button type="button" onClick={() => setLangTab('en')} className={`rounded-md py-1.5 ${langTab === 'en' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-500'}`}>
              English (/en)
            </button>
            <button type="button" onClick={() => setLangTab('am')} className={`rounded-md py-1.5 ${langTab === 'am' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-500'}`}>
              አማርኛ (/am)
            </button>
          </div>

          {langTab === 'en' ? (
            <div className="space-y-4">
              <div><label className="label">Package name (English)</label><input required className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. VIP Full Salon Experience" /></div>
              <div><label className="label">Description (English)</label><textarea className="input" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
              <div><label className="label">&ldquo;Best for&rdquo; line (English)</label><input className="input" value={form.best_for} onChange={(e) => setForm({ ...form, best_for: e.target.value })} placeholder="e.g. Best for customers seeking a coordinated beauty experience." /></div>
              <ItemListEditor
                label="Included items checklist (English)"
                items={form.items}
                placeholder="e.g. Hairstyling, Manicure, Pedicure…"
                onChange={(items) => setForm({ ...form, items })}
              />
            </div>
          ) : (
            <div className="space-y-4">
              <div><label className="label">Package name (Amharic)</label><input className="input" value={form.name_am} onChange={(e) => setForm({ ...form, name_am: e.target.value })} placeholder="ልዩ ሙሉ ሳሎን ልምድ" /></div>
              <div><label className="label">Description (Amharic)</label><textarea className="input" rows={2} value={form.description_am} onChange={(e) => setForm({ ...form, description_am: e.target.value })} /></div>
              <div><label className="label">&ldquo;Best for&rdquo; line (Amharic)</label><input className="input" value={form.best_for_am} onChange={(e) => setForm({ ...form, best_for_am: e.target.value })} /></div>
              <ItemListEditor
                label="Included items checklist (Amharic)"
                items={form.items_am}
                placeholder="ምሳሌ፦ የፀጉር ስታይል፣ ሜኒኪዩር…"
                onChange={(items_am) => setForm({ ...form, items_am })}
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-4 border-t border-stone-100 pt-4 sm:grid-cols-4">
            <div><label className="label">Price ({currency})</label><input required type="number" min="0" step="0.01" className="input" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} /></div>
            <div><label className="label">Sessions</label><input required type="number" min="1" className="input" value={form.sessions_total} onChange={(e) => setForm({ ...form, sessions_total: e.target.value })} /></div>
            <div><label className="label">Valid (days)</label><input required type="number" min="1" className="input" value={form.validity_days} onChange={(e) => setForm({ ...form, validity_days: e.target.value })} /></div>
            <div><label className="label">Display order</label><input type="number" className="input" value={form.sort_order} onChange={(e) => setForm({ ...form, sort_order: e.target.value })} /></div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label className="label !mb-0">Photo URLs / paths (one per line, optional)</label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50">
                <Upload size={13} />
                {uploadingPhoto ? 'Uploading…' : 'Upload photo'}
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  disabled={uploadingPhoto}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    setUploadingPhoto(true);
                    setFormError(null);
                    try {
                      const fd = new FormData();
                      fd.append('file', file);
                      fd.append('section', 'packages');
                      const res = await api.upload<{ url: string }>('/salon/website-media/upload/', fd);
                      setForm((prev) => ({
                        ...prev,
                        photo_urls_text: prev.photo_urls_text.trim()
                          ? `${prev.photo_urls_text.trim()}\n${res.url}`
                          : res.url,
                      }));
                      toast.show('Photo uploaded');
                    } catch (err) {
                      setFormError(err instanceof ApiError ? err.message : 'Upload failed');
                    } finally {
                      setUploadingPhoto(false);
                    }
                  }}
                />
              </label>
            </div>
            <textarea className="input font-mono text-xs" rows={3} placeholder="/images/makeup/Elegant Hollywood Waves Beauty Portrait.webp" value={form.photo_urls_text} onChange={(e) => setForm({ ...form, photo_urls_text: e.target.value })} />
          </div>

          <div className="flex flex-wrap gap-6 text-sm text-stone-700">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={form.show_on_website} onChange={(e) => setForm({ ...form, show_on_website: e.target.checked })} />
              Show on public website
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
              Active (bookable)
            </label>
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save package'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={!!sellPkg} onClose={() => setSellPkg(null)} title={sellPkg ? `Sell — ${sellPkg.name}` : ''}>
        {sellPkg && (
          <form onSubmit={sell} className="space-y-4">
            {sellError && <ErrorBanner message={sellError} />}
            <p className="text-sm text-stone-600">Price: <strong>{formatMoney(sellPkg.price, currency)}</strong> (recorded as paid Order &amp; Payment).</p>
            <div>
              <label className="label">Customer</label>
              <select required className="input" value={sellCustomer} onChange={(e) => setSellCustomer(e.target.value)}>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.full_name}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Payment method</label>
              <select className="input" value={payMethod} onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}>
                {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((m) => <option key={m} value={m}>{PAYMENT_METHOD_LABELS[m]}</option>)}
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => setSellPkg(null)}>Cancel</button>
              <button type="submit" className="btn-primary" disabled={sellBusy}>{sellBusy ? 'Processing…' : 'Complete sale'}</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
