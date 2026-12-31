import { ArrowUpRight, Navigation } from 'lucide-react';
import { business } from '@/constants/business';
import type { Language } from '@/constants/services';
import { translations } from '@/constants/translations';
import { getBmsCatalog } from '@/lib/bms';
import { CityNight } from './CityNight';
import { MoonClock } from './MoonClock';

/** Kolfe at night: the studio's light among its real streets, and its opening hours for a moon. */
export async function Contact({ lang, live = true }: { lang: Language; live?: boolean }) {
  const t = translations[lang].contact;
  const catalog = live ? await getBmsCatalog() : null;
  const salon = catalog?.salon;

  const phone1 = salon?.phone || business.phones[0].display;
  const phone2 = salon?.secondary_phone || business.phones[1].display;
  const telHref = (raw: string) => `tel:${raw.replace(/[^\d+]/g, '')}`;
  const telegram = salon?.telegram_url || business.telegram;
  const instagram = salon?.instagram_url || business.instagram;
  const tiktok = salon?.tiktok_url || business.tiktok;
  const addressLines = salon?.address ? salon.address.split(',').map((s) => s.trim()).filter(Boolean) : [...t.address];

  const reach = [
    { label: t.call, links: [{ name: phone1, href: telHref(phone1) }, ...(phone2 ? [{ name: phone2, href: telHref(phone2) }] : [])] },
    { label: t.write, links: [{ name: 'Telegram', href: telegram }] },
    { label: t.follow, links: [{ name: 'Instagram', href: instagram }, { name: 'TikTok', href: tiktok }] },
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
          <address>{addressLines.map((line) => <span key={line}>{line}</span>)}</address>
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
