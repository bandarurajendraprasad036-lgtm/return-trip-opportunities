import { afterEach, describe, expect, it, vi } from 'vitest';
import { WHERE_REPLY, classify, cleanAnswer, incomingMessages, withSiteLink } from '../../api/whatsapp-webhook';
import { oneLine, sendConversationText, sendNoticeWith, sendTemplate, tokenMatches, type AuthkeyConfig } from '../../api/_authkey';
import { onboardingMessage, registerHelpText } from '../../api/_onboarding';

describe('WhatsApp auto-reply rules', () => {
  it('answers greetings and first messages with the welcome menu', () => {
    for (const text of ['Hi', 'hello!', 'హాయ్', 'Hello sir I need a plumber']) expect(classify(text, false)).toBe('hi');
    expect(classify('evening lorry available?', true)).toBe('hi');
    expect(classify('evening lorry available?', false)).toBe('none');
  });

  it('maps 1 / 2 / 3, OK and NO / STOP', () => {
    expect(classify(' 2 ', false)).toBe('menu_2');
    expect(classify('3)', true)).toBe('menu_3');
    expect(classify('Ok 👍', false)).toBe('ok');
    expect(classify('STOP', true)).toBe('opt_out');
    expect(classify('no.', false)).toBe('opt_out');
  });

  it('answers registration / link / download questions and "which town?"', () => {
    for (const text of ['నేను ఎలా రిజిస్ట్రేషన్ చేసుకోవాలి గాయత్రి వన్', 'రిజిస్ట్రేషన్', 'గాయత్రి వన్ లింక్', 'డౌన్లోడ్', 'డౌన్‌లోడ్', 'Register', 'Join cheyali', 'ఎలా?'])
      expect(classify(text, false)).toBe('register');
    for (const text of ['మీది ఏ ఊరు', 'మీరు ఎక్కడ ఉంటారు?', 'where are you from']) expect(classify(text, false)).toBe('where');
    // Existing replies keep priority.
    expect(classify('8', false)).toBe('menu_8');
    expect(classify('పోస్ట్ ఎలా పెట్టాలి?', false)).toBe('dont_know');
    expect(classify('కరీంనగర్', false)).toBe('none');
  });

  it('puts the site link in every reply', () => {
    expect(withSiteLink('ధన్యవాదాలు')).toContain('https://gayatrione.com');
    expect(withSiteLink('see https://www.gayatrione.com/?setup=9876543210')).toBe('see https://www.gayatrione.com/?setup=9876543210');
    expect(WHERE_REPLY).toContain('మంచిర్యాల (తెలంగాణ)');
    expect(registerHelpText('9876543210')).toContain('/?setup=9876543210');
  });
});

describe('WhatsApp registration answers and morning messages', () => {
  it('accepts real town / work names only', () => {
    expect(cleanAnswer('  కాకినాడ  ')).toBe('కాకినాడ');
    expect(cleanAnswer('Ram Nagar')).toBe('Ram Nagar');
    for (const bad of ['a', '12345', 'https://spam.example', 'x'.repeat(61)]) expect(cleanAnswer(bad)).toBeNull();
  });

  it('builds the day-5 request with the subscribe link and the business offer', () => {
    const whatsapp = onboardingMessage('day5', '9123456789', true, true);
    expect(whatsapp).toContain('https://www.gayatrione.com/subscribe?phone=9123456789');
    expect(whatsapp).toContain('రిటర్న్ ట్రిప్స్');
    expect(whatsapp).toContain('NO అని రిప్లై');
    const app = onboardingMessage('day5', '9123456789', false, false);
    expect(app).not.toContain('రిటర్న్ ట్రిప్స్');
    expect(app).not.toContain('NO అని రిప్లై');
    expect(onboardingMessage('day1', '9123456789', false, true)).toContain('https://www.gayatrione.com/?setup=9123456789');
  });
});

const CONFIG: AuthkeyConfig = { apiKey: 'ak-test-key', otpWid: '111', serviceWid: '60026', vehicleWid: '60025', brandNumber: '917995799088', webhookToken: 'token-'.repeat(5) };

