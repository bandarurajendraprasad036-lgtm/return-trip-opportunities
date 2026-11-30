import { describe, expect, it } from 'vitest';
import { displayBellArea } from '@/lib/bell-board';

describe('displayBellArea', () => {
  it('reverses the route in the return vehicles bell-rung box', () => {
    expect(displayBellArea('returns', 'హైదరాబాద్ → మంచిర్యాల్')).toBe('మంచిర్యాల్ → హైదరాబాద్');
  });

  it('keeps the route unchanged for other vehicle sections', () => {
    expect(displayBellArea('goods', 'హైదరాబాద్ → మంచిర్యాల్')).toBe('హైదరాబాద్ → మంచిర్యాల్');
    expect(displayBellArea('cars', 'హైదరాబాద్ → మంచిర్యాల్')).toBe('హైదరాబాద్ → మంచిర్యాల్');
  });

  it('keeps incomplete routes unchanged', () => {
    expect(displayBellArea('returns', 'హైదరాబాద్ → ')).toBe('హైదరాబాద్ → ');
    expect(displayBellArea('returns', 'మంచిర్యాల్')).toBe('మంచిర్యాల్');
  });
});