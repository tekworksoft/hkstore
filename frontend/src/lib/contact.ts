export function whatsappLink(phone: string | null | undefined, text?: string) {
  if (!phone) return null;
  let digits = phone.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  else if (digits.startsWith('0') && digits.length === 11) digits = `92${digits.slice(1)}`;
  if (digits.length < 10) return null;
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}

export function customerTier(orders: number, spent: number) {
  if (orders >= 5 || spent >= 50000) return { key: 'vip', label: 'VIP' };
  if (orders >= 2) return { key: 'repeat', label: 'Repeat' };
  if (orders === 1) return { key: 'new', label: 'New' };
  return { key: 'none', label: 'No orders' };
}
