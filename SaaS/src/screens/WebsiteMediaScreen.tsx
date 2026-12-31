import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Eye,
  EyeOff,
  Film,
  Image as ImageIcon,
  Lamp,
  Loader2,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/AuthContext';
import {
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  FilterChip,
  Modal,
  SegmentedTabs,
  Spinner,
  useToast,
} from '@/components/ui';
import type { WebsiteMedia, WebsiteMediaSection } from '@/lib/types';

const PUBLIC_SITE_ORIGIN = (import.meta.env.VITE_PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/+$/, '');
const API_ORIGIN = (import.meta.env.VITE_API_URL ?? 'http://127.0.0.1:8000/api').replace(/\/api\/?$/, '');

function resolvePreview(url: string | null | undefined): string {
  if (!url) return '';
  if (/^https?:\/\//i.test(url) || url.startsWith('data:')) return url;
  if (url.startsWith('/media/')) return `${API_ORIGIN}${url}`;
  return `${PUBLIC_SITE_ORIGIN}${url.startsWith('/') ? '' : '/'}${url}`;
}

interface SectionConfig {
  key: WebsiteMediaSection;
  label: string;
  addLabel: string;
  description: string;
  icon: typeof Film;
  hasHeading: boolean;
}

const SECTIONS: SectionConfig[] = [
  {
    key: 'work',
    label: 'Videos',
    addLabel: 'Add video',
    description: 'Short client videos shown in the showcase section near the top of your website.',
    icon: Film,
    hasHeading: true,
  },
  {
    key: 'gallery',
    label: 'Gallery',
    addLabel: 'Add photo',
    description: 'Photos sorted by service so visitors can browse your work and open any look up close.',
    icon: ImageIcon,
    hasHeading: true,
  },
  {
    key: 'before_after',
    label: 'Before & After',
    addLabel: 'Add transformation',
    description: 'Side-by-side transformation pairs shown in your comparison slider.',
    icon: Sparkles,
    hasHeading: false,
  },
  {
    key: 'studio',
    label: 'Studio',
    addLabel: 'Add station',
    description: 'Behind-the-scenes videos highlighting each area of your salon.',
    icon: Lamp,
    hasHeading: true,
  },
];

interface HeadingState {
  title: string;
  title_am: string;
  copy: string;
  copy_am: string;
}

interface MediaForm {
  section: WebsiteMediaSection;
  title: string;
  title_am: string;
  subtitle: string;
  subtitle_am: string;
  category: string;
  category_label: string;
  category_label_am: string;
  service_name: string;
  media_type: 'video' | 'image';
  media_url: string;
  poster_url: string;
  secondary_url: string;
  is_lead: boolean;
  is_tour: boolean;
  is_active: boolean;
  sort_order: string;
}

const emptyHeading: HeadingState = { title: '', title_am: '', copy: '', copy_am: '' };

const emptyFormFor = (section: WebsiteMediaSection, nextOrder: number): MediaForm => ({
  section,
  title: '',
  title_am: '',
  subtitle: '',
  subtitle_am: '',
  category: section === 'studio' ? 'room' : section === 'gallery' ? 'makeup' : '',
  category_label: section === 'gallery' ? 'Makeup' : '',
  category_label_am: section === 'gallery' ? 'ሜካፕ' : '',
  service_name: '',
  media_type: section === 'work' || section === 'studio' ? 'video' : 'image',
  media_url: '',
  poster_url: '',
  secondary_url: '',
  is_lead: false,
  is_tour: false,
  is_active: true,
  sort_order: String(nextOrder),
});

function readHeadingForSection(
  tenant: ReturnType<typeof useAuth>['tenant'],
  section: WebsiteMediaSection
): HeadingState {
  if (!tenant) return emptyHeading;
  if (section === 'work') {
    return {
      title: tenant.work_title ?? '',
      title_am: tenant.work_title_am ?? '',
      copy: tenant.work_copy ?? '',
      copy_am: tenant.work_copy_am ?? '',
    };
  }
  if (section === 'gallery') {
    return {
      title: tenant.gallery_title ?? '',
      title_am: tenant.gallery_title_am ?? '',
      copy: tenant.gallery_copy ?? '',
      copy_am: tenant.gallery_copy_am ?? '',
    };
  }
  if (section === 'studio') {
    return {
      title: tenant.studio_title ?? '',
      title_am: tenant.studio_title_am ?? '',
      copy: tenant.studio_copy ?? '',
      copy_am: tenant.studio_copy_am ?? '',
    };
  }
  return emptyHeading;
}

function UploadField({
  label,
  accept,
  section,
  value,
  placeholder,
  help,
  onChange,
  onError,
  onUploaded,
}: {
  label: string;
  accept: string;
  section: WebsiteMediaSection;
  value: string;
  placeholder: string;
  help?: string;
  onChange: (url: string) => void;
  onError: (msg: string) => void;
  onUploaded?: (kind: 'image' | 'video') => void;
}) {
  const [uploading, setUploading] = useState(false);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('section', section);
      const res = await api.upload<{ url: string; kind: 'image' | 'video' }>('/salon/website-media/upload/', fd);
      onChange(res.url);
      onUploaded?.(res.kind);
    } catch (err) {
      onError(err instanceof ApiError ? err.message : 'Could not upload this file. Try again.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="label !mb-0">{label}</label>
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50 focus-within:ring-2">
          {uploading ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
          {uploading ? 'Uploading…' : 'Upload from device'}
          <input
            type="file"
            accept={accept}
            className="sr-only"
            disabled={uploading}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              void handleFile(f);
            }}
          />
        </label>
      </div>
      <input
        className="input text-xs"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {help && <p className="text-xs text-stone-500">{help}</p>}
    </div>
  );
}

