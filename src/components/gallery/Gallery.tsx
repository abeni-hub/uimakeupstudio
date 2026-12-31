import { getPhotos } from '@/components/salon/getServices';
import type { Language } from '@/constants/services';
import { translations } from '@/constants/translations';
import { getBmsCatalog } from '@/lib/bms';
import { GalleryRoom, type Photo } from './GalleryRoom';

/** The studio's photos on the inside of a slowly turning ring, synced live with BeautyOS Website Media. */
export async function Gallery({ lang, live = true }: { lang: Language; live?: boolean }) {
  const { gallery: base, common, work } = translations[lang];
  const catalog = live ? await getBmsCatalog() : null;
  const salon = catalog?.salon;
  const remotePhotos = catalog?.website_media?.gallery ?? [];

  const t = {
    ...base,
    title: (lang === 'am' ? salon?.gallery_title_am : salon?.gallery_title) || base.title,
    copy: (lang === 'am' ? salon?.gallery_copy_am : salon?.gallery_copy) || base.copy,
  };

  let photos: Photo[] = [];
  let filters: { id: string; title: string; count: number }[] = [];

  if (remotePhotos.length > 0) {
    const groups = new Map<string, { id: string; title: string; count: number }>();
    photos = remotePhotos
      .filter((item) => Boolean(item.media_url))
      .map((item) => {
        const cat = (item.category || 'studio').toLowerCase();
        const catLabel =
          (lang === 'am' ? item.category_label_am : item.category_label) ||
          item.category_label ||
          item.service_name ||
          cat;
        const cur = groups.get(cat);
        if (cur) cur.count += 1;
        else groups.set(cat, { id: cat, title: catLabel, count: 1 });
        return {
          src: item.media_url,
          service: cat,
          title: item.service_name || catLabel,
          alt: (lang === 'am' ? item.title_am : item.title) || item.title || catLabel,
        };
      });
    filters = [...groups.values()];
  } else {
    const services = getPhotos(lang);
    const most = Math.max(0, ...services.map((service) => service.photos.length));
    photos = Array.from({ length: most }, (_, i) =>
      services.flatMap(({ id, title, photos: own }): Photo[] => (own[i] ? [{ src: own[i], service: id, title, alt: lang === 'en' ? describe(own[i]) : title }] : [])),
    ).flat();
    filters = services.map(({ id, title, photos: own }) => ({ id, title, count: own.length }));
  }

  if (!photos.length) return null;

  return (
    <section id="gallery" className="gallery" aria-labelledby="gallery-title">
      <div className="gallery-head">
        <h2 id="gallery-title" className="font-display">{t.title}</h2>
        <p>{t.copy}</p>
      </div>
      <GalleryRoom
        photos={photos}
        filters={filters}
        t={{ ...t, close: common.close, previous: common.previous, next: common.next, book: work.book }}
      />
    </section>
  );
}

/** The photo files are named after what they show. */
const describe = (src: string) => decodeURIComponent(src.split('/').pop() ?? '').replace(/\.\w+$/, '').replace(/\s*\([^)]*\)/g, '');
