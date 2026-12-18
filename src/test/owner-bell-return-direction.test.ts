import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it } from 'vitest';

let db: PGlite;
const member = '11111111-1111-4111-8111-111111111111';
const owner = '22222222-2222-4222-8222-222222222222';
const trader = '33333333-3333-4333-8333-333333333333';
const ownerPost = '44444444-4444-4444-8444-444444444444';
const traderPost = '55555555-5555-4555-8555-555555555555';
const oldOwnerPost = '66666666-6666-4666-8666-666666666666';

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.user',true),'')::uuid $$;
    CREATE FUNCTION consume_daily_bell() RETURNS void LANGUAGE sql AS $$ SELECT $$;
    CREATE FUNCTION has_paid_bell(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
    CREATE FUNCTION has_role(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
    CREATE FUNCTION profile_ready_for_actions(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
    CREATE FUNCTION account_allowed(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
    CREATE FUNCTION vehicle_contact_access(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
    CREATE TABLE profiles(id uuid PRIMARY KEY, location text);
    CREATE TABLE posts(id uuid PRIMARY KEY, user_id uuid, module text, kind text, from_place text, to_place text, vehicle_type text);
    CREATE FUNCTION ring_post(uuid) RETURNS uuid LANGUAGE sql AS $$ SELECT user_id FROM posts WHERE id=$1 $$;
    CREATE TABLE vehicle_bell_demands(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, post_id uuid, category text, display_name text, from_place text, to_place text, vehicle_type text);
    CREATE UNIQUE INDEX vehicle_bell_demands_post_member ON vehicle_bell_demands(user_id, post_id) WHERE post_id IS NOT NULL;
    INSERT INTO posts VALUES
      ('${ownerPost}','${owner}','vehicle','owner','Mancherial','Hyderabad','Lorry'),
      ('${traderPost}','${trader}','vehicle','business','Hyderabad','Mancherial','Lorry'),
      ('${oldOwnerPost}','${owner}','vehicle','owner','Karimnagar','Warangal','Lorry');
    INSERT INTO vehicle_bell_demands(user_id,post_id,category,display_name,from_place,to_place,vehicle_type)
      VALUES('${member}','${oldOwnerPost}','returns','','Karimnagar','Warangal','Lorry');`);
  await db.exec(readFileSync('drizzle/migrations/0206_owner_bell_return_direction.sql', 'utf8'));
  await db.query(`SELECT set_config('test.user', '${member}', false)`);
});
afterAll(async () => { await db.close(); });

const routeOf = async (post: string) =>
  (await db.query<{ route: string }>(`SELECT from_place||' -> '||to_place AS route FROM vehicle_bell_demands WHERE post_id='${post}'`)).rows[0]?.route;

it('lists a bell on an owner going Mancherial -> Hyderabad as the return trip Hyderabad -> Mancherial', async () => {
  await db.query(`SELECT ring_vehicle_demand('${ownerPost}'::uuid)`);
  expect(await routeOf(ownerPost)).toBe('Hyderabad -> Mancherial');
});

it("keeps a trader's Hyderabad -> Mancherial post exactly as posted", async () => {
  await db.query(`SELECT ring_vehicle_demand('${traderPost}'::uuid)`);
  expect(await routeOf(traderPost)).toBe('Hyderabad -> Mancherial');
});

it('moves bells already rung on owner posts to the return direction', async () => {
  expect(await routeOf(oldOwnerPost)).toBe('Warangal -> Karimnagar');
});
