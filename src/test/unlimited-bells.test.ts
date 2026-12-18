import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { adminFoldMatches } from '@/components/AdminFold';

describe('admin search', () => {
  it('opens sections by Telugu or English words', () => {
    expect(adminFoldMatches('గంట', 'గంట నోటిఫికేషన్లు · Bell notifications')).toBe(true);
    expect(adminFoldMatches('prime', 'ప్లాన్ ఇవ్వండి · Plan grant', 'prime 749')).toBe(true);
    expect(adminFoldMatches('whatsapp plan', 'ప్లాన్లు · Plans')).toBe(false);
  });
});

describe('migration 0210: no daily bell limit for admin, 7032436036 and ₹749', () => {
  let db: PGlite;
  const free = '11111111-1111-4111-8111-111111111111';
  const prime = '22222222-2222-4222-8222-222222222222';
  const adminNumber = '33333333-3333-4333-8333-333333333333';
  const admin = '44444444-4444-4444-8444-444444444444';
  const ring = async (user: string, times: number) => {
    for (let i = 0; i < times; i++) {
      try {
        await db.exec(`BEGIN; SELECT set_config('test.user', '${user}', true); SELECT consume_daily_bell(); COMMIT;`);
      } catch (error) {
        await db.exec('ROLLBACK');
        throw error;
      }
    }
  };

  beforeAll(async () => {
    db = new PGlite();
    await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.user',true),'')::uuid $$;
      CREATE TABLE user_roles(user_id uuid, role text);
      CREATE TABLE tiers(user_id uuid PRIMARY KEY, tier text);
      CREATE TABLE phone_verifications(user_id uuid, phone text, provider text, verified_at timestamptz);
      CREATE TABLE bell_daily_usage(user_id uuid, day date, rings integer, PRIMARY KEY (user_id, day));
      CREATE FUNCTION has_role(uuid, text) RETURNS boolean LANGUAGE sql AS $$ SELECT EXISTS (SELECT 1 FROM user_roles WHERE user_id = $1 AND role = $2) $$;
      CREATE FUNCTION plan_tier(uuid) RETURNS text LANGUAGE sql AS $$ SELECT coalesce((SELECT tier FROM tiers WHERE user_id = $1), 'free') $$;
      INSERT INTO tiers VALUES ('${prime}', 'p749');
      INSERT INTO user_roles VALUES ('${admin}', 'admin');
      INSERT INTO phone_verifications VALUES ('${adminNumber}', '+917032436036', 'firebase', now());`);
    await db.exec(readFileSync('drizzle/migrations/0210_unlimited_bells_for_prime.sql', 'utf8'));
  });
  afterAll(async () => { await db.close(); });

  it('keeps the 3-a-day limit for free members', async () => {
    await ring(free, 3);
    await expect(ring(free, 1)).rejects.toThrow(/DAILY_BELL_LIMIT/);
  });

  it('lets ₹749 / Permanent Prime, the admin number and admins ring any number of times', async () => {
    for (const user of [prime, adminNumber, admin]) await expect(ring(user, 10)).resolves.toBeUndefined();
    expect((await db.query(`SELECT 1 FROM bell_daily_usage WHERE user_id <> '${free}'`)).rows).toHaveLength(0);
  });

  it('needs the admin number to be verified', async () => {
    const other = '55555555-5555-4555-8555-555555555555';
    await db.exec(`INSERT INTO phone_verifications VALUES ('${other}', '7032436036', 'firebase', NULL)`);
    expect((await db.query<{ r: boolean }>(`SELECT unlimited_bells('${other}') r`)).rows[0]!.r).toBe(false);
  });
});
