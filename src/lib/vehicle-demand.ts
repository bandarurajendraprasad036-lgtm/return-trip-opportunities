export const VEHICLE_DEMAND_TITLE = 'గంట కొట్టిన వాళ్ళు - కావాలి లిస్ట్';
export const VEHICLE_DEMAND_SECTIONS = {
  goods: 'లోకల్ వెహికల్ కోసం గంట కొట్టిన వాళ్ళు',
  returns: 'రిటర్న్ గూడ్స్ & అడ్వాన్స్ వెహికల్స్',
  cars: 'లోకల్ కార్స్ కోసం గంట కొట్టిన వాళ్ళు',
} as const;
const CAR_TYPES = ['car', 'innova', 'swift dzire', 'ertiga', 'bolero', 'suv', 'sedan', 'hatchback', 'taxi'];
/** Same classification the database uses when a post bell is saved, so the list opens on the right tab. */
export function vehicleDemandCategory(post: { from_place: string | null; to_place: string | null; vehicle_type: string | null }): 'goods' | 'returns' | 'cars' {
  const type = (post.vehicle_type ?? '').toLowerCase();
  if (CAR_TYPES.includes(type)) return 'cars';
  return (post.from_place ?? '').trim().toLowerCase() === (post.to_place ?? '').trim().toLowerCase() ? 'goods' : 'returns';
}

export type VehicleBellRole = 'owner' | 'customer';

export const VEHICLE_BELL_ROLE_LABELS: Record<VehicleBellRole, string> = {
  owner: 'నేను వాహన ఓనర్ న్నీ',
  customer: 'నేను వ్యాపారస్థుడన్నీ (వాహనం కావాలి)',
};

export function vehicleBellLabel(vehicle: string, role: VehicleBellRole): string {
  const label = VEHICLE_BELL_ROLE_LABELS[role];
  const name = vehicle.trim();
  if (!name) return label;
  const maxName = Math.max(0, 100 - label.length - 3);
  return maxName > 0 ? `${name.slice(0, maxName).trim()} · ${label}` : label;
}
