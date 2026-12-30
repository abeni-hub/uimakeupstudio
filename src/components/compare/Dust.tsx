'use client';

import type { MotionValue } from 'motion/react';
import { useEffect, useRef } from 'react';

type Grain = { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number; color: string };
const COLORS = ['#fff3da', '#ffdc9a', '#d9a868'];

/** Gold powder shaken off the beam: the faster it moves, the more it sheds. */
export function Dust({ x, running }: { x: MotionValue<number>; running: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || !running || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const density = Math.min(devicePixelRatio, 1.5);
    let width = 0;
    let height = 0;
    const observer = new ResizeObserver(() => {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = width * density;
      canvas.height = height * density;
      ctx.scale(density, density);
    });
    observer.observe(canvas);

    let grains: Grain[] = [];
    let last = x.get();
    let then = performance.now();
    let frame = requestAnimationFrame(function draw(now) {
      frame = requestAnimationFrame(draw);
      const dt = Math.min(0.05, (now - then) / 1000);
      then = now;
      const at = x.get();
      const moved = ((at - last) / 100) * width;
      last = at;
      const born = Math.min(7, Math.abs(moved) * 0.35, 220 - grains.length);
      for (let i = 0; i < born; i++) {
        // Two throws of the dice gather the grains around the middle, where the face is.
        const y = height * (0.1 + 0.36 * (Math.random() + Math.random()));
        grains.push({
          x: (at / 100) * width - moved * Math.random(), y,
          vx: Math.sign(moved) * Math.random() * 90, vy: Math.random() * 40 - 30,
          age: 0, life: 0.8 + Math.random() * 1.6, size: 0.6 + Math.random() ** 3 * 2.2,
          color: COLORS[Math.floor(Math.random() * COLORS.length)],
        });
      }
      if (!grains.length) return;
      ctx.clearRect(0, 0, width, height);
      grains = grains.filter((grain) => (grain.age += dt) < grain.life);
      for (const grain of grains) {
        grain.vx *= 1 - 1.4 * dt;
        grain.vy += 46 * dt;
        grain.x += grain.vx * dt;
        grain.y += grain.vy * dt;
        ctx.globalAlpha = (1 - grain.age / grain.life) * (0.65 + 0.35 * Math.sin(grain.age * 14 + grain.y));
        ctx.fillStyle = grain.color;
        ctx.beginPath();
        ctx.arc(grain.x, grain.y, grain.size, 0, 7);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    });
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      ctx.clearRect(0, 0, width, height);
    };
  }, [running, x]);

  return <canvas ref={ref} className="dust" aria-hidden />;
}
