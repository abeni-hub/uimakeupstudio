'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { Lightbox } from './Lightbox';
import { createRing } from './ring';

export type Photo = { src: string; service: string; title: string; alt: string };
export type GalleryText = Record<'all' | 'filter' | 'view' | 'close' | 'previous' | 'next' | 'book', string>;

export function GalleryRoom({ photos, filters, t }: { photos: Photo[]; filters: { id: string; title: string; count: number }[]; t: GalleryText }) {
  const wall = useRef<HTMLDivElement>(null);
  const ring = useRef<ReturnType<typeof createRing> | null>(null);
  const [active, setActive] = useState('all');
  const [open, setOpen] = useState<{ index: number; from: DOMRect; previews: string[] } | null>(null);
  const shown = active === 'all' ? photos : photos.filter((photo) => photo.service === active);

  useEffect(() => {
    const element = wall.current;
    // Without motion the wall stays what it is before this runs: a row of photos to scroll through.
    if (!element || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    element.dataset.ring = 'true';
    element.scrollLeft = 0;
    const made = createRing(element, [...element.querySelectorAll<HTMLElement>('.gallery-card')]);
    ring.current = made;
    const observer = new IntersectionObserver(([entry]) => (entry.isIntersecting ? made.run() : made.stop()), { threshold: 0.12 });
    observer.observe(element);

    let last: { x: number; time: number } | null = null;
    let moved = 0;
    const down = (event: PointerEvent) => {
      if (event.button) return;
      last = { x: event.clientX, time: event.timeStamp };
      moved = 0;
    };
    const move = (event: PointerEvent) => {
      if (!last) return;
      const dx = event.clientX - last.x;
      moved += Math.abs(dx);
      if (moved > 6) {
        made.hold();
        made.drag(dx, (event.timeStamp - last.time) / 1000);
      }
      last = { x: event.clientX, time: event.timeStamp };
    };
    const up = () => {
      last = null;
      made.release();
    };
    // A swipe that ends on a photo does not open it.
    const click = (event: MouseEvent) => {
      if (moved > 6 && event.detail) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    const over = (event: PointerEvent) => {
      if (event.pointerType === 'mouse') made.calm(event.type === 'pointerover' && (event.target as Element).closest('.gallery-card') !== null);
    };
    const focus = (event: FocusEvent) => {
      const card = event.target as HTMLElement;
      if (!card.matches(':focus-visible')) return;
      made.calm(true);
      made.face(card);
      element.scrollLeft = 0;
    };
    const blur = () => made.calm(false);
    element.addEventListener('pointerdown', down);
    element.addEventListener('pointerover', over);
    element.addEventListener('pointerleave', over);
    element.addEventListener('click', click, true);
    element.addEventListener('focusin', focus);
    element.addEventListener('focusout', blur);
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
    return () => {
      made.destroy();
      ring.current = null;
      observer.disconnect();
      element.removeEventListener('pointerdown', down);
      element.removeEventListener('pointerover', over);
      element.removeEventListener('pointerleave', over);
      element.removeEventListener('click', click, true);
      element.removeEventListener('focusin', focus);
      element.removeEventListener('focusout', blur);
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', up);
    };
  }, []);

  function choose(id: string, button: HTMLElement) {
    setActive(id);
    ring.current?.show(id);
    const bar = button.closest('ul');
    bar?.scrollTo({ left: button.offsetLeft - (bar.clientWidth - button.offsetWidth) / 2, behavior: 'smooth' });
  }

  return (
    <>
      <ul className="gallery-filters" aria-label={t.filter}>
        {[{ id: 'all', title: t.all, count: photos.length }, ...filters].map(({ id, title, count }) => (
          <li key={id}>
            <button type="button" aria-pressed={id === active} onClick={(event) => choose(id, event.currentTarget)}>
              {title} <span>{count}</span>
            </button>
          </li>
        ))}
      </ul>

      <div ref={wall} className="gallery-wall">
        {photos.map((photo) => {
          const chosen = active === 'all' || photo.service === active;
          return (
            <button
              key={photo.src}
              type="button"
              className="gallery-card"
              data-group={photo.service}
              data-chosen={chosen}
              tabIndex={chosen ? 0 : -1}
              aria-hidden={!chosen}
              aria-label={`${t.view}: ${photo.alt}`}
              onClick={(event) => setOpen({
                index: shown.indexOf(photo),
                from: event.currentTarget.getBoundingClientRect(),
                previews: [...(wall.current?.querySelectorAll<HTMLImageElement>('[data-chosen="true"] img') ?? [])].map((image) => image.currentSrc),
              })}
            >
              <Image
                src={photo.src}
                alt=""
                fill
                unoptimized={/^https?:\/\//.test(photo.src)}
                draggable={false}
                sizes={active === 'all' || !chosen ? '(min-width: 900px) 17vw, 46vw' : '(min-width: 900px) 26vw, 68vw'}
                className="object-cover"
              />
            </button>
          );
        })}
      </div>

      {open && <Lightbox photos={shown} start={open.index} from={open.from} previews={open.previews} t={t} onClose={() => setOpen(null)} />}
    </>
  );
}
