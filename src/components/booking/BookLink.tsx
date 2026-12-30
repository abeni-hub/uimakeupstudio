'use client';

import type { ReactNode } from 'react';

export const BOOK_EVENT = 'studio:book';

/** Goes to the booking section. With services, the sentence there starts already filled in. */
export function BookLink({ service, className, children }: { service?: string | string[]; className?: string; children: ReactNode }) {
  return (
    <a
      href="#book"
      className={className}
      onClick={() => {
        if (service) window.dispatchEvent(new CustomEvent<string[]>(BOOK_EVENT, { detail: [service].flat() }));
      }}
    >
      {children}
    </a>
  );
}
