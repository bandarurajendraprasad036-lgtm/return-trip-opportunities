import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { memberCodeIn } from '../../api/_member-login';
import { parseRashiRequest, rashiRequestText } from '../../api/_rashi-names';
import { incomingMessages } from '../../api/whatsapp-webhook';

describe('one-tap WhatsApp member login', () => {
  it('reads the code the site types, and nothing else', () => {
    expect(memberCodeIn('Hi GayatriOne Member_K7Q2XD')).toBe('Member_K7Q2XD');
    expect(memberCodeIn('hi gayatrione member_k7q2xd')).toBe('Member_K7Q2XD');
    expect(memberCodeIn('Hi')).toBeNull();
    // 0, O, 1 and I are never in a code.
    expect(memberCodeIn('Hi GayatriOne Member_K0Q1XD')).toBeNull();
  });

  it('only this browser (holding the secret) can turn a WhatsApp confirmation into a login, once', () => {
    const server = readFileSync('src/lib/whatsapp-member-login.functions.ts', 'utf8');
    expect(server).toContain("row.data.secret_hash !== await sha256(data.secret)");
    expect(server).toContain("update({ status: 'used', used_at: new Date().toISOString() })\n      .eq('code', data.code).eq('status', 'confirmed')");
    expect(server).toContain("loginProvenPhone(row.data.phone, 'whatsapp')");
    const webhook = readFileSync('api/_member-login.ts', 'utf8');
    expect(webhook).toMatch(/\.eq\('code', code\)\.eq\('status', 'pending'\)\.gt\('expires_at'/);
  });

  it('reads the sender\'s WhatsApp name from Meta\'s contacts list', () => {
    const body = { entry: [{ changes: [{ value: {
      contacts: [{ wa_id: '919876543210', profile: { name: 'Ravi Kumar' } }],
      messages: [{ id: 'wamid.1', from: '919876543210', type: 'text', text: { body: 'Hi GayatriOne Member_K7Q2XD' } }],
    } }] }] };
    expect(incomingMessages(body)).toEqual([{ id: 'wamid.1', mobile: '9876543210', text: 'Hi GayatriOne Member_K7Q2XD', image: false, name: 'Ravi Kumar' }]);
  });

  it('hides the LIVE ON badge under the bell and shows the WhatsApp button to signed-out visitors', () => {
    const bell = readFileSync('src/components/BellJoin.tsx', 'utf8');
    expect(bell).not.toContain('<BellLiveBadge />');
    expect(bell).toContain("{!meLoading && <WhatsAppMemberLogin mode={!me && loginConfig.enable_whatsapp_member_login ? 'login' : 'chat'} />}");
  });

  it('the home page has one chat button: no separate Chat with Admin or WhatsApp pills', () => {
    const home = readFileSync('src/routes/index.tsx', 'utf8');
    expect(home).not.toContain('<AssistantPill');
    expect(home).not.toContain('<WhatsAppPill');
    const button = readFileSync('src/components/WhatsAppMemberLogin.tsx', 'utf8');
    expect(button).toContain('మాతో చాట్ చేయండి');
    expect(button).toContain("(WhatsApp లో &apos;Hi&apos; పంపండి)");
  });

  it('the 2027 rashi search glows until it is first touched, remembered on the device', () => {
    const search = readFileSync('src/components/RashiSearch.tsx', 'utf8');
    expect(search).toContain("glowing ? 'rashi-glow' : ''");
    expect(search).toContain('onPointerDown={stopGlow} onFocusCapture={stopGlow}');
    expect(search).toContain("localStorage.setItem(GLOW_SEEN_KEY, '1')");
  });
});

describe('2027 rashi phalalu on WhatsApp', () => {
  it('the site button types a message the webhook understands', () => {
    expect(rashiRequestText(8)).toBe('2027 ధనస్సు రాశి ఫలాలు కావాలి');
    expect(parseRashiRequest(rashiRequestText(8))).toBe(8);
    expect(parseRashiRequest('2027 dhanu rasi phalalu')).toBe(8);
    expect(parseRashiRequest('2027 మకర రాశి ఫలితాలు')).toBe(9);
    expect(parseRashiRequest('2027 తులా రాశి ఫలాలు కావాలి')).toBe(6);
    expect(parseRashiRequest('2027 ధనస్సు రాశి ఫలాలు కావాలి')).toBe(8);
    expect(parseRashiRequest('తుల రాశి ఫలాలు కావాలి')).toBe(6);
    expect(parseRashiRequest('Simha rasi phalalu')).toBe(4);
  });

  it('ignores ordinary messages', () => {
    expect(parseRashiRequest('Hi')).toBeNull();
    // Any form gets the forecast: a bare rashi name too, in Telugu or English.
    expect(parseRashiRequest('ధనస్సు రాశి')).toBe(8);
    expect(parseRashiRequest('ధనస్సు')).toBe(8);
    expect(parseRashiRequest('Leo')).toBe(4);
    expect(parseRashiRequest('dhanu rasi')).toBe(8);
    expect(parseRashiRequest('మకరం')).toBe(9);
    // A town typed while registering is not a rashi; a long sentence without రాశి/ఫలాలు is not either.
    expect(parseRashiRequest('సింహాచలం')).toBeNull();
    expect(parseRashiRequest('Simhachalam')).toBeNull();
    expect(parseRashiRequest('నాకు కన్య పెళ్లి సంబంధం కావాలి ఊరు')).toBeNull();
    expect(parseRashiRequest('2027 లో లారీ కావాలి')).toBeNull();
  });
});

describe('profile: a customer saves without a sub-category', () => {
  it('a customer is never asked for a sub-category; a provider ticks works', () => {
    const profile = readFileSync('src/components/AccountProfile.tsx', 'utf8');
    expect(profile).toContain(": choiceKind === 'employer' ? CUSTOMER_CATEGORY : choice.category.trim();");
    expect(profile).toContain('{roleChosen && !isCustomer && !vehicleProfile && (');
  });
});
