'use client';

import Image from 'next/image';
import { CalendarDays } from 'lucide-react';
import { animate, motion, useMotionTemplate, useMotionValue, useTransform } from 'motion/react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { BookLink } from '@/components/booking/BookLink';
import type { Translations } from '@/constants/translations';
import type { Comparison } from './comparisons';
import { Dust } from './Dust';

type Look = Omit<Comparison, 'label' | 'services'> & { label: string; services: string[] };
type Side = 'before' | 'after';
const MIDDLE = 50;

/**
 * One dark room seen twice, unlit and lit, and a beam that travels between the two on its own.
 * Going left it reveals the result. Coming back it uncovers the next person, whose photo was
 * changed while that side was hidden, so the loop never cuts.
 */
export function Compare({ looks, t, book }: { looks: Look[]; t: Translations['compare']; book: string }) {
  const root = useRef<HTMLElement>(null);
  const [shown, setShown] = useState<Record<Side, number>>({ before: 0, after: 0 });
  /** Where the loop is, so it carries on from there after leaving the screen. */
  const loop = useRef({ index: 0, returning: false });
  /** True once the section is near. Hidden photos never load lazily, so they are then asked for directly. */
  const [near, setNear] = useState(false);
  /** How many pairs are on the page. Each next pair is added once the current one has loaded. */
  const [pairs, setPairs] = useState(1);
  const [running, setRunning] = useState(false);

  /** The beam's distance from the left, in percent of the section. */
  const x = useMotionValue(100);
  const clip = useMotionTemplate`inset(0 0 0 ${x}%)`;
  const beam = useMotionTemplate`${x}%`;
  // It is only there while it travels, so at rest nothing marks the edge of the section.
  const glow = useTransform(x, [0, 6, 94, 100], [0, 1, 1, 0]);
  // The words drift and the face comes closer as the light arrives.
  const lean = useTransform(x, [0, 100], [-14, 14]);
  const closer = useTransform(x, [0, 100], [1.06, 1]);

  useEffect(() => {
    const section = root.current;
    if (!section) return;
    const observer = new IntersectionObserver(([entry]) => {
      setRunning(entry.isIntersecting);
    }, { threshold: 0.4 });
    // The photos are fetched a screen early, so they are sharp when the beam gets to them.
    const early = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setNear(true);
    }, { rootMargin: '100% 0px' });
    observer.observe(section);
    early.observe(section);
    return () => {
      observer.disconnect();
      early.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!running) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      x.set(MIDDLE);
      return;
    }
    let alive = true;
    let stop = () => {};
    const hold = (ms: number) => new Promise<void>((done) => {
      const timer = setTimeout(done, ms);
      stop = () => clearTimeout(timer);
    });
    /** Waits until the photos in both mirrors have loaded (or failed), so the beam never uncovers a blur. */
    const ready = async () => {
      while (alive) {
        const photos = root.current?.querySelectorAll<HTMLImageElement>('.mirror-shot[data-on="true"] img');
        if (photos && [...photos].every((photo) => photo.complete)) return;
        await hold(100);
      }
    };
    const sweep = async (to: number, duration: number, ease: [number, number, number, number]) => {
      const run = animate(x, to, { duration, ease });
      stop = () => run.stop();
      await run;
    };

    async function play() {
      const state = loop.current;
      while (alive) {
        if (!state.returning) {
          if (x.get() > MIDDLE) {
            await hold(900);
            await ready();
            if (!alive) return;
            setPairs((now) => Math.max(now, Math.min(state.index + 2, looks.length)));
            await sweep(MIDDLE, 1.5, [0.6, 0, 0.1, 1]);
            if (!alive) return;
            await hold(1000);
            if (!alive) return;
          }
          await sweep(0, 1.3, [0.6, 0, 0.1, 1]);
          if (!alive) return;
          await hold(1900);
          if (!alive) return;
          state.index = (state.index + 1) % looks.length;
          state.returning = true;
          setShown((now) => ({ ...now, before: state.index }));
          await hold(100);
          await ready();
          if (!alive) return;
        }
        await sweep(100, 1.2, [0.7, 0, 0.2, 1]);
        if (!alive) return;
        state.returning = false;
        setShown((now) => ({ ...now, after: state.index }));
      }
    }
    void play();
    return () => {
      alive = false;
      stop();
    };
  }, [running, looks.length, x]);

  const result = looks[shown.after];

  const world = (side: Side) => (
    <>
      {side === 'after' && <div className="halo"><i /><i /><i /></div>}
      <motion.p className="world-words font-display" style={{ x: lean }}>
        <span className="world-walk">{t.walk}</span>
        <span className="world-way">{t[side]}</span>
      </motion.p>
      {side === 'after' && <p className="world-label">{result.label}</p>}
      <div className="mirror">
        <motion.div className="mirror-view" style={{ scale: closer }}>
        {looks.map((look, i) => i < pairs && (
          <div key={look.id} className="mirror-shot" data-on={i === shown[side]} style={frame(look[side], look.eyeLine)}>
            <Image
              src={look[side].image}
              alt=""
              loading={near ? 'eager' : 'lazy'}
              placeholder={typeof look[side].image === 'string' ? undefined : 'blur'}
              unoptimized={typeof look[side].image === 'string' && /^https?:\/\//.test(look[side].image)}
              fill
              sizes="(min-width: 900px) 48vw, 125vw"
              className="object-cover"
            />
          </div>
        ))}
        </motion.div>
      </div>
    </>
  );

  return (
    <section ref={root} id="before-after" className="compare" aria-labelledby="compare-title">
      <h2 id="compare-title" className="sr-only">{t.title}</h2>
      <div className="world world-before" aria-hidden>{world('before')}</div>
      <motion.div className="world world-after" style={{ clipPath: clip }} aria-hidden>{world('after')}</motion.div>
      <motion.div className="beam" style={{ left: beam, opacity: glow }} aria-hidden />
      <Dust x={x} running={running} />

      <BookLink service={result.services} className="hero-cta compare-cta">
        {book}
        <CalendarDays size={18} aria-hidden />
      </BookLink>
    </section>
  );
}

/** Places a photo so its eyes land in the middle of the frame, on the shared eye line. */
function frame({ eyes: [ex, ey], zoom }: Comparison['before'], eyeLine: number): CSSProperties {
  const percent = (n: number) => `${(n * 100).toFixed(2)}%`;
  return { width: percent(zoom), height: percent(zoom), left: percent(0.5 - ex * zoom), top: percent(eyeLine - ey * zoom) };
}
