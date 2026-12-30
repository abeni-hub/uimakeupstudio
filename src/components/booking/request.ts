import { addDays, formatDay, formatHour, openHours, studioNow } from './when';

export type BookingRequest = { services: string[]; day: string; hour: number; name: string; phone: string };

export const MAX_DAYS_AHEAD = 365;

export const isPhone = (phone: string) => /^\+?[\d\s()-]+$/.test(phone) && /^\d{9,15}$/.test(phone.replace(/\D/g, ''));

/** Checked again on the server, because anyone can call it directly. */
export function isValid({ services, day, hour, name, phone }: BookingRequest) {
  const now = studioNow();
  return (
    Array.isArray(services) && services.length > 0 && services.length <= 12 &&
    services.every((service) => typeof service === 'string' && service.length > 0 && service.length <= 60) &&
    typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(Date.parse(day)) &&
    day >= now.day && day <= addDays(now.day, MAX_DAYS_AHEAD) &&
    openHours().includes(hour) && (day > now.day || hour > now.hour) &&
    typeof name === 'string' && name.trim().length > 0 && name.length <= 60 &&
    typeof phone === 'string' && phone.length <= 24 && isPhone(phone)
  );
}

/** Both calendars and both clocks, so nobody at the studio has to convert. */
export function toMessage({ services, day, hour, name, phone }: BookingRequest) {
  return [
    'New booking request / አዲስ የቀጠሮ ጥያቄ',
    '',
    `✨ ${services.join(', ')}`,
    `📅 ${formatDay(day, 'en')} (${formatDay(day, 'am')})`,
    `🕐 ${formatHour(hour, 'en')} (${formatHour(hour, 'am')})`,
    `👤 ${name.trim()}`,
    `📞 ${phone.trim()}`,
  ].join('\n');
}
