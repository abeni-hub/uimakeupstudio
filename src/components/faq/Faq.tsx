import type { Language } from '@/constants/services';
import { translations } from '@/constants/translations';
import { Compact } from './Compact';

/** A makeup compact: every pan of powder is a question, and the mirror has the answer. */
export function Faq({ lang }: { lang: Language }) {
  const t = translations[lang].faq;
  return (
    <section id="faq" className="faq" aria-labelledby="faq-title">
      <div className="faq-head">
        <h2 id="faq-title" className="font-display">{t.title}</h2>
        <p>{t.copy}</p>
      </div>
      <Compact items={t.items} label={t.title} />
    </section>
  );
}
