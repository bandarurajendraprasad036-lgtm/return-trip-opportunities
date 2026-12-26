import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { NO_NUMBERS_MESSAGE, SHARE_TO_SEE_MORE, appShareUrl, askedLine, contactErrorMessage, visibleContacts } from '@/lib/village-contacts';
import { phoneNoticeData } from '@/lib/phone-notice';
import { isMatchingNotice } from '@/components/IncomingNotice';

describe('contact panel rules', () => {
  it('uses the exact share and no-number messages', () => {
    expect(SHARE_TO_SEE_MORE).toBe('మరిన్ని నంబర్లు చూడాలంటే దయచేసి గాయత్రి వన్ (https://gayatrione.com) లింక్‌ను వాట్సాప్‌లో 10 మందికి షేర్ చేయండి');
    expect(NO_NUMBERS_MESSAGE).toBe('ప్రస్తుతం ఈ విభాగంలో నంబర్లు అందుబాటులో లేవు. దయచేసి మీ దగ్గర ఉన్న నంబర్లు ఇక్కడ ఇవ్వండి — మరికొందరికి సహాయం చేసినట్టు అవుతుంది.');
    expect(decodeURIComponent(appShareUrl())).toContain('https://gayatrione.com');
  });
  it('never shows more than three numbers', () => {
    const contacts = Array.from({ length: 5 }, (_, i) => ({ id: String(i), source: 'listing' as const, name: 'x', phone: '9848012340' }));
    expect(visibleContacts({ contacts })).toHaveLength(3);
  });
  it('explains who was asked', () => {
    expect(askedLine({ notified: 12 })).toBe('మీకు ఈ నంబర్ కావాలని చెప్పారు కదా, మన యాప్‌లో ఉన్న అందరికీ ఈ రిక్వెస్ట్ పంపబడింది. ఎవరికి వీలైతే వాళ్ళు మాకు ఆ నంబర్ ఇస్తారు, మా ద్వారా మీకు ఆ నంబర్ ఇవ్వడం జరుగుతుంది.');
    expect(askedLine({ notified: 0 })).toContain('ఇంకా సభ్యులు లేరు');
    expect(askedLine(null)).toBeNull();
    expect(contactErrorMessage({ message: 'INVALID_PHONE' })).toContain('10 అంకెల');
  });
  it('rings for "3 numbers found" and puts community text on the phone', () => {
    expect(isMatchingNotice({ community_ready: 'ask-1' })).toBe(true);
    expect(isMatchingNotice({})).toBe(false);
    expect(phoneNoticeData({ id: 'n', message: 'ఇదిగో…', community_ready: 'a' }).body).toBe('ఇదిగో…');
    expect(phoneNoticeData({ id: 'n', message: 'private' }).body).toBe('గాయత్రి వన్‌లో కొత్త నోటిఫికేషన్ ఉంది');
  });
});

