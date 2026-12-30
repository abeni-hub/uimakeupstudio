import { ArrowUpRight } from 'lucide-react';
import { ScrollWords } from '@/components/ScrollWords';
import { business } from '@/constants/business';
import type { Language } from '@/constants/services';
import { translations } from '@/constants/translations';
import { ClipStage } from './ClipStage';
import { getClips } from './getClips';

const tiktokHandle = new URL(business.tiktok).pathname.slice(1);

/** The studio's own videos. Hidden on the live site until there is at least one real clip. */
export function RealWork({ lang }: { lang: Language }) {
  const clips = getClips(lang);
  if (clips.length === 0) return null;
  const t = translations[lang].work;

  return (
    <section id="work" className="work" aria-labelledby="work-title">
      <div className="work-head">
        <h2 id="work-title" className="font-display"><ScrollWords text={t.title} /></h2>
        <div>
          <p className="max-w-sm leading-relaxed text-[#d9cbb8] lg:text-lg">{t.copy}</p>
          <a href={business.tiktok} target="_blank" rel="noreferrer" className="hero-link mt-4 inline-flex flex-wrap items-center gap-x-1.5 py-1 text-[0.94rem] lg:text-base">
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
