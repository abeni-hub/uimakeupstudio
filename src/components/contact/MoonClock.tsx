'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import { studioTime } from '@/components/booking/when';
import { hours } from '@/constants/business';
import type { Language } from '@/constants/services';
import type { Translations } from '@/constants/translations';

const R = 84;
const TURN = 2 * Math.PI * R;

/** The studio's opening hours as a lit ring, with the time in Addis Ababa now. In Amharic it keeps the Ethiopian clock. */
export function MoonClock({ lang, t }: { lang: Language; t: Translations['contact'] }) {
  /** Read after the page has loaded, never while rendering, so the page itself stays static. */
  const [now, setNow] = useState<ReturnType<typeof studioTime> | null>(null);
  const [started, setStarted] = useState(0); // where the second hand was when it began to turn by itself
  useEffect(() => {
    const tick = () => setNow(studioTime());
    const first = requestAnimationFrame(() => {
      setStarted(studioTime().second);
      tick();
    });
    const timer = setInterval(tick, 5000);
    return () => {
      cancelAnimationFrame(first);
      clearInterval(timer);
    };
  }, []);

  const shift = lang === 'am' ? 6 : 0;
  const start = (((hours.open + shift) % 12) / 12) * 360;
  const span = (hours.close - hours.open) / 12;
  const open = now && now.hour >= hours.open && now.hour < hours.close;
  const hand = (turn: number) => ({ '--turn': `${now ? turn * 360 : 0}deg` }) as CSSProperties;

  return (
    <div className="moon" data-open={now ? Boolean(open) : undefined}>
      <svg viewBox="0 0 200 200" fill="none" aria-hidden>
        <circle className="moon-face" cx="100" cy="100" r="76" />
        <circle className="moon-ring" cx="100" cy="100" r={R} />
        <circle className="moon-halo" cx="100" cy="100" r={R} strokeDasharray={`${TURN * span} ${TURN}`} transform={`rotate(${start - 90} 100 100)`} />
        <circle className="moon-lit" cx="100" cy="100" r={R} strokeDasharray={`${TURN * span} ${TURN}`} transform={`rotate(${start - 90} 100 100)`} />
        {Array.from({ length: 12 }, (_, i) => (
          <path key={i} className="moon-tick" d={i % 3 ? 'M100 30v4' : 'M100 29v8'} transform={`rotate(${i * 30} 100 100)`} />
        ))}
        {[12, 3, 6, 9].map((n, i) => <text key={n} x={[100, 153, 100, 47][i]} y={[55, 106, 157, 106][i]}>{n}</text>)}
        <g className="moon-hands" data-set={now !== null}>
          <path className="moon-hour" d="M100 108V62" style={hand(now ? ((now.hour + shift) % 12) / 12 + now.minute / 720 : 0)} />
          <path className="moon-minute" d="M100 110V42" style={hand(now ? now.minute / 60 + now.second / 3600 : 0)} />
          {now && <path className="moon-second" d="M100 114V36" style={{ animationDelay: `-${started}s` }} />}
          <circle cx="100" cy="100" r="3.5" />
        </g>
      </svg>
      <p className="moon-now" role="status">{now ? (open ? t.open : t.closed) : ''}</p>
      <p className="moon-hours">{t.hoursLine}</p>
    </div>
  );
}
