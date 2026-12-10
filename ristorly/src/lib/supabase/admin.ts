import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { getPublicEnv, getServiceRoleKey } from '@/lib/env';

// Bypasses RLS. Import ONLY from trusted server code (webhooks, jobs, platform admin).
// The 'server-only' import makes the build fail if this reaches a client component.
export function createAdminClient() {
  return createClient(getPublicEnv().NEXT_PUBLIC_SUPABASE_URL, getServiceRoleKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
