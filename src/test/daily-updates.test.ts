import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { onboardingMessage } from '../../api/_onboarding';
import { APP_GUIDE_STEPS } from '../../api/_whatsapp-config';

describe('daily morning updates', () => {
  it('asks people without setup to download, ring the bell and give the number, with the 3-step guide on WhatsApp', () => {
    const whatsapp = onboardingMessage('daily_setup', '9876543210', false, true);
    expect(whatsapp).toContain('ఈరోజే గాయత్రి వన్ యాప్ డౌన్‌లోడ్ చేసి, గంట కొట్టండి');
    expect(whatsapp).toContain('https://www.gayatrione.com/?setup=9876543210');
    expect(whatsapp).toContain(APP_GUIDE_STEPS);
    expect(whatsapp).toMatch(/NO అని రిప్లై/);
    const push = onboardingMessage('daily_setup', '9876543210', false, false);
    expect(push).not.toContain(APP_GUIDE_STEPS);
    expect(push).not.toMatch(/NO అని రిప్లై/);
  });

  it('asks members to post today / ring the bell today', () => {
    const text = onboardingMessage('daily_post', '9876543210', false, false);
    expect(text).toContain('ఈరోజే పోస్ట్ చేయండి / గంట కొట్టండి');
    expect(text).toContain('https://www.gayatrione.com');
  });

  it('the database sends every day (no more Sunday-only after day 5), enrolls app members and keeps the list admin-only', () => {
    const sql = readFileSync('drizzle/migrations/0215_new_members_daily_updates.sql', 'utf8');
    expect(sql).not.toMatch(/o\.step < 5 OR extract/);
    expect(sql).toMatch(/WHEN NOT setup_done THEN 'daily_setup'\s+ELSE 'daily_post'/);
    expect(sql).toMatch(/INSERT INTO public\.whatsapp_onboarding[\s\S]+FROM public\.profiles p/);
    expect(sql).toMatch(/whatsapp_opt_outs/);
    expect(sql).toMatch(/has_role\(auth\.uid\(\), 'admin'::app_role\)[\s\S]+ADMIN_ONLY/);
  });
});
