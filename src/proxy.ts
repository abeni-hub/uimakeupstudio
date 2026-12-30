import { NextResponse, type NextRequest } from 'next/server';
import { LOCALE_COOKIE, defaultLocale, isLocale } from '@/i18n';

/** Sends "/" to the visitor's last chosen language, then their browser's, then English. */
export function proxy(request: NextRequest) {
  const saved = request.cookies.get(LOCALE_COOKIE)?.value ?? '';
  const browser = (request.headers.get('accept-language') ?? '').slice(0, 2).toLowerCase();
  const locale = [saved, browser].find(isLocale) ?? defaultLocale;

  const url = request.nextUrl.clone();
  url.pathname = `/${locale}`;
  return NextResponse.redirect(url);
}

export const config = { matcher: '/' };
