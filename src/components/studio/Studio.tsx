import type { Language } from '@/constants/services';
import { translations } from '@/constants/translations';
import { Lamps } from './Lamps';

/** The salon with its lights off, until its own pendant lamps come on over the people at work. */
export function Studio({ lang }: { lang: Language }) {
  const t = translations[lang].about;
  return (
    <section id="about" className="studio" aria-labelledby="studio-title">
      <div className="studio-head">
        <h2 id="studio-title" className="font-display">{t.title}</h2>
        <p>{t.copy}</p>
      </div>
      <Lamps
        stations={(['hair', 'nails', 'color', 'room'] as const).map((id) => ({ id, title: t.stations[id][0], text: t.stations[id][1] }))}
      />
    </section>
  );
}
