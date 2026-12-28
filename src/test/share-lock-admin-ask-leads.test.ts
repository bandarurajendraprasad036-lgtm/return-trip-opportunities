import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ADMIN_ASK_PLACEHOLDER, DEFAULT_ASK_LABEL, adminAskNote, readAdminAsk, rememberAdminAsk } from '@/lib/admin-ask';
import { SHARE_POSTER_MESSAGE } from '@/lib/wrong-question';

describe('share lock', () => {
  it('asks for WhatsApp status plus 4 friends before numbers show', () => {
    expect(SHARE_POSTER_MESSAGE).toContain('WhatsApp స్టేటస్‌తో పాటు మరో నలుగురికి');
    // The AI bot tells the member to share when numbers exist but are locked, instead of hiding that they exist.
    expect(readFileSync('src/components/AssistantDialog.tsx', 'utf8')).toContain('${SHARE_POSTER_MESSAGE}');
  });
});

describe('నిర్వాహకుడితో మాట్లాడండి chat', () => {
  it('says which number is being sent, with the light placeholder', () => {
    rememberAdminAsk('ప్లంబర్');
    expect(adminAskNote(readAdminAsk())).toBe('మీరు అడిగిన నంబర్‌ను (ప్లంబర్) నేను పంపిస్తున్నాను');
    rememberAdminAsk('');
    expect(readAdminAsk()).toBe(DEFAULT_ASK_LABEL);
    expect(ADMIN_ASK_PLACEHOLDER).toBe('మీరు అడిగిన నెంబర్ను నేను పంపిస్తున్నాను');
  });

  it('opens only phone contacts from +, never the gallery, in the admin chat', () => {
    const chat = readFileSync('src/components/DashboardChatView.tsx', 'utf8');
    expect(chat).toContain('{!numberChat && <input');
    expect(chat).toContain('if (numberChat) void pickContact(); else fileInput.current?.click();');
    expect(chat).toContain('placeholder:font-light');
  });
});

describe('admin leads and vehicle owners video', () => {
  it('lists members without a paid plan, admin only', () => {
    const leads = readFileSync('src/lib/admin-leads.functions.ts', 'utf8');
    expect(leads).toContain("_role: 'admin'");
    expect(leads).toContain("rpc('has_paid_bell'");
    expect(readFileSync('src/routes/_authenticated/admin.tsx', 'utf8')).toContain('<AdminPendingLeads />');
  });

  it('shows the admin\'s YouTube link on the vehicle pages through public settings', () => {
    expect(readFileSync('src/components/VehicleOwnersVideo.tsx', 'utf8')).toContain('vehicleOwnersVideo');
    expect(readFileSync('src/routes/vehicles.tsx', 'utf8')).toContain('<VehicleOwnersVideo />');
    expect(readFileSync('src/components/AdminHelpVideo.tsx', 'utf8')).toContain('VEHICLE_OWNERS_VIDEO_KEY');
  });
});
