'use client';

import { motion, useScroll, useTransform } from 'motion/react';
import { useEffect, useRef } from 'react';
import type { Translations } from '@/constants/translations';
import { letters } from './letters';

/** A dark wall with the letters cut out of it. A plain shape, so the browser can enlarge it without redrawing. */
function Wall({ className, viewBox, at }: { className: string; viewBox: string; at: [x: number, y: number][] }) {
  return (
    <svg className={className} viewBox={viewBox} preserveAspectRatio="xMidYMid meet">
      <mask id={className} maskUnits="userSpaceOnUse" x="-9000" y="-9000" width="22000" height="22000">
        <path fill="#fff" d="M-9000-9000h22000v22000h-22000z" />
        {[letters.u, letters.and, letters.i].map((d, i) => <path key={i} d={d} transform={`translate(${at[i]})`} />)}
      </mask>
      <path fill="#070402" mask={`url(#${className})`} d="M-9000-9000h22000v22000h-22000z" />
    </svg>
  );
}

/** The studio's name as three windows onto the salon. Scrolling carries the visitor through them. */
export function Doorway({ t }: { t: Translations['doorway'] }) {
  const root = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: root, offset: ['start start', 'end end'] });
  const scale = useTransform(scrollYProgress, [0, 0.55], [1, 7], { ease: (p) => p * p * p });
  const wall = useTransform(scrollYProgress, [0.36, 0.55], [1, 0]);
  const hint = useTransform(scrollYProgress, [0.04, 0.2], [1, 0]);
  const words = useTransform(scrollYProgress, [0.52, 0.7], [0, 1]);
  const rise = useTransform(scrollYProgress, [0.52, 0.7], [48, 0]);

  useEffect(() => {
    const section = root.current;
    if (!section || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const observer = new IntersectionObserver(([entry]) => {
      section.querySelectorAll('video').forEach((video) => {
        // Phones show only the middle window; the hidden ones are never downloaded.
        if (entry.isIntersecting && video.offsetParent) void video.play().catch(() => undefined);
        else video.pause();
      });
    }, { rootMargin: '10% 0px' });
    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  return (
    <section ref={root} className="door" aria-labelledby="door-title">
      <div className="door-view">
        <div className="door-film" aria-hidden>
          {[1, 2, 3].map((n) => (
            <video key={n} src={`/videos/salon/salon-${n}.mp4`} poster={`/videos/salon/salon-${n}.webp`} muted loop playsInline preload="none" />
          ))}
        </div>
        <motion.div className="door-wall" style={{ scale, opacity: wall }} aria-hidden>
          <Wall className="wall-wide" viewBox="-200 -1650 3697 2400" at={[[0, 0], [1414, 0], [3004, 0]]} />
          <Wall className="wall-tall" viewBox="-1050 -1650 2100 5700" at={[[-592, 0], [-941, 1620], [-120, 3254]]} />
        </motion.div>
        <motion.p className="door-hint" style={{ opacity: hint }}>{t.name}</motion.p>
        <motion.div className="door-shade" style={{ opacity: words }} aria-hidden />
        <motion.div className="door-words" style={{ opacity: words, y: rise }}>
          <h2 id="door-title" className="font-display">{t.title}</h2>
          <p>{t.copy}</p>
        </motion.div>
      </div>
    </section>
  );
}
