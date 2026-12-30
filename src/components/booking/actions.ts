'use server';

import { isValid, toMessage, type BookingRequest } from './request';

/** Delivers the request to the studio's Telegram through its bot. Needs TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID. */
export async function sendBooking(request: BookingRequest, trap: string): Promise<{ ok: boolean }> {
  if (trap) return { ok: true }; // Only bots fill the hidden field.
  if (!isValid(request)) return { ok: false };

  const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_CHAT_ID: chat, TELEGRAM_API = 'https://api.telegram.org' } = process.env;
  if (!token || !chat) return { ok: false };
  try {
    const response = await fetch(`${TELEGRAM_API}/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, text: toMessage(request) }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) console.error('Telegram refused a booking:', response.status);
    return { ok: response.ok };
  } catch (error) {
    console.error('Telegram could not be reached:', error instanceof Error ? error.name : 'unknown error');
    return { ok: false };
  }
}
