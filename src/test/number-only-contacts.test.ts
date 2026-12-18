import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { contactsFromPaste } from '@/lib/invites';
import { displayContactName, sortContacts, type VehicleContact } from '@/lib/vehicle-contacts';
import { EXISTING_NUMBER_MESSAGE, existingNumberNeedsProfile, missingProfileLabels } from '@/lib/existing-number';

describe('bulk paste lines', () => {
  it('keeps number-only lines next to name + number and number + name', () => {
    expect(contactsFromPaste('Ravi 9848012345\n9123456780 Sita\n9876543210')).toEqual([
      { phone: '9848012345', name: 'Ravi' },
      { phone: '9123456780', name: 'Sita' },
      { phone: '9876543210', name: '' },
    ]);
  });
});

describe('contact display helpers', () => {
  it('shows a nameless driver as Driver / Member', () => {
    expect(displayContactName({ name: 'Driver / Member' })).toContain('Driver / Member');
    expect(displayContactName({ name: '' })).toContain('Driver / Member');
    expect(displayContactName({ name: 'Ravi' })).toBe('Ravi');
  });
  it('lists contacts with numbers first', () => {
    const rows = [{ id: 'a', phone: null }, { id: 'b', phone: '9848012345' }] as VehicleContact[];
    expect(sortContacts(rows).map(r => r.id)).toEqual(['b', 'a']);
  });
  it('asks for the profile only when the number was uploaded and details are missing', () => {
    expect(EXISTING_NUMBER_MESSAGE).toBe('మీ నంబర్ ఆల్రెడీ ఉంది, దయచేసి మీ ప్రొఫైల్ వివరాలు పూర్తిగా నింపండి');
    expect(existingNumberNeedsProfile({ listed: true, missing: ['photo'] })).toBe(true);
    expect(existingNumberNeedsProfile({ listed: true, missing: [] })).toBe(false);
    expect(existingNumberNeedsProfile({ listed: false, missing: ['name'] })).toBe(false);
    expect(missingProfileLabels(['name', 'other'])).toEqual(['పేరు (Name)']);
  });
});

