import { Logo } from '@/components/Logo';
import { business } from '@/constants/business';
import type { Language } from '@/constants/services';
import { translations } from '@/constants/translations';

export function Footer({ lang }: { lang: Language }) {
  const { nav, footer } = translations[lang];
  const links = [['#services', nav.services], ['#packages', nav.packages], ['#gallery', nav.gallery], ['#about', nav.about], ['#book', nav.book]];
  return (
    <footer className="foot">
      <div className="foot-row">
        <a href="#top" aria-label={business.name}><Logo className="h-20 w-auto" /></a>
        <nav aria-label={business.name}>
          {links.map(([href, label]) => <a key={href} href={href} className="hero-link">{label}</a>)}
        </nav>
        <p>{footer.rights}</p>
      </div>
      <p className="foot-name font-display" aria-hidden>U and I</p>
    </footer>
  );
}
