import { storeHeaders, tenant } from './tenant';

const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:4000').replace(/\/$/, '');
const CART_KEY = `hk.cart.${tenant.previewSlug ?? tenant.host}`;

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

type Primitive = string | number | boolean | null | undefined;

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Record<string, Primitive | Primitive[]>;
  signal?: AbortSignal;
  raw?: boolean;
}

let tokenGetter: () => Promise<string | null> = async () => null;

export function setTokenGetter(getter: () => Promise<string | null>) {
  tokenGetter = getter;
}

export const cartToken = {
  get: () => safeStorage(() => localStorage.getItem(CART_KEY)),
  set: (token: string | null) => safeStorage(() => (token ? localStorage.setItem(CART_KEY, token) : localStorage.removeItem(CART_KEY))),
};

function safeStorage<T>(fn: () => T): T | null {
  try {
    return fn();
  } catch {
    return null;
  }
}

export function buildQuery(query?: RequestOptions['query']) {
  if (!query) return '';
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '' || value === false) continue;
    params.set(key, Array.isArray(value) ? value.filter((v) => v !== undefined && v !== null).join(',') : String(value));
  }
  const text = params.toString();
  return text ? `?${text}` : '';
}

function messageFrom(body: any, status: number) {
  const message = Array.isArray(body?.message) ? body.message[0] : body?.message;
  if (typeof message === 'string' && message) return message.charAt(0).toUpperCase() + message.slice(1);
  if (status === 423) return 'This store is not open right now.';
  if (status === 0) return 'We could not reach the store. Check your connection and try again.';
  if (status >= 500) return 'Something went wrong on our side. Please try again.';
  return 'The request could not be completed.';
}

export async function api<T = unknown>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { accept: 'application/json', ...storeHeaders() };
  const token = await tokenGetter();
  if (token) headers.authorization = `Bearer ${token}`;
  const cart = cartToken.get();
  if (cart) headers['x-cart-token'] = cart;

  let body: BodyInit | undefined;
  if (options.body instanceof FormData) body = options.body;
  else if (options.body !== undefined) {
    headers['content-type'] = 'application/json';
    body = JSON.stringify(options.body);
  }

  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}${buildQuery(options.query)}`, { method: options.method ?? 'GET', headers, body, signal: options.signal });
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    throw new ApiError(messageFrom(null, 0), 0);
  }

  if (options.raw) {
    if (!response.ok) throw new ApiError(messageFrom(await response.json().catch(() => null), response.status), response.status);
    return response as unknown as T;
  }
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(messageFrom(data, response.status), response.status, data?.details);
  return data as T;
}

export async function downloadFile(path: string, fallbackName: string) {
  const response = await api<Response>(path, { raw: true });
  const blob = await response.blob();
  const name = response.headers.get('content-disposition')?.match(/filename="([^"]+)"/)?.[1] ?? fallbackName;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const apiUrl = API_URL;