describe('migration 0209', () => {
  let db: PGlite;
  const asker = '11111111-1111-4111-8111-111111111111';
  const helper = '22222222-2222-4222-8222-222222222222';
  const neighbour = '33333333-3333-4333-8333-333333333333';
  const faraway = '44444444-4444-4444-8444-444444444444';
  const as = (user: string) => db.query(`SELECT set_config('test.user', '${user}', false)`);
  const json = async <T>(sql: string, params: unknown[] = []) => (await db.query<{ r: T }>(sql, params)).rows[0]!.r;

  beforeAll(async () => {
    db = new PGlite();
    await db.exec(`SET check_function_bodies = off; CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.user',true),'')::uuid $$;
      CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql AS $$ SELECT 'authenticated' $$;
      CREATE FUNCTION has_role(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
      CREATE FUNCTION vehicle_contact_access(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
      CREATE FUNCTION account_allowed(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
      CREATE FUNCTION paid_alert_ready(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
      CREATE FUNCTION route_alert_access(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
      CREATE FUNCTION work_access_internal(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
      CREATE FUNCTION directory_kind(text) RETURNS text LANGUAGE sql AS $$ SELECT CASE WHEN $1 IN ('vehicle_drivers','lorry_owners','car_auto_owners') THEN 'vehicle' ELSE 'service' END $$;
      CREATE FUNCTION mobile10(text) RETURNS text LANGUAGE sql AS $$ SELECT right(regexp_replace(coalesce($1,''),'[^0-9]','','g'),10) $$;
      CREATE FUNCTION free_work_area_key(text) RETURNS text LANGUAGE sql AS $$ SELECT lower(trim(coalesce($1,''))) $$;
      CREATE TABLE profiles(id uuid PRIMARY KEY, full_name text, phone text, location text, photo_path text, hide_phone boolean DEFAULT false);
      CREATE TABLE account_programs(user_id uuid PRIMARY KEY, occupation text, category text);
      CREATE TABLE phone_verifications(user_id uuid, phone text);
      CREATE TABLE notification_preferences(user_id uuid PRIMARY KEY, enabled boolean DEFAULT true, vehicle_bell_sound boolean DEFAULT false);
      CREATE TABLE free_work_notice_queue(user_id uuid, notification_id uuid);
      CREATE TABLE service_profiles(user_id uuid PRIMARY KEY, display_name text, service text, category text, town text, published boolean);
      CREATE TABLE posts(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, module text, status text, from_place text, to_place text, vehicle_type text, created_at timestamptz DEFAULT now());
      CREATE TABLE messages(id uuid PRIMARY KEY, receiver_id uuid, sender_id uuid);
      CREATE TABLE notifications(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, post_id uuid, matched_post_id uuid, message text, is_read boolean DEFAULT false,
        created_at timestamptz DEFAULT now(), vehicle_bell boolean DEFAULT false, bell_actor uuid, bell_demand uuid, app_call_id uuid, call_event text, chat_message_id uuid,
        return_route_post uuid, admin_bell boolean DEFAULT false);
      CREATE TABLE village_listings(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), town text, district text, kind text, category text CHECK (char_length(category) BETWEEN 2 AND 40), vehicle_type text,
        name text CHECK (char_length(name) BETWEEN 2 AND 60), phone text, consent boolean, active boolean, created_by uuid, contact_category text, source text,
        claimed_by uuid, claimed_at timestamptz, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now(), UNIQUE (town, kind, phone));
      CREATE FUNCTION guard_prime99_notice() RETURNS trigger LANGUAGE plpgsql AS $f$ BEGIN IF EXISTS(SELECT 1 FROM public.free_work_notice_queue WHERE notification_id=NEW.id) THEN RETURN NEW; END IF; RETURN NULL; END $f$;
      CREATE FUNCTION notification_delivery_allowed(_user uuid, _notice uuid) RETURNS boolean LANGUAGE sql AS $f$ SELECT true AND (public.paid_alert_ready(_user) OR false) $f$;
      CREATE FUNCTION notice_sound(_notice uuid) RETURNS text LANGUAGE sql AS $f$ SELECT CASE
    WHEN n.id IS NULL THEN 'silent'
    WHEN n.admin_bell THEN 'force'
    ELSE 'silent' END FROM (SELECT 1) one LEFT JOIN public.notifications n ON n.id = _notice $f$;
      CREATE FUNCTION village_top(_town text) RETURNS jsonb LANGUAGE sql AS $f$ SELECT jsonb_build_object('a', (SELECT count(*) FROM (SELECT 1 LIMIT 15) x), 'b', (SELECT count(*) FROM (SELECT 1 LIMIT 15) y)) $f$;
      INSERT INTO profiles(id, full_name, phone, location) VALUES
        ('${asker}', 'శ్రీనివాస్', '9000000001', 'Mancherial'), ('${helper}', 'Ravi', '9000000002', 'mancherial'),
        ('${neighbour}', 'Sita', '9000000003', 'Mancherial'), ('${faraway}', 'Far', '9000000004', 'Karimnagar');`);
    // The live versions are fetched and patched when the migration is written; the test stands in small copies with the same anchors.
    const migration = readFileSync('drizzle/migrations/0209_community_numbers.sql', 'utf8');
    const ownPart = migration.slice(0, migration.indexOf('-- Community notices: a request reaches'));
    await db.exec(readFileSync('drizzle/migrations/0208_number_only_contacts_and_claim.sql', 'utf8'));
    await db.exec(ownPart);
    await db.exec(`CREATE OR REPLACE FUNCTION guard_prime99_notice() RETURNS trigger LANGUAGE plpgsql AS $f$ BEGIN
      IF NEW.community_ready IS NOT NULL THEN RETURN NEW; END IF;
      IF NEW.community_ask IS NOT NULL THEN IF EXISTS(SELECT 1 FROM public.notification_preferences WHERE user_id=NEW.user_id AND NOT enabled) OR EXISTS(SELECT 1 FROM public.community_notice_mutes WHERE user_id=NEW.user_id) THEN RETURN NULL; END IF; RETURN NEW; END IF;
      RETURN NULL; END $f$;
      CREATE TRIGGER a_prime99_notice BEFORE INSERT ON notifications FOR EACH ROW EXECUTE FUNCTION guard_prime99_notice();
      CREATE FUNCTION plan_tier(uuid) RETURNS text LANGUAGE sql AS $f$ SELECT 'free' $f$;`);
    const soundStart = migration.indexOf('CREATE OR REPLACE FUNCTION public.notice_sound');
    await db.exec(migration.slice(soundStart, migration.indexOf('$function$;', soundStart) + '$function$;'.length));
    // Owner's wording + the image-share lock (the rewrite of old notices needs the live display-name helper).
    const lock = readFileSync('drizzle/migrations/0233_number_request_share_lock.sql', 'utf8');
    await db.exec(lock.slice(0, lock.indexOf('-- Requests still waiting')));
  });
  afterAll(async () => { await db.close(); });

  it('patches the four live functions at their exact anchors', () => {
    const migration = readFileSync('drizzle/migrations/0209_community_numbers.sql', 'utf8');
    expect(migration).toContain('IF NEW.community_ready IS NOT NULL THEN RETURN NEW; END IF; IF NEW.community_ask IS NOT NULL THEN');
    expect(migration).toContain('OR EXISTS (SELECT 1 FROM public.notifications c WHERE c.id = _notice AND c.user_id = _user AND (c.community_ask IS NOT NULL OR c.community_ready IS NOT NULL))');
    expect(migration).toContain("WHEN n.community_ready IS NOT NULL THEN 'force'");
    expect(migration.slice(migration.indexOf('CREATE OR REPLACE FUNCTION public.village_top'))).not.toContain('LIMIT 15');
  });

  it('asks only the members of the same area when there are no numbers', async () => {
    await as(asker);
    const r = await json<{ total: number; asked: { notified: number } }>(`SELECT reveal_village_contacts('Mancherial', 'service', 'Electrician') r`);
    expect(r.total).toBe(0);
    expect(r.asked.notified).toBe(2);
    const notified = (await db.query<{ user_id: string; message: string }>(`SELECT user_id::text, message FROM notifications WHERE community_ask IS NOT NULL ORDER BY user_id`)).rows;
    expect(notified.map(n => n.user_id)).toEqual([helper, neighbour]);
    expect(notified[0]!.message).toContain('శ్రీనివాస్ అనే వ్యక్తి Mancherial ప్రాంతంలో Electrician నంబర్ అడిగారు, కాబట్టి మీ దగ్గర ఉంటే దయచేసి ఇవ్వగలరు.');
    expect(notified[0]!.message).toContain('పక్కన ఉన్న + నొక్కితే మీ ఫోన్ కాంటాక్ట్ లిస్ట్ ఓపెన్ అవుతుంది');
    const again = await json<{ asked: { existing: boolean } }>(`SELECT reveal_village_contacts('Mancherial', 'service', 'Electrician') r`);
    expect(again.asked.existing).toBe(true);
  });

  it('gives the asker only the first 3 answers, saves the rest, and rings their bell once', async () => {
    await as(helper);
    const ask = (await db.query<{ id: string }>(`SELECT id::text FROM community_asks LIMIT 1`)).rows[0]!.id;
    for (const phone of ['9848012341', '9848012342', '9848012343', '9848012344']) {
      await db.query(`SELECT submit_village_contact('', '', '', 'Name', $1, $2::uuid)`, [phone, ask]);
    }
    await as(asker);
    type Numbers = { contacts: { phone: string }[]; ready: boolean; locked: boolean; count: number };
    // Locked until the Gayatri One image is shared: the count shows, the numbers do not.
    const locked = await json<Numbers>(`SELECT my_community_ask_numbers($1::uuid) r`, [ask]);
    expect(locked).toMatchObject({ ready: true, locked: true, count: 3, contacts: [] });
    expect(await json<boolean>(`SELECT unlock_community_ask_numbers($1::uuid) r`, [ask])).toBe(true);
    const numbers = await json<Numbers>(`SELECT my_community_ask_numbers($1::uuid) r`, [ask]);
    expect(numbers.locked).toBe(false);
    expect(numbers.contacts.map(c => c.phone)).toEqual(['9848012341', '9848012342', '9848012343']);
    const ready = (await db.query<{ message: string; sound: string }>(`SELECT message, notice_sound(id) sound FROM notifications WHERE community_ready IS NOT NULL AND user_id = $1`, [asker])).rows;
    expect(ready).toEqual([{ message: 'ఇదిగో మీరు అడిగిన Electrician 3 నంబర్లు దొరికాయి! మన గాయత్రి వన్ ఇమేజ్ షేర్ చేయగానే నంబర్లు కనిపిస్తాయి.', sound: 'force' }]);
    expect((await db.query(`SELECT 1 FROM village_listings WHERE source = 'community'`)).rows).toHaveLength(4);
    await as(neighbour);
    expect(await json<unknown>(`SELECT my_community_ask_numbers($1::uuid) r`, [ask])).toBeNull();
    // Someone else cannot unlock another member's numbers.
    expect(await json<boolean>(`SELECT unlock_community_ask_numbers($1::uuid) r`, [ask])).toBe(false);
  });

  it('shows 3 numbers, keeps them on a second search, and opens the next 3 only after a share', async () => {
    await as(asker);
    const first = await json<{ contacts: { phone: string }[]; total: number; has_more: boolean }>(`SELECT reveal_village_contacts('Mancherial', 'service', 'Electrician') r`);
    expect(first.contacts).toHaveLength(3);
    expect(first).toMatchObject({ total: 4, has_more: true });
    const second = await json<{ contacts: { phone: string }[] }>(`SELECT reveal_village_contacts('Mancherial', 'service', 'Electrician') r`);
    expect(second.contacts).toEqual(first.contacts);
    expect((await json<{ need_share: boolean }>(`SELECT reveal_village_contacts('Mancherial', 'service', 'Electrician', NULL, true) r`)).need_share).toBe(true);
    await db.query(`SELECT record_contact_share('Mancherial', 'service', 'Electrician')`);
    const next = await json<{ contacts: { phone: string }[]; round: number; need_share: boolean }>(`SELECT reveal_village_contacts('Mancherial', 'service', 'Electrician', NULL, true) r`);
    expect(next).toMatchObject({ round: 1, need_share: false });
    expect(next.contacts).toHaveLength(3);
    expect(next.contacts).not.toEqual(first.contacts);
    expect((await json<{ need_share: boolean }>(`SELECT reveal_village_contacts('Mancherial', 'service', 'Electrician', NULL, true) r`)).need_share).toBe(true);
  });

  it('stops community requests for a member who muted them', async () => {
    await as(helper);
    await db.query(`SELECT set_community_notices_muted(true)`);
    await as(asker);
    const r = await json<{ asked: { notified: number } }>(`SELECT reveal_village_contacts('Mancherial', 'service', 'Plumber') r`);
    expect(r.asked.notified).toBe(1);
  });

  it('never lets a member turn an ordinary notice into a community one', async () => {
    await db.exec(`ALTER TABLE notifications DISABLE TRIGGER a_prime99_notice; INSERT INTO notifications(user_id, message) VALUES ('${asker}', 'paid only'); ALTER TABLE notifications ENABLE TRIGGER a_prime99_notice;`);
    await expect(db.exec(`UPDATE notifications SET community_ask = gen_random_uuid() WHERE message = 'paid only'`)).rejects.toThrow(/COMMUNITY_NOTICE_PROTECTED/);
  });
});
