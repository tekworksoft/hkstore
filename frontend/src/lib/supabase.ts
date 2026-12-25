import type { SupabaseClient } from '@supabase/supabase-js';
import { isDesignPreview } from './tenant';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const authConfigured = Boolean(url && key);

let client: Promise<SupabaseClient> | null = null;

export function getSupabase(): Promise<SupabaseClient> | null {
  if (!authConfigured) return null;
  client ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(url!, key!, { auth: { persistSession: !isDesignPreview, autoRefreshToken: !isDesignPreview, detectSessionInUrl: !isDesignPreview, flowType: 'pkce' } }),
  );
  return client;
}

export async function requireSupabase() {
  const pending = getSupabase();
  if (!pending) throw new Error('Sign-in is not configured for this environment.');
  return pending;
}
