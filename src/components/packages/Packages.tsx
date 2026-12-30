import { business } from '@/constants/business';
import { packages } from '@/constants/packages';
import type { Language } from '@/constants/services';
import { translations } from '@/constants/translations';
import { Pack } from './Pack';
import { Veil } from './Veil';

/** The bride is unveiled first; the other two follow in the same room, each in its own light. */
export function Packages({ lang }: { lang: Language }) {
  const { packages: t, common } = translations[lang];
  const [bridal, ...others] = packages.map(({ id, title, description, bestFor, items, photos }) => ({
    id, photos, title: title[lang], description: description[lang], bestFor: bestFor[lang], items: items[lang],
  }));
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
        <Pack pack={bridal} side="right" {...shared} />
      </Veil>
      {others.map((pack, i) => (
        <Pack key={pack.id} pack={pack} side={i % 2 ? 'right' : 'left'} {...shared} />
      ))}
    </section>
  );
}
