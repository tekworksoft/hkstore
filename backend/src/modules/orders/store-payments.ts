export type TransferType = 'bank' | 'easypaisa' | 'jazzcash';

export interface StorePaymentAccount {
  id: string;
  type: TransferType;
  title?: string;
  accountName?: string;
  accountNumber?: string;
  iban?: string;
  bank?: string;
}

export interface StorePaymentSettings {
  cod?: boolean;
  accounts?: StorePaymentAccount[];
}

export const TRANSFER_LABELS: Record<TransferType, string> = { bank: 'Bank transfer', easypaisa: 'Easypaisa', jazzcash: 'JazzCash' };
export const TRANSFER_TYPES = Object.keys(TRANSFER_LABELS) as TransferType[];

export function paymentMethodsFor(settings: StorePaymentSettings, codLabel: string) {
  const accounts = (settings.accounts ?? []).filter((a) => TRANSFER_TYPES.includes(a.type) && (a.accountNumber || a.iban));
  const methods: { id: string; label: string; transfer: boolean; accounts: StorePaymentAccount[] }[] = [];
  if (settings.cod !== false || !accounts.length) methods.push({ id: 'cod', label: codLabel, transfer: false, accounts: [] });
  for (const type of TRANSFER_TYPES) {
    const list = accounts.filter((a) => a.type === type);
    if (list.length) methods.push({ id: type, label: TRANSFER_LABELS[type], transfer: true, accounts: list });
  }
  return methods;
}