describe('migration 0208', () => {
  let db: PGlite;
  const admin = '11111111-1111-4111-8111-111111111111';
  const driver = '22222222-2222-4222-8222-222222222222';
  const viewer = '33333333-3333-4333-8333-333333333333';
  const as = (user: string) => db.query(`SELECT set_config('test.user', '${user}', false)`);

  beforeAll(async () => {
    db = new PGlite();
    await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.user',true),'')::uuid $$;
      CREATE TABLE settings(paid uuid);
      CREATE FUNCTION has_role(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT $1 = '${admin}'::uuid $$;
      CREATE FUNCTION vehicle_contact_access(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT EXISTS(SELECT 1 FROM settings WHERE paid=$1) $$;
      CREATE FUNCTION account_allowed(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
      CREATE FUNCTION directory_kind(text) RETURNS text LANGUAGE sql AS $$ SELECT CASE WHEN $1 IN ('vehicle_drivers','lorry_owners','car_auto_owners') THEN 'vehicle' ELSE 'service' END $$;
      CREATE FUNCTION mobile10(text) RETURNS text LANGUAGE sql AS $$ SELECT right(regexp_replace(coalesce($1,''),'[^0-9]','','g'),10) $$;
      CREATE FUNCTION free_work_area_key(text) RETURNS text LANGUAGE sql AS $$ SELECT lower(trim(coalesce($1,''))) $$;
      CREATE TABLE profiles(id uuid PRIMARY KEY, full_name text, phone text, location text, photo_path text, hide_phone boolean DEFAULT false);
      CREATE TABLE account_programs(user_id uuid PRIMARY KEY, occupation text, category text);
      CREATE TABLE phone_verifications(user_id uuid, phone text);
      CREATE TABLE posts(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, module text, status text, from_place text, vehicle_type text, created_at timestamptz DEFAULT now());
      CREATE TABLE village_listings(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), town text, district text, kind text, category text, vehicle_type text,
        name text CHECK (char_length(name) BETWEEN 2 AND 60), phone text, consent boolean, active boolean, created_by uuid, contact_category text, source text,
        claimed_by uuid, claimed_at timestamptz, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now(), UNIQUE (town, kind, phone));
      INSERT INTO profiles(id, full_name, phone, location) VALUES ('${driver}', '', '9000000001', ''), ('${viewer}', 'Viewer', '9000000099', 'Mancherial');
      INSERT INTO phone_verifications VALUES ('${driver}', '9000000001');
      INSERT INTO profiles(id, full_name, phone, location) VALUES ('44444444-4444-4444-8444-444444444444', 'Owner Raju', '9000000044', 'Mancherial');
      INSERT INTO posts(user_id, module, status, from_place, vehicle_type) VALUES ('44444444-4444-4444-8444-444444444444', 'vehicle', 'active', 'Mancherial', 'Tata Ace');`);
    await db.exec(readFileSync('drizzle/migrations/0208_number_only_contacts_and_claim.sql', 'utf8'));
    await as(admin);
    await db.query(`SELECT admin_save_directory_contacts($1::jsonb, 'Mancherial', '', 'vehicle_drivers', 'Auto')`,
      [JSON.stringify([{ phone: '9000000001', name: '' }, { phone: '9000000002', name: 'Ravi' }])]);
  });
  afterAll(async () => { await db.close(); });

  it('saves a number-only row as Driver / Member and skips duplicates', async () => {
    const names = (await db.query<{ phone: string; name: string }>(`SELECT phone, name FROM village_listings ORDER BY phone`)).rows;
    expect(names).toEqual([{ phone: '9000000001', name: 'Driver / Member' }, { phone: '9000000002', name: 'Ravi' }]);
    const again = (await db.query<{ r: { saved: number; duplicates: number } }>(`SELECT admin_save_directory_contacts($1::jsonb, 'Mancherial', '', 'vehicle_drivers', 'Auto') r`,
      [JSON.stringify([{ phone: '9000000001' }, { phone: '+91 90000 00003' }])])).rows[0]!.r;
    expect(again).toMatchObject({ saved: 1, duplicates: 1 });
  });

  it('lists every vehicle number in the village, filtered by vehicle type', async () => {
    await as(viewer);
    const all = (await db.query<{ c: { name: string; vehicle: string; phone: string | null; source: string } }>(`SELECT c FROM village_vehicle_contacts('Mancherial') c`)).rows.map(r => r.c);
    expect(all.filter(c => c.source === 'listing').map(c => c.phone).sort()).toEqual(['9000000001', '9000000002', '9000000003']);
    const autos = (await db.query(`SELECT c FROM village_vehicle_contacts('Mancherial', 'auto') c`)).rows;
    expect(autos).toHaveLength(3);
    expect((await db.query(`SELECT c FROM village_vehicle_contacts('Karimnagar') c`)).rows).toHaveLength(0);
  });

  it("hides a member's own phone from unpaid viewers and shows it to paid ones", async () => {
    await as(viewer);
    const member = async () => (await db.query<{ c: { phone: string | null } }>(`SELECT c FROM village_vehicle_contacts('Mancherial', 'tata ace') c`)).rows[0]!.c;
    expect((await member()).phone).toBeNull();
    await db.exec(`INSERT INTO settings VALUES ('${viewer}')`);
    expect((await member()).phone).toBe('9000000044');
  });

  it('tells the logged-in driver their number exists and what is missing', async () => {
    await as(driver);
    const status = (await db.query<{ s: { listed: boolean; missing: string[] } }>(`SELECT my_existing_number_status() s`)).rows[0]!.s;
    expect(status).toEqual({ listed: true, missing: ['name', 'photo', 'village', 'vehicle'] });
    await as(viewer);
    expect((await db.query<{ s: { listed: boolean } }>(`SELECT my_existing_number_status() s`)).rows[0]!.s.listed).toBe(false);
  });

  it("puts the driver's saved name on their uploaded record", async () => {
    await db.exec(`UPDATE village_listings SET claimed_by='${driver}' WHERE phone='9000000001'; UPDATE profiles SET full_name='Suresh' WHERE id='${driver}'`);
    expect((await db.query<{ name: string }>(`SELECT name FROM village_listings WHERE phone='9000000001'`)).rows[0]!.name).toBe('Suresh');
  });
});
