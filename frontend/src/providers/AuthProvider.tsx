import type { Session } from '@supabase/supabase-js';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, cartToken, setTokenGetter } from '@/lib/api';
import { authConfigured, getSupabase, requireSupabase } from '@/lib/supabase';
import { Profile } from '@/lib/types';
import { isPlatform, STORE_BASE, storeKey, useActiveStore } from '@/lib/tenant';

interface AuthContextValue {
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  isStaff: boolean;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, fullName: string, next?: string) => Promise<{ needsConfirmation: boolean; alreadyRegistered: boolean }>;
  resendConfirmation: (email: string, next?: string) => Promise<void>;
  signOut: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  updatePassword: (password: string) => Promise<void>;
  verifyEmailLink: (tokenHash: string, type: 'signup' | 'email' | 'recovery' | 'invite' | 'magiclink' | 'email_change') => Promise<void>;
  refreshProfile: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [initializing, setInitializing] = useState(authConfigured);
  const queryClient = useQueryClient();

  useEffect(() => {
    const pending = getSupabase();
    if (!pending) return;
    let active = true;
    let unsubscribe: (() => void) | undefined;
    pending.then(async (sb) => {
      if (!active) return;
      setTokenGetter(async () => (await sb.auth.getSession()).data.session?.access_token ?? null);
      const { data } = await sb.auth.getSession();
      if (!active) return;
      setSession(data.session);
      setInitializing(false);
      const listener = sb.auth.onAuthStateChange((event, next) => {
        setSession(next);
        if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') {
          queryClient.invalidateQueries({ queryKey: ['cart'] });
          queryClient.removeQueries({ queryKey: ['account'] });
          queryClient.removeQueries({ queryKey: ['admin'] });
        }
      });
      unsubscribe = () => listener.data.subscription.unsubscribe();
    }).catch(() => setInitializing(false));
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [queryClient]);

  const userId = session?.user.id;
  const active = useActiveStore();
  const profileQuery = useQuery({
    queryKey: ['account', 'me', userId, storeKey(), active],
    queryFn: () => api<Profile>('/account/me'),
    enabled: Boolean(userId),
    staleTime: 60_000,
    retry: 1,
  });

  const mergeCart = useCallback(async () => {
    if (!cartToken.get()) return;
    try {
      await api('/cart/merge', { method: 'POST' });
      cartToken.set(null);
      queryClient.invalidateQueries({ queryKey: ['cart'] });
    } catch {
      return;
    }
  }, [queryClient]);

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await (await requireSupabase()).auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message === 'Invalid login credentials' ? 'That email and password do not match an account.' : error.message);
    await mergeCart();
  }, [mergeCart]);

  const redirectFor = (next?: string) => `${window.location.origin}${STORE_BASE}/auth/confirm?next=${encodeURIComponent(next && next.startsWith('/') && !next.startsWith('//') ? next : isPlatform ? '/stores' : '/account')}`;

  const signUp = useCallback(async (email: string, password: string, fullName: string, next?: string) => {
    const { data, error } = await (await requireSupabase()).auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName }, emailRedirectTo: redirectFor(next) },
    });
    if (error) throw new Error(error.message);
    if (data.session) await mergeCart();
    const alreadyRegistered = Boolean(data.user && !data.session && (data.user.identities?.length ?? 0) === 0);
    return { needsConfirmation: !data.session && !alreadyRegistered, alreadyRegistered };
  }, [mergeCart]);

  const resendConfirmation = useCallback(async (email: string, next?: string) => {
    const { error } = await (await requireSupabase()).auth.resend({ type: 'signup', email, options: { emailRedirectTo: redirectFor(next) } });
    if (error) throw new Error(error.message);
  }, []);

  const signOut = useCallback(async () => {
    await (await getSupabase())?.auth.signOut();
    cartToken.set(null);
    queryClient.clear();
  }, [queryClient]);

  const sendPasswordReset = useCallback(async (email: string) => {
    const { error } = await (await requireSupabase()).auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}${STORE_BASE}/reset-password?via=email` });
    if (error) throw new Error(error.message);
  }, []);

  const updatePassword = useCallback(async (password: string) => {
    const { error } = await (await requireSupabase()).auth.updateUser({ password });
    if (error) throw new Error(error.message);
  }, []);

  const verifyEmailLink = useCallback(async (tokenHash: string, type: 'signup' | 'email' | 'recovery' | 'invite' | 'magiclink' | 'email_change') => {
    const { error } = await (await requireSupabase()).auth.verifyOtp({ token_hash: tokenHash, type });
    if (error) throw new Error(/expired|invalid/i.test(error.message) ? 'This link has expired or was already used. Request a new one below.' : error.message);
  }, []);

  const value = useMemo<AuthContextValue>(() => {
    const profile = profileQuery.data ?? null;
    return {
      session,
      profile,
      loading: initializing || (Boolean(userId) && profileQuery.isPending),
      isStaff: profile?.role === 'staff' || profile?.role === 'admin',
      isAdmin: profile?.role === 'admin',
      isSuperAdmin: profile?.platform_role === 'super_admin',
      signIn,
      signUp,
      resendConfirmation,
      signOut,
      sendPasswordReset,
      updatePassword,
      verifyEmailLink,
      refreshProfile: () => void profileQuery.refetch(),
    };
  }, [session, profileQuery, initializing, userId, signIn, signUp, signOut, sendPasswordReset, updatePassword]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
