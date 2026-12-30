'use client';

import type { Language } from '@/constants/services';
import { LOCALE_COOKIE } from '@/i18n';

/** A full page load on purpose: <html> differs per language, and this lets the theme script run again. */
export function LanguageSwitch({ current }: { current: Language }) {
  const next: Language = current === 'en' ? 'am' : 'en';

  return (
    <a
      href={`/${next}`}
      hrefLang={next}
      lang={next}
      className="hero-link p-2 text-[0.95rem]"
      onClick={() => {
        document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
      }}
    >
      {next === 'am' ? 'አማርኛ' : 'English'}
    </a>
  );
}
