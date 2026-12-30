'use client';

import { motion, motionValue, useReducedMotion, useScroll, useSpring, useTransform, type MotionValue } from 'motion/react';
import { createContext, useContext, useRef, type ReactNode } from 'react';

const Leaving = createContext<MotionValue<number>>(motionValue(0));

/** How far the visitor has scrolled out of the hero: 0 at the top, 1 when it is gone. */
export const useLeaving = () => useContext(Leaving);

/** The hero's section. Shares its scroll progress, slightly softened so a mouse wheel glides too. */
export function HeroScroll({ className, children }: { className: string; children: ReactNode }) {
  const root = useRef<HTMLElement>(null);
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: root, offset: ['start start', 'end start'] });
  const glide = useSpring(scrollYProgress, { stiffness: 170, damping: 32, mass: 0.4 });
  const leaving = useTransform(glide, (p) => (reduced ? 0 : Math.min(1, Math.max(0, p))));
  const edge = useTransform(leaving, [0, 0.1], [0, 1]);
  const dusk = useTransform(leaving, [0.05, 0.75], [0, 1]);

  return (
    <section ref={root} id="home" className={className}>
      <Leaving value={leaving}>{children}</Leaving>
      {/* The hero sinks into the same dark the next section starts with, so no edge is ever seen. */}
      <motion.div aria-hidden className="hero-edge" style={{ opacity: edge }} />
      <motion.div aria-hidden className="hero-dusk" style={{ opacity: dusk }} />
    </section>
  );
}

/** Something in the hero that stays behind and fades as the page moves on. A larger `lag` stays longer. */
export function Leave({ lag, inline, className, children }: { lag: number; inline?: boolean; className?: string; children: ReactNode }) {
  const leaving = useLeaving();
  const y = useTransform(leaving, [0, 1], ['0vh', `${lag}vh`]);
  const opacity = useTransform(leaving, [0.12, 0.62], [1, 0]);
  const Tag = inline ? motion.span : motion.div;
  return <Tag className={className} style={{ y, opacity }}>{children}</Tag>;
}
