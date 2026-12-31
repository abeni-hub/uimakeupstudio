'use client';

import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';
import Image from 'next/image';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { BookLink } from '@/components/booking/BookLink';

const HOLD = 3200;

export type PackText = { id: string; title: string; description: string; bestFor: string; items: string[]; photos: string[]; priceLabel?: string };

export function Pack({ pack, side, book, quote, phone }: { pack: PackText; side: 'left' | 'right'; book: string; quote: string; phone: string }) {
  const root = useRef<HTMLElement>(null);
  const text = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const [sewn, setSewn] = useState(false);
  const [visible, setVisible] = useState(false);
  const [shown, setShown] = useState(0);
  const bridal = pack.id === 'bridal';
  const several = pack.photos.length > 1;

  // The bride's light is already on behind the silk; the others come up as they are reached.
  const { scrollYProgress } = useScroll({ target: root, offset: ['start 0.95', 'start 0.2'] });
  const still = bridal || reduced;
  const light = useTransform(scrollYProgress, (p) => (still ? 1 : p));
  const drift = useTransform(scrollYProgress, (p) => (still ? 0 : (1 - p) * 70));

  useEffect(() => {
    const sew = new IntersectionObserver(([entry]) => entry.isIntersecting && setSewn(true), { rootMargin: '0px 0px -25%' });
    const watch = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.2 });
    if (text.current) sew.observe(text.current);
    if (root.current) watch.observe(root.current);
    return () => {
      sew.disconnect();
      watch.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!several || !visible || reduced) return;
    const timer = setInterval(() => setShown((n) => (n + 1) % pack.photos.length), HOLD);
    return () => clearInterval(timer);
  }, [several, visible, reduced, pack.photos.length]);

  return (
    <article ref={root} className={`pack pack-${pack.id} ${bridal ? '' : 'pack-row'}`}>
      <motion.div className={`pack-photo pack-photo-${side}`} style={{ opacity: light, y: drift }}>
        <div className="pack-light" />
        <div className="pack-shots">
          {pack.photos.map((src, i) => (
            <div key={src} className="pack-shot" data-on={i === shown}>
              <Image src={src} alt="" fill quality={85} unoptimized={/^https?:\/\//.test(src)} sizes="(min-width: 900px) 56vw, 100vw" className="object-cover object-[50%_20%]" />
            </div>
          ))}
        </div>
      </motion.div>

      <div ref={text} className="pack-text" data-sewn={sewn}>
        <h3 className="font-display">{pack.title}</h3>
        <p className="pack-about">{pack.description}</p>
        <ul className="pack-items">
          {pack.items.map((item, i) => (
            <li key={item} className="pack-item" data-on={several && i === shown} style={{ '--i': i } as CSSProperties}>
              <svg viewBox="0 0 26 26" aria-hidden>
                <path pathLength={1} d="M13 1 25 13 13 25 1 13Z" />
                <path pathLength={1} d="M13 8 18 13 13 18 8 13Z" />
              </svg>
              {item}
            </li>
          ))}
        </ul>
        <p className="pack-best">{pack.bestFor}</p>
        <div className="pack-actions">
          <BookLink service={pack.title} className="hero-cta">{book}</BookLink>
          {pack.priceLabel ? (
            <span className="font-display text-2xl text-[#ffdc9a]">{pack.priceLabel}</span>
          ) : (
            <a href={`tel:${phone}`} className="pack-price">{quote}</a>
          )}
        </div>
      </div>
    </article>
  );
}
