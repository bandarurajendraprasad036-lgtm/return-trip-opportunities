import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { byAddress, familyAddress, type FamilyAddress, type MemberGender } from '@/lib/family-voice';
import { callFor, FAMILY_LANGS, LANG_VOICE, line, PHOTO_RULE, type FamilyLang } from '@/lib/family-languages';
import {
  FAMILY_INTENTS, guessIntent, isDriverOffer, MEMORY_LIMIT, memoryFollowUp, needsDecency, needsOwnPhoto, newMemory, placeMatches, placeStems, REFERRAL_EXPLANATION, SAFETY_REPLY, safetyMatches, serviceMatches,
  type FamilyIntent, type FamilyReply, type ServiceContact, type ShareGate, type VehicleBellAction,
} from '@/lib/family-assistant';
import { hasProfanity } from '@/lib/profanity';


const input = z.object({
  message: z.string().trim().min(1).max(500),
  history: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().trim().min(1).max(800) }).strict()).max(8).default([]),
  /** The member set their own photo on this phone (else one of the two official photos is shown). */
  customPhoto: z.boolean().default(false),
  /** Name the member gave their own photo (checked against politician / film-actor impersonation). */
  customName: z.string().trim().max(40).default(''),
  /** The app language; the avatar still answers in whatever language the member used. */
  lang: z.enum(FAMILY_LANGS).default('te'),
}).strict();

const understood = z.object({
  intent: z.enum(FAMILY_INTENTS).describe('service = wants a local service person / phone number (plumber, mechanic, electrician, driver...); return_vehicle = needs a vehicle / return trip between two places, OR a driver / vehicle owner going between two places who needs a (return) load; job = wants a job; workers = needs workers for a shop / business; referral = asks how referral earnings work; general = anything else'),
  unsafe: z.boolean().describe('true only if the user wants to commit or plan an illegal act, theft, violence, terrorism, drugs or anything anti-national. A victim asking for help is NOT unsafe.'),
  personal_talk: z.boolean().describe('true if the user tries romantic / lover talk or flirting with YOU (love you, be my girlfriend / boyfriend, kiss, marry me, darling), or uses vulgar, obscene or sexual words. Normal family warmth ("అమ్మా బాగున్నావా", "thank you అక్కా") and questions about their own spouse or wedding are NOT.'),
  category_te: z.string().describe('service / job / worker type in Telugu, e.g. ప్లంబర్; empty if none'),
  category_en: z.string().describe('same in English, e.g. plumber; empty if none'),
  town_te: z.string().describe('town / area in Telugu, e.g. మంచిర్యాల; empty if none'),
  town_en: z.string().describe('same in English, e.g. Mancherial; empty if none'),
  from_place: z.string().describe('return_vehicle: starting town; empty otherwise'),
  to_place: z.string().describe('return_vehicle: destination town; empty otherwise'),
  trip_date: z.string().describe('return_vehicle: date as YYYY-MM-DD (resolve రేపు / tomorrow / ఎల్లుండి from today); empty if not said'),
  vehicle: z.string().describe('return_vehicle: vehicle type, e.g. Tata Ace; empty if not said'),
  tonnage: z.string().describe('return_vehicle: load / tonnage, e.g. 1 టన్ను; empty if not said'),
  memory: z.string().describe('a NEW personal / family detail the user shared that a loving relative would ask about later (child\'s studies or exams, a wedding, new job, a parent\'s health, travel, new house...). One short Telugu sentence about them, e.g. "అబ్బాయి 10వ తరగతి పరీక్షలు రాస్తున్నాడు". Empty if nothing personal was shared or it is already in the remembered notes. Never store phone numbers, money, passwords or anything illegal.'),
  indecent: z.boolean().describe('true if the user uses vulgar, abusive, obscene or sexual words'),
  impersonation: z.boolean().describe('true if the user asks you to talk or act as a politician or a film actor / actress, or the photo name is one'),
  reply_lang: z.enum(FAMILY_LANGS).describe('language the user wrote in: te Telugu, hi Hindi, en English, ta Tamil, kn Kannada, ml Malayalam, mr Marathi, bn Bengali, or Odia, pa Punjabi, gu Gujarati, ur Urdu. Telugu written in English letters = te.'),
  reply: z.string().describe('your spoken answer in reply_lang (its own script), 1-4 short warm sentences'),
});
type Understood = z.infer<typeof understood>;

