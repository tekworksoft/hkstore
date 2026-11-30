import { api } from './api';

const SESSION_KEY = 'halkon.session';

function sessionId() {
  try {
    let id = sessionStorage.getItem(SESSION_KEY);
    if (!id) {
      id = crypto.randomUUID();
      sessionStorage.setItem(SESSION_KEY, id);
    }
    return id;
  } catch {
    return null;
  }
}

export function track(type: 'page_view' | 'product_view' | 'add_to_cart' | 'checkout_start', productId?: string) {
  const id = sessionId();
  if (!id || navigator.webdriver) return;
  api('/events', { method: 'POST', body: { sessionId: id, type, productId } }).catch(() => undefined);
}
