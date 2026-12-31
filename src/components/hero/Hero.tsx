import { ArrowDown, CalendarDays, MapPin } from 'lucide-react';
import type { CSSProperties } from 'react';
import { business } from '@/constants/business';
import type { Language } from '@/constants/services';
import { translations } from '@/constants/translations';
import { getBmsCatalog } from '@/lib/bms';
import { HeroNav } from './HeroNav';
import { HeroScroll, Leave } from './HeroScroll';
import { HeroStage } from './HeroStage';

const order = (i: number) => ({ '--i': i }) as CSSProperties;

export async function Hero({ lang, live = true }: { lang: Language; live?: boolean }) {
  const t = translations[lang];
  const catalog = live ? await getBmsCatalog() : null;
  const salon = catalog?.salon;

  const title = (lang === 'am' ? salon?.hero_title_am : salon?.hero_title) || t.hero.title;
  const copy = (lang === 'am' ? salon?.hero_copy_am : salon?.hero_copy) || t.hero.copy;
  const hoursValue = (lang === 'am' ? salon?.hours_text_am : salon?.hours_text) || t.contact.hoursValue;

  const words = title.split(' ');
  const line = (i: number) => (i < 2 ? 0 : lang === 'am' ? 1 : i - 1);

  return (
    <HeroScroll className="hero relative isolate flex min-h-svh flex-col overflow-hidden">
      <HeroStage />
      <div aria-hidden className="tibeb"><div /></div>

      <HeroNav lang={lang} nav={t.nav} />

      <div className="mt-auto pt-[34svh] lg:pt-6">
        <h1 className="hero-title font-display">
          {words.map((word, i) => (
            <span key={`${word}-${i}`}>
              <Leave inline lag={8 + line(i) * 6} className="hero-word"><span style={order(i)}>{word}</span></Leave>{' '}
            </span>
          ))}
        </h1>

        <Leave lag={24}>
          <div className="hero-fade mt-7 max-w-[27rem] lg:mt-10" style={order(5)}>
            {lang === 'en' && <p lang="am" className="font-display text-xl text-primary lg:text-2xl">{t.hero.amharic}</p>}
            <p className="hero-copy mt-3 text-pretty leading-relaxed text-[#d9cbb8] lg:text-lg">{copy}</p>
          </div>

          <div className="hero-fade mt-6 flex flex-wrap items-center gap-x-8 gap-y-5 lg:mt-8" style={order(6)}>
            <a href="#book" className="hero-cta">
              {t.hero.cta}
              <CalendarDays size={18} aria-hidden />
            </a>
            <a href="#services" className="hero-link hidden items-center gap-2 py-2 sm:inline-flex">
              {t.hero.explore}
              <ArrowDown size={18} aria-hidden />
            </a>
          </div>
        </Leave>
      </div>

      <Leave lag={24}>
        <div className="hero-fade mt-7 flex items-center justify-between gap-8 pb-6 text-sm text-[#c9b9a3] lg:mt-10" style={order(7)}>
          <a href={business.mapsUrl} target="_blank" rel="noreferrer" className="hero-link inline-flex items-center gap-2">
            <MapPin size={16} className="text-primary" aria-hidden />
            {lang === 'en' ? 'Kolfe, Addis Ababa' : 'ኮልፌ፣ አዲስ አበባ'}
          </a>
          <span className="hidden sm:block">{hoursValue}</span>
        </div>
      </Leave>
    </HeroScroll>
  );
}
