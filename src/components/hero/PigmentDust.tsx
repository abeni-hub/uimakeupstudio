'use client';

import type { MotionValue } from 'motion/react';
import { useEffect, useRef, type RefObject } from 'react';

type Mote = { x: number; y: number; r: number; vx: number; vy: number; phase: number };

/** Loose gold pigment in the air. Motes are almost invisible until the light reaches them. */
export function PigmentDust({ lightX, lightY, anchor, still }: {
  lightX: MotionValue<number>;
  lightY: MotionValue<number>;
  anchor: RefObject<HTMLDivElement | null>;
  /** Leaves the canvas empty for visitors who prefer reduced motion. */
  still: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (still || !canvas || !ctx) return;

    let width = 0;
    let height = 0;
    let motes: Mote[] = [];
    let frame = 0;
    let last = 0;

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio, 2);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      motes = Array.from({ length: Math.min(170, 40 + Math.round(width / 11)) }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        r: 0.7 + Math.random() ** 3 * 2.2,
        vx: (Math.random() - 0.5) * 8,
        vy: -4 - Math.random() * 10,
        phase: Math.random() * Math.PI * 2,
      }));
    };

    const draw = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const lx = (anchor.current?.offsetLeft ?? 0) + lightX.get();
      const ly = (anchor.current?.offsetTop ?? 0) + lightY.get();
      const reach = Math.max(width, height) * 0.34;

      ctx.clearRect(0, 0, width, height);
      for (const mote of motes) {
        mote.x = (mote.x + (mote.vx + Math.sin(now / 1800 + mote.phase) * 6) * dt + width) % width;
        mote.y = (mote.y + mote.vy * dt + height) % height;
        const lit = Math.max(0, 1 - Math.hypot(mote.x - lx, mote.y - ly) / reach);
        const twinkle = 0.65 + 0.35 * Math.sin(now / 700 + mote.phase);
        ctx.fillStyle = `rgba(240, 200, 142, ${(0.08 + lit * 0.92) * twinkle})`;
        ctx.beginPath();
        ctx.arc(mote.x, mote.y, mote.r, 0, Math.PI * 2);
        ctx.fill();
      }
      frame = requestAnimationFrame(draw);
    };

    resize();
    const sizes = new ResizeObserver(resize);
    sizes.observe(canvas);
    // Only animate while the hero is on screen.
    const visibility = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      if (entry.isIntersecting) {
        last = performance.now();
        frame = requestAnimationFrame(draw);
      }
    });
    visibility.observe(canvas);

    return () => {
      cancelAnimationFrame(frame);
      sizes.disconnect();
      visibility.disconnect();
    };
  }, [anchor, lightX, lightY, still]);

  return <canvas ref={canvasRef} className="hero-dust absolute inset-0 size-full" />;
}
