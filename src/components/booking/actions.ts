'use server';

import { getBmsConfig } from '@/lib/bms';
import { isValid, toMessage, type BookingRequest } from './request';

export type BookingResult = { ok: boolean; appointmentNumber?: string; source?: 'bms' | 'telegram' };

/** Delivers the booking to BeautyOS BMS (PostgreSQL) first, with optional Telegram bot alert. */
export async function sendBooking(request: BookingRequest, trap: string): Promise<BookingResult> {
  if (trap) return { ok: true }; // Only bots fill the hidden field.
  if (!isValid(request)) return { ok: false };

  const { apiUrl, slug } = getBmsConfig();
  let bmsOk = false;
  let appointmentNumber: string | undefined;

  if (apiUrl) {
    try {
      const response = await fetch(`${apiUrl}/public/${slug}/bookings/`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: request.name.trim(),
          phone: request.phone.trim(),
          service_names: request.services,
          date: request.day,
          time: `${String(request.hour).padStart(2, '0')}:00`,
        }),
        signal: AbortSignal.timeout(8_000),
      });
      if (response.ok) {
        const payload = (await response.json()) as { appointment_number?: string };
        bmsOk = true;
        appointmentNumber = payload.appointment_number;
      } else {
        console.error('BeautyOS refused a booking:', response.status);
      }
    } catch (error) {
      console.error('BeautyOS could not be reached:', error instanceof Error ? error.name : 'unknown error');
    }
  }

  // Optional Telegram notification copy (or fallback if BMS isn't configured)
  const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_CHAT_ID: chat, TELEGRAM_API = 'https://api.telegram.org' } = process.env;
  let telegramOk = false;
  if (token && chat) {
    try {
      const response = await fetch(`${TELEGRAM_API}/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          chat_id: chat,
          text: appointmentNumber ? `Ref: ${appointmentNumber}\n${toMessage(request)}` : toMessage(request),
        }),
        signal: AbortSignal.timeout(8_000),
      });
      telegramOk = response.ok;
    } catch (error) {
      console.error('Telegram could not be reached:', error instanceof Error ? error.name : 'unknown error');
    }
  }

  if (bmsOk) return { ok: true, appointmentNumber, source: 'bms' };
  if (telegramOk) return { ok: true, source: 'telegram' };
  return { ok: false };
}
