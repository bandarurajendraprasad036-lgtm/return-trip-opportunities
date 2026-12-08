// Server-only Supabase client. Never import from browser code.
import { createClient } from '@supabase/supabase-js';
import type { Database } from './types';

const SUPABASE_URL = process.env['VITE_SUPABASE_URL'] || process.env['SUPABASE_URL'];
const SUPABASE_KEY = process.env['VITE_SUPABASE_PUBLISHABLE_KEY'] || process.env['SUPABASE_SERVICE_ROLE_KEY'];

if (!SUPABASE_URL || !SUPABASE_KEY) {
  const missing = [
    ...(!SUPABASE_URL ? ['VITE_SUPABASE_URL (or SUPABASE_URL)'] : []),
    ...(!SUPABASE_KEY ? ['VITE_SUPABASE_PUBLISHABLE_KEY (or SUPABASE_SERVICE_ROLE_KEY)'] : []),
  ];
  throw new Error(`Missing Supabase environment variable(s): ${missing.join(', ')}`);
}

export const supabaseAdmin = createClient<Database>(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
});
