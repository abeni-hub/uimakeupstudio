import { ArrowUpRight } from 'lucide-react';
import { business } from '@/constants/business';
import { reviews } from '@/constants/reviews';
import type { Language } from '@/constants/services';
import { translations } from '@/constants/translations';
import { GoldWords } from './GoldWords';

/** Real TikTok comments, written one by one in gold powder. */
export function Reviews({ lang }: { lang: Language }) {
  const t = translations[lang].reviews;
  return (
    <section id="reviews" className="loves" aria-labelledby="loves-title">
      <div className="loves-head">
        <h2 id="loves-title" className="font-display">{t.title}</h2>
        <p>{t.copy}</p>
        <a href={business.tiktok} target="_blank" rel="noreferrer" className="loves-link">
          {t.more}<ArrowUpRight size={18} aria-hidden />
        </a>
      </div>
      <GoldWords comments={reviews.map((review) => ({ name: review.name ?? t.viewer, text: review.text, lang: review.lang, meaning: review[lang] }))} />
    </section>
  );
}
