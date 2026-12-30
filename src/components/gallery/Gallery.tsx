import { getPhotos } from '@/components/salon/getServices';
import type { Language } from '@/constants/services';
import { translations } from '@/constants/translations';
import { GalleryRoom, type Photo } from './GalleryRoom';

/** The studio's photos on the inside of a slowly turning ring, with the visitor in the middle. */
export function Gallery({ lang }: { lang: Language }) {
  const { gallery: t, common, work } = translations[lang];
  const services = getPhotos(lang);
  const most = Math.max(0, ...services.map((service) => service.photos.length));
  // One from each service in turn, so neighbours on the ring are never the same kind of work.
  const photos = Array.from({ length: most }, (_, i) =>
    services.flatMap(({ id, title, photos: own }): Photo[] => (own[i] ? [{ src: own[i], service: id, title, alt: lang === 'en' ? describe(own[i]) : title }] : [])),
  ).flat();
  if (!photos.length) return null;

  return (
    <section id="gallery" className="gallery" aria-labelledby="gallery-title">
      <div className="gallery-head">
        <h2 id="gallery-title" className="font-display">{t.title}</h2>
        <p>{t.copy}</p>
      </div>
      <GalleryRoom
        photos={photos}
        filters={services.map(({ id, title, photos: own }) => ({ id, title, count: own.length }))}
        t={{ ...t, close: common.close, previous: common.previous, next: common.next, book: work.book }}
      />
    </section>
  );
}

/** The photo files are named after what they show. */
const describe = (src: string) => decodeURIComponent(src.split('/').pop() ?? '').replace(/\.\w+$/, '').replace(/\s*\([^)]*\)/g, '');
