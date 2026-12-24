import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, ReactNode, useCallback, useContext, useMemo, useState } from 'react';
import { track } from '@/lib/analytics';
import { api, cartToken } from '@/lib/api';
import { Cart } from '@/lib/types';
import { useToast } from '@/components/ui/Feedback';
import { useAuth } from './AuthProvider';
import { useStore } from './StoreProvider';
import { isPlatform } from '@/lib/tenant';

interface CartContextValue {
  cart: Cart | undefined;
  count: number;
  loading: boolean;
  open: boolean;
  setOpen: (open: boolean) => void;
  add: (variantId: string, quantity?: number, productId?: string) => Promise<void>;
  update: (variantId: string, quantity: number) => Promise<void>;
  remove: (variantId: string) => Promise<void>;
  applyDiscount: (code: string) => Promise<void>;
  removeDiscount: () => Promise<void>;
  pending: boolean;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const { session, isStaff } = useAuth();
  const { store } = useStore();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const key = ['cart', session?.user.id ?? 'guest'];

  const query = useQuery({
    queryKey: key,
    queryFn: () => api<Cart>('/cart'),
    staleTime: 30_000,
    enabled: !isPlatform && Boolean(store) && (store!.status === 'active' || isStaff),
  });

  const mutation = useMutation({
    mutationFn: (request: { path: string; method: 'POST' | 'PATCH' | 'DELETE' | 'PUT'; body?: unknown }) => api<Cart>(request.path, { method: request.method, body: request.body }),
    onSuccess: (cart) => {
      if (cart.token && !session) cartToken.set(cart.token);
      queryClient.setQueryData(key, cart);
    },
  });

  const run = useCallback(
    async (request: Parameters<typeof mutation.mutateAsync>[0], success?: string) => {
      try {
        await mutation.mutateAsync(request);
        if (success) toast(success);
      } catch (error) {
        toast((error as Error).message, 'error');
        throw error;
      }
    },
    [mutation, toast],
  );

  const value = useMemo<CartContextValue>(
    () => ({
      cart: query.data,
      count: query.data?.itemCount ?? 0,
      loading: query.isPending,
      open,
      setOpen,
      pending: mutation.isPending,
      add: async (variantId, quantity = 1, productId) => {
        await run({ path: '/cart/items', method: 'POST', body: { variantId, quantity } });
        track('add_to_cart', productId);
        setOpen(true);
      },
      update: (variantId, quantity) => run({ path: `/cart/items/${variantId}`, method: 'PATCH', body: { quantity } }),
      remove: (variantId) => run({ path: `/cart/items/${variantId}`, method: 'DELETE' }, 'Removed from your bag'),
      applyDiscount: (code) => run({ path: '/cart/discount', method: 'PUT', body: { code } }, 'Discount applied'),
      removeDiscount: () => run({ path: '/cart/discount', method: 'DELETE' }),
    }),
    [query.data, query.isPending, open, mutation.isPending, run],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}
