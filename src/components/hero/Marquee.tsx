'use client';

import Image from 'next/image';
import { motion, useTransform } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { useLeaving } from './HeroScroll';
import { columns, type Item } from './media';

type NetConnection = { saveData?: boolean; effectiveType?: string };

/** Three slow columns of the studio's own clips and photos, the middle one moving the other way. */
export function Marquee() {
  const root = useRef<HTMLDivElement>(null);
  const leaving = useLeaving();
  // Defer background video playback until after first paint so the page opens instantaneously.
  const [allowVideo, setAllowVideo] = useState(false);

  // Scrolling away: the wall stays behind and leans back, while its columns slide apart.
  const y = useTransform(leaving, [0, 1], ['0vh', '34vh']);
  const rotateX = useTransform(leaving, [0, 1], [0, 24]);
  const scale = useTransform(leaving, [0, 1], [1, 1.12]);
  const up = useTransform(leaving, [0, 1], ['0 0vh', '0 -30vh']);
  const down = useTransform(leaving, [0, 1], ['0 0vh', '0 22vh']);

  useEffect(() => {
    const conn = (navigator as Navigator & { connection?: NetConnection }).connection;
    const slowNet = conn?.effectiveType === 'slow-2g' || conn?.effectiveType === '2g';
    if (conn?.saveData || slowNet || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let timer: ReturnType<typeof setTimeout> | undefined;
    let idleId: number | undefined;
    const enable = () => setAllowVideo(true);
    const schedule = () => {
      if ('requestIdleCallback' in window) {
        idleId = window.requestIdleCallback(enable, { timeout: 1500 });
      } else {
        timer = setTimeout(enable, 400);
      }
    };
    if (document.readyState === 'complete') schedule();
    else window.addEventListener('load', schedule, { once: true });

    return () => {
      window.removeEventListener('load', schedule);
      if (timer) clearTimeout(timer);
      if (idleId !== undefined && 'cancelIdleCallback' in window) window.cancelIdleCallback(idleId);
    };
  }, []);

  useEffect(() => {
    if (!allowVideo || !root.current) return;
    const videos = Array.from(root.current.querySelectorAll('video'));
    const visible = new Set<HTMLVideoElement>();
    // Only the clips that can be seen while the tab is active are playing.
    const observer = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        const video = target as HTMLVideoElement;
        if (isIntersecting) {
          visible.add(video);
          if (!document.hidden) void video.play().catch(() => undefined);
        } else {
          visible.delete(video);
          video.pause();
        }
      }
    });
    const onVisibility = () => {
      for (const video of visible) {
        if (document.hidden) video.pause();
        else void video.play().catch(() => undefined);
      }
    };
    videos.forEach((video) => observer.observe(video));
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [allowVideo]);

  return (
    <motion.div ref={root} className="marquee" style={{ y, rotateX, scale, transformPerspective: 1100 }}>
      {columns.map((items, column) => (
        <motion.div key={column} className="marquee-column" style={{ translate: column === 1 ? down : up }}>
          {/* Shown twice, so the second set takes over exactly where the first one began. */}
          {[0, 1].map((copy) => (
            items.map((item, i) => (
              <Card key={`${copy}-${i}`} item={item} first={copy === 0} allowVideo={allowVideo} />
            ))
          ))}
        </motion.div>
      ))}
    </motion.div>
  );
}

function Card({ item, first, allowVideo }: { item: Item; first: boolean; allowVideo: boolean }) {
  return (
    <div className="marquee-card">
      {typeof item === 'string' ? (
        allowVideo ? (
          <video poster={`/videos/hero/${item}.webp`} muted loop playsInline preload="metadata">
            <source src={`/videos/hero/${item}-small.mp4`} type="video/mp4" media="(max-width: 899px)" />
            <source src={`/videos/hero/${item}.mp4`} type="video/mp4" />
          </video>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`/videos/hero/${item}.webp`}
            alt=""
            loading={first ? 'eager' : 'lazy'}
            decoding="async"
            className="h-full w-full object-cover"
          />
        )
      ) : (
        <Image src={item} alt="" placeholder="blur" quality={85} loading={first ? 'eager' : 'lazy'} sizes="(min-width: 1024px) 17vw, 33vw" />
      )}
    </div>
  );
}
