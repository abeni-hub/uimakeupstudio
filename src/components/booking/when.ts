import { hours } from '@/constants/business';
import type { Language } from '@/constants/services';

/** Days travel as YYYY-MM-DD and times as a whole hour, both in the studio's own time (UTC+3, no summer time). */
const OFFSET_MS = 3 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export function studioNow() {
  const now = new Date(Date.now() + OFFSET_MS);
  return { day: now.toISOString().slice(0, 10), hour: now.getUTCHours() };
}

export function studioTime() {
  const now = new Date(Date.now() + OFFSET_MS);
  return { hour: now.getUTCHours(), minute: now.getUTCMinutes(), second: now.getUTCSeconds() };
}

export function addDays(day: string, count: number) {
  return new Date(Date.parse(`${day}T00:00Z`) + count * DAY_MS).toISOString().slice(0, 10);
}

export function openHours() {
  return Array.from({ length: hours.lastStart - hours.open + 1 }, (_, i) => hours.open + i);
}

/** Amharic readers get the Ethiopian calendar. */
export function formatDay(day: string, lang: Language, options: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' }) {
  const locale = lang === 'am' ? 'am-ET-u-ca-ethiopic-nu-latn' : 'en-GB-u-ca-gregory';
  const text = new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(new Date(`${day}T12:00Z`));
  return lang === 'am' ? text.replace(',', '፣') : text;
}

/** Amharic readers get the Ethiopian clock, which starts its count at sunrise: 9 AM is 3 o'clock. */
export function formatHour(hour: number, lang: Language) {
  if (lang === 'am') {
    const part = hour < 12 ? 'ከጠዋቱ' : hour < 18 ? 'ከቀኑ' : 'ከምሽቱ';
    return `${part} ${(hour + 6) % 12 || 12}:00`;
  }
  return `${hour % 12 || 12}:00 ${hour < 12 ? 'AM' : 'PM'}`;
}
