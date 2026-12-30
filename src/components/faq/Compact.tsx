'use client';

import Image from 'next/image';
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { Logo } from '@/components/Logo';

const SHADES = ['#ecd3a8', '#d49a7e', '#c08a4e', '#c97b55', '#7c4a2c', '#6d353b'];
const STAY_MS = 7000;

export function Compact({ items, label }: { items: readonly { q: string; a: string }[]; label: string }) {
  const root = useRef<HTMLDivElement>(null);
  const tabs = useRef<HTMLDivElement>(null);
  const [chosen, setChosen] = useState(0);
  const [lid, setLid] = useState<'open' | 'shut'>('open'); // open in the page itself, for readers without scripts
  const [alone, setAlone] = useState(true); // it shows itself round until somebody takes it
  const count = items.length;

  useEffect(() => {
    let first = true;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setLid('open');
      else if (first) setLid('shut');
      first = false;
    }, { rootMargin: '-28% 0px' });
    if (root.current) observer.observe(root.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!alone || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let timer: ReturnType<typeof setInterval> | undefined;
    const observer = new IntersectionObserver(([entry]) => {
      clearInterval(timer);
      if (entry.isIntersecting) timer = setInterval(() => setChosen((current) => (current + 1) % count), STAY_MS);
    }, { threshold: 0.5 });
    if (root.current) observer.observe(root.current);
    return () => {
      clearInterval(timer);
      observer.disconnect();
    };
  }, [alone, count]);

  function step(event: KeyboardEvent) {
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    const to = event.key === 'Home' ? 0 : event.key === 'End' ? count - 1 : by && (chosen + by + count) % count;
    if (to === undefined) return;
    event.preventDefault();
    setChosen(to);
    tabs.current?.querySelectorAll('button')[to].focus();
  }

  return (
    <div
      ref={root}
      className="compact"
      data-lid={lid}
      style={{ '--shade': SHADES[chosen % SHADES.length] } as CSSProperties}
      onPointerDown={() => setAlone(false)}
      onPointerEnter={(event) => event.pointerType === 'mouse' && setAlone(false)}
      onFocus={() => setAlone(false)}
    >
      <div className="lid">
        <div className="lid-cover" aria-hidden><Logo className="h-2/5 w-auto" /></div>
        <div className="lid-mirror">
          <Image src="/videos/salon/salon-3.webp" alt="" fill sizes="(min-width: 1000px) 55vw, 92vw" />
          {items.map(({ q, a }, i) => (
            <div key={q} role="tabpanel" id={`answer-${i}`} aria-labelledby={`question-${i}`} className="answer" data-on={chosen === i} tabIndex={chosen === i ? 0 : -1}>
              <p className="font-display">{a}</p>
            </div>
          ))}
        </div>
      </div>
      <div className="hinge" aria-hidden />
      <div ref={tabs} className="pans" role="tablist" aria-label={label} onKeyDown={step}>
        {items.map(({ q }, i) => (
          <button
            key={q}
            type="button"
            role="tab"
            id={`question-${i}`}
            aria-controls={`answer-${i}`}
            aria-selected={chosen === i}
            tabIndex={chosen === i ? 0 : -1}
            className="pan"
            data-deep={i % SHADES.length > 3}
            style={{ '--pan': SHADES[i % SHADES.length] } as CSSProperties}
            onClick={() => setChosen(i)}
          >
            <span>{q}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
