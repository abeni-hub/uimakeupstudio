'use client';

import { useEffect, useRef, useState } from 'react';
import { startPowder } from './powder';

type Comment = { name: string; text: string; lang: string; meaning?: string };

const sizeOf = (text: string) => (text.length < 12 ? 'short' : text.length < 34 ? 'medium' : 'long');

/** One comment at a time, written in gold powder; all of them float around it. */
export function GoldWords({ comments }: { comments: Comment[] }) {
  const stage = useRef<HTMLDivElement>(null);
  const powder = useRef<ReturnType<typeof startPowder>>(undefined);
  const [called, setCalled] = useState(0); // the comment that is lit
  const [shown, setShown] = useState(0); // the comment being written
  const count = comments.length;

  useEffect(() => {
    if (!stage.current) return;
    const running = startPowder(stage.current, count, setCalled, setShown);
    powder.current = running;
    return () => running?.stop();
  }, [count]);
  useEffect(() => powder.current?.write(), [shown]);

  const now = comments[shown];
  return (
    <div ref={stage} className="loves-stage">
      <canvas aria-hidden />
      <div className="said" data-size={sizeOf(now.text)} aria-hidden>
        <p className="said-text font-display" lang={now.lang}>
          {now.text.split(' ').map((word, i) => <span key={i}><span className="said-word">{word}</span>{' '}</span>)}
        </p>
        {now.meaning && <p className="said-meaning">{now.meaning}</p>}
        <p className="said-name">{now.name}</p>
      </div>
      <ul className="notes">
        {comments.map(({ name, text, lang, meaning }, i) => (
          <li key={i} className="note" data-on={called === i}>
            <blockquote>
              <p lang={lang}>{text}</p>
              {meaning && <p className="note-meaning">{meaning}</p>}
              <footer>{name}</footer>
            </blockquote>
          </li>
        ))}
      </ul>
    </div>
  );
}
