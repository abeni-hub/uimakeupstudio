'use client';

import { CalendarDays, Menu, Phone, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Logo } from '@/components/Logo';
import { LanguageSwitch } from '@/components/LanguageSwitch';
import { business } from '@/constants/business';
import type { Language } from '@/constants/services';
import type { Translations } from '@/constants/translations';

export function HeroNav({ lang, nav }: { lang: Language; nav: Translations['nav'] }) {
  const [open, setOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const links = [
    ['#services', nav.services],
    ['#packages', nav.packages],
    ['#gallery', nav.gallery],
    ['#about', nav.about],
    ['#contact', nav.contact],
  ];

  useEffect(() => {
    if (!open) return;
    const header = headerRef.current;
    const button = menuButtonRef.current;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        return;
      }
      if (event.key !== 'Tab' || !header) return;
      const focusables = Array.from(header.querySelectorAll<HTMLElement>('a[href], button:not([disabled])')).filter(
        (el) => el.getClientRects().length > 0,
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKeyDown);
      button?.focus();
    };
  }, [open]);

  return (
    <header ref={headerRef} className="hero-fade relative z-20 flex items-center justify-between py-5 lg:py-6" style={{ '--i': 0 } as React.CSSProperties}>
      <a href={`/${lang}`} aria-label={business.name} className="hero-logo relative z-10">
        <Logo preload className="h-12 w-auto lg:h-[4.5rem]" />
      </a>

      <nav className="hidden gap-8 text-[0.95rem] lg:flex">
        {links.map(([href, label]) => (
          <a key={href} href={href} className="hero-link">{label}</a>
        ))}
      </nav>

      <div className="relative z-10 flex items-center gap-2">
        <LanguageSwitch current={lang} />
        <button
          ref={menuButtonRef}
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label={open ? (lang === 'en' ? 'Close menu' : 'ምናሌ ዝጋ') : (lang === 'en' ? 'Menu' : 'ምናሌ')}
          className="cursor-pointer p-2 lg:hidden"
        >
          {open ? <X size={24} /> : <Menu size={24} />}
        </button>
      </div>

      {open && (
        <div
          id="mobile-menu"
          role="dialog"
          aria-modal="true"
          aria-label={lang === 'en' ? 'Navigation menu' : 'የአሰሳ ምናሌ'}
          className="menu-panel fixed inset-0 flex flex-col justify-center gap-8 bg-[#070402] px-10 lg:hidden"
        >
          <nav className="flex flex-col gap-5">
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
          <div className="menu-item flex flex-col items-start gap-5 pt-2" style={{ '--i': links.length } as React.CSSProperties}>
            <a href="#book" onClick={() => setOpen(false)} className="hero-cta">
              {nav.book}
              <CalendarDays size={18} aria-hidden />
            </a>
            <a href={`tel:${business.phones[0].international}`} className="hero-link inline-flex items-center gap-2.5 text-lg text-[#e4d6c3]">
              <Phone size={18} className="text-primary" aria-hidden />
              {business.phones[0].display}
            </a>
          </div>
        </div>
      )}
    </header>
  );
}
