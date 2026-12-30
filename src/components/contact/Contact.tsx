import { ArrowUpRight, Navigation } from 'lucide-react';
import { business } from '@/constants/business';
import type { Language } from '@/constants/services';
import { translations } from '@/constants/translations';
import { CityNight } from './CityNight';
import { MoonClock } from './MoonClock';

/** Kolfe at night: the studio's light among its real streets, and its opening hours for a moon. */
export function Contact({ lang }: { lang: Language }) {
  const t = translations[lang].contact;
  const reach = [
    { label: t.call, links: business.phones.map(({ display, international }) => ({ name: display, href: `tel:${international}` })) },
    { label: t.write, links: [{ name: 'Telegram', href: business.telegram }] },
    { label: t.follow, links: [{ name: 'Instagram', href: business.instagram }, { name: 'TikTok', href: business.tiktok }] },
  ];
  return (
    <section id="contact" className="visit" aria-labelledby="visit-title">
      <div className="visit-scene">
        <CityNight
          place={t.place}
          signs={[{ name: t.signs.market, x: 105, y: -125 }, { name: t.signs.ring, x: -95, y: 330 }]}
        />
        <div className="visit-text">
          <h2 id="visit-title" className="font-display">{t.title}</h2>
          <address>{t.address.map((line) => <span key={line}>{line}</span>)}</address>
          <a href={business.mapsUrl} target="_blank" rel="noreferrer" className="hero-cta">
            {t.map}
            <Navigation size={18} aria-hidden />
          </a>
        </div>
        <MoonClock lang={lang} t={t} />
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="visit-credit">© {t.data}</a>
      </div>
      <dl className="reach">
        {reach.map(({ label, links }) => (
          <div key={label}>
            <dt>{label}</dt>
            {links.map(({ name, href }) => (
              <dd key={href}>
                <a href={href} className="font-display" {...(href.startsWith('http') && { target: '_blank', rel: 'noreferrer' })}>
                  {name}
                  <ArrowUpRight aria-hidden />
                </a>
              </dd>
            ))}
          </div>
        ))}
      </dl>
    </section>
  );
}
