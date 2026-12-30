'use client';

import { Menu, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Logo } from '@/components/Logo';
import { LanguageSwitch } from '@/components/LanguageSwitch';
import { ThemeToggle } from '@/components/ThemeToggle';
import { business } from '@/constants/business';
import type { Language } from '@/constants/services';
import type { Translations } from '@/constants/translations';

export function HeroNav({ lang, nav }: { lang: Language; nav: Translations['nav'] }) {
  const [open, setOpen] = useState(false);
  const links = [
    ['#services', nav.services],
    ['#packages', nav.packages],
    ['#gallery', nav.gallery],
    ['#about', nav.about],
    ['#contact', nav.contact],
  ];

  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false);
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', close);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', close);
    };
  }, [open]);

  return (
    <header className="hero-fade relative z-20 flex items-center justify-between py-5 lg:py-6" style={{ '--i': 0 } as React.CSSProperties}>
      <a href={`/${lang}`} aria-label={business.name} className="hero-logo relative z-10">
        <Logo preload className="h-12 w-auto lg:h-[4.5rem]" />
      </a>

      <nav className="hidden gap-9 text-[0.95rem] lg:flex">
        {links.map(([href, label]) => (
          <a key={href} href={href} className="hero-link">{label}</a>
        ))}
      </nav>

      <div className="relative z-10 flex items-center gap-1">
        <LanguageSwitch current={lang} />
        <ThemeToggle label={lang === 'en' ? 'Toggle theme' : 'ገጽታ ይቀይሩ'} />
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label={lang === 'en' ? 'Menu' : 'ምናሌ'}
          className="cursor-pointer p-2 lg:hidden"
        >
          {open ? <X size={24} /> : <Menu size={24} />}
        </button>
      </div>

      {open && (
        <nav id="mobile-menu" className="menu-panel fixed inset-0 flex flex-col justify-center gap-5 bg-[#070402] px-12 lg:hidden">
          {links.map(([href, label], index) => (
            <a
              key={href}
              href={href}
              onClick={() => setOpen(false)}
              className="menu-item font-display text-5xl"
              style={{ '--i': index } as React.CSSProperties}
            >
              {label}
            </a>
          ))}
        </nav>
      )}
    </header>
  );
}
