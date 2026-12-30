export function invoiceNumber(orderNumber: number) {
  return `INV-${String(orderNumber).padStart(5, '0')}`;
}
