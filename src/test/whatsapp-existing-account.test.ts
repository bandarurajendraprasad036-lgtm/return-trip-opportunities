import { createHmac } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Row = Record<string, unknown>;
const tables: Record<string, Row[]> = {};
const created: string[] = [];

/** Small in-memory stand-in for the Supabase query builder calls the WhatsApp handler makes. */
function query(table: string) {
  const rows = () => (tables[table] ??= []);
  let filters: ((row: Row) => boolean)[] = [];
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
    or: (expr: string) => { const values = expr.split(',').map(part => part.split('.eq.')[1]); filters.push(row => values.includes(String(row['phone']))); return builder; },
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
  auth: { admin: {
    getUserById: async (id: string) => ({ data: { user: { id, email: id === 'new-user' ? '9876543210@phone.returnconnect.app' : `${id}@gmail.com` } } }),
    createUser: async () => { created.push('new-user'); tables['profiles']!.push({ id: 'new-user', phone: null }); return { data: { user: { id: 'new-user' } }, error: null }; },
    generateLink: async ({ email }: { email: string }) => ({ data: { properties: { hashed_token: `token-for-${email}` } }, error: null }),
  } },
};
vi.mock('@supabase/supabase-js', () => ({ createClient: () => fakeDb }));

process.env['WASENDER_API_KEY'] = 'test-key';
process.env['SUPABASE_URL'] = 'https://example.supabase.co';
process.env['SUPABASE_SERVICE_ROLE_KEY'] = 'service-key';

function withCode(mobile: string, code = '123456') {
  const hash = createHmac('sha256', 'service-key').update(`${mobile}:${code}`).digest('hex');
  tables['app_settings']!.push({ key: `whatsapp_login_otp:${mobile}`, value: JSON.stringify({ hash, expiresAt: Date.now() + 60_000, attempts: 0, sentAt: Date.now(), windowStart: Date.now(), sends: 1 }) });
}

async function verify(phone: string) {
  const { default: handler } = await import('../../api/send-whatsapp');
  let status = 200; let body: Row = {};
  const res = { status(code: number) { status = code; return res; }, json(value: Row) { body = value; return res; } };
  await handler({ method: 'POST', body: { type: 'login_otp_verify', phone, code: '123456' }, headers: {} }, res);
  return { status, body };
}

describe('WhatsApp OTP login with a number already on an account', () => {
  beforeEach(() => {
    for (const key of Object.keys(tables)) delete tables[key];
    Object.assign(tables, { app_settings: [], phone_verifications: [], profiles: [], account_blocks: [] });
    created.length = 0;
  });

  it('signs into the existing Gmail account that saved the number and marks it verified', async () => {
    tables['profiles']!.push({ id: 'gmail-user', phone: '7032436036' });
    withCode('7032436036');
    const { status, body } = await verify('7032436036');
    expect(status).toBe(200);
    expect(body['tokenHash']).toBe('token-for-gmail-user@gmail.com');
    expect(created).toEqual([]);
    expect(tables['phone_verifications']).toEqual([expect.objectContaining({ user_id: 'gmail-user', phone: '7032436036', provider: 'whatsapp' })]);
  });

  it('also matches a number saved as +91…', async () => {
    tables['profiles']!.push({ id: 'gmail-user', phone: '+917032436036' });
    withCode('7032436036');
    expect((await verify('7032436036')).body['tokenHash']).toBe('token-for-gmail-user@gmail.com');
  });

  it('prefers the verified owner of the number', async () => {
    tables['profiles']!.push({ id: 'other', phone: '7032436036' }, { id: 'verified-user', phone: '' });
    tables['phone_verifications']!.push({ user_id: 'verified-user', phone: '7032436036' });
    withCode('7032436036');
    expect((await verify('7032436036')).body['tokenHash']).toBe('token-for-verified-user@gmail.com');
  });

  it('refuses to guess when two accounts saved the same unverified number', async () => {
    tables['profiles']!.push({ id: 'a', phone: '7032436036' }, { id: 'b', phone: '+917032436036' });
    withCode('7032436036');
    const { status, body } = await verify('7032436036');
    expect(status).toBe(409);
    expect(body['error']).toBe('MOBILE_ON_MANY_ACCOUNTS');
  });

  it('does not sign into a blocked account', async () => {
    tables['profiles']!.push({ id: 'gmail-user', phone: '7032436036' });
    tables['account_blocks']!.push({ user_id: 'gmail-user' });
    withCode('7032436036');
    const { status, body } = await verify('7032436036');
    expect(status).toBe(403);
    expect(body['error']).toBe('ACCOUNT_BLOCKED');
    expect(body['tokenHash']).toBeUndefined();
  });

  it('creates a new account when nobody has the number', async () => {
    withCode('9876543210');
    const { status, body } = await verify('9876543210');
    expect(status).toBe(200);
    expect(created).toEqual(['new-user']);
    expect(body['tokenHash']).toBe('token-for-9876543210@phone.returnconnect.app');
  });

  it('rejects a wrong code without signing in', async () => {
    tables['profiles']!.push({ id: 'gmail-user', phone: '7032436036' });
    withCode('7032436036', '654321');
    const { status, body } = await verify('7032436036');
    expect(status).toBe(400);
    expect(body['tokenHash']).toBeUndefined();
  });
});
