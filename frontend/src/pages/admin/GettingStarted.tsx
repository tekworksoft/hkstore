import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { useToast } from '@/components/ui/Feedback';
import { Icon } from '@/components/ui/Icon';
import { api } from '@/lib/api';
import { storefrontUrl } from '@/lib/tenant';

interface Step {
  id: string;
  done: boolean;
  title: string;
  body: string;
  to: string;
  action: string;
}

const HIDE_KEY = 'sk.setup.hidden';

export function GettingStarted() {
  const toast = useToast();
  const { data } = useQuery({ queryKey: ['admin', 'setup'], queryFn: () => api<{ steps: Step[]; done: number; total: number; slug: string }>('/admin/setup') });
  const [hidden, setHidden] = useState(() => localStorage.getItem(HIDE_KEY) === '1');
  if (!data) return null;
  const complete = data.done === data.total;
  if (complete && hidden) return null;
  const next = data.steps.find((s) => !s.done);
  const url = storefrontUrl(data.slug);
  const pct = Math.round((data.done / data.total) * 100);
  const share = `https://wa.me/?text=${encodeURIComponent(`Visit my online store: ${url}`)}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast('Store link copied');
    } catch {
      toast(url);
    }
  };

  if (hidden) {
    return (
      <button type="button" className="setup-pill" onClick={() => { localStorage.removeItem(HIDE_KEY); setHidden(false); }}>
        <span className="setup-ring" style={{ '--pct': pct } as React.CSSProperties}>{data.done}/{data.total}</span>
        Show setup guide
      </button>
    );
  }

  return (
    <section className="setup card" aria-labelledby="setup-title">
      <header className="setup-head">
        <div className="setup-ring setup-ring-lg" style={{ '--pct': pct } as React.CSSProperties} aria-label={`${data.done} of ${data.total} done`}>
          <strong>{data.done}/{data.total}</strong>
        </div>
        <div className="setup-intro">
          <h2 id="setup-title">{complete ? 'Your store is all set!' : 'Getting started'}</h2>
          <p className="small muted">{complete ? 'Every step is done. Keep adding products and sharing your link to grow.' : next ? `Next: ${next.title.toLowerCase()}. Follow the steps in order; each one takes a few minutes.` : ''}</p>
        </div>
        {!complete && <Link to="/admin/setup" className="btn btn-sm"><Icon name="sparkle" size={14} />Guided setup</Link>}
        <button type="button" className="icon-btn" aria-label="Hide setup guide" onClick={() => { localStorage.setItem(HIDE_KEY, '1'); setHidden(true); }}>
          <Icon name="close" size={18} />
        </button>
      </header>
      <ol className="setup-steps">
        {data.steps.map((s, i) => (
          <li key={s.id} className="setup-step" data-done={s.done || undefined} data-next={s === next || undefined} style={{ '--i': i } as React.CSSProperties}>
            <span className="setup-check" aria-hidden="true">{s.done ? <Icon name="check" size={14} strokeWidth={3} /> : i + 1}</span>
            <div className="setup-text">
              <strong>{s.title}</strong>
              <span className="small muted">{s.body}</span>
            </div>
            {!s.done && (
              <Link to={s.to} className={`btn btn-sm ${s === next ? '' : 'btn-outline'}`}>
                {s.action}
                <Icon name="arrowRight" size={14} />
              </Link>
            )}
          </li>
        ))}
      </ol>
      <footer className="setup-share">
        <span className="small"><Icon name="globe" size={14} /> Your store link: <a href={url} target="_blank" rel="noreferrer"><strong>{url.replace(/^https?:\/\//, '')}</strong></a></span>
        <span className="cluster" style={{ '--cluster-gap': '6px' } as React.CSSProperties}>
          <button type="button" className="btn btn-sm btn-outline" onClick={copy}><Icon name="clipboard" size={14} />Copy link</button>
          <a className="btn btn-sm btn-outline" href={share} target="_blank" rel="noreferrer"><Icon name="message" size={14} />Share on WhatsApp</a>
        </span>
      </footer>
    </section>
  );
}