export function WebsiteMediaScreen() {
  const { profile, tenant, refreshWorkspace } = useAuth();
  const toast = useToast();
  const canManage = ['salon_owner', 'general_manager', 'branch_manager'].includes(profile?.role ?? '');

  const [section, setSection] = useState<WebsiteMediaSection>('work');
  const [items, setItems] = useState<WebsiteMedia[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [galleryFilter, setGalleryFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [busyCardId, setBusyCardId] = useState<string | null>(null);

  // Collapsible section heading editor (closed by default)
  const [headingOpen, setHeadingOpen] = useState(false);
  const [headingForm, setHeadingForm] = useState<HeadingState>(emptyHeading);
  const [headingBaseline, setHeadingBaseline] = useState<HeadingState>(emptyHeading);
  const [headingSaving, setHeadingSaving] = useState(false);
  const [headingStatus, setHeadingStatus] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);

  // Unsaved-changes guard when leaving a tab with edited heading
  const [pendingSection, setPendingSection] = useState<WebsiteMediaSection | null>(null);

  // Delete confirmation dialog
  const [pendingDelete, setPendingDelete] = useState<WebsiteMedia | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Add / Edit modal state
  const [open, setOpen] = useState(false);
  const [langTab, setLangTab] = useState<'en' | 'am'>('en');
  const [editing, setEditing] = useState<WebsiteMedia | null>(null);
  const [form, setForm] = useState<MediaForm>(emptyFormFor('work', 1));
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.get<WebsiteMedia[]>('/salon/website-media/');
      setItems(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load your website media.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const next = readHeadingForSection(tenant, section);
    setHeadingForm(next);
    setHeadingBaseline(next);
    setHeadingStatus(null);
  }, [section, tenant]);

  const sectionMeta = SECTIONS.find((s) => s.key === section)!;

  const isHeadingDirty =
    sectionMeta.hasHeading &&
    (headingForm.title !== headingBaseline.title ||
      headingForm.title_am !== headingBaseline.title_am ||
      headingForm.copy !== headingBaseline.copy ||
      headingForm.copy_am !== headingBaseline.copy_am);

  // Warn before closing or reloading browser tab with unsaved heading edits
  useEffect(() => {
    if (!isHeadingDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isHeadingDirty]);

  const requestSectionChange = (next: WebsiteMediaSection) => {
    if (next === section) return;
    if (isHeadingDirty) {
      setPendingSection(next);
      return;
    }
    setSection(next);
    setGalleryFilter('all');
    setSearchQuery('');
    setHeadingOpen(false);
  };

  const confirmDiscardSectionChange = () => {
    if (!pendingSection) return;
    const next = pendingSection;
    setPendingSection(null);
    setSection(next);
    setGalleryFilter('all');
    setSearchQuery('');
    setHeadingOpen(false);
    setHeadingStatus(null);
  };

  const sectionItems = useMemo(
    () => items.filter((i) => i.section === section).sort((a, b) => a.sort_order - b.sort_order),
    [items, section]
  );

  const galleryCategories = useMemo(() => {
    if (section !== 'gallery') return [];
    const map = new Map<string, { key: string; label: string; count: number }>();
    for (const item of sectionItems) {
      const key = item.category || 'other';
      const cur = map.get(key);
      if (cur) cur.count += 1;
      else map.set(key, { key, label: item.category_label || key, count: 1 });
    }
    return [...map.values()];
  }, [section, sectionItems]);

  const visibleItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sectionItems.filter((item) => {
      if (section === 'gallery' && galleryFilter !== 'all' && (item.category || 'other') !== galleryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        (item.title_am || '').toLowerCase().includes(q) ||
        (item.category_label || '').toLowerCase().includes(q) ||
        (item.service_name || '').toLowerCase().includes(q)
      );
    });
  }, [section, sectionItems, galleryFilter, searchQuery]);

  const saveHeading = async (e: FormEvent) => {
    e.preventDefault();
    if (!canManage || !sectionMeta.hasHeading || !isHeadingDirty) return;
    setHeadingSaving(true);
    setHeadingStatus(null);
    try {
      const payload =
        section === 'work'
          ? {
              work_title: headingForm.title.trim() || null,
              work_title_am: headingForm.title_am.trim() || null,
              work_copy: headingForm.copy.trim() || null,
              work_copy_am: headingForm.copy_am.trim() || null,
            }
          : section === 'gallery'
            ? {
                gallery_title: headingForm.title.trim() || null,
                gallery_title_am: headingForm.title_am.trim() || null,
                gallery_copy: headingForm.copy.trim() || null,
                gallery_copy_am: headingForm.copy_am.trim() || null,
              }
            : {
                studio_title: headingForm.title.trim() || null,
                studio_title_am: headingForm.title_am.trim() || null,
                studio_copy: headingForm.copy.trim() || null,
                studio_copy_am: headingForm.copy_am.trim() || null,
              };
      await api.patch('/salon/settings/', payload);
      const saved: HeadingState = {
        title: headingForm.title.trim(),
        title_am: headingForm.title_am.trim(),
        copy: headingForm.copy.trim(),
        copy_am: headingForm.copy_am.trim(),
      };
      setHeadingForm(saved);
      setHeadingBaseline(saved);
      setHeadingStatus({ kind: 'success', message: 'Saved. Visitors will see the updated heading right away.' });
      await refreshWorkspace();
      toast.show('Section heading saved');
    } catch (err) {
      setHeadingStatus({
        kind: 'error',
        message: err instanceof ApiError ? err.message : 'Could not save the section heading. Please try again.',
      });
    } finally {
      setHeadingSaving(false);
    }
  };

  const openCreate = () => {
    const nextOrder = sectionItems.length > 0 ? Math.max(...sectionItems.map((i) => i.sort_order)) + 1 : 1;
    setEditing(null);
    setLangTab('en');
    setForm(emptyFormFor(section, nextOrder));
    setFormError(null);
    setOpen(true);
  };

  const openEdit = (item: WebsiteMedia) => {
    setEditing(item);
    setLangTab('en');
    setForm({
      section: item.section,
      title: item.title,
      title_am: item.title_am || '',
      subtitle: item.subtitle || '',
      subtitle_am: item.subtitle_am || '',
      category: item.category || '',
      category_label: item.category_label || '',
      category_label_am: item.category_label_am || '',
      service_name: item.service_name || '',
      media_type: item.media_type,
      media_url: item.media_url || '',
      poster_url: item.poster_url || '',
      secondary_url: item.secondary_url || '',
      is_lead: item.is_lead,
      is_tour: item.is_tour,
      is_active: item.is_active,
      sort_order: String(item.sort_order),
    });
    setFormError(null);
    setOpen(true);
  };

  const saveItem = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      setFormError('Please enter a title in English.');
      return;
    }
    if (!form.media_url.trim()) {
      setFormError(
        form.section === 'before_after'
          ? 'Please upload or enter a Before photo.'
          : form.section === 'gallery'
            ? 'Please upload or enter a photo.'
            : 'Please upload or enter a video.'
      );
      return;
    }
    if (form.section === 'before_after' && !form.secondary_url.trim()) {
      setFormError('Please upload or enter an After photo.');
      return;
    }
    setBusy(true);
    setFormError(null);
    const payload = {
      section: form.section,
      title: form.title.trim(),
      title_am: form.title_am.trim(),
      subtitle: form.subtitle.trim(),
      subtitle_am: form.subtitle_am.trim(),
      category: form.category.trim().toLowerCase(),
      category_label: form.category_label.trim(),
      category_label_am: form.category_label_am.trim(),
      service_name: form.service_name.trim(),
      media_type: form.media_type,
      media_url: form.media_url.trim(),
      poster_url: form.poster_url.trim(),
      secondary_url: form.secondary_url.trim(),
      is_lead: form.is_lead,
      is_tour: form.is_tour,
      is_active: form.is_active,
      sort_order: Number(form.sort_order || 0),
    };
    try {
      if (editing) {
        await api.patch(`/salon/website-media/${editing.id}/`, payload);
        toast.show('Changes saved to your website');
      } else {
        await api.post('/salon/website-media/', payload);
        toast.show('Added to your website');
      }
      setOpen(false);
      await load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Could not save changes. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const toggleActive = async (item: WebsiteMedia) => {
    setBusyCardId(item.id);
    try {
      await api.patch(`/salon/website-media/${item.id}/`, { is_active: !item.is_active });
      toast.show(item.is_active ? 'Hidden from your website' : 'Now visible on your website');
      await load();
    } catch (err) {
      toast.show(err instanceof ApiError ? err.message : 'Could not update visibility', 'err');
    } finally {
      setBusyCardId(null);
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await api.del(`/salon/website-media/${pendingDelete.id}/`);
      toast.show('Deleted item');
      setPendingDelete(null);
      await load();
    } catch (err) {
      toast.show(err instanceof ApiError ? err.message : 'Could not delete item', 'err');
    } finally {
      setDeleting(false);
    }
  };

  const tabItems = SECTIONS.map((s) => ({
    key: s.key,
    label: s.label,
    count: items.filter((i) => i.section === s.key).length,
    icon: <s.icon size={16} aria-hidden="true" />,
  }));

  const hasFilters = Boolean(searchQuery.trim() || (section === 'gallery' && galleryFilter !== 'all'));

  return (
    <div className="space-y-6">
      {toast.node}

      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-stone-900">Website media</h2>
          <p className="mt-1 max-w-2xl text-sm text-stone-600">
            Update the videos, photos, and captions shown on your website.
          </p>
        </div>
        {canManage && (
          <button type="button" className="btn-primary shrink-0 self-start" onClick={openCreate}>
            <Plus size={16} aria-hidden="true" />
            {sectionMeta.addLabel}
          </button>
        )}
      </div>

      {/* Consistent Segmented Tabs */}
      <div className="space-y-2">
        <SegmentedTabs
          items={tabItems}
          value={section}
          onChange={requestSectionChange}
          ariaLabel="Website media sections"
        />
        <p className="text-sm text-stone-500">{sectionMeta.description}</p>
      </div>

      {/* Collapsible Section Heading Editor (closed by default) */}
      {sectionMeta.hasHeading && (
        <section className="card overflow-hidden">
          <button
            type="button"
            aria-expanded={headingOpen}
            aria-controls={`heading-panel-${section}`}
            onClick={() => setHeadingOpen((prev) => !prev)}
            className="flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left transition-colors hover:bg-stone-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset"
            style={{ ['--tw-ring-color' as string]: 'var(--brand-primary)' }}
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold text-stone-900">Section heading &amp; subtitle</h3>
                {isHeadingDirty && (
                  <span className="badge bg-amber-100 text-amber-900">Unsaved changes</span>
                )}
              </div>
              <p className="mt-0.5 truncate text-xs text-stone-500">
                {headingForm.title || 'No custom heading set'}
              </p>
            </div>
            <ChevronDown
              size={18}
              aria-hidden="true"
              className={`shrink-0 text-stone-500 transition-transform duration-200 ${
                headingOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {headingOpen && (
            <form
              id={`heading-panel-${section}`}
              onSubmit={saveHeading}
              className="border-t border-stone-200 px-5 py-4 space-y-4 bg-stone-50/40"
            >
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                {/* English column */}
                <div className="space-y-3">
                  <p className="text-xs font-semibold text-stone-600">English</p>
                  <div>
                    <label htmlFor={`heading-en-${section}`} className="label">
                      Heading
                    </label>
                    <input
                      id={`heading-en-${section}`}
                      className="input"
                      disabled={!canManage || headingSaving}
                      value={headingForm.title}
                      onChange={(e) => {
                        setHeadingStatus(null);
                        setHeadingForm({ ...headingForm, title: e.target.value });
                      }}
                    />
                  </div>
                  <div>
                    <label htmlFor={`subtitle-en-${section}`} className="label">
                      Subtitle
                    </label>
                    <textarea
                      id={`subtitle-en-${section}`}
                      rows={2}
                      className="input resize-none"
                      disabled={!canManage || headingSaving}
                      value={headingForm.copy}
                      onChange={(e) => {
                        setHeadingStatus(null);
                        setHeadingForm({ ...headingForm, copy: e.target.value });
                      }}
                    />
                  </div>
                </div>

                {/* Amharic column */}
                <div className="space-y-3">
                  <p className="text-xs font-semibold text-stone-600">Amharic (አማርኛ)</p>
                  <div>
                    <label htmlFor={`heading-am-${section}`} className="label">
                      Heading
                    </label>
                    <input
                      id={`heading-am-${section}`}
                      className="input"
                      disabled={!canManage || headingSaving}
                      value={headingForm.title_am}
                      onChange={(e) => {
                        setHeadingStatus(null);
                        setHeadingForm({ ...headingForm, title_am: e.target.value });
                      }}
                    />
                  </div>
                  <div>
                    <label htmlFor={`subtitle-am-${section}`} className="label">
                      Subtitle
                    </label>
                    <textarea
                      id={`subtitle-am-${section}`}
                      rows={2}
                      className="input resize-none"
                      disabled={!canManage || headingSaving}
                      value={headingForm.copy_am}
                      onChange={(e) => {
                        setHeadingStatus(null);
                        setHeadingForm({ ...headingForm, copy_am: e.target.value });
                      }}
                    />
                  </div>
                </div>
              </div>

              {headingStatus && (
                <div
                  role={headingStatus.kind === 'error' ? 'alert' : 'status'}
                  className={`flex items-center gap-2 rounded-lg border px-3.5 py-2.5 text-sm ${
                    headingStatus.kind === 'success'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-red-200 bg-red-50 text-red-700'
                  }`}
                >
                  {headingStatus.kind === 'success' && <CheckCircle2 size={16} className="shrink-0" />}
                  <span>{headingStatus.message}</span>
                </div>
              )}

              {canManage && (
                <div className="flex flex-wrap items-center justify-end gap-2 border-t border-stone-200/80 pt-3">
                  {isHeadingDirty && (
                    <button
                      type="button"
                      className="btn-secondary"
                      disabled={headingSaving}
                      onClick={() => {
                        setHeadingForm(headingBaseline);
                        setHeadingStatus(null);
                      }}
                    >
                      Discard changes
                    </button>
                  )}
                  <button
                    type="submit"
                    className="btn-primary"
                    disabled={!isHeadingDirty || headingSaving}
                  >
                    {headingSaving && <Loader2 size={15} className="animate-spin" />}
                    {headingSaving ? 'Saving…' : 'Save heading'}
                  </button>
                </div>
              )}
            </form>
          )}
        </section>
      )}

      {/* Search + Category Filter Bar */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-xs">
            <Search
              size={16}
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-400"
            />
            <input
              type="search"
              aria-label="Search media by title"
              placeholder="Search by title…"
              className="input pl-9 pr-9"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear search"
                title="Clear search"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-stone-400 hover:text-stone-700"
              >
                <X size={15} />
              </button>
            )}
          </div>
          {!loading && !error && (
            <p className="text-xs font-medium text-stone-500">
              Showing {visibleItems.length} of {sectionItems.length}
            </p>
          )}
        </div>

        {section === 'gallery' && galleryCategories.length > 0 && (
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter photos by service">
            <FilterChip
              label="All"
              count={sectionItems.length}
              selected={galleryFilter === 'all'}
              onClick={() => setGalleryFilter('all')}
            />
            {galleryCategories.map((c) => (
              <FilterChip
                key={c.key}
                label={c.label}
                count={c.count}
                selected={galleryFilter === c.key}
                onClick={() => setGalleryFilter(c.key)}
              />
            ))}
          </div>
        )}
      </div>

      {/* Error State with Retry */}
      {error && (
        <div className="space-y-3">
          <ErrorBanner message={error} />
          <button type="button" className="btn-secondary" onClick={() => void load()}>
            Try again
          </button>
        </div>
      )}

      {/* Content Grid / Loading / Empty */}
      {loading ? (
        <Spinner label="Loading website media…" />
      ) : error ? null : visibleItems.length === 0 ? (
        <EmptyState
          icon={<sectionMeta.icon size={24} />}
          title={hasFilters ? 'No matching items found' : `No ${sectionMeta.label.toLowerCase()} items yet`}
          hint={
            hasFilters
              ? 'Try another search term or clear your active filter.'
              : 'Upload your first item to display it on your website.'
          }
          action={
            hasFilters ? (
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setSearchQuery('');
                  setGalleryFilter('all');
                }}
              >
                Clear filters
              </button>
            ) : canManage ? (
              <button type="button" className="btn-primary" onClick={openCreate}>
                <Plus size={16} />
                {sectionMeta.addLabel}
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {visibleItems.map((item) => {
            const preview = resolvePreview(item.poster_url || item.media_url);
            const afterPreview = item.secondary_url ? resolvePreview(item.secondary_url) : '';
            const cardBusy = busyCardId === item.id;

            return (
              <article
                key={item.id}
                className={`card flex flex-col overflow-hidden transition-shadow hover:shadow-md ${
                  item.is_active ? '' : 'bg-stone-50/70'
                }`}
              >
                {/* Consistent 4:5 Portrait Thumbnail */}
                {item.section === 'before_after' ? (
                  <div className="relative grid aspect-[4/5] grid-cols-2 bg-stone-100 overflow-hidden">
                    <div className="relative overflow-hidden">
                      <img
                        src={resolvePreview(item.media_url)}
                        alt={`Before: ${item.title}`}
                        className={`h-full w-full object-cover object-top ${item.is_active ? '' : 'opacity-60'}`}
                      />
                      <span className="absolute bottom-2 left-2 rounded-full bg-stone-900/75 px-2 py-0.5 text-[11px] font-medium text-white">
                        Before
                      </span>
                    </div>
                    <div className="relative overflow-hidden border-l border-white/80">
                      <img
                        src={afterPreview}
                        alt={`After: ${item.title}`}
                        className={`h-full w-full object-cover object-top ${item.is_active ? '' : 'opacity-60'}`}
                      />
                      <span className="absolute bottom-2 right-2 rounded-full bg-stone-900/75 px-2 py-0.5 text-[11px] font-medium text-white">
                        After
                      </span>
                    </div>
                    <span className="absolute left-2.5 top-2.5 rounded-full bg-stone-900/75 px-2 py-0.5 text-[11px] font-semibold text-white tabular-nums">
                      #{item.sort_order}
                    </span>
                  </div>
                ) : (
                  <div className="relative aspect-[4/5] bg-stone-900 overflow-hidden">
                    {item.media_type === 'video' && !item.poster_url ? (
                      <video
                        src={resolvePreview(item.media_url)}
                        muted
                        playsInline
                        preload="metadata"
                        className={`h-full w-full object-cover object-top ${item.is_active ? '' : 'opacity-60'}`}
                      />
                    ) : (
                      <img
                        src={preview}
                        alt={item.title}
                        className={`h-full w-full object-cover object-top ${item.is_active ? '' : 'opacity-60'}`}
                      />
                    )}

                    <div className="pointer-events-none absolute left-2.5 top-2.5 flex flex-wrap gap-1.5">
                      <span className="rounded-full bg-stone-900/75 px-2 py-0.5 text-[11px] font-semibold text-white tabular-nums">
                        #{item.sort_order}
                      </span>
                      {item.is_lead && (
                        <span
                          className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold text-white"
                          style={{ backgroundColor: 'var(--brand-secondary)' }}
                        >
                          <Star size={11} aria-hidden="true" />
                          Featured
                        </span>
                      )}
                      {item.is_tour && (
                        <span className="rounded-full bg-sky-700 px-2 py-0.5 text-[11px] font-semibold text-white">
                          Salon tour
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {/* Card Body */}
                <div className="flex flex-1 flex-col gap-2.5 p-4">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`badge ${
                        item.is_active
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : 'bg-stone-100 text-stone-700 border border-stone-300'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          item.is_active ? 'bg-emerald-600' : 'bg-stone-500'
                        }`}
                      />
                      {item.is_active ? 'Visible' : 'Hidden'}
                    </span>
                    {item.category_label && (
                      <span className="badge bg-stone-100 text-stone-700">
                        {item.category_label}
                      </span>
                    )}
                  </div>

                  <div className="space-y-0.5">
                    <h3
                      className="line-clamp-2 min-h-[2.5rem] text-sm font-semibold leading-snug text-stone-900"
                      title={item.title}
                    >
                      {item.title}
                    </h3>
                    {item.title_am && (
                      <p className="line-clamp-1 text-xs text-stone-500" title={item.title_am}>
                        {item.title_am}
                      </p>
                    )}
                    {item.subtitle && (
                      <p className="line-clamp-2 pt-0.5 text-xs text-stone-600">{item.subtitle}</p>
                    )}
                  </div>

                  {item.service_name && (
                    <p className="mt-auto text-xs font-medium" style={{ color: 'var(--brand-secondary)' }}>
                      Books: {item.service_name}
                    </p>
                  )}
                </div>

                {/* Card Footer Actions */}
                {canManage && (
                  <div className="flex items-center justify-between gap-2 border-t border-stone-100 px-4 py-3">
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      aria-label={`Edit ${item.title}`}
                      title={`Edit ${item.title}`}
                      className="btn-secondary !px-3 !py-1.5 text-xs"
                    >
                      <Pencil size={13} aria-hidden="true" />
                      Edit
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={cardBusy}
                        aria-pressed={!item.is_active}
                        aria-label={item.is_active ? `Hide ${item.title} from website` : `Show ${item.title} on website`}
                        title={item.is_active ? 'Hide from website' : 'Show on website'}
                        onClick={() => void toggleActive(item)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-transparent text-stone-600 transition-colors hover:border-stone-200 hover:bg-stone-100 hover:text-stone-900 focus:outline-none focus-visible:ring-2 disabled:opacity-50"
                        style={{ ['--tw-ring-color' as string]: 'var(--brand-primary)' }}
                      >
                        {cardBusy ? (
                          <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                        ) : item.is_active ? (
                          <Eye size={16} aria-hidden="true" />
                        ) : (
                          <EyeOff size={16} aria-hidden="true" />
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={cardBusy}
                        aria-label={`Delete ${item.title}`}
                        title="Delete"
                        onClick={() => setPendingDelete(item)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-transparent text-stone-500 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 disabled:opacity-50"
                      >
                        <Trash2 size={16} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Unsaved Heading Changes Guard */}
      <ConfirmDialog
        open={pendingSection !== null}
        title="Discard unsaved heading changes?"
        message="You edited the section heading or subtitle without saving. If you switch tabs now, those changes will be lost."
        confirmLabel="Discard changes"
        cancelLabel="Keep editing"
        destructive
        onConfirm={confirmDiscardSectionChange}
        onCancel={() => setPendingSection(null)}
      />

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={pendingDelete !== null}
        title={pendingDelete ? `Delete "${pendingDelete.title}"?` : 'Delete item?'}
        message="This removes the item from your website immediately. You can hide it instead if you want to bring it back later."
        confirmLabel="Delete item"
        cancelLabel="Cancel"
        destructive
        busy={deleting}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setPendingDelete(null)}
      />

      {/* Add / Edit Modal */}
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? `Edit — ${editing.title}` : sectionMeta.addLabel}
        wide
      >
        <form onSubmit={saveItem} className="space-y-4">
          {formError && <ErrorBanner message={formError} />}

          <SegmentedTabs
            items={[
              { key: 'en' as const, label: 'English' },
              { key: 'am' as const, label: 'Amharic (አማርኛ)' },
            ]}
            value={langTab}
            onChange={setLangTab}
            ariaLabel="Content language"
          />

          {langTab === 'en' ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className={form.section === 'gallery' ? '' : 'sm:col-span-2'}>
                <label className="label">
                  {form.section === 'work'
                    ? 'Video label (English)'
                    : form.section === 'studio'
                      ? 'Station title (English)'
                      : 'Title or caption (English)'}
                </label>
                <input
                  required
                  className="input"
                  placeholder={form.section === 'work' ? 'e.g. Bridal Makeup' : 'e.g. Glossy Caramel Waves'}
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                />
              </div>
              {form.section === 'gallery' && (
                <div>
                  <label className="label">Category label (English)</label>
                  <input
                    className="input"
                    placeholder="e.g. Makeup, Braids, Hair color"
                    value={form.category_label}
                    onChange={(e) => setForm({ ...form, category_label: e.target.value })}
                  />
                </div>
              )}
              {form.section === 'studio' && (
                <div className="sm:col-span-2">
                  <label className="label">Short description (English)</label>
                  <input
                    className="input"
                    value={form.subtitle}
                    onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
                  />
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className={form.section === 'gallery' ? '' : 'sm:col-span-2'}>
                <label className="label">Title or label (Amharic)</label>
                <input
                  className="input"
                  placeholder="ምሳሌ፦ ሜካፕ"
                  value={form.title_am}
                  onChange={(e) => setForm({ ...form, title_am: e.target.value })}
                />
              </div>
              {form.section === 'gallery' && (
                <div>
                  <label className="label">Category label (Amharic)</label>
                  <input
                    className="input"
                    placeholder="ምሳሌ፦ ሜካፕ"
                    value={form.category_label_am}
                    onChange={(e) => setForm({ ...form, category_label_am: e.target.value })}
                  />
                </div>
              )}
              {form.section === 'studio' && (
                <div className="sm:col-span-2">
                  <label className="label">Short description (Amharic)</label>
                  <input
                    className="input"
                    value={form.subtitle_am}
                    onChange={(e) => setForm({ ...form, subtitle_am: e.target.value })}
                  />
                </div>
              )}
            </div>
          )}

          {/* Media uploads / URLs */}
          <div className="space-y-3 border-t border-stone-200 pt-4">
            {form.section === 'before_after' ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <UploadField
                  label="Before photo"
                  accept="image/*"
                  section={form.section}
                  value={form.media_url}
                  placeholder="Upload or paste image link"
                  onChange={(url) => setForm((f) => ({ ...f, media_url: url, media_type: 'image' }))}
                  onError={setFormError}
                />
                <UploadField
                  label="After photo"
                  accept="image/*"
                  section={form.section}
                  value={form.secondary_url}
                  placeholder="Upload or paste image link"
                  onChange={(url) => setForm((f) => ({ ...f, secondary_url: url }))}
                  onError={setFormError}
                />
              </div>
            ) : form.section === 'gallery' ? (
              <UploadField
                label="Photo"
                accept="image/*"
                section={form.section}
                value={form.media_url}
                placeholder="Upload or paste image link"
                help="Supports JPG, PNG, WebP, or AVIF up to 10 MB."
                onChange={(url) => setForm((f) => ({ ...f, media_url: url, media_type: 'image' }))}
                onError={setFormError}
              />
            ) : (
              <>
                <UploadField
                  label="Video file"
                  accept="video/mp4,video/webm,video/quicktime"
                  section={form.section}
                  value={form.media_url}
                  placeholder="Upload or paste video link"
                  help="Supports MP4, WebM, or MOV up to 50 MB."
                  onChange={(url) => setForm((f) => ({ ...f, media_url: url, media_type: 'video' }))}
                  onError={setFormError}
                />
                <UploadField
                  label="Cover image (optional)"
                  accept="image/*"
                  section={form.section}
                  value={form.poster_url}
                  placeholder="Upload or paste cover image link"
                  help="Shown briefly while the video loads."
                  onChange={(url) => setForm((f) => ({ ...f, poster_url: url }))}
                  onError={setFormError}
                />
              </>
            )}

            {form.media_url && (
              <div className="flex max-h-52 items-center justify-center overflow-hidden rounded-xl border border-stone-200 bg-stone-900">
                {form.media_type === 'video' && form.section !== 'before_after' ? (
                  <video
                    src={resolvePreview(form.media_url)}
                    poster={form.poster_url ? resolvePreview(form.poster_url) : undefined}
                    controls
                    muted
                    playsInline
                    className="max-h-52 w-full object-contain"
                  />
                ) : (
                  <img
                    src={resolvePreview(form.media_url)}
                    alt="Preview"
                    className="max-h-52 w-full object-contain"
                  />
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 border-t border-stone-200 pt-4 sm:grid-cols-3">
            {form.section === 'gallery' && (
              <div>
                <label className="label">Category group</label>
                <input
                  className="input"
                  placeholder="makeup, braids, color"
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                />
              </div>
            )}
            {form.section === 'studio' && (
              <div>
                <label className="label">Station</label>
                <select
                  className="input"
                  value={form.category || 'room'}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                >
                  <option value="hair">Hair</option>
                  <option value="nails">Nails</option>
                  <option value="color">Color and styling</option>
                  <option value="room">Our salon</option>
                </select>
              </div>
            )}
            <div className={form.section === 'work' || form.section === 'before_after' ? 'sm:col-span-2' : ''}>
              <label className="label">
                {form.section === 'before_after' ? 'Linked services (comma-separated)' : 'Linked service for booking (optional)'}
              </label>
              <input
                className="input"
                placeholder={form.section === 'before_after' ? 'Makeup, Eyebrows' : 'e.g. Makeup, Hair color'}
                value={form.service_name}
                onChange={(e) => setForm({ ...form, service_name: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Display order</label>
              <input
                type="number"
                className="input"
                value={form.sort_order}
                onChange={(e) => setForm({ ...form, sort_order: e.target.value })}
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-6 text-sm text-stone-700">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
              />
              Visible on website
            </label>
            {form.section === 'work' && (
              <>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.is_lead}
                    onChange={(e) => setForm({ ...form, is_lead: e.target.checked })}
                  />
                  Opening featured video
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.is_tour}
                    onChange={(e) => setForm({ ...form, is_tour: e.target.checked })}
                  />
                  Salon tour
                </label>
              </>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={busy}>
              {busy && <Loader2 size={15} className="animate-spin" />}
              {busy ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
