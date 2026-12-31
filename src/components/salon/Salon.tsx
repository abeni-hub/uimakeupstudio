import { BookLink } from '@/components/booking/BookLink';
import type { Language } from '@/constants/services';
import { translations } from '@/constants/translations';
import { formatBmsPrice, getBmsCatalog, getExtraBmsServices, matchServicesForLocal } from '@/lib/bms';
import { Doorway } from './Doorway';
import { getServices } from './getServices';
import { MenuBook } from './MenuBook';

/** Through the name, into the salon, up to the menu (enriched live from BeautyOS). */
export async function Salon({ lang }: { lang: Language }) {
  const { doorway, services: t, common } = translations[lang];
  const catalog = await getBmsCatalog();
  const currency = catalog?.salon.currency ?? 'ETB';
  const bmsServices = catalog?.services ?? [];

  const all = getServices(lang).map((service) => {
    const matches = matchServicesForLocal(service.id, bmsServices);
    if (matches.length === 0) return service;
    const minPrice = Math.min(...matches.map((m) => m.price));
    const priceNote =
      matches.length > 1
        ? (lang === 'am' ? `ከ ${formatBmsPrice(minPrice, currency)}` : `From ${formatBmsPrice(minPrice, currency)}`)
        : formatBmsPrice(minPrice, currency);
    return { ...service, detail: `${service.detail} · ${priceNote}` };
  });

  const pages = all.filter((service) => service.slides.length > 0);
  const rest = all.filter((service) => service.slides.length === 0);
  const extraServices = getExtraBmsServices(all.map((s) => s.id), bmsServices);

  return (
    <>
      <Doorway t={doorway} />
      <section id="services" className="menu" aria-labelledby="menu-title">
        <div className="menu-head">
          <h2 id="menu-title" className="font-display">{t.title}</h2>
          <p>{t.copy}</p>
        </div>
        {pages.length > 0 && (
          <MenuBook services={pages} t={t} book={common.bookThis} />
        )}
        {rest.length > 0 && (
          <p className="menu-also">
            {t.also}{' '}
            {rest.map((service) => (
              <BookLink key={service.id} service={service.title}>
                {service.title}
              </BookLink>
            ))}
          </p>
        )}
        {extraServices.length > 0 && (
          <div className="mx-auto mt-10 max-w-5xl px-[3vw]">
            <h3 className="font-display text-2xl text-[#120a03]">
              {lang === 'am' ? 'ተጨማሪ አገልግሎቶች' : 'More services available'}
            </h3>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {extraServices.map((svc) => {
                const svcName = (lang === 'am' ? svc.name_am : svc.name) || svc.name;
                const svcDesc = (lang === 'am' ? svc.description_am : svc.description) || svc.description;
                return (
                  <li key={svc.id} className="flex flex-col gap-1.5 rounded-2xl border border-[#120a03]/20 bg-[#fbf1de]/60 p-4 text-[#1c0e05]">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-semibold">{svcName}</span>
                      <span className="shrink-0 text-sm font-semibold text-[#6b4620]">{formatBmsPrice(svc.price, currency)}</span>
                    </div>
                    {svcDesc && <p className="text-sm text-[#5a3b1e]">{svcDesc}</p>}
                    <div className="mt-auto flex items-center justify-between pt-2 text-xs text-[#5a3b1e]">
                      <span>{svc.duration_minutes} min</span>
                      <BookLink service={svcName} className="font-semibold underline underline-offset-4">
                        {common.bookThis}
                      </BookLink>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>
    </>
  );
}
