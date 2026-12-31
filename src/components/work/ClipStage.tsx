'use client';

import { CalendarDays, ChevronLeft, ChevronRight, Loader2, Pause, Play } from 'lucide-react';
import { useReducedMotion } from 'motion/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BookLink } from '@/components/booking/BookLink';
import type { Clip } from '@/constants/clips';
import type { Language } from '@/constants/services';
import type { Translations } from '@/constants/translations';

const PLACEHOLDER_SECONDS = 6;
/** The arch outline, drawn clockwise from its highest point. */
const ARCH = 'M45 .3A44.7 27.7 0 0 1 89.7 28V155a4.7 4.7 0 0 1-4.7 4.7H5A4.7 4.7 0 0 1 .3 155V28A44.7 27.7 0 0 1 45 .3Z';

export function ClipStage({ clips, lang, t, bookVisit }: {
  clips: Clip[];
  lang: Language;
  t: Record<keyof Translations['work'], string>;
  /** Button label when the clip shows the salon, not a service. */
  bookVisit: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLUListElement>(null);
  const reduced = useReducedMotion();
  const lead = clips.findIndex((clip) => clip.lead);
  const start = lead >= 0 ? lead : Math.floor((clips.length - 1) / 2);

  const [active, setActive] = useState(start);
  const [inView, setInView] = useState(false);
  const [seen, setSeen] = useState(false);
  /** null until the visitor chooses; then their choice wins over autoplay. */
  const [choice, setChoice] = useState<boolean | null>(null);
  const [buffering, setBuffering] = useState(false);
  const [readyIndex, setReadyIndex] = useState<number | null>(null);
  // `seen` is false on the server and first render, so the reduced-motion setting can't cause a mismatch.
  const wantsPlay = choice ?? (seen && !reduced);
  const playing = wantsPlay && inView;

  const goTo = useCallback((index: number, behavior: ScrollBehavior = reduced ? 'instant' : 'smooth') => {
    const list = track.current;
    const card = list?.children[(index + clips.length) % clips.length] as HTMLElement | undefined;
    if (!list || !card) return;
    list.scrollTo({ left: card.offsetLeft + card.offsetWidth / 2 - list.clientWidth / 2, behavior });
  }, [clips.length, reduced]);

  // Each card's distance from the centre drives its light, size and turn (see .clip in globals.css).
  useEffect(() => {
    const list = track.current;
    if (!list) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const cards = [...list.children] as HTMLElement[];
      const centre = list.scrollLeft + list.clientWidth / 2;
      const step = cards.length > 1 ? cards[1].offsetLeft - cards[0].offsetLeft : list.clientWidth;
      let nearest = 0;
      let best = Infinity;
      cards.forEach((card, i) => {
        const d = (card.offsetLeft + card.offsetWidth / 2 - centre) / step;
        card.style.setProperty('--d', d.toFixed(3));
        card.style.setProperty('--far', Math.min(Math.abs(d), 3).toFixed(3));
        if (Math.abs(d) < best) {
          best = Math.abs(d);
          nearest = i;
        }
      });
      setActive(nearest);
    };
    const schedule = () => {
      frame ||= requestAnimationFrame(measure);
    };
    goTo(start, 'instant');
    schedule();
    list.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(frame);
      list.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [goTo, start]);

  useEffect(() => {
    if (!root.current) return;
    const observer = new IntersectionObserver(([entry]) => {
      setInView(entry.isIntersecting);
      if (entry.isIntersecting) setSeen(true);
    }, { threshold: 0.35 });
    observer.observe(root.current);
    return () => observer.disconnect();
  }, []);

  // Play only the lit clip, trace its progress around the arch, then pass the light on.
  useEffect(() => {
    const card = track.current?.children[active];
    const video = card?.querySelector('video');
    const line = card?.querySelector<SVGPathElement>('.clip-progress');
    if (!card || !line || !playing) return;

    let frame = 0;
    let elapsed = 0;
    let last = performance.now();
    let done = false;
    setBuffering(Boolean(video && video.readyState < 3));
    const tryPlay = () => {
      if (!video) return;
      video.play().catch(() => {
        setBuffering(false);
      });
    };
    const onCanPlay = () => {
      if (video && video.paused) tryPlay();
    };
    const onPlaying = () => setBuffering(false);
    const onWaiting = () => setBuffering(true);
    if (video) {
      video.addEventListener('canplay', onCanPlay);
      video.addEventListener('playing', onPlaying);
      video.addEventListener('waiting', onWaiting);
      tryPlay();
    }

    const tick = (now: number) => {
      elapsed += (now - last) / 1000;
      last = now;
      const ratio = video
        ? (Number.isFinite(video.duration) && video.duration > 0 ? video.currentTime / video.duration : 0)
        : elapsed / PLACEHOLDER_SECONDS;
      line.style.strokeDashoffset = String(1 - Math.min(Math.max(ratio, 0), 1));
      if (!done && (video ? video.ended : ratio >= 1)) {
        done = true;
        if (clips.length > 1) {
          goTo(active + 1);
          return;
        }
        if (video) void video.play();
        done = false;
        elapsed = 0;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      if (video) {
        video.removeEventListener('canplay', onCanPlay);
        video.removeEventListener('playing', onPlaying);
        video.removeEventListener('waiting', onWaiting);
        video.pause();
      }
    };
  }, [active, playing, goTo, clips.length]);

  const current = clips[active];

  return (
    <div ref={root} className="stage" data-seen={seen}>
      <div aria-hidden className="stage-light" />

      <ul ref={track} className="stage-track" aria-label={t.title}>
        {clips.map((clip, i) => (
          <li key={clip.id} className="clip" data-active={i === active}>
            <button
              type="button"
              className="clip-body"
              onClick={() => (i === active ? setChoice(!wantsPlay) : goTo(i))}
              aria-label={i === active ? `${wantsPlay ? t.pause : t.play}: ${clip.label}` : `${t.show}: ${clip.label}`}
            >
              <span className="clip-frame">
                {clip.src ? (
                  <video
                    src={clip.poster ? clip.src : `${clip.src}#t=0.1`}
                    poster={clip.poster}
                    muted
                    playsInline
                    preload={
                      seen && (i === active || (readyIndex === active && i === (active + 1) % clips.length))
                        ? 'auto'
                        : clip.poster
                          ? 'none'
                          : 'metadata'
                    }
                    onCanPlayThrough={() => {
                      if (i === active) setReadyIndex(active);
                    }}
                  />
                ) : (
                  <span className="clip-empty">
                    <span className="font-display text-2xl">{clip.label}</span>
                    <span>{lang === 'en' ? 'Your video goes here' : 'ቪዲዮዎ እዚህ ይገባል'}</span>
                  </span>
                )}
                <span className="clip-shade" />
                {i === active && (
                  <span className="clip-toggle" data-paused={!wantsPlay}>
                    {playing && buffering ? (
                      <Loader2 size={20} className="animate-spin" aria-hidden />
                    ) : wantsPlay ? (
                      <Pause size={20} aria-hidden />
                    ) : (
                      <Play size={20} aria-hidden />
                    )}
                  </span>
                )}
              </span>
              <svg className="clip-line" viewBox="0 0 90 160" fill="none" aria-hidden>
                <path d={ARCH} />
                <path className="clip-progress" d={ARCH} pathLength={1} />
              </svg>
            </button>
          </li>
        ))}
      </ul>

      <div className="stage-caption">
        <button type="button" onClick={() => goTo(active - 1)} aria-label={t.previous} className="stage-arrow">
          <ChevronLeft size={24} aria-hidden />
        </button>
        <p key={current.id} className="stage-name font-display">{current.label}</p>
        <button type="button" onClick={() => goTo(active + 1)} aria-label={t.next} className="stage-arrow">
          <ChevronRight size={24} aria-hidden />
        </button>
      </div>
      <BookLink service={current.tour ? undefined : current.service || current.label} className="hero-cta">
        {current.tour ? bookVisit : t.book}
        <CalendarDays size={18} aria-hidden />
      </BookLink>
    </div>
  );
}
