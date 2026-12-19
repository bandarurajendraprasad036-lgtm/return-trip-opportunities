import { describe, expect, it } from 'vitest';
import { orderServiceProviders } from '@/lib/service-priority';

const row = (id: string, shown: boolean, priority = 0) => ({ id, shown, priority });

describe('service providers list', () => {
  it('keeps the open top 3 first and in order, rotating only the locked rest', () => {
    const rows = [row('a', true), row('b', true), row('c', true), row('d', false), row('e', false, 2), row('f', false)];
    expect(orderServiceProviders(rows, 0).map(r => r.id)).toEqual(['a', 'b', 'c', 'e', 'd', 'f']);
    expect(orderServiceProviders(rows, 1).map(r => r.id)).toEqual(['a', 'b', 'c', 'e', 'f', 'd']);
  });
});
