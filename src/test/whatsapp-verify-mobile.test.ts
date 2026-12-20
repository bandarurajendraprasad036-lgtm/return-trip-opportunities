import { createHmac } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Row = Record<string, unknown>;
const tables: Record<string, Row[]> = {};

/** In-memory stand-in for the Supabase query builder calls the WhatsApp verify path makes. */
function query(table: string) {
  const rows = () => (tables[table] ??= []);
  const filters: ((row: Row) => boolean)[] = [];
  let patch: Row | null = null;
  let remove = false;
  let cap = Infinity;
  const matching = () => rows().filter(row => filters.every(f => f(row)));
  const result = () => {
    if (patch) { const hit = matching(); hit.forEach(row => Object.assign(row, patch)); return { data: hit, error: null }; }
    if (remove) { const hit = matching(); tables[table] = rows().filter(row => !hit.includes(row)); return { data: hit, error: null }; }
    return { data: matching().slice(0, cap), error: null };
  };
  const builder: Record<string, unknown> = {
    select: () => builder,
    eq: (column: string, value: unknown) => { filters.push(row => row[column] === value); return builder; },
    neq: (column: string, value: unknown) => { filters.push(row => row[column] !== value); return builder; },
    like: (column: string, pattern: string) => { const tail = pattern.replace(/^%/, ''); filters.push(row => String(row[column] ?? '').endsWith(tail)); return builder; },
    limit: (n: number) => { cap = n; return builder; },
    update: (value: Row) => { patch = value; return builder; },
    delete: () => { remove = true; return builder; },
    insert: async (value: Row) => { rows().push({ ...value }); return { error: null }; },
    upsert: async (value: Row) => { tables[table] = rows().filter(row => row['user_id'] !== value['user_id']); rows().push({ ...value }); return { error: null }; },
    maybeSingle: async () => ({ data: matching()[0] ?? null, error: null }),
    then: (resolve: (value: unknown) => void) => resolve(result()),
  };
  return builder;
}

const fakeDb = {
  from: query,
  auth: { getUser: async (token: string) => token === 'member-token'
    ? { data: { user: { id: 'member' } }, error: null }
    : { data: { user: null }, error: new Error('bad token') } },
};
vi.mock('@supabase/supabase-js', () => ({ createClient: () => fakeDb }));

process.env['WASENDER_API_KEY'] = 'test-key';
process.env['SUPABASE_URL'] = 'https://example.supabase.co';
process.env['SUPABASE_SERVICE_ROLE_KEY'] = 'service-key';

function withCode(mobile: string, code = '123456') {
  const hash = createHmac('sha256', 'service-key').update(`${mobile}:${code}`).digest('hex');
  tables['app_settings']!.push({ key: `whatsapp_login_otp:${mobile}`, value: JSON.stringify({ hash, expiresAt: Date.now() + 60_000, attempts: 0, sentAt: Date.now(), windowStart: Date.now(), sends: 1 }) });
}

async function verify(phone: string, token = 'member-token', code = '123456') {
  const { default: handler } = await import('../../api/send-whatsapp');
  let status = 200; let body: Row = {};
  const res = { status(next: number) { status = next; return res; }, json(value: Row) { body = value; return res; } };
  await handler({ method: 'POST', body: { type: 'verify_otp_verify', phone, code }, headers: { authorization: `Bearer ${token}` } }, res);
  return { status, body };
}

describe('signed-in member verifies their mobile with a WhatsApp code', () => {
  beforeEach(() => {
    for (const key of Object.keys(tables)) delete tables[key];
    Object.assign(tables, { app_settings: [], phone_verifications: [], profiles: [{ id: 'member', phone: null }], profile_phone_changes: [] });
  });

  it('saves the number as the member’s verified WhatsApp mobile', async () => {
    withCode('9876543210');
    const { status, body } = await verify('9876543210');
    expect(status).toBe(200);
    expect(body['phone']).toBe('9876543210');
    expect(tables['profiles']![0]!['phone']).toBe('9876543210');
    expect(tables['phone_verifications']).toEqual([expect.objectContaining({ user_id: 'member', phone: '9876543210', provider: 'whatsapp' })]);
  });

  it('refuses a number that another account already uses', async () => {
    tables['profiles']!.push({ id: 'someone-else', phone: '9876543210' });
    withCode('9876543210');
    const { status, body } = await verify('9876543210');
    expect(status).toBe(409);
    expect(body['error']).toBe('MOBILE_ALREADY_REGISTERED');
    expect(tables['phone_verifications']).toEqual([]);
  });

  it('rejects a wrong code without saving anything', async () => {
    withCode('9876543210');
    const { status, body } = await verify('9876543210', 'member-token', '000000');
    expect(status).toBe(400);
    expect(body['error']).toBe('OTP_INCORRECT');
    expect(tables['phone_verifications']).toEqual([]);
  });

  it('requires a signed-in member', async () => {
    withCode('9876543210');
    const { status } = await verify('9876543210', 'not-a-token');
    expect(status).toBe(401);
  });
});
