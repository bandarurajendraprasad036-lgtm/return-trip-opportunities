import { beforeEach, describe, expect, it, vi } from 'vitest';

type Call = { table: string; op: string; value?: unknown };
const calls: Call[] = [];

/** Every table answers "nothing yet"; writes are recorded so the test can see what the webhook kept. */
function fakeDb() {
  return {
    from(table: string) {
      const query: Record<string, unknown> = {};
      const done = { data: null, error: null, count: 0 };
      for (const name of ['select', 'eq', 'is', 'gte', 'gt', 'not', 'in', 'order', 'limit']) query[name] = () => query;
      query['maybeSingle'] = async () => done;
      query['single'] = async () => done;
      query['then'] = (resolve: (value: unknown) => unknown) => resolve(done);
      for (const op of ['insert', 'upsert', 'update', 'delete']) query[op] = (value?: unknown) => { calls.push({ table, op, value }); return query; };
      return query;
    },
    rpc: async () => ({ data: null, error: null }),
  };
}

const sendReply = vi.fn(async () => ({ ok: true }));
const sendNotice = vi.fn(async () => ({ ok: true }));

vi.mock('../../api/send-whatsapp', async importOriginal => ({ ...(await importOriginal<object>()), supabaseAdmin: () => fakeDb() }));
vi.mock('../../api/_authkey', async importOriginal => ({
  ...(await importOriginal<object>()),
  readAuthkeyConfig: async () => ({ webhookToken: 'secret', brandNumber: '917995799088' }),
}));
vi.mock('../../api/_whatsapp-config', async importOriginal => ({ ...(await importOriginal<object>()), sendReply, sendNotice }));

const { default: handler, AUTO_REPLIES_ENABLED } = await import('../../api/whatsapp-webhook');

function incoming(id: string, text: string) {
  return {
    entry: [{ changes: [{ value: {
      contacts: [{ wa_id: '919876543210', profile: { name: 'Ravi' } }],
      messages: [{ from: '919876543210', id, type: 'text', text: { body: text } }],
    } }] }],
  };
}

async function post(body: unknown) {
  let status = 0;
  let json: unknown;
  const res = { status(code: number) { status = code; return res; }, json(value: unknown) { json = value; return res; }, send(value: unknown) { json = value; return res; } };
  await handler({ method: 'POST', query: { token: 'secret' }, headers: {}, body }, res);
  return { status, json };
}

describe('917995799088 webhook with auto-replies switched off', () => {
  beforeEach(() => { calls.length = 0; sendReply.mockClear(); sendNotice.mockClear(); });

  it('is switched off', () => {
    expect(AUTO_REPLIES_ENABLED).toBe(false);
  });

  it.each([
    ['Hi'],
    ['2027 మేష రాశి ఫలాలు కావాలి'],
    ['నా జాతకం పంపండి'],
    ['1'],
    ['ఎక్కడ ఉన్నారు?'],
  ])('"%s" gets no WhatsApp reply but the number and name are kept', async text => {
    const result = await post(incoming(`m-${text}`, text));
    expect(result.status).toBe(200);
    expect(sendReply).not.toHaveBeenCalled();
    expect(sendNotice).not.toHaveBeenCalled();
    expect(calls).toContainEqual(expect.objectContaining({
      table: 'whatsapp_inbound', op: 'insert', value: expect.objectContaining({ phone: '9876543210', sender_name: 'Ravi', body: text }),
    }));
  });

  it('"OK" still confirms the daily alert and "STOP" still opts out, with nothing sent back', async () => {
    await post(incoming('m-ok', 'OK'));
    await post(incoming('m-stop', 'STOP'));
    expect(calls.some(call => call.table === 'whatsapp_confirmations' && call.op === 'insert')).toBe(true);
    expect(calls.some(call => call.table === 'whatsapp_opt_outs' && call.op === 'upsert')).toBe(true);
    expect(sendReply).not.toHaveBeenCalled();
    expect(sendNotice).not.toHaveBeenCalled();
  });
});
