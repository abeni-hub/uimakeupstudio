import { business } from '@/constants/business';
import { packages } from '@/constants/packages';
import type { Language } from '@/constants/services';
import { translations } from '@/constants/translations';
import { formatBmsPrice, getBmsCatalog, matchPackageByName } from '@/lib/bms';
import { Pack, type PackText } from './Pack';
import { Veil } from './Veil';

/** Full CMS-synced packages: preserves curated local styling/photos while letting Admin edit every word, item, photo, order, and price. */
export async function Packages({ lang }: { lang: Language }) {
  const { packages: t, common } = translations[lang];
  const catalog = await getBmsCatalog();
  const currency = catalog?.salon.currency ?? 'ETB';
  const bmsPackages = catalog?.packages ?? [];
  const hiddenNames = new Set((catalog?.inactive_package_names ?? []).map((n) => n.toLowerCase()));

  const matchedIds = new Set<string>();
  const combined: (PackText & { order: number })[] = [];

  for (let idx = 0; idx < packages.length; idx++) {
    const pkg = packages[idx];
    const enLower = pkg.title.en.toLowerCase();
    const isHidden = [...hiddenNames].some((name) => name === enLower || name.includes(enLower) || enLower.includes(name));
    if (isHidden) continue;

    const live = matchPackageByName(pkg.title.en, bmsPackages);
    if (live) matchedIds.add(live.id);

    const liveItems = lang === 'am' ? live?.items_am : live?.items;
    const livePhotos = live?.photo_urls && live.photo_urls.length > 0 ? live.photo_urls : pkg.photos;

    combined.push({
      id: pkg.id,
      order: live?.sort_order ?? idx + 1,
      photos: livePhotos,
      title: (lang === 'am' ? live?.name_am : live?.name) || live?.name || pkg.title[lang],
      description: (lang === 'am' ? live?.description_am : live?.description) || live?.description || pkg.description[lang],
      bestFor: (lang === 'am' ? live?.best_for_am : live?.best_for) || live?.best_for || pkg.bestFor[lang],
      items: liveItems && liveItems.length > 0 ? liveItems : (live?.items && live.items.length > 0 ? live.items : pkg.items[lang]),
      priceLabel: live && live.price > 0 ? formatBmsPrice(live.price, currency) : undefined,
    });
  }

  for (const live of bmsPackages) {
    if (matchedIds.has(live.id)) continue;
    const liveItems = lang === 'am' ? live.items_am : live.items;
    const fallbackItems =
      lang === 'am'
        ? [`${live.sessions_total} ጊዜ አገልግሎት`, `ለ${live.validity_days} ቀናት ያገለግላል`]
        : [`${live.sessions_total} included session${live.sessions_total > 1 ? 's' : ''}`, `Valid for ${live.validity_days} days`];
    combined.push({
      id: live.id,
      order: live.sort_order ?? 99,
      photos: live.photo_urls && live.photo_urls.length > 0 ? live.photo_urls : ['/videos/salon/salon-3.webp'],
      title: (lang === 'am' ? live.name_am : live.name) || live.name,
      description: (lang === 'am' ? live.description_am : live.description) || live.description || '',
      bestFor:
        (lang === 'am' ? live.best_for_am : live.best_for) ||
        live.best_for ||
        (lang === 'am' ? `${live.sessions_total} ጊዜ · ለ${live.validity_days} ቀናት` : `${live.sessions_total} session${live.sessions_total > 1 ? 's' : ''} · valid ${live.validity_days} days`),
      items: liveItems && liveItems.length > 0 ? liveItems : (live.items && live.items.length > 0 ? live.items : fallbackItems),
      priceLabel: live.price > 0 ? formatBmsPrice(live.price, currency) : undefined,
    });
  }

  if (combined.length === 0) return null;
  combined.sort((a, b) => a.order - b.order);

  const [first, ...others] = combined;
  const shared = { book: common.bookPackage, quote: common.quote, phone: business.phones[0].international };

  return (
    <section id="packages" className="packages" aria-labelledby="packages-title">
      <Veil
        heading={
          <>
            <h2 id="packages-title" className="packages-title font-display">{t.title}</h2>
            <p>{t.copy}</p>
          </>
        }
      >
        <Pack pack={first} side="right" {...shared} />
      </Veil>
      {others.map((pack, i) => (
        <Pack key={pack.id} pack={pack} side={i % 2 ? 'right' : 'left'} {...shared} />
      ))}
    </section>
  );
}
