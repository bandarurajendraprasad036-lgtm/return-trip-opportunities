import { describe, expect, it } from 'vitest';
import { moveTitle, orderTitles } from '@/components/AdminFold';

describe('admin section order', () => {
  it('uses the saved order and keeps new sections in place', () => {
    expect(orderTitles(['A', 'B', 'C', 'D'], ['C', 'A'])).toEqual(['C', 'B', 'A', 'D']);
    expect(orderTitles(['A', 'B'], [])).toEqual(['A', 'B']);
    expect(orderTitles(['A', 'B'], ['Gone', 'B', 'A'])).toEqual(['B', 'A']);
  });

  it('moves one step up or down and stops at the ends', () => {
    expect(moveTitle(['A', 'B', 'C'], 'C', -1)).toEqual(['A', 'C', 'B']);
    expect(moveTitle(['A', 'B', 'C'], 'A', 1)).toEqual(['B', 'A', 'C']);
    expect(moveTitle(['A', 'B', 'C'], 'A', -1)).toEqual(['A', 'B', 'C']);
    expect(moveTitle(['A', 'B', 'C'], 'C', 1)).toEqual(['A', 'B', 'C']);
  });
});
