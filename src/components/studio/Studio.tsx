import type { Language } from '@/constants/services';
import { translations } from '@/constants/translations';
import { getBmsCatalog } from '@/lib/bms';
import { Lamps } from './Lamps';

/** The salon with its lights off, until its own pendant lamps come on over the people at work. */
export async function Studio({ lang, live = true }: { lang: Language; live?: boolean }) {
  const base = translations[lang].about;
  const catalog = live ? await getBmsCatalog() : null;
  const salon = catalog?.salon;
  const remoteStations = catalog?.website_media?.studio ?? [];

  const t = {
    ...base,
    title: (lang === 'am' ? salon?.studio_title_am : salon?.studio_title) || base.title,
    copy: (lang === 'am' ? salon?.studio_copy_am : salon?.studio_copy) || base.copy,
  };

  const stations =
    remoteStations.length > 0
      ? remoteStations.map((item) => {
          const id = item.category || 'room';
          return {
            id,
            title: (lang === 'am' ? item.title_am : item.title) || item.title,
            text: (lang === 'am' ? item.subtitle_am : item.subtitle) || item.subtitle || '',
            videoSrc: item.media_url || undefined,
            mobileVideoSrc: item.secondary_url || undefined,
            posterSrc: item.poster_url || undefined,
          };
        })
      : (['hair', 'nails', 'color', 'room'] as const).map((id) => ({
          id,
          title: base.stations[id][0],
          text: base.stations[id][1],
        }));

  return (
    <section id="about" className="studio" aria-labelledby="studio-title">
      <div className="studio-head">
        <h2 id="studio-title" className="font-display">{t.title}</h2>
        <p>{t.copy}</p>
      </div>
      <Lamps stations={stations} />
    </section>
  );
}
