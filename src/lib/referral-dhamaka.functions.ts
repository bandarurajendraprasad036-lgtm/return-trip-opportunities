import { createServerFn } from '@tanstack/react-start';
import { createClient } from '@supabase/supabase-js';
import type { ReferralBoard } from '@/lib/growth-offers';

type RawRow = { rank: number; count: number; name: string; place: string; mobile_last4: string; photo_path: string };

/** Public live top 10. Photos are signed briefly only for the paths the consent-checked board returns. */
export const getReferralDhamaka = createServerFn({ method: 'GET' }).handler(async (): Promise<ReferralBoard> => {
  const key = process.env['SUPABASE_PUBLISHABLE_KEY'];
  const url = process.env['SUPABASE_URL'];
  if (!key || !url) throw new Error('BOARD_UNAVAILABLE');
  const client = createClient(url, key, { auth: { persistSession: false }, global: { fetch: (input, init) => {
    const headers = new Headers(init?.headers);
    if (key.startsWith('sb_') && headers.get('Authorization') === `Bearer ${key}`) headers.delete('Authorization');
    headers.set('apikey', key);
    return fetch(input, { ...init, headers });
  } } });
  const result = await client.rpc('referral_dhamaka_board');
  if (result.error) throw new Error('BOARD_UNAVAILABLE');
  const board = result.data as unknown as { enabled: boolean; participants: number; rows: RawRow[] };
  if (!board.rows.length) return { enabled: board.enabled, participants: board.participants, rows: [] };
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const publicBase = import.meta.env['VITE_SUPABASE_URL'] as string | undefined;
  const rows = await Promise.all(board.rows.map(async ({ photo_path, ...row }) => {
    if (!photo_path) return { ...row, photo: '' };
    const signed = await supabaseAdmin.storage.from('profile-photos').createSignedUrl(photo_path, 900);
    const photo = signed.data?.signedUrl ?? '';
    return { ...row, photo: publicBase ? photo.replace(url, publicBase) : photo };
  }));
  return { enabled: board.enabled, participants: board.participants, rows };
});
