import { createServerFn } from '@tanstack/react-start';
import { getRequest } from '@tanstack/react-start/server';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import type { Database } from '@/integrations/supabase/types';
import type { AwardBoard, AwardLeader, AwardProfile } from '@/lib/awards';

/** Guests read the board anonymously; a signed-in caller's own token adds their rank. */
function boardClient() {
  const key = process.env['SUPABASE_PUBLISHABLE_KEY'];
  const url = process.env['SUPABASE_URL'];
  if (!key || !url) throw new Error('విజేతల పట్టిక తెరుచుకోలేదు');
  const auth = getRequest()?.headers.get('authorization') ?? '';
  const token = auth.startsWith('Bearer ') && auth.slice(7).split('.').length === 3 ? auth.slice(7) : '';
  return { url, client: createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (key.startsWith('sb_') && headers.get('Authorization') === `Bearer ${key}`) headers.delete('Authorization');
        headers.set('apikey', key);
        return fetch(input, { ...init, headers });
      },
    },
  }) };
}

// Paths reaching here come only from the database's consent-checked projection.
async function signPhoto(url: string, path: string | null | undefined) {
  if (!path) return '';
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const signed = await supabaseAdmin.storage.from('service-photos').createSignedUrl(path, 600);
  return signed.data?.signedUrl.replace(url, import.meta.env['VITE_SUPABASE_URL']) ?? '';
}

const scope = z.enum(['TG', 'AP', 'OTHER', 'ALL']);

export const getAwardBoard = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.object({ category: z.string().regex(/^[a-z][a-z0-9_]{1,39}$/), state: scope }).strict().parse(data))
  .handler(async ({ data }): Promise<AwardBoard> => {
    const { client, url } = boardClient();
    const result = await client.rpc('award_board', { _category: data.category, _state: data.state });
    if (result.error) throw new Error('విజేతల పట్టిక తెరుచుకోలేదు');
    const board = result.data as unknown as Omit<AwardBoard, 'rows'> & { rows: (AwardBoard['rows'][number] & { photo_path: string })[] };
    return { ...board, rows: await Promise.all(board.rows.map(async ({ photo_path, ...row }) => ({ ...row, photo: await signPhoto(url, photo_path) }))) };
  });

export const getAwardLeaders = createServerFn({ method: 'GET' }).handler(async (): Promise<AwardLeader[]> => {
  const { client } = boardClient();
  const result = await client.rpc('award_leaders');
  if (result.error) throw new Error('విజేతల పట్టిక తెరుచుకోలేదు');
  return result.data as unknown as AwardLeader[];
});

export const getAwardProfile = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.object({ userId: z.string().uuid() }).strict().parse(data))
  .handler(async ({ data }): Promise<AwardProfile | null> => {
    const { client, url } = boardClient();
    const result = await client.rpc('award_profile', { _uid: data.userId });
    if (result.error) throw new Error('ప్రొఫైల్ తెరుచుకోలేదు');
    if (!result.data) return null;
    const { photo_path, ...profile } = result.data as unknown as AwardProfile & { photo_path: string };
    return { ...profile, photo: await signPhoto(url, photo_path) };
  });

export type AwardOverallLeader = { user_id: string; name: string; score: number; category: string; state: string };
export const getAwardOverallLeader = createServerFn({ method: 'GET' }).handler(async (): Promise<AwardOverallLeader | null> => {
  const { client } = boardClient();
  const result = await client.rpc('award_overall_leader');
  if (result.error) throw new Error('విజేతల పట్టిక తెరుచుకోలేదు');
  return (result.data as unknown as AwardOverallLeader | null) ?? null;
});

export const getAwardVoters = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.object({ userId: z.string().uuid() }).strict().parse(data))
  .handler(async ({ data }): Promise<{ name: string; voted_at: string }[]> => {
    const { client } = boardClient();
    const result = await client.rpc('award_voters', { _nominee: data.userId });
    if (result.error) throw new Error('ఓటర్ల జాబితా తెరుచుకోలేదు');
    return result.data ?? [];
  });
