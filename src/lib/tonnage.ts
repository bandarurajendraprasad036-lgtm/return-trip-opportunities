/** Tonnage choices per goods vehicle type (stored in posts.capacity_tons). The last choice of a list means "and more". */
export const TONNAGE_BY_TYPE: Record<string, { tons: number[]; plus: boolean; short: string }> = {
  'mini truck': { tons: [1, 2, 3], plus: false, short: 'Tata Ace' },
  'dcm / eicher': { tons: [3, 5, 8, 10], plus: false, short: 'Eicher / DCM' },
  lorry: { tons: [10, 16, 18, 20, 25, 30], plus: true, short: 'Lorry' },
  'container / trailer': { tons: [18, 20, 25, 30, 35], plus: true, short: 'Container' },
};

const key = (vehicleType: string | null | undefined) => vehicleType?.trim().toLowerCase() ?? '';

/** Tonnage pills for a vehicle type; empty when the type has its own weight list (or is a car). */
export function tonnageOptions(vehicleType: string | null | undefined) {
  const rule = TONNAGE_BY_TYPE[key(vehicleType)];
  if (!rule) return [];
  return rule.tons.map((tons, index) => ({ tons, label: `${tons} Ton${rule.plus && index === rule.tons.length - 1 ? '+' : ''}` }));
}

/** "⚖️ 20 Ton Lorry" for a vehicle card; empty when the weight is unknown. */
export function tonnageBadge(vehicleType: string | null | undefined, capacityTons: number | string | null | undefined, vehicleName?: string | null) {
  const tons = typeof capacityTons === 'string' ? Number(capacityTons) : capacityTons;
  if (tons == null || !Number.isFinite(tons) || tons <= 0) return '';
  const rule = TONNAGE_BY_TYPE[key(vehicleType)];
  const top = rule?.plus && tons >= rule.tons[rule.tons.length - 1]! ? '+' : '';
  const amount = tons < 1 ? `${Math.round(tons * 1000)} kg` : `${Number(tons.toFixed(2))} Ton${top}`;
  const name = rule?.short ?? (vehicleName?.trim() || vehicleType?.trim() || '');
  return `⚖️ ${amount}${name ? ` ${name}` : ''}`;
}

/** Search bands for businesses. Directory numbers are matched to the same bands on the server ("ton:<band>"). */
export const TONNAGE_BANDS = [
  { id: '2-3', label: '2–3 Ton', min: 0, max: 3 },
  { id: '5-10', label: '5–10 Ton', min: 3.01, max: 10 },
  { id: '16-20', label: '16–20 Ton', min: 10.01, max: 20 },
  { id: '25-30', label: '25–30 Ton+', min: 20.01, max: Infinity },
] as const;
export type TonnageBand = (typeof TONNAGE_BANDS)[number]['id'];

export function isTonnageBand(value: unknown): value is TonnageBand {
  return TONNAGE_BANDS.some(band => band.id === value);
}

export function inTonnageBand(capacityTons: number | string | null | undefined, band: TonnageBand) {
  const tons = typeof capacityTons === 'string' ? Number(capacityTons) : capacityTons;
  const range = TONNAGE_BANDS.find(item => item.id === band)!;
  return tons != null && Number.isFinite(tons) && tons > 0 && tons >= range.min && tons <= range.max;
}
