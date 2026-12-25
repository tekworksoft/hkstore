import { useEffect, useState } from 'react';

const WORDS = ['Salam', 'Hello'];

export function Greeting({ name }: { name?: string | null }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => setI((n) => (n + 1) % WORDS.length), 2600);
    return () => clearInterval(t);
  }, []);
  return (
    <span className="greeting">
      <span className="greeting-word" key={i} aria-hidden="true">{WORDS[i]}</span>
      <span className="sr-only">Salam</span>
      {name ? `, ${name}` : ''}
      <span className="greeting-wave" aria-hidden="true">👋</span>
    </span>
  );
}
