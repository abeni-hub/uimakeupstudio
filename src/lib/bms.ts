import 'server-only';
import { cache } from 'react';

export type BmsService = {
  id: string;
  name: string;
  name_am?: string | null;
  category: string | null;
  description: string | null;
  description_am?: string | null;
  price: number;
  duration_minutes: number;
  image_url?: string | null;
  sort_order?: number;
};

export type BmsPackage = {
  id: string;
  name: string;
  name_am?: string | null;
  description: string | null;
  description_am?: string | null;
  best_for?: string | null;
  best_for_am?: string | null;
  items?: string[];
  items_am?: string[];
  photo_urls?: string[];
  price: number;
  sessions_total: number;
  validity_days: number;
  sort_order?: number;
};

export type BmsWebsiteMedia = {
  id: string;
  section: 'work' | 'gallery' | 'before_after' | 'studio';
  title: string;
  title_am?: string;
  subtitle?: string;
  subtitle_am?: string;
  category?: string;
  category_label?: string;
  category_label_am?: string;
  service_name?: string;
  media_type: 'video' | 'image';
  media_url: string;
  poster_url?: string;
  secondary_url?: string;
  meta?: Record<string, unknown>;
  is_lead?: boolean;
  is_tour?: boolean;
  sort_order?: number;
};

export type BmsCatalog = {
  salon: {
    name: string;
    slug: string;
    phone: string | null;
    secondary_phone?: string | null;
    address: string | null;
    currency: string;
    timezone: string;
    telegram_url?: string | null;
    instagram_url?: string | null;
    tiktok_url?: string | null;
    hours_text?: string | null;
    hours_text_am?: string | null;
    hero_title?: string | null;
    hero_title_am?: string | null;
    hero_copy?: string | null;
    hero_copy_am?: string | null;
    work_title?: string | null;
    work_title_am?: string | null;
    work_copy?: string | null;
    work_copy_am?: string | null;
    gallery_title?: string | null;
    gallery_title_am?: string | null;
    gallery_copy?: string | null;
    gallery_copy_am?: string | null;
    studio_title?: string | null;
    studio_title_am?: string | null;
    studio_copy?: string | null;
    studio_copy_am?: string | null;
  };
  services: BmsService[];
  packages: BmsPackage[];
  website_media?: {
    work?: BmsWebsiteMedia[];
    gallery?: BmsWebsiteMedia[];
    before_after?: BmsWebsiteMedia[];
    studio?: BmsWebsiteMedia[];
  };
  inactive_package_names?: string[];
};

const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Links each local photographic MenuBook spread to its matching BeautyOS service(s). */
const LOCAL_SERVICE_KEYWORDS: Record<string, string[]> = {
  makeup: ['makeup', 'bridal makeup', 'evening glam', 'soft natural'],
  braids: ['braid', 'cornrow', 'twist', 'knotless'],
  color: ['color', 'colour', 'ombre', 'ombr', 'highlight', 'streak'],
  'sew-in': ['sew in', 'sewin', 'weave'],
  nails: ['nail set', 'acrylic', 'gel', 'nails'],
  haircut: ['haircut', 'cut', 'pixie', 'bob'],
  treatment: ['treatment', 'steam'],
  'mani-pedi': ['manicure', 'pedicure', 'mani', 'pedi'],
  eyebrows: ['eyebrow', 'brow', 'threading'],
};

const CURRENCY_SYMBOLS: Record<string, string> = {
  ETB: 'Br ',
  USD: '$',
  NGN: '₦',
  GBP: '£',
  EUR: '€',
  KES: 'KSh ',
};

export function formatBmsPrice(amount: number, currency = 'ETB'): string {
  const symbol = CURRENCY_SYMBOLS[currency] ?? `${currency} `;
  return `${symbol}${Number(amount || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
}

export function getBmsConfig() {
  const apiUrl = process.env.BEAUTYOS_API_URL?.replace(/\/+$/, '');
  const slug = process.env.BEAUTYOS_TENANT_SLUG?.trim().toLowerCase() || 'uandimakeup';
  return { apiUrl, slug };
}

/** Fetches the live catalog & website content from BeautyOS DRF once per request. */
export const getBmsCatalog = cache(async (): Promise<BmsCatalog | null> => {
  const { apiUrl, slug } = getBmsConfig();
  if (!apiUrl) return null;
  try {
    const res = await fetch(`${apiUrl}/public/${slug}/catalog/`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(3_500),
    });
    if (!res.ok) return null;
    return (await res.json()) as BmsCatalog;
  } catch {
    return null;
  }
});

export function matchServicesForLocal(localId: string, bmsServices: BmsService[]): BmsService[] {
  const keys = LOCAL_SERVICE_KEYWORDS[localId] ?? [localId];
  return bmsServices.filter((svc) => {
    const n = normalize(svc.name);
    return keys.some((k) => n.includes(k));
  });
}

export function getExtraBmsServices(localIds: string[], bmsServices: BmsService[]): BmsService[] {
  return bmsServices.filter((svc) => {
    const n = normalize(svc.name);
    return !localIds.some((id) => (LOCAL_SERVICE_KEYWORDS[id] ?? [id]).some((k) => n.includes(k)));
  });
}

export function matchPackageByName(localTitle: string, bmsPackages: BmsPackage[]): BmsPackage | undefined {
  const target = normalize(localTitle);
  return bmsPackages.find((p) => {
    const n = normalize(p.name);
    return n === target || n.includes(target) || target.includes(n);
  });
}
