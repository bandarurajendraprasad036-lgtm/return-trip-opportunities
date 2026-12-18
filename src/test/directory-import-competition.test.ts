import { describe, expect, it } from 'vitest';
import { contactsFromCsv, contactsFromFile, contactsFromPaste } from '@/lib/invites';
import { competitionVisibility, parseCompetition, parseCompetitionSetting } from '@/lib/competition';

describe('contact file import (.vcf / .csv)', () => {
  it('reads names and 10-digit mobiles from a Google Contacts style CSV, removing +91 and spaces', () => {
    const csv = 'Name,Given Name,Phone 1 - Value\n"Ravi, Plumber",Ravi,+91 98480 12345\nSita,Sita,09123456780\nNo number,,\nRavi again,,9848012345';
    expect(contactsFromCsv(csv)).toEqual([
      { phone: '9848012345', name: 'Ravi, Plumber' },
      { phone: '9123456780', name: 'Sita' },
    ]);
  });

  it('reads a CSV without a header: the first text cell is the name', () => {
    expect(contactsFromCsv('Kumar;+91-7032436036\n8885556661')).toEqual([
      { phone: '7032436036', name: 'Kumar' },
      { phone: '8885556661', name: '' },
    ]);
  });

  it('reads names next to pasted numbers, one per line', () => {
    expect(contactsFromPaste('Ravi 98480 12345\n+91 91234 56780 Sita\n8885556661\nRavi again 9848012345')).toEqual([
      { phone: '9848012345', name: 'Ravi' },
      { phone: '9123456780', name: 'Sita' },
      { phone: '8885556661', name: '' },
    ]);
  });

  it('picks the parser from the file', () => {
    const vcf = 'BEGIN:VCARD\nVERSION:3.0\nFN:Raju Driver\nTEL;TYPE=CELL:+91 99887 66554\nEND:VCARD';
    expect(contactsFromFile('contacts.vcf', vcf)).toEqual([{ phone: '9988766554', name: 'Raju Driver' }]);
    expect(contactsFromFile('contacts.csv', 'name,phone\nRaju,9988766554')).toEqual([{ phone: '9988766554', name: 'Raju' }]);
  });
});

describe('competition ON/OFF', () => {
  it('is ON until saved OFF, and every part follows the master switch', () => {
    expect(parseCompetition(null)).toBe(true);
    expect(competitionVisibility(null)).toEqual({ awards: true, votePopup: true, reelsBattle: true });
    expect(competitionVisibility(JSON.stringify({ enabled: false }))).toEqual({ awards: false, votePopup: false, reelsBattle: false });
  });

  it('switches one part OFF on its own', () => {
    const saved = JSON.stringify({ enabled: true, reelsBattle: false });
    expect(parseCompetitionSetting(saved)).toEqual({ enabled: true, awards: true, votePopup: true, reelsBattle: false });
    expect(competitionVisibility(saved).reelsBattle).toBe(false);
    expect(competitionVisibility(saved).awards).toBe(true);
  });
});
