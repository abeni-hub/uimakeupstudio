'use client';

import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react';
import Image from 'next/image';
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { BookLink } from '@/components/booking/BookLink';
import type { GalleryText, Photo } from './GalleryRoom';

/** One photo, large. It grows out of the one that was pressed, whose small version (`previews`) is shown until the large one is there. */
export function Lightbox({ photos, start, from, previews, t, onClose }: { photos: Photo[]; start: number; from: DOMRect; previews: string[]; t: GalleryText; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const swipe = useRef<number | null>(null);
  const [index, setIndex] = useState(start);
  const photo = photos[index];
  const step = (by: number) => setIndex((index + by + photos.length) % photos.length);

  useEffect(() => {
    const [box, picture] = [dialog.current, frame.current];
    if (!box || !picture) return;
    box.showModal();
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const to = picture.getBoundingClientRect();
      const x = from.left + from.width / 2 - to.left - to.width / 2;
      const y = from.top + from.height / 2 - to.top - to.height / 2;
      picture.animate(
        [{ transform: `translate(${x}px, ${y}px) scale(${from.height / to.height})` }, { transform: 'none' }],
        { duration: 700, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
      );
    }
    return () => box.close();
  }, [from]);

  function key(event: KeyboardEvent) {
    if (event.key === 'ArrowRight') step(1);
    if (event.key === 'ArrowLeft') step(-1);
  }

  function lift(event: PointerEvent) {
    const moved = swipe.current === null ? 0 : event.clientX - swipe.current;
    swipe.current = null;
    if (Math.abs(moved) > 45) step(moved < 0 ? 1 : -1);
  }

  return (
    <dialog
      ref={dialog}
      className="lightbox"
      aria-label={photo.alt}
      onClose={onClose}
      onKeyDown={key}
      onClick={(event) => event.target === event.currentTarget && dialog.current?.close()}
    >
      <div
        ref={frame}
        className="lightbox-frame"
        style={{ backgroundImage: previews[index] && `url("${previews[index]}")` }}
        onPointerDown={(event) => { swipe.current = event.clientX; }}
        onPointerUp={lift}
        onPointerCancel={() => { swipe.current = null; }}
      >
        <Image key={photo.src} src={photo.src} alt={photo.alt} fill quality={85} unoptimized={/^https?:\/\//.test(photo.src)} draggable={false} loading="eager" sizes="(min-width: 900px) 65vh, 92vw" className="object-cover" />
      </div>
      <div className="lightbox-bar">
        <p role="status">
          <b className="font-display">{photo.title}</b>
          <span>{index + 1} / {photos.length}</span>
        </p>
        <div onClick={() => dialog.current?.close()}>
          <BookLink service={photo.title} className="hero-cta">
            {t.book}
            <CalendarDays size={18} aria-hidden />
          </BookLink>
        </div>
      </div>
      {photos.length > 1 && (
        <>
          <button type="button" className="lightbox-button lightbox-previous" aria-label={t.previous} onClick={() => step(-1)}><ChevronLeft aria-hidden /></button>
          <button type="button" className="lightbox-button lightbox-next" aria-label={t.next} onClick={() => step(1)}><ChevronRight aria-hidden /></button>
        </>
      )}
      <button type="button" className="lightbox-button lightbox-close" aria-label={t.close} onClick={() => dialog.current?.close()}><X aria-hidden /></button>
    </dialog>
  );
}
