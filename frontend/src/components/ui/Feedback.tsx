import { createContext, ReactNode, useCallback, useContext, useState } from 'react';
import { Icon, IconName } from './Icon';

type ToastKind = 'info' | 'success' | 'error';

interface Toast {
  id: number;
  kind: ToastKind;
  message: string;
}

const ToastContext = createContext<(message: string, kind?: ToastKind) => void>(() => undefined);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((message: string, kind: ToastKind = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((list) => [...list.slice(-2), { id, kind, message }]);
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), kind === 'error' ? 6000 : 3500);
  }, []);
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.kind}`}>
            <Icon className="toast-icon" name={t.kind === 'error' ? 'alert' : t.kind === 'success' ? 'check' : 'info'} size={18} />
            <span>{t.message}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <span role="status" className="cluster muted">
      <span className="spinner" aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </span>
  );
}

export function PageLoader() {
  return (
    <div className="page-loader">
      <Spinner />
    </div>
  );
}

export function Skeleton({ width = '100%', height = 16, radius, style }: { width?: number | string; height?: number | string; radius?: number; style?: React.CSSProperties }) {
  return <span className="skeleton" style={{ display: 'block', width, height, borderRadius: radius, ...style }} aria-hidden="true" />;
}

export function EmptyState({ icon = 'inbox', title, children, action }: { icon?: IconName; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <Icon name={icon} size={24} />
      </div>
      <h3>{title}</h3>
      {children && <p style={{ maxWidth: 420 }}>{children}</p>}
      {action}
    </div>
  );
}

export function Alert({ kind = 'info', children }: { kind?: 'info' | 'danger' | 'success' | 'warning'; children: ReactNode }) {
  const icon: IconName = kind === 'danger' || kind === 'warning' ? 'alert' : kind === 'success' ? 'check' : 'info';
  return (
    <div className={`alert alert-${kind}`} role={kind === 'danger' ? 'alert' : undefined}>
      <Icon name={icon} size={18} style={{ flex: 'none', marginTop: 2 }} />
      <div>{children}</div>
    </div>
  );
}

export function ErrorState({ error, retry }: { error: unknown; retry?: () => void }) {
  const message = error instanceof Error ? error.message : 'Something went wrong.';
  return (
    <EmptyState icon="alert" title="We hit a snag" action={retry && <button className="btn btn-outline" onClick={retry}>Try again</button>}>
      {message}
    </EmptyState>
  );
}

const STATUS_TONES: Record<string, string> = {
  active: 'success', paid: 'success', delivered: 'success', approved: 'success', sent: 'success', confirmed: 'info', shipped: 'info',
  processing: 'info', packed: 'info', open: 'warning', pending: 'warning', unpaid: 'warning', draft: 'warning', queued: 'warning',
  partially_refunded: 'warning', unfulfilled: 'warning', cancelled: 'danger', failed: 'danger', rejected: 'danger', suspended: 'danger',
  refunded: 'danger', archived: '', closed: '', returned: 'danger', sending: 'info', submitted: 'warning', pending_payment: 'warning',
  pending_review: 'info', verified: 'info', logged: 'warning', stopped: 'danger', none: '', user: '', super_admin: 'info',
};

export function StatusBadge({ status, label }: { status: string | null | undefined; label?: string }) {
  if (!status) return null;
  const tone = STATUS_TONES[status] ?? '';
  return <span className={`badge badge-dot ${tone ? `badge-${tone}` : ''}`}>{label ? `${label}: ` : ''}{status.replace(/_/g, ' ')}</span>;
}
