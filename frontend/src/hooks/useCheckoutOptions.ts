import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { PaymentAccount } from '@/lib/types';

export interface CheckoutOptions {
  shippingMethods: { id: string; name: string; description: string | null; rate: number; free_over: number | null; min_days: number; max_days: number; countries: string[] }[];
  paymentProviders: { id: string; label: string; redirects: boolean }[];
  paymentMethods?: { id: string; label: string; transfer: boolean; accounts: PaymentAccount[] }[];
  guestCheckout: boolean;
  currency: string;
}

export function useCheckoutOptions() {
  return useQuery({ queryKey: ['checkout-options'], queryFn: () => api<CheckoutOptions>('/checkout/options'), staleTime: 10 * 60_000 });
}

export function useFreeShippingThreshold() {
  const { data } = useCheckoutOptions();
  const thresholds = (data?.shippingMethods ?? []).map((m) => m.free_over).filter((v): v is number => typeof v === 'number');
  return thresholds.length ? Math.min(...thresholds) : null;
}
