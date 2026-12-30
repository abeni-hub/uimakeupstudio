'use client';

import Image from 'next/image';
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from 'motion/react';
import { useEffect, useRef } from 'react';
import frame from '../../../public/images/hero/Elegant Gold Art Deco Luxury Frame.webp';
import { useLeaving } from './HeroScroll';
import { Marquee } from './Marquee';
import { PigmentDust } from './PigmentDust';

/** How far the light travels towards the cursor. Below 1 so the faces never go fully dark. */
const FOLLOW = 0.6;

/** The dark silk with a light moving over it, and the studio's work passing by. Purely decorative: all content sits above. */
export function HeroStage() {
  const anchor = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  const targetX = useMotionValue(0);
  const targetY = useMotionValue(0);
  const x = useSpring(targetX, { stiffness: 45, damping: 18 });
  const y = useSpring(targetY, { stiffness: 45, damping: 18 });

  const drift = useTransform(useLeaving(), [0, 1], ['0%', '16%']);

  useEffect(() => {
    if (reduced) return;
    const follow = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || !anchor.current) return;
      const rest = anchor.current.getBoundingClientRect();
      targetX.set((event.clientX - rest.left) * FOLLOW);
      targetY.set((event.clientY - rest.top) * FOLLOW);
    };
    const settle = () => {
      targetX.set(0);
      targetY.set(0);
    };
    window.addEventListener('pointermove', follow, { passive: true });
    document.documentElement.addEventListener('pointerleave', settle);
    return () => {
      window.removeEventListener('pointermove', follow);
      document.documentElement.removeEventListener('pointerleave', settle);
    };
  }, [reduced, targetX, targetY]);

  return (
    <div aria-hidden className="hero-stage absolute inset-0 -z-10 overflow-hidden">
      <motion.div className="hero-view" style={{ y: drift }}>
        <div className="hero-silk">
          <Image src={frame} alt="" fill loading="eager" quality={85} sizes="(max-aspect-ratio: 16/9) 178vh, 100vw" />
        </div>
      </motion.div>

      {/* Zero-size marker at the light's resting point, on the clip. */}
      <div ref={anchor} className="hero-anchor absolute" />
      <motion.div className="hero-anchor absolute" style={{ x, y }}>
        <div className="hero-sweep">
          <div className="hero-shade" />
          <div className="hero-glow" />
        </div>
      </motion.div>

      <div className="hero-floor absolute inset-0" />
      <PigmentDust lightX={x} lightY={y} anchor={anchor} still={!!reduced} />
      <Marquee />
    </div>
  );
}