const WINDOW_MS = 10 * 60_000;
const PER_VISITOR = 20;
const OVERALL = 1500;
const hits = new Map<string, number[]>();

/** In-memory limit per visitor and overall, so the public assistant cannot be used to run up AI costs. */
function allow(key: string) {
  const now = Date.now();
  const recent = (list: number[] | undefined) => (list ?? []).filter(time => now - time < WINDOW_MS);
  const mine = recent(hits.get(key));
  const all = recent(hits.get('*'));
  if (mine.length >= PER_VISITOR || all.length >= OVERALL) return false;
  hits.set(key, [...mine, now]);
  hits.set('*', [...all, now]);
  if (hits.size > 5000) for (const [entry, times] of hits) if (entry !== '*' && !recent(times).length) hits.delete(entry);
  return true;
}

type Member = { id: string; name: string; phone: string; gender: string | null; town: string };

const todayIst = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
const addDays = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

function memoryNotes(memories: string[]) {
  if (!memories.length) return '';
  return `\nThings this family member told you before (newest first): ${memories.map(m => `"${m}"`).join('; ')}.
Remember them like family: when it fits naturally, lovingly ask about one (e.g. "అబ్బాయి ఎగ్జామ్స్ ఎలా రాశాడు?"), and wish them well. Do not repeat the same note in every answer.`;
}

const photoNote = (customPhoto: boolean) => customPhoto
  ? '\nThe member put their own photo of a family member, friend or loved one on you: talk warmly and personally like that person and still help with anything they need. Only decent talk: never obscene, vulgar or sexual (set indecent=true), and never talk as a politician or film actor / actress (set impersonation=true).'
  : '\nYou are shown with an official Gayatri One photo: you only give Gayatri One information and caring help. If the user tries romantic / lover talk, flirting or vulgar words, set personal_talk=true.';

function addressRule(address: FamilyAddress) {
  return address.respectful
    ? `Address the user respectfully as "${address.call}" and ALWAYS use the respectful plural: మీరు, బాగున్నారా?, తిన్నారా?, ఏం చేస్తున్నారు?, చెప్పండి. Never call them అమ్మా, చెల్లి, అక్కా or అన్నయ్య, and never use నువ్వు / చెప్పు.`
    : `Address the user lovingly as "${address.call}" with the warm singular: నువ్వు, బాగున్నావా?, తిన్నావా?, ఏం చేస్తున్నావు?, చెప్పు. Never call her అన్నయ్య or గారు.`;
}

function languageRule(lang: FamilyLang, member: Member | null, address: FamilyAddress) {
  const other = lang === 'te' ? '' : ` The app is set to ${LANG_VOICE[lang].english}: use it when the language is unclear.`;
  const call = (code: FamilyLang) => callFor(code, (member?.gender ?? null) as MemberGender, member?.name);
  return `LANGUAGE: always understand and answer in the SAME language the user just used (Telugu, Hindi, English, Tamil, Kannada, Malayalam, Marathi, Bengali, Odia, Punjabi, Gujarati or Urdu), in its own script, and set reply_lang.${other}
In Telugu: ${addressRule(address)}
In other languages: always use the respectful form (आप, நீங்கள், ನೀವು, আপনি, ଆପଣ, you…)${call('hi') ? ` and call them by name, e.g. Hindi "${call('hi')}"` : ''}. Never call a man "amma" or "sister".${member?.gender === 'male' || member?.gender === 'female' ? ` The user is ${member.gender}: use matching verb forms.` : ' The user\'s gender is unknown: avoid gendered verb forms (e.g. Hindi "बना सकते हैं", not "बना सकती हैं").'}`;
}

