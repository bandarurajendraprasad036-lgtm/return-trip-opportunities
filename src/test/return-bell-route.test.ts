import { describe, expect, it } from 'vitest';
import { displayBellArea } from '@/lib/bell-board';
import { vehicleBellLabel } from '@/lib/vehicle-demand';

describe('displayBellArea', () => {
  it('shows the return vehicles route exactly as typed in From / To', () => {
    expect(displayBellArea('returns', 'హైదరాబాద్ → మంచిర్యాల్')).toBe('హైదరాబాద్ → మంచిర్యాల్');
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

describe('vehicleBellLabel', () => {
  it('marks vehicle owner entries for the bell-rung box', () => {
    expect(vehicleBellLabel('టాటా ఏస్', 'owner')).toBe('టాటా ఏస్ · నేను వాహన ఓనర్ న్నీ');
  });

  it('marks vehicle needed (merchant) entries for the bell-rung box', () => {
    expect(vehicleBellLabel('టాటా ఏస్', 'customer')).toBe('టాటా ఏస్ · నేను వ్యాపారస్థుడన్నీ (వాహనం కావాలి)');
  });

  it('keeps the formatted label within 100 characters', () => {
    const result = vehicleBellLabel('అ'.repeat(90), 'customer');
    expect(result.length).toBeLessThanOrEqual(100);
    expect(result).toContain('నేను వ్యాపారస్థుడన్నీ');
  });
});
