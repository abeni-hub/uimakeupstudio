'use client';

import { useEffect, useRef } from 'react';
import { Logo } from '@/components/Logo';
import { startCity } from './city';

/** The real streets round the studio, from OpenStreetMap. `x` and `y` are metres east and north of it. */
export function CityNight({ signs, place }: { signs: { name: string; x: number; y: number }[]; place: string }) {
  const scene = useRef<HTMLDivElement>(null);
  useEffect(() => (scene.current ? startCity(scene.current) : undefined), []);
  return (
    <div ref={scene} className="city" aria-hidden>
      <canvas />
      {signs.map(({ name, x, y }) => <span key={name} className="sign" data-x={x} data-y={y}>{name}</span>)}
      <div className="pin">
        <i /><i /><i />
        <div className="pin-beam" />
        <div className="pin-top">
          <Logo className="h-16 w-auto" />
          <span>{place}</span>
        </div>
      </div>
    </div>
  );
}
