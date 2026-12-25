import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { Alert, Skeleton } from './Feedback';

export function PrivateImage({ path, alt, className = 'receipt-view' }: { path: string; alt: string; className?: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let revoke: string | null = null;
    setUrl(null);
    setError(false);
    api<Response>(path, { raw: true })
      .then((r) => r.blob())
      .then((b) => setUrl((revoke = URL.createObjectURL(b))))
      .catch(() => setError(true));
    return () => {
      if (revoke) URL.revokeObjectURL(revoke);
    };
  }, [path]);
  if (error) return <Alert kind="warning">The image could not be loaded.</Alert>;
  if (!url) return <Skeleton height={220} radius={12} />;
  return <a href={url} target="_blank" rel="noreferrer" className={className}><img src={url} alt={alt} /></a>;
}
