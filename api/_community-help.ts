import type { SupabaseClient } from '@supabase/supabase-js';
// The `.js` extension is required: Vercel runs these functions as plain ES modules.
import { bulkKeys, sendAllRotating, sendWithFailover } from './_whatsapp-config.js';

const SITE = 'https://gayatrione.com';
const SENDS_PER_RUN = 10;
const INVITES_PER_RUN = 3;
const INVITE_GAP_MS = 15_000;

/** The app stores services as slugs ("plumber"); members read them in Telugu. */
const TELUGU_SERVICE: Record<string, string> = {
  plumber: 'ప్లంబర్', electrician: 'ఎలక్ట్రీషియన్', driver: 'డ్రైవర్', mason: 'మేస్త్రీ', mestri: 'మేస్త్రీ', mesthri: 'మేస్త్రీ',
  carpenter: 'కార్పెంటర్', painter: 'పెయింటర్', welder: 'వెల్డర్', mechanic: 'మెకానిక్', cook: 'వంట మనిషి', tailor: 'టైలర్',
  labour: 'కూలీ', labor: 'కూలీ', helper: 'హెల్పర్', cleaner: 'క్లీనర్', 'ac mechanic': 'AC మెకానిక్', barber: 'బార్బర్',
};

export function serviceLabel(category: string) {
  const value = category.trim();
  return TELUGU_SERVICE[value.toLowerCase()] ?? value;
}

/** Sent to village members (at most once every 72 hours each). */
export function helpAlertText(town: string, category: string) {
  const service = serviceLabel(category);
  return `నమస్కారం అన్నయ్యా! మన ${town} ప్రాంతంలో ఒకరికి *${service}* అవసరం వచ్చింది. మీకు తెలిసిన ${service} పని చేసే వాళ్ల ఫోన్ నంబర్లు ఉంటే దయచేసి ఇక్కడ రిప్లై ఇవ్వగలరా? వాళ్లకు వెంటనే ఆ పని అందిద్దాం!\n\n(ఇలాంటి మెసేజ్‌లు వద్దంటే NO అని రిప్లై ఇవ్వండి.)`;
}

/** Reply to a member who sent numbers after a help alert. */
export function helpThanks(counts: { new: number; duplicate: number; limited: number; category: string }) {
  const service = serviceLabel(counts.category);
  if (counts.new === 0 && counts.limited > 0) return 'ధన్యవాదాలు అన్నయ్యా! 🙏 ఈరోజుకి నంబర్లు సరిపోయాయి, రేపు మరిన్ని పంపవచ్చు.';
  const known = counts.duplicate > 0 ? ` ${counts.duplicate} నంబర్లు ఇప్పటికే మా దగ్గర ఉన్నాయి.` : '';
  return `ధన్యవాదాలు అన్నయ్యా! 🙏 ${counts.new} కొత్త నంబర్లు నమోదయ్యాయి.${known}${counts.new > 0 ? ` వాళ్ల అనుమతి తీసుకున్న వెంటనే ${service} గా లిస్ట్ చేసి పని అందిస్తాం.` : ''}`;
}

/** The one consent message a suggested number ever gets; the member who suggested it is not revealed. */
export function helpConsentText(town: string, category: string) {
  const service = serviceLabel(category);
  return `నమస్కారం! 🙏 మన ${town} ప్రాంతంలో ${service} పని కోసం ఒకరు మీ నంబర్ సూచించారు.\nగాయత్రి వన్ (${SITE}) లో మిమ్మల్ని ${service} గా లిస్ట్ చేసి, ఆ పనులు మీకు అందించాలా?\n\n✅ కావాలంటే *YES* అని రిప్లై ఇవ్వండి.\n❌ వద్దంటే *NO* అని రిప్లై ఇవ్వండి — మళ్ళీ మెసేజ్ రాదు.`;
}

export function helpListedText(town: string, category: string) {
  return `ధన్యవాదాలు! 🙏 మీరు ${town} లో ${serviceLabel(category)} గా గాయత్రి వన్ లో లిస్ట్ అయ్యారు. కస్టమర్లు మిమ్మల్ని నేరుగా సంప్రదిస్తారు.\nమెనూ కోసం "Hi" అని పంపండి.`;
}

/** To the person who needed the service, once someone agreed to be listed. */
export function helpFoundText(town: string, category: string, phone: string) {
  return `శుభవార్త! 🙏 మీ ${town} ప్రాంతంలో ${serviceLabel(category)} దొరికారు:\n📞 ${phone}\n(వారు గాయత్రి వన్ లో లిస్ట్ అవ్వడానికి అంగీకరించారు.)`;
}

export const ASK_NEED = 'మీకు ఏ పని వాళ్ళు కావాలి? ఒక్క మాటలో రాయండి 🙏\nఉదా: ప్లంబర్, ఎలక్ట్రీషియన్, డ్రైవర్, మేస్త్రీ';

export function needQueuedText(town: string, category: string) {
  return `సరే అన్నయ్యా 🙏 మన ${town} సభ్యులను ${serviceLabel(category)} నంబర్ల కోసం అడుగుతున్నాం. ఎవరైనా దొరికితే మీకు వాట్సాప్‌లో పంపుతాం.\nఇప్పుడే వెతకాలంటే: ${SITE}/services?view=requests`;
}

export const NEED_LIMIT = 'అన్నయ్యా, ఈరోజుకి 3 రిక్వెస్టులు అయిపోయాయి. రేపు మళ్ళీ పంపండి 🙏';

/** Every minute (daytime only): the next village members of the oldest open alert, from the bulk SIMs. */
export async function runHelpAlerts(db: SupabaseClient) {
  const { data, error } = await db.rpc('claim_help_alert_sends', { _size: SENDS_PER_RUN });
  if (error) throw error;
  const due = (data ?? []) as { alert_id: string; phone: string; town: string; category: string }[];
  if (!due.length) return { asked: 0 };
  const first = due[0]!;
  const results = await sendAllRotating(await bulkKeys(db), due.map(row => row.phone), helpAlertText(first.town, first.category));
  let sent = 0;
  for (let i = 0; i < due.length; i++) {
    const ok = results[i]?.ok === true;
    if (ok) sent++;
    await db.from('help_alert_log').update({ sent: ok }).eq('alert_id', due[i]!.alert_id).eq('phone', due[i]!.phone);
  }
  return { asked: due.length, sent };
}

/** Suggested numbers get their one consent message (daytime only), 15 seconds apart. */
export async function runHelpConsentInvites(db: SupabaseClient) {
  const { data, error } = await db.rpc('claim_help_consent_invites', { _size: INVITES_PER_RUN });
  if (error) throw error;
  const due = (data ?? []) as { phone: string; town: string; category: string }[];
  if (!due.length) return { invited: 0 };
  const keys = await bulkKeys(db);
  const dead = new Set<string>();
  let sent = 0;
  for (let i = 0; i < due.length; i++) {
    if (i > 0) await new Promise(resolve => setTimeout(resolve, INVITE_GAP_MS));
    const row = due[i]!;
    const result = await sendWithFailover(keys, row.phone, helpConsentText(row.town, row.category), dead);
    if (result.ok) sent++;
    await db.from('help_suggestions').update({ invite_ok: result.ok }).eq('phone', row.phone);
  }
  return { invited: due.length, sent };
}
