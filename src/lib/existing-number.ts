export const EXISTING_NUMBER_MESSAGE = 'మీ నంబర్ ఆల్రెడీ ఉంది, దయచేసి మీ ప్రొఫైల్ వివరాలు పూర్తిగా నింపండి';

export type MissingProfileField = 'name' | 'photo' | 'village' | 'vehicle';
export type ExistingNumberStatus = { listed: boolean; missing: MissingProfileField[] };

const LABELS: Record<MissingProfileField, string> = {
  name: 'పేరు (Name)',
  photo: 'ఫోటో (Photo)',
  village: 'ఊరు (Village)',
  vehicle: 'వాహన రకం / పని (Vehicle Type)',
};

/** True when the admin already uploaded this login's number and the profile still lacks details. */
export function existingNumberNeedsProfile(status: ExistingNumberStatus | null | undefined) {
  return !!status?.listed && Array.isArray(status.missing) && status.missing.length > 0;
}

export function missingProfileLabels(missing: string[]) {
  return missing.flatMap(field => field in LABELS ? [LABELS[field as MissingProfileField]] : []);
}
