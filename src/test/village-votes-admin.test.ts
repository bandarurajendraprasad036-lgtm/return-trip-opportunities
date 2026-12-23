import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { adminSaveErrorMessage, inviteErrorMessage } from '@/lib/invites';
import { DEFAULT_GROWTH, growthSchema } from '@/lib/growth-offers';

describe('admin directory save errors', () => {
  it('shows the server reason for unknown errors instead of only a generic line', () => {
    expect(adminSaveErrorMessage({ message: 'permission denied for table village_listings' })).toContain('permission denied for table village_listings');
    expect(adminSaveErrorMessage({ message: 'VILLAGE_REQUIRED' })).toBe(inviteErrorMessage('VILLAGE_REQUIRED'));
  });
});

describe('growth settings', () => {
  it('accepts settings saved before the ticker switch existed (ticker stays ON)', () => {
    const { ticker: _ticker, ...older } = DEFAULT_GROWTH;
    const parsed = growthSchema.parse(older);
    expect(parsed.ticker?.enabled !== false).toBe(true);
  });
});

describe('migration 0227', () => {
  const sql = readFileSync('drizzle/migrations/0227_votes_family_phone_custom_villages.sql', 'utf8');
  it('keeps one vote per account and per mobile, allows a shared family phone', () => {
    expect(sql).toContain("RAISE EXCEPTION 'ALREADY_VOTED'");
    expect(sql).toContain("RAISE EXCEPTION 'MOBILE_USED'");
    expect(sql).toMatch(/device_id = _device\) >= 3 THEN RAISE EXCEPTION 'DEVICE_USED'/);
    expect(sql).toContain('DROP CONSTRAINT IF EXISTS competition_votes_box_id_device_id_key');
  });
  it('saves any typed village and defaults the district', () => {
    expect(sql).toContain("'Mancherial')");
    expect(sql).not.toMatch(/village_names|known_villages/);
  });
});
