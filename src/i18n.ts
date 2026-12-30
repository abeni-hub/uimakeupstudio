import type { Language } from '@/constants/services';

export const locales = ['en', 'am'] as const satisfies readonly Language[];
export const defaultLocale: Language = 'en';

export const isLocale = (value: string): value is Language =>
  (locales as readonly string[]).includes(value);

export const LOCALE_COOKIE = 'ui-language';
