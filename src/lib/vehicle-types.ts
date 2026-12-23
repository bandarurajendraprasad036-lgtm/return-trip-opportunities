export const VEHICLE_TYPES = [
  { value: 'Car', te: 'కారు', en: 'Car' },
  { value: 'Mini truck', te: 'టాటా ఏస్ / బొలెరో / మినీ గూడ్స్', en: 'Tata Ace / Bolero / Mini Goods' },
  { value: 'DCM / Eicher', te: 'DCM / ఐషర్', en: 'DCM / Eicher' },
  { value: 'Lorry', te: 'లారీ', en: 'Lorry' },
  { value: 'Container / Trailer', te: 'కంటైనర్ / ట్రైలర్', en: 'Container / Trailer' },
  { value: 'Goods auto', te: 'సరకు ఆటో', en: 'Goods auto' },
  { value: 'Other goods vehicle', te: 'ఇతర సరకు వాహనం', en: 'Other goods vehicle' },
] as const;

export function isCar(value: string | null | undefined) {
  return ['car', 'cars', 'కారు', 'కార్లు', 'కార్'].includes(value?.trim().toLowerCase() ?? '');
}

export function vehicleTypeLabel(value: string | null | undefined) {
  const type = VEHICLE_TYPES.find(type => type.value.toLowerCase() === value?.trim().toLowerCase());
  return type ? `${type.te} · ${type.en}` : value;
}
export function listedVehicle(post: { module: string; vehicle_type?: string | null }) {
  return true;
}
