import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';

export type AdminAlertKind = 'otp_quota' | 'otp_failure' | 'whatsapp' | 'payment' | 'database' | 'auth' | 'push' | 'service' | 'safety';

/** Rings the admin's red bell. Never throws: an alert must not break the job that raised it. */
export async function raiseAdminAlert(db: SupabaseClient<Database>, kind: AdminAlertKind, key: string, te: string, en: string, details?: string) {
  try {
    await db.rpc('raise_admin_alert', { _kind: kind, _key: `${kind}:${key}`, _te: te, _en: en, _details: details?.slice(0, 1000) ?? '' });
  } catch (error) {
    console.error('admin alert failed', error instanceof Error ? error.message : error);
  }
}

export const errorText = (error: unknown) => error instanceof Error ? error.message : typeof error === 'object' && error && 'message' in error ? String((error as { message: unknown }).message) : String(error);
