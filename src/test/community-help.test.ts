import { describe, expect, it } from 'vitest';
import { classify } from '../../api/whatsapp-webhook';
import { helpAlertText, helpConsentText, helpThanks, serviceLabel } from '../../api/_community-help';

describe('community help alerts', () => {
  it('sends the polite request with village and service, plus how to stop', () => {
    const text = helpAlertText('కరీంనగర్', 'plumber');
    expect(text).toContain('నమస్కారం అన్నయ్యా! మన కరీంనగర్ ప్రాంతంలో ఒకరికి *ప్లంబర్* అవసరం వచ్చింది.');
    expect(text).toContain('మీకు తెలిసిన ప్లంబర్ పని చేసే వాళ్ల ఫోన్ నంబర్లు ఉంటే దయచేసి ఇక్కడ రిప్లై ఇవ్వగలరా? వాళ్లకు వెంటనే ఆ పని అందిద్దాం!');
    expect(text).toContain('NO');
  });

  it('shows app service slugs in Telugu and keeps typed names', () => {
    expect(serviceLabel('electrician')).toBe('ఎలక్ట్రీషియన్');
    expect(serviceLabel('Mason')).toBe('మేస్త్రీ');
    expect(serviceLabel('మేస్త్రీ')).toBe('మేస్త్రీ');
  });

  it('asks a suggested number for YES before listing it', () => {
    const text = helpConsentText('Warangal', 'driver');
    expect(text).toContain('YES');
    expect(text).toContain('NO');
    expect(text).toContain('డ్రైవర్');
  });

  it('counts new and already-known numbers', () => {
    expect(helpThanks({ new: 2, duplicate: 1, limited: 0, category: 'plumber' })).toBe('ధన్యవాదాలు అన్నయ్యా! 🙏 2 కొత్త నంబర్లు నమోదయ్యాయి. 1 నంబర్లు ఇప్పటికే మా దగ్గర ఉన్నాయి. వాళ్ల అనుమతి తీసుకున్న వెంటనే ప్లంబర్ గా లిస్ట్ చేసి పని అందిస్తాం.');
    expect(helpThanks({ new: 0, duplicate: 3, limited: 0, category: 'plumber' })).not.toContain('అనుమతి');
  });

  it('understands YES replies', () => {
    expect(classify('YES', false)).toBe('yes');
    expect(classify('అవును', false)).toBe('yes');
    expect(classify('No', false)).toBe('opt_out');
  });
});
