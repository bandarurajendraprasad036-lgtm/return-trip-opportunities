import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ADMIN_RECEIVED, ORG_CHAT_CLOSING, QUICK_HELP, QUICK_HELP_NOTE, adminChatPath, orgChatBellOn } from '@/lib/org-chat-help';
import { phoneNoticeData } from '@/lib/phone-notice';
import { isMatchingNotice } from '@/components/IncomingNotice';

const MEMBER = '11111111-2222-4333-8444-555555555555';

describe('మా సంస్థతో చాట్ · quick help, admin bell and direct chat', () => {
  it('has the 4 new ready answers with the exact wording', () => {
    expect(QUICK_HELP.map(item => item.question)).toEqual([
      'ఎలా లాగిన్ కావాలి? (వివరాలు నింపడం ఎలా?)',
      'పోస్ట్ చేయడం ఎలా? ఎలా పనిచేస్తుంది?',
      '20% రేడియస్ & డిస్ప్లే ఎలా పనిచేస్తుంది?',
      'రిటర్న్ వెహికల్స్ ఎలా పనిచేస్తాయి? లాభం ఏమిటి?',
    ]);
    expect(QUICK_HELP[0].answer).toContain('10 సెకన్లలో సేవ్ అవుతుంది');
    expect(QUICK_HELP[3].answer).toContain('₹3,000 - ₹5,000');
    expect(QUICK_HELP_NOTE).toContain('అడ్మిన్‌తో నేరుగా మాట్లాడాలంటే');
    expect(ADMIN_RECEIVED).toBe('మీ మెసేజ్ మా అడ్మిన్‌కు చేరింది, త్వరలోనే రిప్లై ఇస్తారు.');
  });

  it('answers the quick buttons on the phone (no AI call) and keeps every earlier option', () => {
    const dialog = readFileSync('src/components/AssistantDialog.tsx', 'utf8');
    expect(dialog).toContain('quickAnswer(item.question, item.answer)');
    expect(dialog).toContain('{QUICK_HELP_NOTE}');
    expect(dialog).toContain('{ORG_CHAT_CLOSING}');
    expect(dialog.indexOf('{QUICK_HELP_NOTE}')).toBeLessThan(dialog.indexOf('{ORG_CHAT_CLOSING}'));
    expect(ORG_CHAT_CLOSING).toContain('మళ్లీ నన్ను అడగండి');
    const welcome = readFileSync('src/components/OrgChatWelcome.tsx', 'utf8');
    for (const kept of ['నమస్కారం! గాయత్రి వన్ కి స్వాగతం', "to: '/services'", "to: '/vehicles'", "to: '/biodata'", "to: '/subscribe'", "to: '/about'", 'పరిచయ వీడియోలు']) expect(welcome).toContain(kept);
  });

  it('signed-in messages are saved and ring the admin on the server, and AI lines are written only by the server', () => {
    const fn = readFileSync('src/lib/assistant.functions.ts', 'utf8');
    expect(fn).toMatch(/askOrgChat[\s\S]*requireSupabaseAuth[\s\S]*saveMemberMessage\(context\.userId[\s\S]*saveAiReply\(context\.userId/);
    const server = readFileSync('src/lib/org-chat.server.ts', 'utf8');
    expect(server).toContain('orgChatBellOn(setting.data?.value)');
    expect(server).toContain("admin_bell: true, org_chat_member: memberId");
    expect(server).toMatch(/requireAdmin[\s\S]*eq\('role', 'admin'\)[\s\S]*ADMIN_ONLY/);
    expect(server).toMatch(/deleteOrgChat[\s\S]*await requireAdmin\(db, adminId\)/);
    expect(server).toMatch(/saveAdminReply[\s\S]*await requireAdmin\(db, adminId\)/);
    const migration = readFileSync('drizzle/migrations/0248_org_chat_admin_thread.sql', 'utf8');
    expect(migration).toContain("member_id = auth.uid() OR public.has_role(auth.uid(), 'admin')");
    expect(migration).toContain('REVOKE ALL ON public.org_chat_messages FROM anon, authenticated');
  });

  it('Bell ON / OFF: only an explicit "off" silences it', () => {
    expect(orgChatBellOn('on')).toBe(true);
    expect(orgChatBellOn(null)).toBe(true);
    expect(orgChatBellOn(' OFF ')).toBe(false);
  });

  it('tapping the bell opens the member chat for the admin and the chat window for the member', () => {
    expect(phoneNoticeData({ id: 'n1', admin_bell: true, org_chat_member: MEMBER }).path).toBe(adminChatPath(MEMBER));
    expect(phoneNoticeData({ id: 'n2', org_chat_member: MEMBER }).path).toBe('/?orgchat=1');
    expect(phoneNoticeData({ id: 'n3' }).path).toBe('/notifications');
    expect(isMatchingNotice({ org_chat_member: MEMBER })).toBe(true);
    const worker = readFileSync('public/firebase-messaging-sw.js', 'utf8');
    const safePath = new Function(`${worker.split('\n').slice(1, 4).join('\n')}; return safePath;`)() as (path: unknown) => string;
    expect(safePath(adminChatPath(MEMBER))).toBe(adminChatPath(MEMBER));
    expect(safePath('/?orgchat=1')).toBe('/?orgchat=1');
    expect(safePath('https://evil.example/admin?chat=x')).toBe('/dashboard?view=notifications');
  });
});
