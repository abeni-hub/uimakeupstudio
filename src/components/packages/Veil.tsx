'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { createSilk } from './silk';

/** The silk is gone a little before the scene lets go, so what is behind it gets a moment alone. */
const GONE_AT = 0.86;

/** Silk hanging in front of `children`, drawn up by scrolling. */
export function Veil({ heading, children }: { heading: ReactNode; children: ReactNode }) {
  const scene = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const veil = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const words = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !scene.current || !view.current || !veil.current || !canvas.current || !words.current) return;
    const [box, stage, cloth, text] = [scene.current, view.current, veil.current, words.current];
    const element = canvas.current;
    const plain = () => { stage.dataset.plain = 'true'; };
    let paint: ReturnType<typeof createSilk> = null;

    const goal = () => Math.min(1, Math.max(0, -box.getBoundingClientRect().top / (box.offsetHeight - stage.offsetHeight) / GONE_AT));
    let raised = goal();
    let scale = Math.min(devicePixelRatio, 1.5);
    let then = 0;
    let slow = 0;
    let frame = 0;
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      const dt = then ? now - then : 16;
      then = now;
      // A weaker phone gets a softer picture instead of a stuttering one.
      slow = dt > 24 && dt < 400 ? slow + 1 : Math.max(0, slow - 1);
      if (slow > 12 && scale > 0.6) {
        scale = Math.max(0.6, scale * 0.75);
        slow = 0;
      }
      const to = goal();
      raised += (to - raised) * (1 - Math.exp(-dt / 90));
      if (Math.abs(to - raised) < 0.0005) {
        if (raised === to && to === 1) return;
        raised = to;
      }
      paint?.(now / 1000, raised, scale);
      cloth.dataset.painted = 'true';
      cloth.dataset.lifted = String(raised > 0.75);
      text.style.opacity = String(Math.max(0, 1 - raised * 4));
      text.style.transform = `translateY(${raised * -70}svh)`;
    };
    const observer = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      then = 0;
      if (!entry.isIntersecting) return;
      paint ??= createSilk(element);
      if (paint) frame = requestAnimationFrame(draw);
      else plain();
    }, { rootMargin: '60% 0px' });
    observer.observe(box);
    element.addEventListener('webglcontextlost', plain);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      element.removeEventListener('webglcontextlost', plain);
    };
  }, []);

  /** Reaching something behind the silk with the keyboard draws the silk up. */
  function reveal() {
    if (!scene.current || !view.current || veil.current?.dataset.lifted !== 'false') return;
    const run = scene.current.offsetHeight - view.current.offsetHeight;
    scrollTo({ top: scrollY + scene.current.getBoundingClientRect().top + run * GONE_AT });
  }

  return (
    <div ref={scene} className="veil-scene">
      <div ref={view} className="veil-view">
        <div ref={veil} className="veil">
          <canvas ref={canvas} aria-hidden />
          <div ref={words} className="veil-words">{heading}</div>
        </div>
        <div onFocus={reveal}>{children}</div>
      </div>
      <div className="veil-run" />
    </div>
  );
}
