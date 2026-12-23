import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { inTonnageBand, isTonnageBand, tonnageBadge, tonnageOptions } from '@/lib/tonnage';
import { VEHICLE_TYPES } from '@/lib/vehicle-types';

describe('tonnage pills per vehicle type', () => {
  it('shows the requested choices for each type', () => {
    const labels = (type: string) => tonnageOptions(type).map(option => option.label);
    expect(labels('Mini truck')).toEqual(['1 Ton', '2 Ton', '3 Ton']);
    expect(labels('DCM / Eicher')).toEqual(['3 Ton', '5 Ton', '8 Ton', '10 Ton']);
    expect(labels('Lorry')).toEqual(['10 Ton', '16 Ton', '18 Ton', '20 Ton', '25 Ton', '30 Ton+']);
    expect(labels('Container / Trailer')).toEqual(['18 Ton', '20 Ton', '25 Ton', '30 Ton', '35 Ton+']);
    expect(labels('Car')).toEqual([]);
  });
  it('lists every tonnage type in the vehicle type choices', () => {
    const values = VEHICLE_TYPES.map(type => type.value as string);
    for (const type of ['Mini truck', 'DCM / Eicher', 'Lorry', 'Container / Trailer']) expect(values).toContain(type);
  });
});

describe('card badge', () => {
  it('reads like "⚖️ 20 Ton Lorry"', () => {
    expect(tonnageBadge('Lorry', 20)).toBe('⚖️ 20 Ton Lorry');
    expect(tonnageBadge('Lorry', 30)).toBe('⚖️ 30 Ton+ Lorry');
    expect(tonnageBadge('Container / Trailer', 25)).toBe('⚖️ 25 Ton Container');
    expect(tonnageBadge('Mini truck', '2')).toBe('⚖️ 2 Ton Tata Ace');
    expect(tonnageBadge('Car', null)).toBe('');
  });
});

describe('search bands', () => {
  it('puts each tonnage in exactly one band', () => {
    const band = (tons: number) => (['2-3', '5-10', '16-20', '25-30'] as const).filter(id => inTonnageBand(tons, id));
    expect(band(2)).toEqual(['2-3']);
    expect(band(3)).toEqual(['2-3']);
    expect(band(8)).toEqual(['5-10']);
    expect(band(18)).toEqual(['16-20']);
    expect(band(35)).toEqual(['25-30']);
    expect(isTonnageBand('5-10')).toBe(true);
    expect(isTonnageBand('7-9')).toBe(false);
  });
  it('matches directory numbers to the same bands on the server', () => {
    const sql = readFileSync('drizzle/migrations/0229_vehicle_contacts_tonnage_bands.sql', 'utf8');
    for (const id of ['ton:2-3', 'ton:5-10', 'ton:16-20', 'ton:25-30']) expect(sql).toContain(`'${id}'`);
    expect(sql).toContain('goods vehicles?');
    expect(sql).toContain('can_see_members');
  });
});
