import { getServices } from '@/components/salon/getServices';
import { business } from '@/constants/business';
import { packages } from '@/constants/packages';
import type { Language } from '@/constants/services';
import { translations } from '@/constants/translations';
import { getBmsCatalog, getBmsConfig, getExtraBmsServices, matchPackageByName } from '@/lib/bms';
import { BookingDesk } from './BookingDesk';

export async function Booking({ lang }: { lang: Language }) {
  const catalog = await getBmsCatalog();
  const { apiUrl } = getBmsConfig();
  const localServices = getServices(lang);
  const bmsServices = catalog?.services ?? [];
  const bmsPackages = catalog?.packages ?? [];
  const inactiveNames = new Set((catalog?.inactive_package_names ?? []).map((n) => n.toLowerCase()));

  const extraServices = getExtraBmsServices(localServices.map((s) => s.id), bmsServices);
  const matchedPkgIds = new Set<string>();

  const packageEntries = packages
    .filter((pkg) => {
      const enLower = pkg.title.en.toLowerCase();
      return ![...inactiveNames].some((name) => name === enLower || name.includes(enLower) || enLower.includes(name));
    })
    .map((pkg) => {
      const live = matchPackageByName(pkg.title.en, bmsPackages);
      if (live) matchedPkgIds.add(live.id);
      const title = (lang === 'am' ? live?.name_am : live?.name) || live?.name || pkg.title[lang];
      const photo = live?.photo_urls?.[0] || pkg.photos[0];
      return { title, photo, phrase: lang === 'en' ? `the ${title}` : title };
    });

  const extraPackages = bmsPackages
    .filter((p) => !matchedPkgIds.has(p.id))
    .map((p) => {
      const title = (lang === 'am' ? p.name_am : p.name) || p.name;
      return {
        title,
        photo: p.photo_urls?.[0] || '/videos/salon/salon-3.webp',
        phrase: lang === 'en' ? `the ${title}` : title,
      };
    });

  const services = [
    ...localServices.map(({ title, slides }) => ({ title, photo: slides[0]?.src, phrase: title.toLocaleLowerCase(lang) })),
    ...extraServices.map((svc) => {
      const title = (lang === 'am' ? svc.name_am : svc.name) || svc.name;
      return { title, photo: svc.image_url || '/videos/salon/salon-3.webp', phrase: title.toLocaleLowerCase(lang) };
    }),
    ...packageEntries,
    ...extraPackages,
  ];

  const hasTelegram = Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID);

  return (
    <section id="book" className="book" aria-labelledby="book-title">
      <BookingDesk
        lang={lang}
        t={translations[lang].book}
        services={services}
        telegram={catalog?.salon.telegram_url || business.telegram}
        phone={business.phones[0]}
        direct={Boolean(apiUrl) || hasTelegram}
      />
    </section>
  );
}
