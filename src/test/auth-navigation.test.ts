import { describe, expect, it } from 'vitest';
import { safeAuthReturn } from '@/lib/auth-navigation';

describe('bell login navigation', () => {
  it.each(['/post/new', '/vehicles?category=goods&from=A&to=B', '/bell-board?section=work-wanted', '/bell-board?section=work-offered', '/bell-board?section=service-providers', '/bell-board?section=service-wanted', '/dashboard#account-profile'])('preserves the requested page %s', path => {
    expect(safeAuthReturn(path)).toBe(path);
  });
  it.each(['//evil.example', '/\\evil.example', 'https://evil.example', '/~oauth/initiate', '/admin'])('rejects unsafe or unapproved return %s', path => {
    expect(safeAuthReturn(path)).toBeNull();
  });
});
