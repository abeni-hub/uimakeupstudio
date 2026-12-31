import { ArrowUpRight } from 'lucide-react';
import { ScrollWords } from '@/components/ScrollWords';
import { business } from '@/constants/business';
import type { Clip } from '@/constants/clips';
import type { Language } from '@/constants/services';
import { translations } from '@/constants/translations';
import { getBmsCatalog } from '@/lib/bms';
import { ClipStage } from './ClipStage';
import { getClips } from './getClips';

/** The studio's own videos, synced live with BeautyOS Website Media (falls back to public/videos/work). */
export async function RealWork({ lang, live = true }: { lang: Language; live?: boolean }) {
  const catalog = live ? await getBmsCatalog() : null;
  const salon = catalog?.salon;
  const remoteClips = catalog?.website_media?.work ?? [];

  const clips: Clip[] =
    remoteClips.length > 0
      ? remoteClips.map((item) => ({
          id: item.id,
          label: (lang === 'am' ? item.title_am : item.title) || item.title,
          service: item.service_name || undefined,
          lead: Boolean(item.is_lead),
          tour: Boolean(item.is_tour),
          src: item.media_url || undefined,
          poster: item.poster_url || undefined,
        }))
      : getClips(lang);

  if (clips.length === 0) return null;
  const base = translations[lang].work;
  const t = {
    ...base,
    title: (lang === 'am' ? salon?.work_title_am : salon?.work_title) || base.title,
    copy: (lang === 'am' ? salon?.work_copy_am : salon?.work_copy) || base.copy,
  };
  const tiktokUrl = salon?.tiktok_url || business.tiktok;
  let tiktokHandle = '@uandimakeupandombra';
  try {
    tiktokHandle = new URL(tiktokUrl).pathname.slice(1) || tiktokHandle;
  } catch {
    // keep default handle
  }

  return (
    <section id="work" className="work" aria-labelledby="work-title">
      <div className="work-head">
        <h2 id="work-title" className="font-display"><ScrollWords text={t.title} /></h2>
        <div>
          <p className="max-w-sm leading-relaxed text-[#d9cbb8] lg:text-lg">{t.copy}</p>
          <a href={tiktokUrl} target="_blank" rel="noreferrer" className="hero-link mt-4 inline-flex flex-wrap items-center gap-x-1.5 py-1 text-[0.94rem] lg:text-base">
            <span>{t.more}</span>
            <span className="inline-flex items-center gap-1 text-primary">
              {tiktokHandle}
              <ArrowUpRight size={18} aria-hidden />
            </span>
          </a>
        </div>
      </div>
      <ClipStage clips={clips} lang={lang} t={t} bookVisit={translations[lang].nav.book} />
    </section>
  );
}
