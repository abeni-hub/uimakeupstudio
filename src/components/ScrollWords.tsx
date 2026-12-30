'use client';

import { motion, useReducedMotion, useScroll, useTransform, type MotionValue } from 'motion/react';
import { useRef } from 'react';

/** A heading's words, lit one after another as it is scrolled into view. */
export function ScrollWords({ text }: { text: string }) {
  const root = useRef<HTMLSpanElement>(null);
  const { scrollYProgress } = useScroll({ target: root, offset: ['start 0.95', 'end 0.5'] });
  const words = text.split(' ');
  return (
    <span ref={root} className="block">
      {words.map((word, i) => (
        <span key={i}><Word text={word} progress={scrollYProgress} from={(i / words.length) * 0.7} />{' '}</span>
      ))}
    </span>
  );
}

function Word({ text, progress, from }: { text: string; progress: MotionValue<number>; from: number }) {
  const reduced = useReducedMotion();
  const lit = useTransform(progress, [from, from + 0.3], [0, 1]);
  const opacity = useTransform(lit, (p) => (reduced ? 1 : 0.1 + p * 0.9));
  const y = useTransform(lit, (p) => (reduced ? 0 : (1 - p) * 14));
  return <motion.span className="inline-block" style={{ opacity, y }}>{text}</motion.span>;
}
