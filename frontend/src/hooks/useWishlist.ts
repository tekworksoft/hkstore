import { appPath } from '@/lib/tenant';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { api } from '@/lib/api';
import { ProductCard } from '@/lib/types';
import { useToast } from '@/components/ui/Feedback';
import { useAuth } from '@/providers/AuthProvider';

export function useWishlist() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();
  const key = ['account', 'wishlist', session?.user.id];

  const query = useQuery({
    queryKey: key,
    queryFn: () => api<ProductCard[]>('/account/wishlist'),
    enabled: Boolean(session),
    staleTime: 60_000,
  });

  const ids = new Set((query.data ?? []).map((p) => p.id));

  const mutation = useMutation({
    mutationFn: ({ productId, add }: { productId: string; add: boolean }) => api(`/account/wishlist/${productId}`, { method: add ? 'PUT' : 'DELETE' }),
    onSuccess: (_, { add }) => {
      queryClient.invalidateQueries({ queryKey: key });
      toast(add ? 'Saved to your wishlist' : 'Removed from your wishlist');
    },
    onError: (error: Error) => toast(error.message, 'error'),
  });

  const toggle = (productId: string) => {
    if (!session) {
      navigate(`/login?next=${encodeURIComponent(appPath())}`);
      return;
    }
    mutation.mutate({ productId, add: !ids.has(productId) });
  };

  return { items: query.data ?? [], loading: query.isPending && Boolean(session), has: (id: string) => ids.has(id), toggle };
}
