'use client';

import Image from 'next/image';
import { Logo } from '@/components/Logo';
import { ArrowRight, Check, Phone, Send } from 'lucide-react';
import { useEffect, useRef, useState, useTransition, type CSSProperties, type FormEvent, type MouseEvent } from 'react';
import type { Business } from '@/constants/business';
import type { Language } from '@/constants/services';
import type { Translations } from '@/constants/translations';
import { sendBooking } from './actions';
import { BOOK_EVENT } from './BookLink';
import { isPhone, isValid, MAX_DAYS_AHEAD, toMessage } from './request';
import { addDays, formatDay, formatHour, openHours, studioNow } from './when';

type Field = 'service' | 'day' | 'hour' | 'name' | 'phone';
type Choice = Extract<Field, 'service' | 'day' | 'hour'>;
const FIELDS: Field[] = ['service', 'day', 'hour', 'name', 'phone'];
const DAYS_SHOWN = 14;
/** The lit edge of the alcove, from the foot of its left side round to the right. */
const ARCH = 'M6 420V150a144 144 0 0 1 288 0V420';

export function BookingDesk({ lang, t, services, telegram, phone: studioPhone, direct }: {
  lang: Language;
  t: Translations['book'];
  /** `phrase` is how the title reads inside the sentence. */
  services: { title: string; photo?: string; phrase: string }[];
  telegram: string;
  phone: Business['phones'][number];
  direct: boolean;
}) {
  const root = useRef<HTMLDivElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const tray = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  const [open, setOpen] = useState<Choice | null>('service');
  /** Read when a list opens, never while rendering, so the page itself stays static. */
  const [now, setNow] = useState<ReturnType<typeof studioNow> | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [day, setDay] = useState('');
  const [hour, setHour] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [problem, setProblem] = useState('');
  const [sent, setSent] = useState<'studio' | 'telegram' | null>(null);
  const [bookingRef, setBookingRef] = useState<string | null>(null);
  /** The bot could not deliver, so the visitor's own Telegram takes over. */
  const [failed, setFailed] = useState(false);
  const [sending, startSending] = useTransition();

  const filled: Record<Field, boolean> = {
    service: chosen.length > 0,
    day: day !== '',
    hour: hour !== null,
    name: name.trim() !== '',
    phone: isPhone(phone),
  };
  const lit = FIELDS.filter((field) => filled[field]).length / FIELDS.length;
  const request = { services: chosen, day, hour: hour ?? -1, name, phone };
  const list = new Intl.ListFormat(lang === 'am' ? 'am' : 'en-GB', { type: 'conjunction' });
  const inSentence = list.format(chosen.map((title) => services.find((service) => service.title === title)?.phrase ?? title.toLocaleLowerCase(lang)));
  const comma = lang === 'am' ? '፣ ' : ', ';
  const stop = lang === 'am' ? '።' : '.';
  const photo = services.find((service) => service.title === chosen.at(-1))?.photo ?? '/videos/salon/salon-3.webp';

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && setSeen(true), { rootMargin: '-20% 0px' });
    if (root.current) observer.observe(root.current);
    const receive = (event: Event) => {
      const { detail } = event as CustomEvent<string[]>;
      setSent(null);
      setProblem('');
      setChosen((current) => [...new Set([...current, ...detail])]);
      setNow(studioNow());
      setOpen('day');
    };
    window.addEventListener(BOOK_EVENT, receive);
    return () => {
      observer.disconnect();
      window.removeEventListener(BOOK_EVENT, receive);
    };
  }, []);

  function show(field: Field | null) {
    setProblem('');
    if (field === 'name' || field === 'phone') {
      setOpen(null);
      form.current?.querySelector<HTMLInputElement>(`[name=${field}]`)?.focus();
      return;
    }
    setNow(studioNow());
    setOpen(field);
    // On a phone the choices can open below the screen.
    if (innerWidth < 1024) requestAnimationFrame(() => tray.current?.scrollIntoView({ block: 'nearest' }));
  }

  function type(set: (value: string) => void, value: string) {
    setProblem('');
    set(value);
  }

  /** On to the first unanswered part after this one. */
  function next(after: Field, alsoMissing: Field[] = []) {
    show(FIELDS.slice(FIELDS.indexOf(after) + 1).find((field) => !filled[field] || alsoMissing.includes(field)) ?? null);
  }

  function pickDay(value: string) {
    setDay(value);
    const current = studioNow();
    const passed = value === current.day && hour !== null && hour <= current.hour;
    if (passed) setHour(null);
    next('day', passed ? ['hour'] : []);
  }

  /** Returns false, and points at what is missing, until the sentence is complete. */
  function ready() {
    const missing = FIELDS.find((field) => !filled[field]);
    if (missing) {
      show(missing);
      setProblem(missing === 'phone' && phone.trim() ? t.badPhone : t.missing[missing]);
      return false;
    }
    if (!isValid(request)) {
      setHour(null);
      show('hour');
      setProblem(t.missing.hour);
      return false;
    }
    setProblem('');
    setOpen(null);
    return true;
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!direct || failed || sending || !ready()) return;
    const trap = String(new FormData(event.currentTarget).get('website') ?? '');
    startSending(async () => {
      const result = await sendBooking(request, trap).catch(() => ({ ok: false as const }));
      if (result.ok) {
        setBookingRef('appointmentNumber' in result ? result.appointmentNumber ?? null : null);
        setSent('studio');
        return;
      }
      setFailed(true);
      setProblem(t.failed);
    });
  }

  function viaTelegram(event: MouseEvent) {
    if (ready()) setSent('telegram');
    else event.preventDefault();
  }

  function restart() {
    setSent(null);
    setBookingRef(null);
    setChosen([]);
    setDay('');
    setHour(null);
    show('service');
  }

  const telegramUrl = `${telegram}?text=${encodeURIComponent(filled.day && filled.hour ? toMessage(request) : '')}`;

  const blank = (field: Choice, value: string) => (
    <button type="button" className="blank" data-filled={filled[field]} data-open={open === field} aria-expanded={open === field} aria-controls="book-tray" onClick={() => show(field)}>
      {value || t.blanks[field]}
    </button>
  );
  const parts: Record<Field, React.ReactNode> = {
    service: blank('service', inSentence),
    day: blank('day', day && formatDay(day, lang)),
    hour: blank('hour', hour === null ? '' : formatHour(hour, lang)),
    name: (
      <span className="blank" data-filled={filled.name} data-text={name || t.blanks.name}>
        <input name="name" size={1} value={name} onChange={(e) => type(setName, e.target.value)} onFocus={() => setOpen(null)} placeholder={t.blanks.name} aria-label={t.blanks.name} autoComplete="name" maxLength={60} enterKeyHint="next" />
      </span>
    ),
    phone: (
      <span className="blank" data-filled={filled.phone} data-text={phone || t.blanks.phone}>
        <input name="phone" type="tel" size={1} value={phone} onChange={(e) => type(setPhone, e.target.value)} onFocus={() => setOpen(null)} placeholder={t.blanks.phone} aria-label={t.blanks.phone} autoComplete="tel" maxLength={24} enterKeyHint="send" />
      </span>
    ),
  };

  return (
    <div ref={root} className="desk" data-seen={seen} style={{ '--lit': sent ? 1 : lit } as CSSProperties}>
      <div className="alcove" aria-hidden>
        <div className="alcove-spill" />
        <div className="alcove-photo">
          <Image key={photo} src={photo} alt="" fill sizes="(min-width: 1024px) 34vw, 70vw" className="object-cover" />
        </div>
        <svg viewBox="0 0 300 420" fill="none">
          <path className="led-off" d={ARCH} />
          <path className="led-halo" d={ARCH} pathLength={1} />
          <path className="led" d={ARCH} pathLength={1} />
        </svg>
      </div>

      <form ref={form} className="desk-form" onSubmit={submit} noValidate>
        <Logo className="mb-5 h-16 w-auto" />
        <h2 id="book-title">{t.title}</h2>

        {sent === 'studio' ? (
          <div className="desk-done" role="status">
            <p className="sentence font-display">{t.thanks} {name.trim()}{stop}</p>
            <p>{[list.format(chosen), formatDay(day, lang), hour !== null && formatHour(hour, lang)].filter(Boolean).join(comma)}{stop} {t.confirm} {phone.trim()}{stop}</p>
            {bookingRef && <p className="mt-2 text-sm font-semibold text-[#f0c88e]">{lang === 'am' ? `የቀጠሮ ቁጥር፦ ${bookingRef}` : `Booking reference: ${bookingRef}`}</p>}
            <button type="button" className="desk-again" onClick={restart}>{t.again}</button>
          </div>
        ) : (
          <>
            <p className="sentence font-display">
              {t.sentence.map((part, i) => (
                <span key={i} className="sentence-part" style={{ '--i': i } as CSSProperties}>
                  {i > 0 && !/^[.፣]/.test(part) && ' '}
                  {part in parts ? parts[part as Field] : part}
                </span>
              ))}
            </p>

            <div ref={tray} id="book-tray" className="tray">
              {open === 'service' && (
                <div key="service" className="tray-in">
                  <ul className="tray-services">
                    {[...services, ...chosen.filter((title) => !services.some((s) => s.title === title)).map((title) => ({ title, photo: undefined }))].map((service) => (
                      <li key={service.title}>
                        <button
                          type="button"
                          className="pick"
                          aria-pressed={chosen.includes(service.title)}
                          onClick={() => {
                            setProblem('');
                            setChosen(chosen.includes(service.title) ? chosen.filter((title) => title !== service.title) : [...chosen, service.title]);
                          }}
                        >
                          <span className="pick-photo">
                            {service.photo && <Image src={service.photo} alt="" fill sizes="48px" className="object-cover" />}
                            <Check size={20} aria-hidden />
                          </span>
                          {service.title}
                        </button>
                      </li>
                    ))}
                    {filled.service && (
                      <li>
                        <button type="button" className="tray-next" onClick={() => next('service')}>
                          {t.next}
                          <ArrowRight size={18} aria-hidden />
                        </button>
                      </li>
                    )}
                  </ul>
                </div>
              )}

              {open === 'day' && now && (
                <ul key="day" className="tray-in tray-days">
                  {Array.from({ length: DAYS_SHOWN }, (_, i) => addDays(now.day, i))
                    .filter((value) => value !== now.day || openHours().some((h) => h > now.hour))
                    .map((value) => (
                      <li key={value}>
                        <button type="button" className="date" aria-pressed={value === day} aria-label={formatDay(value, lang)} onClick={() => pickDay(value)}>
                          <span>{value === now.day ? t.today : formatDay(value, lang, { weekday: 'short' })}</span>
                          <b className="font-display">{formatDay(value, lang, { day: 'numeric' })}</b>
                          <span>{formatDay(value, lang, { month: 'short' })}</span>
                        </button>
                      </li>
                    ))}
                  <li>
                    <label className="date date-later">
                      {t.later}
                      <input
                        type="date"
                        min={now.day}
                        max={addDays(now.day, MAX_DAYS_AHEAD)}
                        onChange={(e) => e.target.validity.valid && e.target.value && pickDay(e.target.value)}
                      />
                    </label>
                  </li>
                </ul>
              )}

              {open === 'hour' && now && (
                <ul key="hour" className="tray-in tray-hours">
                  {openHours().map((h) => (
                    <li key={h}>
                      <button
                        type="button"
                        className="hour"
                        aria-pressed={h === hour}
                        disabled={day === now.day && h <= now.hour}
                        onClick={() => {
                          setHour(h);
                          next('hour');
                        }}
                      >
                        {formatHour(h, lang)}
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {open === null && <p key={sent ?? 'note'} className="tray-in tray-note" role="status">{sent === 'telegram' ? t.pressSend : t.note}</p>}
            </div>

            <label className="trap" aria-hidden>
              Website
              <input name="website" tabIndex={-1} autoComplete="off" />
            </label>

            <p className="desk-problem" role="alert">{problem}</p>
            <div className="desk-send">
              {direct && !failed ? (
                <button type="submit" className="hero-cta" disabled={sending}>
                  {sending ? t.sending : t.send}
                  <Send size={18} aria-hidden />
                </button>
              ) : (
                <a href={telegramUrl} target="_blank" rel="noreferrer" className="hero-cta" onClick={viaTelegram}>
                  {t.sendTelegram}
                  <Send size={18} aria-hidden />
                </a>
              )}
              <a href={`tel:${studioPhone.international}`} className="desk-call">
                <Phone size={18} aria-hidden />
                {t.call} {studioPhone.display}
              </a>
            </div>
          </>
        )}
      </form>
    </div>
  );
}
