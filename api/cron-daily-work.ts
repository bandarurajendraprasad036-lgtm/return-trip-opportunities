import { createHash, timingSafeEqual } from 'node:crypto';
// The `.js` extension is required: Vercel runs these functions as plain ES modules.
import { sendAll, supabaseAdmin } from './send-whatsapp.js';

const PER_RUN = 10;

/** Not subscribed: loving, hopeful, never threatening. */
export const NOT_SUBSCRIBED_MESSAGE =
  'అన్నయ్యా, ఈ రోజు నీ ఊరిలో నీ పనికి సంబంధించిన కొత్త ఇంటి పని వచ్చింది. నువ్వు చందా అయి ఉంటే, ఆ పని ముందు నీకే వచ్చేది. ఈ సారి వేరే వాళ్ళకి వెళ్ళిపోయింది. రేపటి పని నీదే అవ్వాలంటే, ఒక్కసారి గంట నొక్కు.\nhttps://www.gayatrione.com\n\n(ఈ మెసేజ్ అందిందని OK అని రిప్లై ఇవ్వండి. ఇవి వద్దంటే NO అని రిప్లై ఇవ్వండి.)';
/** Subscribed: the work is theirs; no promotional text. */
export const SUBSCRIBED_MESSAGE =
  'అన్నయ్యా, నీ ఊరిలో నీ పనికి సంబంధించిన కొత్త పని వచ్చింది. ఆ పని నీదే. వెంటనే మాట్లాడు.\nhttps://www.gayatrione.com\n\n(ఈ మెసేజ్ అందిందని OK అని రిప్లై ఇవ్వండి.)';

function authorized(header: unknown) {
  const secret = process.env['CRON_SECRET'];
  const token = /^Bearer ([^\s,]+)$/.exec(String(header ?? ''))?.[1];
  if (!secret || !token) return false;
  const digest = (value: string) => createHash('sha256').update(value, 'utf8').digest();
  return timingSafeEqual(digest(token), digest(secret));
}

/**
 * Daily 8 AM (IST) work alert. The database picks who is due (same town + same work as yesterday's new work,
 * one message per number per day, NO replies skipped, only between 08:00 and 09:00); this sends them through
 * the existing WaSender account. Called every minute by the database scheduler with `Bearer $CRON_SECRET`.
 */
export default async function handler(req: any, res: any) {
  if (req.method !== 'GET' && req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!process.env['CRON_SECRET']) return res.status(500).json({ error: 'CRON_NOT_CONFIGURED' });
  if (!authorized(req.headers?.authorization)) return res.status(401).json({ error: 'UNAUTHORIZED' });

  const apiKey = process.env['WASENDER_API_KEY'];
  const db = supabaseAdmin();
  if (!apiKey || !db) return res.status(503).json({ error: 'WHATSAPP_NOT_CONFIGURED' });

  try {
    const { data, error } = await db.rpc('claim_daily_work_alerts', { _size: PER_RUN });
    if (error) throw error;
    const due = (data ?? []) as { phone: string; subscribed: boolean }[];
    let sent = 0;
    for (const subscribed of [true, false]) {
      const phones = due.filter(row => row.subscribed === subscribed).map(row => row.phone);
      if (!phones.length) continue;
      const results = await sendAll(apiKey, phones, subscribed ? SUBSCRIBED_MESSAGE : NOT_SUBSCRIBED_MESSAGE);
      const today = new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
      for (const [i, phone] of phones.entries()) {
        const ok = Boolean(results[i]?.ok);
        if (ok) sent++;
        await db.from('daily_work_alert_log').update({ sent: ok }).eq('day', today).eq('phone', phone);
      }
    }
    return res.status(200).json({ success: true, due: due.length, sent });
  } catch (error) {
    console.error('[cron-daily-work] failed', error instanceof Error ? error.message : error);
    return res.status(500).json({ error: 'DAILY_WORK_SEND_FAILED' });
  }
}
