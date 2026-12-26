import { useEffect } from 'react';
import { useRouteError } from 'react-router';
import { isStaleChunkError, reloadForUpdate } from '@/lib/staleBuild';
import { Icon } from './ui/Icon';

export function RouteError() {
  const error = useRouteError();
  const stale = isStaleChunkError(error);
  useEffect(() => {
    if (stale) reloadForUpdate();
  }, [stale]);
  return (
    <main className="route-error">
      <span className="two-step-icon"><Icon name={stale ? 'refresh' : 'alert'} size={26} /></span>
      <h1 className="h3">{stale ? 'A new version is ready' : 'Something went wrong'}</h1>
      <p className="muted">{stale ? 'We updated StoreKholo while this page was open. Reload to continue.' : 'Please reload the page. If it keeps happening, contact support.'}</p>
      <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>Reload</button>
    </main>
  );
}
