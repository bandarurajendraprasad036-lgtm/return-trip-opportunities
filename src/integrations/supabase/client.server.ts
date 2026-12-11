// Server-only Supabase admin client. Never import from browser code.
// This client always uses the service-role secret so trusted server handlers can
// perform writes that intentionally bypass table RLS after checking the caller.
import { createClient } from '@supabase/supabase-js';
import type { Database } from './types';

// The Vercel Supabase integration's URL must win: a stale VITE_SUPABASE_URL from the old host
// can still exist at runtime and would pair the new service key with the wrong project.
const SUPABASE_URL = process.env['NEXT_PUBLIC_SUPABASE_URL'] || process.env['SUPABASE_URL'] || process.env['VITE_SUPABASE_URL'];
const SUPABASE_SERVICE_ROLE_KEY = process.env['SUPABASE_SERVICE_ROLE_KEY'];

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  const missing = [
    ...(!SUPABASE_URL ? ['VITE_SUPABASE_URL (or SUPABASE_URL)'] : []),
    ...(!SUPABASE_SERVICE_ROLE_KEY ? ['SUPABASE_SERVICE_ROLE_KEY'] : []),
  ];
  throw new Error(`Missing Supabase environment variable(s): ${missing.join(', ')}`);
}

export const supabaseAdmin = createClient<Database>(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
});
