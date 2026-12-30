import { BookLink } from '@/components/booking/BookLink';
import type { Language } from '@/constants/services';
import { translations } from '@/constants/translations';
import { Doorway } from './Doorway';
import { getServices } from './getServices';
import { MenuBook } from './MenuBook';

/** Through the name, into the salon, up to the menu. */
export function Salon({ lang }: { lang: Language }) {
  const { doorway, services: t, common } = translations[lang];
  const all = getServices(lang);
  const pages = all.filter((service) => service.slides.length > 0);
  const rest = all.filter((service) => service.slides.length === 0);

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
      </section>
    </>
  );
}
