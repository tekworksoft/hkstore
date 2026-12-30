import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ReactNode, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Option } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Feedback';
import { Icon } from '@/components/ui/Icon';
import { api, RequestOptions } from '@/lib/api';
import { Page } from '@/lib/types';
import { AreaKey, canOpen } from '@/lib/areas';
import { useActiveStore } from '@/lib/tenant';
import { useAuth } from '@/providers/AuthProvider';

export function AdminPageHead({ title, description, actions, back }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; back?: ReactNode }) {
  return (
    <header className="admin-page-head">
      <div className="stack" style={{ '--stack-gap': '6px' } as React.CSSProperties}>
        {back}
        <h1>{title}</h1>
        {description && <p className="muted small">{description}</p>}
      </div>
      {actions && <div className="cluster">{actions}</div>}
    </header>
  );
}

export function useListParams(defaults: Record<string, string> = {}) {
  const [params, setParams] = useSearchParams();
  const get = (key: string) => params.get(key) ?? defaults[key] ?? '';
  const set = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) (v === null || v === '' ? next.delete(k) : next.set(k, v));
    if (!('page' in patch)) next.delete('page');
    setParams(next, { replace: true });
  };
  const query: Record<string, string> = { ...defaults };
  params.forEach((v, k) => (query[k] = v));
  const page = Number(query.page ?? 1);
  const toggleSort = (key: string) => set({ sort: key, direction: get('sort') === key && get('direction') !== 'asc' ? 'asc' : 'desc', page: null });
  return { query, get, set, page, toggleSort, sort: { key: get('sort') || undefined, direction: (get('direction') || 'desc') as 'asc' | 'desc' } };
}

export function useAdminList<T>(endpoint: string, query: Record<string, string>, pageSize = 25) {
  return useQuery({
    queryKey: ['admin', endpoint, query, pageSize],
    queryFn: () => api<Page<T>>(endpoint, { query: { pageSize, ...query } }),
    placeholderData: keepPreviousData,
  });
}

export function useAdminMutation<TVars = unknown, TResult = unknown>(
  request: (vars: TVars) => { path: string; method: NonNullable<RequestOptions['method']>; body?: unknown },
  { success, invalidate = [], onSuccess }: { success?: string | ((r: TResult) => string); invalidate?: string[]; onSuccess?: (result: TResult, vars: TVars) => void } = {},
) {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: (vars: TVars) => {
      const r = request(vars);
      return api<TResult>(r.path, { method: r.method, body: r.body });
    },
    onSuccess: (result, vars) => {
      for (const key of invalidate) queryClient.invalidateQueries({ queryKey: ['admin', key] });
      if (success) toast(typeof success === 'function' ? success(result) : success);
      onSuccess?.(result, vars);
    },
    onError: (error: Error) => toast(error.message, 'error'),
  });
}

export function SearchInput({ value, onChange, placeholder = 'Search' }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  useEffect(() => {
    if (text === value) return;
    const t = setTimeout(() => onChange(text), 300);
    return () => clearTimeout(t);
  }, [text]);
  return (
    <div className="search">
      <Icon name="search" size={16} />
      <input className="input input-sm" type="search" placeholder={placeholder} aria-label={placeholder} value={text} onChange={(e) => setText(e.target.value)} />
    </div>
  );
}

export function FilterSelect({ label, value, options, onChange }: { label: string; value: string; options: Option[]; onChange: (v: string) => void }) {
  return (
    <select className="select" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{label}: all</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  );
}

export function useOptions(endpoint: string, labelKey = 'name') {
  const { data } = useQuery({
    queryKey: ['admin', endpoint, 'options'],
    queryFn: () => api<Page<Record<string, any>>>(endpoint, { query: { pageSize: 100 } }),
    staleTime: 60_000,
  });
  return (data?.items ?? []).map((r) => ({ value: String(r.id), label: String(r[labelKey]) }));
}

export const statusOptions = (values: string[]) => values.map((v) => ({ value: v, label: v.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()) }));

export function useStaffAccess() {
  const { isAdmin, profile } = useAuth();
  const slug = useActiveStore();
  const permissions = isAdmin ? null : profile?.stores.find((s) => s.slug === slug)?.permissions ?? null;
  return { permissions, can: (area: AreaKey) => canOpen(permissions, area) };
}
