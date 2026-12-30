'use client';

import Image from 'next/image';
import { motion, useTransform } from 'motion/react';
import { useEffect, useRef } from 'react';
import { useLeaving } from './HeroScroll';
import { columns, type Item } from './media';

/** Three slow columns of the studio's own clips and photos, the middle one moving the other way. */
export function Marquee() {
  const root = useRef<HTMLDivElement>(null);
  const leaving = useLeaving();
  // Scrolling away: the wall stays behind and leans back, while its columns slide apart.
  const y = useTransform(leaving, [0, 1], ['0vh', '34vh']);
  const rotateX = useTransform(leaving, [0, 1], [0, 24]);
  const scale = useTransform(leaving, [0, 1], [1, 1.12]);
  const up = useTransform(leaving, [0, 1], ['0 0vh', '0 -30vh']);
  const down = useTransform(leaving, [0, 1], ['0 0vh', '0 22vh']);

  useEffect(() => {
    if (!root.current || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // Only the clips that can be seen are playing.
    const observer = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        const video = target as HTMLVideoElement;
        if (isIntersecting) void video.play().catch(() => undefined);
        else video.pause();
      }
    });
    root.current.querySelectorAll('video').forEach((video) => observer.observe(video));
    return () => observer.disconnect();
  }, []);

  return (
    <motion.div ref={root} className="marquee" style={{ y, rotateX, scale, transformPerspective: 1100 }}>
      {columns.map((items, column) => (
        <motion.div key={column} className="marquee-column" style={{ translate: column === 1 ? down : up }}>
          {/* Shown twice, so the second set takes over exactly where the first one began. */}
          {[0, 1].map((copy) => items.map((item, i) => <Card key={`${copy}-${i}`} item={item} first={copy === 0} />))}
        </motion.div>
      ))}
    </motion.div>
  );
}

function Card({ item, first }: { item: Item; first: boolean }) {
  return (
    <div className="marquee-card">
      {typeof item === 'string' ? (
        <video poster={`/videos/hero/${item}.webp`} muted loop playsInline preload="none">
          <source src={`/videos/hero/${item}-small.mp4`} type="video/mp4" media="(max-width: 899px)" />
          <source src={`/videos/hero/${item}.mp4`} type="video/mp4" />
        </video>
      ) : (
        <Image src={item} alt="" placeholder="blur" quality={85} loading={first ? 'eager' : 'lazy'} sizes="(min-width: 1024px) 17vw, 33vw" />
      )}
    </div>
  );
}