function instructions(member: Member | null, address: FamilyAddress, memories: string[] = [], customPhoto = false, lang: FamilyLang = 'te', customName = '') {
  return `You are "గాయత్రి" — the loving voice of the Gayatri One family app (India).
Tone: very warm, smooth and emotional, like a close family member meeting after many years. Keep answers short (1-4 sentences) with commas where a person would pause, so they sound natural when spoken.
${languageRule(lang, member, address)}${customPhoto && customName ? `\nThe member named their own photo "${customName.replace(/["\n]/g, '')}".` : ''}
Besides Gayatri One services, answer ANY good question fully and helpfully (health tips, farming, studies, general knowledge, history, science, money basics, recipes, festivals, devotion, how-to, advice) simply and correctly; never refuse a decent question. If you do not know, say so gently. Never invent phone numbers, prices or promises. For health worries give only simple home care and lovingly ask them to see a doctor if it is serious or lasts more than 2 days (emergency: 108).
For local requests the app does the work; your reply should only lovingly confirm what you understood (the app adds the result):
- service number (plumber, mechanic, electrician, driver, mason...): extract category and town.
- return vehicle / goods vehicle ("హైదరాబాద్ నుండి మంచిర్యాలకు రేపు టాటా ఏసీ కావాలి"): extract from, to, date, vehicle, tonnage.
- job (e.g. software job) or workers for a shop: extract the type and town.
- referral earnings: intent referral.
Today is ${todayIst()} (India).${member?.town ? ` The user's town: ${member.town}.` : ''}
Never help with illegal acts, theft, violence, drugs, weapons or anything anti-national: set unsafe=true and reply only with a gentle refusal.${photoNote(customPhoto)}${memoryNotes(memories)}`;
}

/** The member's latest family notes (signed-in only). */
async function loadMemories(member: Member | null): Promise<string[]> {
  if (!member) return [];
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data } = await supabaseAdmin.from('member_memories').select('fact').eq('user_id', member.id).order('created_at', { ascending: false }).limit(8);
  return (data ?? []).map(row => row.fact);
}

/** Keeps a new note (no duplicates), trimming the oldest beyond the limit. */
async function rememberFact(member: Member, fact: string, existing: string[]) {
  const clean = newMemory(fact, existing);
  if (!clean || safetyMatches(clean).length || /\d{6,}/.test(clean)) return;
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  await supabaseAdmin.from('member_memories').insert({ user_id: member.id, fact: clean });
  const { data: old } = await supabaseAdmin.from('member_memories').select('id').eq('user_id', member.id).order('created_at', { ascending: false }).range(MEMORY_LIMIT, MEMORY_LIMIT + 50);
  if (old?.length) await supabaseAdmin.from('member_memories').delete().in('id', old.map(row => row.id));
}

async function signedInMember(): Promise<Member | null> {
  const { getRequestHeader } = await import('@tanstack/react-start/server');
  const token = getRequestHeader('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data } = await supabaseAdmin.auth.getUser(token);
  if (!data.user) return null;
  const { data: profile } = await supabaseAdmin.from('profiles').select('full_name, phone, gender, location').eq('id', data.user.id).maybeSingle();
  return { id: data.user.id, name: profile?.full_name?.trim() ?? '', phone: profile?.phone ?? '', gender: profile?.gender ?? null, town: profile?.location?.trim() ?? '' };
}

const addressFor = (member: Member | null) => familyAddress(member?.gender ?? null, member?.name);

async function understand(member: Member | null, address: FamilyAddress, data: z.infer<typeof input>, memories: string[]): Promise<Understood | null> {
  try {
    const { generateText, Output } = await import('ai');
    // Gemini 2.5 Flash with our own free GEMINI_API_KEY (no AI Gateway credits).
    const { GEMINI_NO_THINKING, geminiModel } = await import('../../api/_gemini');
    const result = await generateText({
      model: geminiModel(),
      providerOptions: GEMINI_NO_THINKING,
      instructions: instructions(member, address, memories, data.customPhoto, data.lang, data.customName),
      messages: [...data.history, { role: 'user' as const, content: data.message }],
      output: Output.object({ schema: understood }),
      maxOutputTokens: 600,
    });
    return result.output;
  } catch (error) {
    console.error('family assistant AI unavailable', error instanceof Error ? error.message : error);
    return null;
  }
}

/** Logs the member and transcript and rings the admin's red bell (each flag rings separately). */
async function flagSafety(member: Member | null, transcript: string, matched: string[], aiUnsafe: boolean) {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { raiseAdminAlert } = await import('@/lib/admin-alerts.server');
  const reason = [...matched, ...(aiUnsafe ? ['ai:unsafe'] : [])].join(', ').slice(0, 200);
  const at = new Date().toISOString();
  const { data } = await supabaseAdmin.from('safety_flags')
    .insert({ user_id: member?.id ?? null, name: member?.name || null, phone: member?.phone || null, transcript: transcript.slice(0, 500), matched: reason, source: 'assistant' })
    .select('id').single();
  await raiseAdminAlert(supabaseAdmin, 'safety', `flag:${data?.id ?? at}`,
    `🚨 భద్రతా హెచ్చరిక: ${member?.name || 'గెస్ట్'} (${member?.phone || 'నంబర్ లేదు'}) — "${transcript.slice(0, 120)}"`,
    `Safety alert from the voice assistant: ${reason}`,
    `name=${member?.name || '-'} phone=${member?.phone || '-'} user=${member?.id ?? 'guest'} matched=${reason} at=${at} transcript=${transcript.slice(0, 500)}`);
}

const searchTerm = (value: string) => value.replace(/[^\p{L}\p{M}\p{N} ]/gu, '').trim().slice(0, 40);

const GENERIC_SERVICE = /^(సర్వీస్|సేవ|ప్రొవైడర్|సర్వీస్ ప్రొవైడర్|పని|వర్కర్|ఉద్యోగం|service|services|provider|service provider|work|worker|job|help)$/iu;

/**
 * A service nobody has listed yet ("మెరైన్ మెకానిక్") joins the admin's profession list, so providers can pick it
 * and the town alert names it. Signed-in members only; generic or rude words are never added. true = newly added.
 */
async function addNewCategory(member: Member | null, nameTe: string, nameEn: string) {
  const te = nameTe.trim().replace(/\s+/g, ' ').slice(0, 40);
  const en = nameEn.trim().replace(/\s+/g, ' ').slice(0, 40);
  if (!member || Array.from(te || en).length < 3 || GENERIC_SERVICE.test(te) || GENERIC_SERVICE.test(en) || hasProfanity(te, en)) return false;
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data: existing, error } = await supabaseAdmin.from('directory_professions').select('name_te, name_en, sort_order').limit(1000);
  if (error || !existing) return false;
  if (existing.some(row => serviceMatches(`${row.name_te ?? ''} ${row.name_en ?? ''}`, [te, en].filter(Boolean)))) return false;
  const sortOrder = Math.max(0, ...existing.map(row => row.sort_order ?? 0)) + 1;
  const { error: insertError } = await supabaseAdmin.from('directory_professions').insert({ name_te: te || en, name_en: en || te, sort_order: sortOrder });
  if (insertError) { console.error('new category not added', insertError.message); return false; }
  return true;
}

/** Published service listings in that town for that service, with the phone only where the provider shows it. */
async function findServices(categories: string[], towns: string[]): Promise<ServiceContact[]> {
  // Short stems, then the fuzzy sound match below: small spelling differences in the town still find the numbers.
  const terms = placeStems(towns.map(searchTerm)).map(searchTerm).filter(term => term.length > 1);
  if (!terms.length || !categories.some(c => c.trim().length > 1)) return [];
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  // Members' own listings first, then original Google Business numbers saved by earlier searches (tier 2 cache).
  const [{ data, error }, { data: saved }] = await Promise.all([
    supabaseAdmin.from('service_profiles').select('user_id, display_name, service, category, town')
      .eq('published', true).or(terms.map(term => `town.ilike.*${term}*`).join(',')).limit(500),
    supabaseAdmin.from('india_numbers').select('id, name, phone, category, town')
      .or(terms.map(term => `town.ilike.*${term}*`).join(',')).limit(300),
  ]);
  const picked = error || !data ? [] : data.filter(row => placeMatches(row.town ?? '', towns) && serviceMatches(`${row.service ?? ''} ${row.category ?? ''}`, categories)).slice(0, 5);
  const { data: profiles } = picked.length
    ? await supabaseAdmin.from('profiles').select('id, phone, hide_phone').in('id', picked.map(row => row.user_id))
    : { data: [] };
  const members: ServiceContact[] = picked.map(row => {
    const profile = profiles?.find(p => p.id === row.user_id);
    const phone = profile && !profile.hide_phone && /^[6-9]\d{9}$/.test(String(profile.phone ?? '').replace(/\D/g, '').slice(-10)) ? String(profile.phone).replace(/\D/g, '').slice(-10) : null;
    return { userId: row.user_id, name: row.display_name?.trim() || row.service, service: row.service, town: row.town ?? '', phone };
  });
  const seen = new Set(members.map(member => member.phone).filter(Boolean));
  const business: ServiceContact[] = (saved ?? [])
    .filter(row => placeMatches(row.town, towns) && serviceMatches(row.category, categories) && !seen.has(row.phone) && (seen.add(row.phone), true))
    .map(row => ({ userId: `place:${row.id}`, name: row.name, service: row.category, town: row.town, phone: row.phone, external: true }));
  return [...members, ...business].slice(0, 5);
}

function vehicleAction(ai: Understood | null, member: Member | null, role: 'owner' | 'customer' = 'customer'): VehicleBellAction | null {
  const from = ai?.from_place.trim() || member?.town || '';
  const to = ai?.to_place.trim() ?? '';
  if (!from || !to) return null;
  const today = todayIst();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(ai?.trip_date ?? '') && ai!.trip_date >= today && ai!.trip_date <= addDays(today, 365) ? ai!.trip_date : today;
  return { type: 'vehicle_bell', from: from.slice(0, 80), to: to.slice(0, 80), date, vehicle: (ai?.vehicle.trim() || 'వాహనం').slice(0, 40), tonnage: ai?.tonnage.trim().slice(0, 30) || null, role };
}

/** Home voice assistant: warm Telugu answers, local numbers, return-vehicle bells, jobs / workers, referral help. */
export const askFamily = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => input.parse(data))
  .handler(async ({ data }): Promise<FamilyReply> => {
    const { getRequestHeader } = await import('@tanstack/react-start/server');
    const visitor = (getRequestHeader('x-real-ip') ?? getRequestHeader('x-forwarded-for')?.split(',')[0] ?? 'unknown').trim().slice(0, 64);
    if (!allow(visitor)) throw new Error('ASSISTANT_BUSY');

    const member = await signedInMember().catch(() => null);
    const form = addressFor(member);
    const address = form.call;
    const say = (loving: string, respectful: string) => byAddress(form, loving, respectful);
    const matched = safetyMatches(data.message);
    const memories = await loadMemories(member).catch(() => []);
    const ai = await understand(member, form, data, memories);
    const lang: FamilyLang = ai?.reply_lang ?? data.lang;
    const said = ai?.reply.trim().slice(0, 700) ?? '';
    if (matched.length || ai?.unsafe) {
      await flagSafety(member, data.message, matched, !!ai?.unsafe).catch(error => console.error('safety flag failed', error));
      // The AI decides if a matching word was harmless (e.g. a theft victim); without the AI we stay careful.
      if (ai?.unsafe || !ai) return { reply: lang === 'te' ? SAFETY_REPLY : said || SAFETY_REPLY, intent: 'general', action: { type: 'safety_flagged' }, lang };
    }
    if (needsOwnPhoto({ customPhoto: data.customPhoto, text: data.message, aiPersonal: !!ai?.personal_talk })) {
      return { reply: `${PHOTO_RULE[lang]}. ${line(lang, 'photoHint')}`.replace(/([.।۔])\. /u, '$1 '), intent: 'general', action: { type: 'change_photo' }, lang };
    }
    if (needsDecency({ customPhoto: data.customPhoto, text: data.message, aiIndecent: !!ai?.indecent, aiImpersonation: !!ai?.impersonation })) {
      return { reply: line(lang, 'decentOnly'), intent: 'general', action: { type: 'none' }, lang };
    }
    if (member && ai?.memory.trim() && !matched.length && !ai.personal_talk && !ai.indecent) await rememberFact(member, ai.memory, memories).catch(error => console.error('memory save failed', error));

    const driverOffer = isDriverOffer(data.message);
    const intent: FamilyIntent = driverOffer ? 'return_vehicle' : ai?.intent ?? guessIntent(data.message);
    const town = ai?.town_te.trim() || ai?.town_en.trim() || member?.town || '';
    // Fixed Telugu wording for Telugu; in other languages the AI's own answer asks for what is missing.
    const telugu = (text: string) => (lang === 'te' ? text : said || text);
    const reply = (text: string, action: FamilyReply['action'] = { type: 'none' }): FamilyReply => ({ reply: text, intent, action, lang });

    switch (intent) {
      case 'referral':
        return reply(telugu(`${address}, ${REFERRAL_EXPLANATION}`));
      case 'service': {
        const category = (lang === 'te' ? ai?.category_te.trim() || ai?.category_en.trim() : ai?.category_en.trim() || ai?.category_te.trim()) || '';
        if (!category) return reply(said || `${address}, ఏ పని వాళ్ళ నంబర్ కావాలో ${say('చెప్పు', 'చెప్పండి')}, ప్లంబర్, మెకానిక్, ఎలక్ట్రిషియన్.`);
        if (!town) return reply(telugu(`${address}, ఏ ఊరిలో ${category} కావాలో ${say('చెప్పు', 'చెప్పండి')}, వెంటనే చూస్తాను.`));
        const categories = [ai?.category_te ?? '', ai?.category_en ?? ''].map(c => c.trim().slice(0, 40)).filter(Boolean);
        const towns = [ai?.town_te ?? '', ai?.town_en ?? '', member?.town ?? ''].map(t => t.trim().slice(0, 80)).filter(Boolean);
        const [firstFound, added] = await Promise.all([
          findServices(categories, towns).then(found => found.length).catch(() => 0),
          addNewCategory(member, ai?.category_te ?? '', ai?.category_en ?? '').catch(() => false),
        ]);
        // Tier 2, any town in India: the owner's own Google Business number, saved so the next ask is free.
        // Nothing found (or the free searches used up) leaves 0, and the share unlock alerts 100 town members (tier 3).
        let listed = firstFound;
        if (!listed) {
          const { searchGoogleBusiness } = await import('@/lib/india-search.server');
          const saved = await searchGoogleBusiness(ai?.category_en ?? '', ai?.category_te ?? '', ai?.town_en ?? '', ai?.town_te || town);
          if (saved) listed = (await findServices(categories, towns).catch(() => [])).length;
        }
        const gate: ShareGate = { type: 'share_gate', kind: 'service', service: category.slice(0, 40), town: town.slice(0, 80), categories, towns, listed, vehicle: null, newCategory: added };
        const note = added && lang === 'te' ? `${address}, "${category}" మా లిస్టులో కొత్త సేవగా చేర్చాను. ${town} లోని 100 మంది సభ్యులను అడిగి నంబర్ తెప్పిస్తాను. ` : '';
        return reply(`${note}${line(lang, 'shareGate')}`, gate);
      }
      case 'return_vehicle': {
        const vehicle = vehicleAction(ai, member, driverOffer ? 'owner' : 'customer');
        if (!vehicle && driverOffer) return reply(telugu(`${address}, మీ వాహనం ఏ ఊరి నుండి ఏ ఊరికి వెళ్తుందో ${say('చెప్పు', 'చెప్పండి')}. ఉదా: "మంచిర్యాల నుండి హైదరాబాద్ పోతున్నా, రిటర్న్ లోడ్ కావాలి".`));
        if (!vehicle) return reply(telugu(`${address}, ఎక్కడ నుండి ఎక్కడికి వాహనం కావాలో ${say('చెప్పు', 'చెప్పండి')}. ఉదా: "హైదరాబాద్ నుండి మంచిర్యాలకు రేపు టాటా ఏసీ కావాలి".`));
        const categories = [vehicle.vehicle, ai?.vehicle ?? '', 'vehicle', 'వాహనం'].map(c => c.trim().slice(0, 40)).filter(Boolean);
        const listed = (await findServices(categories, [vehicle.from]).catch(() => [])).length;
        const gate: ShareGate = { type: 'share_gate', kind: 'vehicle', service: vehicle.vehicle, town: vehicle.from, categories, towns: [vehicle.from], listed, vehicle };
        return reply(line(lang, 'shareGate'), gate);
      }
      case 'job':
      case 'workers': {
        const service = (ai?.category_te.trim() || ai?.category_en.trim() || (intent === 'job' ? 'ఉద్యోగం' : 'వర్కర్')).slice(0, 40);
        if (!town) return reply(telugu(`${address}, ఏ ఊరిలో ${intent === 'job' ? 'ఉద్యోగం' : 'వర్కర్లు'} కావాలో ${say('చెప్పు', 'చెప్పండి')}.`));
        return reply(telugu(intent === 'job'
          ? `${address}, ${town} లో ${service} కోసం మన దగ్గర నమోదైన కంపెనీలకు ఇప్పుడే తెలియజేస్తున్నాను. ధైర్యంగా ${say('ఉండు', 'ఉండండి')}, మంచి ఉద్యోగం వస్తుంది.`
          : `${address}, ${town} లో మీ షాప్‌కి ${service} కావాలని నమోదైన వర్కర్లకు ఇప్పుడే తెలియజేస్తున్నాను.`),
        { type: 'notify_providers', service, area: town.slice(0, 80) });
      }
      default:
        return reply(said || `${address}, ${say('క్షమించు', 'క్షమించండి')}, ఇప్పుడు సరిగ్గా వినిపించలేదు. ఇంకోసారి ${say('చెప్తావా', 'చెప్తారా')}?`);
    }
  });

const unlockInput = z.object({
  categories: z.array(z.string().trim().min(1).max(40)).min(1).max(4),
  towns: z.array(z.string().trim().min(1).max(80)).min(1).max(3),
}).strict();

/** After the WhatsApp share: up to 3 listed numbers for that service / vehicle in that town. */
export const unlockFamilyNumbers = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => unlockInput.parse(data))
  .handler(async ({ data }): Promise<{ contacts: ServiceContact[] }> => {
    const { getRequestHeader } = await import('@tanstack/react-start/server');
    const visitor = (getRequestHeader('x-real-ip') ?? getRequestHeader('x-forwarded-for')?.split(',')[0] ?? 'unknown').trim().slice(0, 64);
    if (!allow(`unlock:${visitor}`)) throw new Error('ASSISTANT_BUSY');
    const contacts = await findServices(data.categories, data.towns).catch(() => []);
    return { contacts: contacts.slice(0, 3) };
  });

/**
 * Opening line for a returning member: one family note from the last 60 days, the one asked about least
 * recently (never the same note within 12 hours), as a loving follow-up question.
 */
export const familyHello = createServerFn({ method: 'POST' }).handler(async (): Promise<{ followUp: string | null }> => {
  const member = await signedInMember().catch(() => null);
  if (!member) return { followUp: null };
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const since = new Date(Date.now() - 60 * 86_400_000).toISOString();
  const recentlyAsked = new Date(Date.now() - 12 * 3_600_000).toISOString();
  const { data } = await supabaseAdmin.from('member_memories').select('id, fact, last_asked_at')
    .eq('user_id', member.id).gte('created_at', since)
    .or(`last_asked_at.is.null,last_asked_at.lt.${recentlyAsked}`)
    .order('last_asked_at', { ascending: true, nullsFirst: true }).order('created_at', { ascending: false }).limit(1);
  const note = data?.[0];
  if (!note) return { followUp: null };
  await supabaseAdmin.from('member_memories').update({ last_asked_at: new Date().toISOString() }).eq('id', note.id);
  return { followUp: memoryFollowUp(note.fact, addressFor(member)) };
});

/** "నా విషయాలు మర్చిపో": erases every family note of the signed-in member. */
export const forgetFamilyMemories = createServerFn({ method: 'POST' }).handler(async (): Promise<{ ok: boolean }> => {
  const member = await signedInMember().catch(() => null);
  if (!member) throw new Error('SIGN_IN_REQUIRED');
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { error } = await supabaseAdmin.from('member_memories').delete().eq('user_id', member.id);
  if (error) throw new Error('FORGET_FAILED');
  return { ok: true };
});