describe('Authkey official WhatsApp sending', () => {
  afterEach(() => vi.unstubAllGlobals());

  const capture = (status = 200, answer: unknown = { Message: 'Submitted Successfully', LogID: 'abc123' }) => {
    const calls: { url: string; headers: Record<string, string>; body: Record<string, unknown> }[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, headers: init.headers as Record<string, string>, body: JSON.parse(String(init.body)) });
      return new Response(JSON.stringify(answer), { status });
    }));
    return calls;
  };

  it('sends a template with the key as Basic auth and the text as {{1}}', async () => {
    const calls = capture();
    expect(await sendNoticeWith(CONFIG, '9123456701', 'నమస్కారం!\n\n1️⃣ వెహికల్స్\n2️⃣ పనులు', 'vehicle')).toEqual({ phone: '+919123456701', ok: true });
    expect(calls[0]!.url).toBe('https://console.authkey.io/restapi/requestjson.php');
    expect(calls[0]!.headers['Authorization']).toBe('Basic ak-test-key');
    expect(calls[0]!.body).toEqual({ country_code: '91', mobile: '9123456701', wid: '60025', type: 'text', bodyValues: { '1': 'నమస్కారం! | 1️⃣ వెహికల్స్ | 2️⃣ పనులు' } });
    await sendNoticeWith(CONFIG, '9123456701', 'hi');
    expect(calls[1]!.body['wid']).toBe('60026');
  });

  it('replies with free text from 917995799088, line breaks kept', async () => {
    const calls = capture(200, { status: 'success' });
    expect((await sendConversationText(CONFIG, '9123456701', 'line 1\nline 2')).ok).toBe(true);
    expect(calls[0]!.url).toBe('https://console.authkey.io/restapi/convjson.php');
    expect(calls[0]!.body).toEqual({ mobile: '919123456701', message_type: 'text', brand_number: '917995799088', message: 'line 1\nline 2' });
  });

  it('counts only a log id or a submitted/success answer as sent', async () => {
    capture(200, { Message: 'Invalid Authkey' });
    expect(await sendTemplate(CONFIG, '9123456701', '111', { '1': '123456' })).toMatchObject({ ok: false, error: 'NOT_ACCEPTED' });
    capture(200, { Message: 'Insufficient balance' });
    expect((await sendTemplate(CONFIG, '9123456701', '111', { '1': '123456' })).ok).toBe(false);
    capture(401, { Message: 'Unauthorized' });
    expect(await sendTemplate(CONFIG, '9123456701', '111', { '1': '123456' })).toMatchObject({ ok: false, error: 'HTTP_401' });
    capture(200, { logid: 'x1' });
    expect((await sendTemplate(CONFIG, '9123456701', '111', { '1': '123456' })).ok).toBe(true);
    vi.stubGlobal('fetch', vi.fn(async () => { throw Object.assign(new Error('timed out'), { name: 'TimeoutError' }); }));
    expect(await sendTemplate(CONFIG, '9123456701', '111', { '1': '123456' }, 10)).toMatchObject({ ok: false, error: 'TIMEOUT' });
  });

  it('never calls Authkey without a key or template id', async () => {
    const calls = capture();
    expect(await sendTemplate({ ...CONFIG, apiKey: '' }, '9123456701', '111', {})).toMatchObject({ ok: false, error: 'NOT_CONFIGURED' });
    expect(await sendTemplate(CONFIG, '9123456701', '', {})).toMatchObject({ ok: false, error: 'NOT_CONFIGURED' });
    expect(calls).toHaveLength(0);
  });

  it('keeps template variables on one line and within the length limit', () => {
    expect(oneLine('a\n\n  b   c\r\nd')).toBe('a | b c | d');
    const long = oneLine('పదం '.repeat(400));
    expect(long.length).toBeLessThanOrEqual(900);
    expect(long.endsWith('…')).toBe(true);
    expect(long).not.toMatch(/\n| {5}/);
  });
});

describe('Authkey incoming webhook', () => {
  it('reads Meta-format text, buttons and images, and ignores delivery statuses and our own number', () => {
    const body = { entry: [{ changes: [{ value: {
      messages: [
        { from: '919123456701', id: 'wamid.1', type: 'text', text: { body: 'Hi' } },
        { from: '919123456702', id: 'wamid.2', type: 'interactive', interactive: { button_reply: { id: '1', title: '1' } } },
        { from: '919123456703', id: 'wamid.3', type: 'image', image: { id: 'm1', caption: 'paid' } },
        { from: '917995799088', id: 'wamid.4', type: 'text', text: { body: 'echo' } },
      ],
      statuses: [{ id: 'wamid.0', status: 'delivered', recipient_id: '919123456709' }],
    } }] }] };
    expect(incomingMessages(body, '917995799088')).toEqual([
      { id: 'wamid.1', mobile: '9123456701', text: 'Hi', image: false },
      { id: 'wamid.2', mobile: '9123456702', text: '1', image: false },
      { id: 'wamid.3', mobile: '9123456703', text: 'paid', image: true },
    ]);
    expect(incomingMessages({ entry: [{ changes: [{ value: { statuses: [{ status: 'read' }] } }] }] }, '917995799088')).toEqual([]);
  });

  it('reads a flat Authkey body and gives a stable id when none is sent', () => {
    expect(incomingMessages({ mobile: '919123456701', message: 'నా AI జాతకం', message_type: 'text', message_id: 'ak-1' })).toEqual([{ id: 'ak-1', mobile: '9123456701', text: 'నా AI జాతకం', image: false }]);
    const [first] = incomingMessages({ from: '9123456701', text: 'Hi', timestamp: 1798350000 });
    const [again] = incomingMessages({ from: '9123456701', text: 'Hi', timestamp: 1798350010 });
    expect(first!.id).toBe(again!.id);
    expect(incomingMessages({ mobile: '919123456701', message_type: 'image', media_url: 'https://cdn.example/pay.jpg' })[0]).toMatchObject({ image: true, text: '' });
    expect(incomingMessages({ mobile: '12345', message: 'Hi' })).toEqual([]);
  });

  it('accepts only the exact webhook token', () => {
    expect(tokenMatches(CONFIG.webhookToken, CONFIG.webhookToken)).toBe(true);
    expect(tokenMatches('wrong', CONFIG.webhookToken)).toBe(false);
    expect(tokenMatches('', CONFIG.webhookToken)).toBe(false);
    expect(tokenMatches('anything', '')).toBe(false);
  });
});

