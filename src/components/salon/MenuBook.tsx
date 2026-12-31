'use client';

import { CalendarDays } from 'lucide-react';
import Image from 'next/image';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { BookLink } from '@/components/booking/BookLink';
import { Logo } from '@/components/Logo';
import type { Translations } from '@/constants/translations';
import type { ServicePage } from './getServices';
import { lay, STRIPS } from './turn';

type Turn = { from: number; to: number };
const SLIDE_MS = 3300;
const SLIDES_BEFORE_TURNING = 3;
const PRINTS = 4;
const SHUT = -1;

/** The studio's menu. It opens when it is reached and turns its own pages until somebody takes it. */
export function MenuBook({ services, t, book }: { services: ServicePage[]; t: Translations['services']; book: string }) {
  const root = useRef<HTMLDivElement>(null);
  const tabs = useRef<HTMLUListElement>(null);
  const [spread, setSpread] = useState(0); // open in the page itself, for readers without scripts
  const [turn, setTurn] = useState<Turn | null>(null);
  const [slide, setSlide] = useState(0);
  const [seen, setSeen] = useState(false);
  const [near, setNear] = useState(false);
  const [held, setHeld] = useState(false); // the mouse is over it
  const [taken, setTaken] = useState(false); // somebody chose a page
  const wanted = useRef<number | null>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const count = services.length;
  const waiting = turn?.from === SHUT && !seen;

  const go = (to: number) => {
    if (turn) {
      wanted.current = to;
      return;
    }
    if (to === spread) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setSpread(to);
      setSlide(0);
    } else setTurn({ from: spread, to });
  };
  const choose = (to: number) => {
    setTaken(true);
    go((to + count) % count);
  };

  // Shut before it is reached, unless it is already on the screen.
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    let first = true;
    const observer = new IntersectionObserver(([entry]) => {
      setNear(entry.isIntersecting);
      if (entry.isIntersecting) setSeen(true);
      else if (first && !matchMedia('(prefers-reduced-motion: reduce)').matches) setTurn({ from: SHUT, to: 0 });
      first = false;
    }, { rootMargin: '-38% 0px' });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    const element = root.current;
    if (!turn || !element) return;
    const forward = turn.to > turn.from;
    lay(element, 0, forward);
    if (waiting) return;
    const time = turn.from === SHUT ? 1900 : 1250 + (Math.abs(turn.to - turn.from) > 1 ? 250 : 0);
    let start = 0;
    let frame = requestAnimationFrame(function step(now) {
      start ||= now;
      const progress = Math.min(1, (now - start) / time);
      lay(element, progress, forward);
      if (progress < 1) {
        frame = requestAnimationFrame(step);
        return;
      }
      setSpread(turn.to);
      setSlide(0);
      const next = wanted.current;
      wanted.current = null;
      setTurn(next === null || next === turn.to ? null : { from: turn.to, to: next });
    });
    return () => cancelAnimationFrame(frame);
  }, [turn, waiting]);

  const slides = services[spread].slides;
  useEffect(() => {
    if (turn || !near || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setTimeout(() => {
      const enough = slide + 1 >= Math.min(slides.length, SLIDES_BEFORE_TURNING);
      if (enough && !taken && !held) setTurn({ from: spread, to: (spread + 1) % count });
      else setSlide((slide + 1) % slides.length);
    }, SLIDE_MS);
    return () => clearTimeout(timer);
  }, [turn, near, slide, slides, taken, held, spread, count]);

  // On a phone the bookmarks are a row that can be wider than the screen.
  const lit = turn ? turn.to : spread;
  useEffect(() => {
    const row = tabs.current;
    const tab = row?.children[lit] as HTMLElement | undefined;
    if (row && tab) row.scrollTo({ left: tab.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2, behavior: 'smooth' });
  }, [lit]);

  const low = turn ? Math.min(turn.from, turn.to) : spread;
  const high = turn ? Math.max(turn.from, turn.to) : spread;
  // The next pages wait underneath, so that their photos are there when they are needed.
  const ready = [...new Set([low, high, (high + 1) % count])].filter((i) => i >= 0);
  const far = turn !== null && turn.from !== SHUT && high - low > 1; // two sheets, with the pages between them

  const picture = (i: number, live = false) => <Picture service={services[i]} slide={i === spread && turn?.from !== SHUT ? slide : 0} live={live} />;
  const words = (i: number, live = false) => (
    <Words service={services[i]} page={i + 1} t={t} book={book} slide={i === spread ? slide : 0} onSlide={live ? (n) => { setTaken(true); setSlide(n); } : undefined} />
  );

  function release(event: PointerEvent) {
    const from = swipe.current;
    swipe.current = null;
    if (!from || event.pointerType === 'mouse') return;
    const x = event.clientX - from.x;
    if (Math.abs(x) > 45 && Math.abs(x) > Math.abs(event.clientY - from.y) * 1.4) choose(spread + (x < 0 ? 1 : -1));
  }

  return (
    <div className="tome-table">
      <div
        ref={root}
        className="tome"
        data-shut={turn?.from === SHUT}
        data-waiting={waiting}
        onPointerEnter={(event) => event.pointerType === 'mouse' && setHeld(true)}
        onPointerLeave={() => setHeld(false)}
        onPointerDown={(event) => { swipe.current = { x: event.clientX, y: event.clientY }; }}
        onPointerUp={release}
        onPointerCancel={() => { swipe.current = null; }}
        onFocus={() => setTaken(true)}
      >
        <div className="tome-lie">
          <div className="board board-left" aria-hidden />
          <div className="board board-right" aria-hidden />
          <div className="side side-left">
            {ready.map((i) => <div key={i} className="sheet" data-top={i === low} inert={i !== low || undefined}>{picture(i, i === low && !turn && near)}</div>)}
            {turn && <div className="shade" />}
          </div>
          <div className="side side-right">
            {ready.map((i) => <div key={i} className="sheet" data-top={i === high} inert={i !== high || turn !== null || undefined}>{words(i, true)}</div>)}
            {turn && <div className="shade" />}
          </div>
          {!turn && <button type="button" className="corner" aria-label={t.next} onClick={() => choose(spread + 1)} />}
          {turn && (
            <Leaf
              key={`${turn.from}-${turn.to}`}
              stiff={turn.from === SHUT}
              front={turn.from === SHUT ? <Cover label={t.menu} /> : words(low)}
              back={picture(far ? low + 1 : high)}
            />
          )}
          {turn && far && <Leaf key={`${turn.from}-${turn.to}-2`} front={words(high - 1)} back={picture(high)} />}
        </div>
      </div>
      <ul ref={tabs} className="ribbons">
        {services.map(({ id, title }, i) => (
          <li key={id}>
            <button type="button" className="ribbon" aria-current={lit === i ? 'page' : undefined} style={{ '--i': i } as CSSProperties} onClick={() => choose(i)}>{title}</button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A loose sheet: strips joined edge to edge, each turned a little further than the last, so that the paper bends. */
function Leaf({ front, back, stiff = false }: { front: ReactNode; back: ReactNode; stiff?: boolean }) {
  let strip: ReactNode = null;
  for (let i = stiff ? 0 : STRIPS - 1; i >= 0; i--) {
    strip = (
      <div className="strip" style={{ '--n': i } as CSSProperties}>
        <div className="face face-front"><div className="sheet">{front}</div><div className="shade" /></div>
        <div className="face face-back"><div className="sheet">{back}</div><div className="shade" /></div>
        {strip}
      </div>
    );
  }
  return <div className="leaf" data-stiff={stiff || undefined} aria-hidden inert>{strip}</div>;
}

function Cover({ label }: { label: string }) {
  return (
    <div className="cover">
      <Logo className="h-2/5 w-auto" />
      <span className="font-display">{label}</span>
    </div>
  );
}

function Picture({ service, slide, live }: { service: ServicePage; slide: number; live: boolean }) {
  return (
    <div className="picture">
      {service.slides.map(({ src, video }, i) => (
        <div key={src} className="picture-slide" data-on={i === slide}>
          <Image src={src} alt={i === 0 ? service.title : ''} fill sizes="(min-width: 900px) 42vw, 90vw" decoding="sync" />
          {video && live && i === slide && <video src={video} poster={src} autoPlay muted loop playsInline preload="auto" />}
        </div>
      ))}
    </div>
  );
}

function Words({ service, page, t, book, slide, onSlide }: { service: ServicePage; page: number; t: Translations['services']; book: string; slide: number; onSlide?: (i: number) => void }) {
  return (
    <div className="words">
      <h3 className="font-display">{service.title}</h3>
      <p>{service.detail}</p>
      <div className="prints">
        {service.slides.slice(0, PRINTS).map(({ src }, i) => (
          <button key={src} type="button" className="print" aria-label={`${t.photo} ${i + 1}`} aria-pressed={i === slide} onClick={() => onSlide?.(i)}>
            <Image src={src} alt="" fill sizes="120px" decoding="sync" />
          </button>
        ))}
      </div>
      <BookLink service={service.title} className="hero-cta">
        {book}
        <CalendarDays size={18} aria-hidden />
      </BookLink>
      <span className="folio font-display" aria-hidden>{page}</span>
    </div>
  );
}
