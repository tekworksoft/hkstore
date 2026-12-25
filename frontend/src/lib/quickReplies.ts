export interface QuickReply {
  id: string;
  title: string;
  body: string;
}

export const DEFAULT_QUICK_REPLIES: QuickReply[] = [
  { id: 'thanks', title: 'Thank you', body: 'Salam {name}, thank you for your message. We will get back to you shortly.' },
  { id: 'delivery', title: 'Delivery time', body: 'Salam {name}, delivery takes 2 to 4 working days in major cities and up to 6 days elsewhere.' },
  { id: 'payment', title: 'How to pay', body: 'You can pay cash on delivery, or by JazzCash, Easypaisa or bank transfer. The account details are shown on your order page after checkout.' },
  { id: 'exchange', title: 'Exchange policy', body: 'You can exchange unused items within 7 days of delivery. Please keep the tags on and share your order number.' },
];

export function fillReply(body: string, name?: string | null) {
  const first = (name ?? '').trim().split(/\s+/)[0] ?? '';
  return body.replace(/\{name\}/g, first).replace(/\s+,/g, ',').replace(/ {2,}/g, ' ').trim();
}
