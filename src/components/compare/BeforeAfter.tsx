import { services, type Language } from '@/constants/services';
import { translations } from '@/constants/translations';
import { getBmsCatalog } from '@/lib/bms';
import { comparisons } from './comparisons';
import { Compare } from './Compare';

const pairCoords = (raw: unknown, fallback: [number, number]): [number, number] =>
  Array.isArray(raw) && raw.length === 2 && typeof raw[0] === 'number' && typeof raw[1] === 'number'
    ? [raw[0], raw[1]]
    : fallback;

export async function BeforeAfter({ lang, live = true }: { lang: Language; live?: boolean }) {
  const catalog = live ? await getBmsCatalog() : null;
  const remotePairs = catalog?.website_media?.before_after ?? [];

  const looks =
    remotePairs.length > 0
      ? remotePairs
          .filter((item) => item.media_url && item.secondary_url)
          .map((item) => {
            const meta = item.meta ?? {};
            const eyeLine = typeof meta.eyeLine === 'number' ? meta.eyeLine : 0.45;
            const beforeZoom = typeof meta.before_zoom === 'number' ? meta.before_zoom : 1.05;
            const afterZoom = typeof meta.after_zoom === 'number' ? meta.after_zoom : 1.05;
            const svcList = item.service_name
              ? item.service_name.split(',').map((s) => s.trim()).filter(Boolean)
              : [];
            return {
              id: item.id,
              label: (lang === 'am' ? item.title_am : item.title) || item.title,
              services: svcList.length > 0 ? svcList : [(lang === 'am' ? item.title_am : item.title) || item.title],
              eyeLine,
              before: { image: item.media_url, eyes: pairCoords(meta.before_eyes, [0.5, 0.45]), zoom: beforeZoom },
              after: { image: item.secondary_url!, eyes: pairCoords(meta.after_eyes, [0.5, 0.45]), zoom: afterZoom },
            };
          })
      : comparisons.map(({ label, services: ids, ...look }) => ({
          ...look,
          label: label[lang],
          services: services.filter(({ id }) => ids.includes(id)).map(({ title }) => title[lang]),
        }));

  if (looks.length === 0) return null;
  return <Compare looks={looks} t={translations[lang].compare} book={translations[lang].work.book} />;
}
