// The `.js` extension is required: Vercel runs these functions as plain ES modules.
import { supabaseAdmin } from './send-whatsapp.js';

type KeepAliveResult = { code: number; body: { status: 'active' | 'error'; timestamp: string } };

/**
 * `/api/keep-alive`: one tiny read (`profiles.id`, 1 row) so Supabase sees activity and does not pause the project
 * after 7 idle days. Returns no data from the table, only that the database answered.
 */
export async function keepAlive(): Promise<KeepAliveResult> {
  const timestamp = new Date().toISOString();
  const db = supabaseAdmin();
  if (!db) return { code: 503, body: { status: 'error', timestamp } };
  const { error } = await db.from('profiles').select('id').limit(1);
  if (error) {
    console.error('[keep-alive] database query failed', error.message);
    return { code: 503, body: { status: 'error', timestamp } };
  }
  return { code: 200, body: { status: 'active', timestamp } };
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.status(405).json({ error: 'Method not allowed' });
  const { code, body } = await keepAlive();
  res.setHeader('Cache-Control', 'no-store');
  return res.status(code).json(body);
}
