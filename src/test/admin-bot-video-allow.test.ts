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

describe('notification bell Allow reminder', () => {
  it('keeps asking until Allow, and is mounted for every signed-in member', () => {
    const reminder = readFileSync('src/components/BellAllowReminder.tsx', 'utf8');
    expect(reminder).toMatch(/setInterval\(show, REPEAT_MS\)/);
    expect(reminder).toContain("permission === 'default' || permission === 'denied'");
    expect(reminder).toContain('BlockedNotificationsGuide');
    expect(readFileSync('src/routes/__root.tsx', 'utf8')).toContain('<BellAllowReminder userId={me.id} />');
  });
});
