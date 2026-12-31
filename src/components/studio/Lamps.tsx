'use client';

import Image from 'next/image';
import { useEffect, useRef } from 'react';

type Station = {
  id: string;
  title: string;
  text: string;
  videoSrc?: string;
  mobileVideoSrc?: string;
  posterSrc?: string;
};
const GRAVITY = 2100; // pixels a second squared, so longer cords swing slower
const DEG = Math.PI / 180;

/** Each station is a clip from the salon, seen only where the lamp above it throws its light. */
export function Lamps({ stations }: { stations: Station[] }) {
  const root = useRef<HTMLUListElement>(null);

  useEffect(() => {
    // The list itself has no box on wide screens, where its stations sit in the section's own grid.
    const list = root.current?.parentElement;
    if (!list) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const lamps = [...list.querySelectorAll<HTMLElement>('.station')].map((station, i) => ({
      station,
      hang: station.querySelector<HTMLElement>('.lamp')!,
      shade: station.querySelector<HTMLElement>('.station-shade')!,
      film: station.querySelector('video')!,
      angle: 0, speed: 0, cord: 1, drop: 1, phase: i * 2.1, visible: false,
    }));

    const lit = new IntersectionObserver((entries) => {
      // Lamps that arrive together come on one after another, like someone going along the switches.
      entries.filter((entry) => entry.isIntersecting).forEach((entry, i) => {
        const lamp = lamps.find(({ station }) => station === entry.target);
        if (!lamp) return;
        lit.unobserve(entry.target);
        lamp.station.style.setProperty('--wait', `${still ? 0 : i * 0.45}s`);
        lamp.station.dataset.lit = 'true';
        lamp.speed += still ? 0 : (i % 2 ? -1 : 1) * 16;
      });
    }, { rootMargin: '0px 0px -30%' });
    const seen = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const lamp = lamps.find(({ station }) => station === entry.target);
        if (!lamp) continue;
        lamp.visible = entry.isIntersecting;
        if (still) continue;
        if (lamp.visible) {
          const mobileSrc = lamp.station.dataset.mobileVideo;
          const desktopSrc = lamp.station.dataset.video;
          const chosen = innerWidth < 900 ? mobileSrc || desktopSrc : desktopSrc;
          if (!lamp.film.src) lamp.film.src = chosen || `/videos/studio/${lamp.station.dataset.id}${innerWidth < 900 ? '-small' : ''}.mp4`;
          void lamp.film.play().catch(() => undefined);
        } else lamp.film.pause();
      }
    }, { rootMargin: '15% 0px' });
    lamps.forEach(({ station }) => {
      lit.observe(station);
      seen.observe(station);
    });
    if (still) return () => { lit.disconnect(); seen.disconnect(); };

    const sizes = new ResizeObserver(() => {
      for (const lamp of lamps) {
        lamp.cord = Math.max(80, lamp.hang.offsetHeight);
        lamp.drop = lamp.station.offsetHeight * 0.55;
      }
    });
    sizes.observe(list);

    let frame = 0;
    let then = 0;
    let scrolled = scrollY;
    const swing = (now: number) => {
      frame = requestAnimationFrame(swing);
      const dt = then ? Math.min(0.033, (now - then) / 1000) : 0.016;
      then = now;
      // Scrolling moves the air: the lamps answer it, each a little differently.
      const gust = Math.max(-60, Math.min(60, scrollY - scrolled));
      scrolled = scrollY;
      for (const [i, lamp] of lamps.entries()) {
        if (!lamp.visible) continue;
        const draught = Math.sin(now / 1900 + lamp.phase) * 5 + Math.sin(now / 730 + lamp.phase * 2) * 2.5;
        lamp.speed += (-(GRAVITY / lamp.cord) * lamp.angle - 0.55 * lamp.speed + draught) * dt + gust * (i % 2 ? -0.05 : 0.05);
        lamp.angle = Math.max(-13, Math.min(13, lamp.angle + lamp.speed * dt));
        lamp.hang.style.transform = `rotate(${lamp.angle.toFixed(3)}deg)`;
        lamp.shade.style.transform = `translateX(${(-Math.tan(lamp.angle * DEG) * lamp.drop).toFixed(1)}px)`;
      }
    };
    const near = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      then = 0;
      scrolled = scrollY;
      if (entry.isIntersecting) frame = requestAnimationFrame(swing);
    });
    near.observe(list);

    // Passing under a lamp with the mouse brushes it aside.
    const brush = (event: PointerEvent) => {
      const lamp = lamps.find(({ station }) => station.contains(event.target as Node));
      if (lamp && event.pointerType === 'mouse') lamp.speed -= Math.max(-30, Math.min(30, event.movementX)) * 0.22;
    };
    list.addEventListener('pointermove', brush);
    return () => {
      cancelAnimationFrame(frame);
      [lit, seen, near, sizes].forEach((observer) => observer.disconnect());
      list.removeEventListener('pointermove', brush);
    };
  }, []);

  return (
    <ul ref={root} className="stations">
      {stations.map(({ id, title, text, videoSrc, mobileVideoSrc, posterSrc }) => {
        const poster = posterSrc || `/videos/studio/${id}.webp`;
        return (
        <li
          key={`${id}-${videoSrc ?? ''}`}
          className={`station station-${id}`}
          data-id={id}
          data-video={videoSrc || ''}
          data-mobile-video={mobileVideoSrc || ''}
        >
          <div className="station-film" aria-hidden>
            <Image src={poster} alt="" fill unoptimized={/^https?:\/\//.test(poster)} sizes="(min-width: 900px) 24vw, 78vw" className="object-cover" />
            <video muted loop playsInline preload="none" />
            <div className="station-shade" />
          </div>
          <div className="lamp" aria-hidden>
            <div className="lamp-beam" />
            <Dome />
          </div>
          <div className="station-text">
            <h3 className="font-display">{title}</h3>
            <p>{text}</p>
          </div>
        </li>
        );
      })}
    </ul>
  );
}

/** The black dome lamp that hangs all over the salon. */
function Dome() {
  return (
    <svg className="lamp-dome" viewBox="0 0 160 104" fill="none">
      <defs>
        <linearGradient id="lamp-metal" x1="0" x2="1">
          <stop stopColor="#4a3520" />
          <stop offset=".3" stopColor="#1d130a" />
          <stop offset=".72" stopColor="#120b05" />
          <stop offset="1" stopColor="#6d4c29" />
        </linearGradient>
      </defs>
      <path fill="url(#lamp-metal)" d="M74 0h12v12h5v12H69V12h5zM10 88C10 48 40 22 80 22s70 26 70 66z" />
      <path className="lamp-gleam" stroke="#d9a868" strokeWidth="1.5" strokeLinecap="round" d="M24 74c5-20 19-34 39-40" />
      <ellipse className="lamp-inside" cx="80" cy="88" rx="70" ry="10" />
      <ellipse className="lamp-bulb" cx="80" cy="89" rx="34" ry="6" />
    </svg>
  );
}
