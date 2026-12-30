import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { escalationFor } from '@/lib/admin-escalation';
import { meetingLinkIn, meetingUrl } from '@/lib/video-meeting';

describe('Chat with Admin auto-bot', () => {
  it('sends only money and urgent matters to the Admin dashboard', () => {
    expect(escalationFor('నేను ₹349 పేమెంట్ చేశాను కానీ ప్లాన్ రాలేదు')).toBe('payment');
    expect(escalationFor('my refund please')).toBe('payment');
    expect(escalationFor('UPI లో డబ్బులు కట్ అయ్యాయి')).toBe('payment');
    expect(escalationFor('అత్యవసరం, యాక్సిడెంట్ అయింది')).toBe('safety');
    expect(escalationFor('ఈ వ్యక్తి మోసం చేశాడు')).toBe('safety');
    expect(escalationFor('గంట ఎలా కొట్టాలి?')).toBeNull();
    expect(escalationFor('రిటర్న్ ట్రిప్ ఎలా పోస్ట్ చేయాలి')).toBeNull();
  });

  it('shows no admin number or call buttons to members', () => {
    const dialog = readFileSync('src/components/AssistantDialog.tsx', 'utf8');
    expect(dialog).not.toContain('ADMIN_WHATSAPP');
    expect(dialog).not.toMatch(/tel:|startCall|CallButtons/);
    const button = readFileSync('src/components/AdminChatButton.tsx', 'utf8');
    expect(button).toContain('<AssistantDialog');
    expect(button).not.toContain("'/chat/$userId'");
    expect(readFileSync('src/components/DashboardChatView.tsx', 'utf8')).toContain('userId !== adminId && <CallButtons');
    expect(readFileSync('src/lib/assistant.functions.ts', 'utf8')).toMatch(/never give the Admin's personal phone number and never offer audio or video calls/);
  });
});

describe('bell list video call', () => {
  it('turns only our own private meeting rooms into a join button', () => {
    const url = meetingUrl('GayatriOne-0123456789abcdef');
    expect(meetingLinkIn(`📹 రాము గారు మిమ్మల్ని వీడియో కాల్‌కు పిలుస్తున్నారు. ఈ లింక్ నొక్కి చేరండి: ${url}`)).toBe(url);
    expect(meetingLinkIn('https://meet.jit.si/SomeoneElse')).toBeNull();
    expect(meetingLinkIn('https://evil.example/GayatriOne-0123456789abcdef')).toBeNull();
    expect(meetingLinkIn(`${url}-extra`)).toBeNull();
  });

  it('opens the meeting from the 📹 button instead of the in-app call that needed both apps open', () => {
    const actions = readFileSync('src/components/ContactActions.tsx', 'utf8');
    expect(actions).toContain('inviteVideoMeeting');
    expect(actions).not.toContain('startCall(');
    expect(readFileSync('src/lib/video-meeting.functions.ts', 'utf8')).toMatch(/admin\.data !== true && tier\.data !== 'p749'/);
  });
});

describe('notification Allow only from the temple bell', () => {
  it('never pops an Allow reminder or asks on page load / any other tap', () => {
    const root = readFileSync('src/routes/__root.tsx', 'utf8');
    expect(root).not.toContain('BellAllowReminder');
    expect(root).toContain('<AccountPushLink userId={me.id} />');
    const link = readFileSync('src/components/AccountPushLink.tsx', 'utf8');
    expect(link).not.toContain('requestBrowserPermission');
    expect(link).not.toContain('pointerdown');
    // An allowed phone adds its own token to the account on every visit (one push_devices row per phone).
    expect(link).toContain("browserPermission() !== 'granted'");
    expect(link).toContain('linkThisPhone()');
  });
  it('the home bell stops swinging once this phone has allowed', () => {
    const home = readFileSync('src/routes/index.tsx', 'utf8');
    expect(home).toContain('useNotificationsAllowed() ? "home-bell-swing home-bell-still" : "home-bell-swing"');
    expect(readFileSync('src/styles.css', 'utf8')).toContain('.home-bell-swing.home-bell-still { animation: none;');
  });
});

describe('Google login first, number later', () => {
  it('puts Continue with Google above the WhatsApp number box', () => {
    const login = readFileSync('src/components/LoginChoices.tsx', 'utf8');
    expect(login.indexOf("'Continue with Google")).toBeLessThan(login.indexOf('<WhatsAppOtp'));
  });
  it('asks for the number only on the post-ad page, with a reminder 24 hours after joining', () => {
    const gate = readFileSync('src/components/MobileNumberGate.tsx', 'utf8');
    expect(gate).toContain('const required = missing && mustGive &&');
    const dispatch = readFileSync('src/lib/push-dispatch.server.ts', 'utf8');
    expect(dispatch).toContain('await sendProfileReminders(db)');
  });
});

describe('Chat with Admin and video meetings', () => {
  it('home has no top-right Chat with Admin; the in-app "మా సంస్థతో చాట్" sits under the bell', () => {
    expect(readFileSync('src/routes/index.tsx', 'utf8')).not.toContain('<AdminChatButton');
    expect(readFileSync('src/components/BellJoin.tsx', 'utf8')).toContain('<OrgChatButton />');
    const button = readFileSync('src/components/OrgChatButton.tsx', 'utf8');
    expect(button).toContain("'మీకు గాయత్రి వన్ గురించి ఏ డౌట్ ఉన్నా మా సంస్థతో చాట్ చేయండి'");
    expect(button).toContain('<AssistantDialog open={open} onOpenChange={setOpen} welcome />');
    expect(button).not.toMatch(/wa\.me|href=/);
  });
  it('opens rooms on a server that needs no host login, and still recognises older links', () => {
    expect(meetingUrl('GayatriOne-0123456789abcdef')).toBe('https://meet.ffmuc.net/GayatriOne-0123456789abcdef');
    expect(meetingLinkIn('join: https://meet.ffmuc.net/GayatriOne-0123456789abcdef')).toBe('https://meet.ffmuc.net/GayatriOne-0123456789abcdef');
    expect(meetingLinkIn('old: https://meet.jit.si/GayatriOne-0123456789abcdef')).toBe('https://meet.jit.si/GayatriOne-0123456789abcdef');
  });
});
