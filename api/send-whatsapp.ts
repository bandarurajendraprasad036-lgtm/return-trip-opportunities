import { createClient } from '@supabase/supabase-js';

const WASENDER_ENDPOINT = 'https://wasenderapi.com' + '/api/send-message';
// Each request sends a small chunk so it finishes well inside the function timeout; clients loop for more.
const CHUNK_SIZE = 5;
const SEND_GAP_MS = 3000;
const WELCOME_WINDOW_MS = 30 * 60 * 1000;
const CONTACTS_WINDOW_MS = 30 * 60 * 1000;
const MAX_ADMIN_MESSAGE = 1000;
const MOBILE = /^[6-9]\d{9}$/;

const WELCOME_MESSAGE =
  'గాయత్రి వన్‌కు స్వాగతం! మీ ఖాతా విజయవంతంగా నమోదైంది. 🙏\nWelcome to Gayatri One! Your account has been created successfully.\nhttps://www.gayatrione.com';
const CONTACT_MESSAGE =
  'నమస్కారం! మీకు తెలిసిన వారు మీ నంబర్‌ను గాయత్రి వన్‌లో సర్వీస్ ప్రొవైడర్‌గా సిఫార్సు చేశారు. పని అవకాశాల కోసం ఉచితంగా చేరండి.\nHello! Someone you know recommended you as a service provider on Gayatri One. Join free to get work opportunities.\nhttps://www.gayatrione.com';

type SendResult = { phone: string; ok: boolean; error?: string };

function supabaseAdmin() {
  const url = process.env['NEXT_PUBLIC_SUPABASE_URL'] || process.env['SUPABASE_URL'] || process.env['VITE_SUPABASE_URL'];
  const key = process.env['SUPABASE_SERVICE_ROLE_KEY'];
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function toIndianMobile(value: unknown): string | null {
  const digits = String(value ?? '').replace(/\D/g, '');
  const local = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
  return MOBILE.test(local) ? local : null;
}

async function sendOne(apiKey: string, mobile: string, text: string): Promise<SendResult> {
  const phone = `+91${mobile}`;
  try {
    const response = await fetch(WASENDER_ENDPOINT, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ to: phone, text }),
      signal: AbortSignal.timeout(15000),
    });
    if (response.ok) return { phone, ok: true };
    const detail = (await response.text().catch(() => '')).slice(0, 200);
    console.error('[send-whatsapp] provider rejected message', response.status, detail);
    return { phone, ok: false, error: `HTTP_${response.status}` };
  } catch (error) {
    console.error('[send-whatsapp] provider request failed', error instanceof Error ? error.message : error);
    return { phone, ok: false, error: 'NETWORK_ERROR' };
  }
}

async function sendAll(apiKey: string, mobiles: string[], text: string) {
  const results: SendResult[] = [];
  for (let i = 0; i < mobiles.length; i++) {
    results.push(await sendOne(apiKey, mobiles[i]!, text));
    if (i < mobiles.length - 1) await new Promise(resolve => setTimeout(resolve, SEND_GAP_MS));
  }
  return results;
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const apiKey = process.env['WASENDER_API_KEY'];
    const db = supabaseAdmin();
    if (!apiKey || !db) {
      console.error('[send-whatsapp] missing WASENDER_API_KEY or Supabase server credentials');
      return res.status(503).json({ error: 'WHATSAPP_NOT_CONFIGURED' });
    }

    const auth = String(req.headers?.authorization ?? '');
    const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
    if (!token) return res.status(401).json({ error: 'UNAUTHORIZED' });
    const { data: userData, error: userError } = await db.auth.getUser(token);
    const user = userData?.user;
    if (userError || !user) return res.status(401).json({ error: 'UNAUTHORIZED' });

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const type = body.type;

    if (type === 'welcome') {
      const { data: profile } = await db.from('profiles').select('phone, created_at').eq('id', user.id).maybeSingle();
      const createdAt = Date.parse(profile?.created_at ?? user.created_at ?? '');
      if (!Number.isFinite(createdAt) || Date.now() - createdAt > WELCOME_WINDOW_MS) {
        return res.status(200).json({ success: true, skipped: 'NOT_NEW_ACCOUNT', results: [] });
      }
      const mobile = toIndianMobile(profile?.phone) ?? toIndianMobile(user.phone);
      if (!mobile) return res.status(200).json({ success: true, skipped: 'NO_MOBILE', results: [] });
      const results = await sendAll(apiKey, [mobile], WELCOME_MESSAGE);
      return res.status(200).json({ success: results.every(r => r.ok), results });
    }

    if (type === 'provider_contacts') {
      const batchId = typeof body.batchId === 'string' ? body.batchId : '';
      const offset = Number.isInteger(body.offset) && body.offset >= 0 ? body.offset : 0;
      if (!/^[0-9a-f-]{36}$/i.test(batchId)) return res.status(400).json({ error: 'INVALID_BATCH' });

      const { data: batch } = await db
        .from('provider_contact_batches')
        .select('id, user_id, status, created_at')
        .eq('id', batchId)
        .maybeSingle();
      if (!batch || batch.user_id !== user.id) return res.status(404).json({ error: 'BATCH_NOT_FOUND' });
      if (batch.status !== 'pending' || Date.now() - Date.parse(batch.created_at) > CONTACTS_WINDOW_MS) {
        return res.status(200).json({ success: true, skipped: 'BATCH_CLOSED', results: [], nextOffset: null });
      }

      const { data: contacts, error: contactsError } = await db
        .from('provider_contacts')
        .select('mobile, consent_confirmed')
        .eq('batch_id', batchId)
        .eq('user_id', user.id)
        .order('id')
        .range(offset, offset + CHUNK_SIZE - 1);
      if (contactsError) throw contactsError;

      const mobiles = (contacts ?? [])
        .filter(c => c.consent_confirmed)
        .map(c => toIndianMobile(c.mobile))
        .filter((m): m is string => Boolean(m));
      const results = await sendAll(apiKey, mobiles, CONTACT_MESSAGE);
      const nextOffset = (contacts?.length ?? 0) === CHUNK_SIZE ? offset + CHUNK_SIZE : null;
      return res.status(200).json({ success: results.every(r => r.ok), results, nextOffset });
    }

    if (type === 'admin') {
      const { data: isAdmin, error: roleError } = await db.rpc('has_role', { _user_id: user.id, _role: 'admin' });
      if (roleError || isAdmin !== true) return res.status(403).json({ error: 'ADMIN_ONLY' });

      const message = typeof body.message === 'string' ? body.message.trim() : '';
      if (!message || message.length > MAX_ADMIN_MESSAGE) return res.status(400).json({ error: 'INVALID_MESSAGE' });
      const rawPhones: unknown[] = Array.isArray(body.phones) ? body.phones : [body.phones];
      if (rawPhones.length > CHUNK_SIZE) return res.status(400).json({ error: 'TOO_MANY_PHONES', max: CHUNK_SIZE });
      const mobiles = [...new Set(rawPhones.map(toIndianMobile).filter((m): m is string => Boolean(m)))];
      if (!mobiles.length) return res.status(400).json({ error: 'NO_VALID_PHONES' });

      const results = await sendAll(apiKey, mobiles, message);
      return res.status(200).json({ success: results.every(r => r.ok), results });
    }

    return res.status(400).json({ error: 'INVALID_TYPE' });
  } catch (error) {
    console.error('[send-whatsapp] unexpected failure', error instanceof Error ? error.message : error);
    return res.status(500).json({ error: 'Failed to send message' });
  }
}
