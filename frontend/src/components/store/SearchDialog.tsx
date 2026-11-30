import { useQuery } from '@tanstack/react-query';
import { FormEvent, useDeferredValue, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { api } from '@/lib/api';
import { money } from '@/lib/format';
import { ProductImage } from '../ui/Display';
import { Icon } from '../ui/Icon';
import { Modal } from '../ui/Overlay';

interface Suggestion {
  id: string;
  slug: string;
  title: string;
  price: number;
  image: string | null;
}

const POPULAR = ['Merino', 'Leather', 'Wallet', 'Outerwear', 'Gift'];

export function SearchDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [active, setActive] = useState(-1);
  const deferred = useDeferredValue(q.trim());
  const navigate = useNavigate();

  const { data = [], isFetching } = useQuery({
    queryKey: ['suggest', deferred],
    queryFn: ({ signal }) => api<Suggestion[]>('/catalog/suggest', { query: { q: deferred }, signal }),
    enabled: deferred.length >= 2,
    staleTime: 60_000,
  });

  useEffect(() => {
    if (!open) {
      setQ('');
      setActive(-1);
    }
  }, [open]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (active >= 0 && data[active]) navigate(`/products/${data[active].slug}`);
    else if (q.trim()) navigate(`/search?q=${encodeURIComponent(q.trim())}`);
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title="Search the store" width={640}>
      <form onSubmit={submit} role="search" className="search-panel">
        <div style={{ position: 'relative' }}>
          <Icon name="search" style={{ position: 'absolute', left: 14, top: 13, color: 'var(--muted)' }} />
          <input
            className="input"
            style={{ paddingLeft: 44 }}
            type="search"
            placeholder="Search for jackets, wallets, gifts…"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setActive(-1);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActive((i) => Math.min(i + 1, data.length - 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActive((i) => Math.max(i - 1, -1));
              }
            }}
            aria-label="Search products"
            aria-controls="search-suggestions"
            aria-activedescendant={active >= 0 ? `suggestion-${active}` : undefined}
            autoComplete="off"
            data-autofocus
          />
        </div>
      </form>
      {deferred.length < 2 ? (
        <div className="stack" style={{ marginTop: 20 }}>
          <span className="eyebrow">Popular searches</span>
          <div className="cluster">
            {POPULAR.map((term) => (
              <Link key={term} className="chip" to={`/search?q=${encodeURIComponent(term)}`} onClick={onClose}>
                {term}
              </Link>
            ))}
          </div>
        </div>
      ) : (
        <div className="search-results" id="search-suggestions" role="listbox" aria-busy={isFetching}>
          {data.map((item, i) => (
            <Link key={item.id} id={`suggestion-${i}`} role="option" aria-selected={i === active} className="search-result" to={`/products/${item.slug}`} onClick={onClose}>
              <ProductImage image={item.image ? { url: item.image, alt: item.title } : null} seed={item.slug} title={item.title} sizes="48px" />
              <span className="truncate" style={{ fontWeight: 600 }}>{item.title}</span>
              <span className="small tabular">{money(item.price)}</span>
            </Link>
          ))}
          {!isFetching && data.length === 0 && <p className="muted small" style={{ padding: 8 }}>No matches yet. Press Enter to search everything.</p>}
          {data.length > 0 && (
            <Link className="btn btn-outline btn-sm" style={{ marginTop: 12, alignSelf: 'flex-start' }} to={`/search?q=${encodeURIComponent(deferred)}`} onClick={onClose}>
              See all results for “{deferred}”
            </Link>
          )}
        </div>
      )}
    </Modal>
  );
}
