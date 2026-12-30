'use client';

import { Moon, Sun } from 'lucide-react';

/** The active theme lives on <html data-theme>, set before paint by the script in the root layout. */
export function ThemeToggle({ label }: { label: string }) {
  const toggle = () => {
    const root = document.documentElement;
    const next = root.dataset.theme === 'light' ? 'dark' : 'light';
    root.dataset.theme = next;
    try {
      localStorage.setItem('ui-theme', next);
    } catch {
      // Storage can be blocked; the theme still applies to this visit.
    }
  };

  return (
    <button type="button" onClick={toggle} aria-label={label} className="cursor-pointer p-2">
      <Sun size={18} className="hidden dark:block" />
      <Moon size={18} className="dark:hidden" />
    </button>
  );
}
