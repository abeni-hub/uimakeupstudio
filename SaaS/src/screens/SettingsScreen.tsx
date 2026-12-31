import { useEffect, useState } from 'react';
import { Palette, Save, Globe, History, LayoutTemplate } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/AuthContext';
import { ErrorBanner, Spinner, useToast } from '@/components/ui';
import type { AuditLog, Tenant } from '@/lib/types';

const CURRENCY_OPTIONS = ['ETB', 'USD', 'KES', 'NGN', 'GBP', 'EUR', 'GHS', 'ZAR'];
const TIMEZONE_OPTIONS = [
  'Africa/Addis_Ababa',
  'Africa/Nairobi',
  'Africa/Lagos',
  'Africa/Accra',
  'Africa/Johannesburg',
  'Europe/London',
  'UTC',
];

export function SettingsScreen() {
  const { profile, refreshWorkspace } = useAuth();
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [audit, setAudit] = useState<AuditLog[]>([]);
  const [form, setForm] = useState({
    name: '',
    phone: '',
    secondary_phone: '',
    address: '',
    currency: 'ETB',
    timezone: 'Africa/Addis_Ababa',
    primary_color: '#B4854C',
    secondary_color: '#8A5F2C',
    accent_color: '#D97706',
    login_tagline: '',
    telegram_url: '',
    instagram_url: '',
    tiktok_url: '',
    hours_text: '',
    hours_text_am: '',
    hero_title: '',
    hero_title_am: '',
    hero_copy: '',
    hero_copy_am: '',
  });

  const canEdit = ['salon_owner', 'general_manager'].includes(profile?.role ?? '');

  useEffect(() => {
    api
      .get<{ tenant: Tenant; audit_logs: AuditLog[] }>('/salon/settings/')
      .then(({ tenant, audit_logs }) => {
        setForm({
          name: tenant.name,
          phone: tenant.phone ?? '',
          secondary_phone: tenant.secondary_phone ?? '',
          address: tenant.address ?? '',
          currency: tenant.currency,
          timezone: tenant.timezone,
          primary_color: tenant.primary_color,
          secondary_color: tenant.secondary_color,
          accent_color: tenant.accent_color,
          login_tagline: tenant.login_tagline ?? '',
          telegram_url: tenant.telegram_url ?? '',
          instagram_url: tenant.instagram_url ?? '',
          tiktok_url: tenant.tiktok_url ?? '',
          hours_text: tenant.hours_text ?? '',
          hours_text_am: tenant.hours_text_am ?? '',
          hero_title: tenant.hero_title ?? '',
          hero_title_am: tenant.hero_title_am ?? '',
          hero_copy: tenant.hero_copy ?? '',
          hero_copy_am: tenant.hero_copy_am ?? '',
        });
        setAudit(audit_logs);
      })
      .catch(() => setError('Could not load settings.'))
      .finally(() => setLoading(false));
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await api.patch('/salon/settings/', {
        name: form.name.trim(),
        phone: form.phone.trim() || null,
        secondary_phone: form.secondary_phone.trim() || null,
        address: form.address.trim() || null,
        currency: form.currency,
        timezone: form.timezone,
        primary_color: form.primary_color,
        secondary_color: form.secondary_color,
        accent_color: form.accent_color,
        login_tagline: form.login_tagline.trim() || null,
        telegram_url: form.telegram_url.trim() || null,
        instagram_url: form.instagram_url.trim() || null,
        tiktok_url: form.tiktok_url.trim() || null,
        hours_text: form.hours_text.trim() || null,
        hours_text_am: form.hours_text_am.trim() || null,
        hero_title: form.hero_title.trim() || null,
        hero_title_am: form.hero_title_am.trim() || null,
        hero_copy: form.hero_copy.trim() || null,
        hero_copy_am: form.hero_copy_am.trim() || null,
      });
      await refreshWorkspace();
      toast.show('Settings saved — branding & website updated');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save settings.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Spinner label="Loading settings…" />;

  return (
    <div className="max-w-3xl space-y-6">
      {toast.node}
      {!canEdit && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Only the salon owner or general manager can edit workspace settings.
        </div>
      )}
      {error && <ErrorBanner message={error} />}

      <form onSubmit={save} className="space-y-4">
        <div className="card space-y-4 p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-stone-900">
            <Globe size={16} /> Business identity &amp; contact
          </h2>
          <div><label className="label">Salon name</label><input disabled={!canEdit} required className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div><label className="label">Primary phone</label><input disabled={!canEdit} className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
            <div><label className="label">Secondary phone</label><input disabled={!canEdit} className="input" value={form.secondary_phone} onChange={(e) => setForm({ ...form, secondary_phone: e.target.value })} /></div>
          </div>
          <div><label className="label">Address</label><input disabled={!canEdit} className="input" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Currency</label>
              <select disabled={!canEdit} className="input" value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })}>
                {CURRENCY_OPTIONS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Timezone</label>
              <select disabled={!canEdit} className="input" value={form.timezone} onChange={(e) => setForm({ ...form, timezone: e.target.value })}>
                {TIMEZONE_OPTIONS.map((tz) => <option key={tz} value={tz}>{tz}</option>)}
              </select>
            </div>
          </div>
          <div><label className="label">Workspace tagline</label><input disabled={!canEdit} className="input" value={form.login_tagline} onChange={(e) => setForm({ ...form, login_tagline: e.target.value })} /></div>
        </div>

        <div className="card space-y-4 p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-stone-900">
            <LayoutTemplate size={16} /> Public website content (Hero, Hours &amp; Socials)
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div><label className="label">Hero headline (English)</label><input disabled={!canEdit} className="input" value={form.hero_title} onChange={(e) => setForm({ ...form, hero_title: e.target.value })} /></div>
            <div><label className="label">Hero headline (Amharic)</label><input disabled={!canEdit} className="input" value={form.hero_title_am} onChange={(e) => setForm({ ...form, hero_title_am: e.target.value })} /></div>
            <div><label className="label">Hero subcopy (English)</label><textarea disabled={!canEdit} rows={2} className="input" value={form.hero_copy} onChange={(e) => setForm({ ...form, hero_copy: e.target.value })} /></div>
            <div><label className="label">Hero subcopy (Amharic)</label><textarea disabled={!canEdit} rows={2} className="input" value={form.hero_copy_am} onChange={(e) => setForm({ ...form, hero_copy_am: e.target.value })} /></div>
            <div><label className="label">Opening hours (English)</label><input disabled={!canEdit} className="input" value={form.hours_text} onChange={(e) => setForm({ ...form, hours_text: e.target.value })} /></div>
            <div><label className="label">Opening hours (Amharic)</label><input disabled={!canEdit} className="input" value={form.hours_text_am} onChange={(e) => setForm({ ...form, hours_text_am: e.target.value })} /></div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div><label className="label">Telegram URL</label><input disabled={!canEdit} type="url" className="input text-xs" value={form.telegram_url} onChange={(e) => setForm({ ...form, telegram_url: e.target.value })} /></div>
            <div><label className="label">Instagram URL</label><input disabled={!canEdit} type="url" className="input text-xs" value={form.instagram_url} onChange={(e) => setForm({ ...form, instagram_url: e.target.value })} /></div>
            <div><label className="label">TikTok URL</label><input disabled={!canEdit} type="url" className="input text-xs" value={form.tiktok_url} onChange={(e) => setForm({ ...form, tiktok_url: e.target.value })} /></div>
          </div>
        </div>

        <div className="card space-y-4 p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-stone-900">
            <Palette size={16} /> Brand colors
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {([['primary_color', 'Primary'], ['secondary_color', 'Secondary'], ['accent_color', 'Accent']] as const).map(([key, label]) => (
              <div key={key}>
                <label className="label">{label}</label>
                <div className="flex items-center gap-2">
                  <input disabled={!canEdit} type="color" className="h-9 w-12 cursor-pointer rounded border border-stone-300" value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
                  <input disabled={!canEdit} className="input font-mono text-xs" value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
                </div>
              </div>
            ))}
          </div>
        </div>

        {canEdit && (
          <button type="submit" disabled={saving} className="btn-primary">
            <Save size={16} /> {saving ? 'Saving…' : 'Save settings'}
          </button>
        )}
      </form>

      {canEdit && audit.length > 0 && (
        <div className="card overflow-hidden">
          <div className="flex items-center gap-2 border-b border-stone-100 px-5 py-3.5 text-sm font-semibold text-stone-900">
            <History size={16} /> Recent audit logs
          </div>
          <ul className="divide-y divide-stone-100 text-xs">
            {audit.map((a) => (
              <li key={a.id} className="flex items-center justify-between px-5 py-2.5">
                <span><strong className="font-medium text-stone-800">{a.action}</strong> · {a.actor_name ?? 'System'}</span>
                <span className="text-stone-400">{new Date(a.created_at).toLocaleString()}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
