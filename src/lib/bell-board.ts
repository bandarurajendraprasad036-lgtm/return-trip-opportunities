export const BELL_BOARD_LABELS = {
  goods: 'వాహనం కోసం గంట కొట్టిన వాళ్ళు',
  returns: 'రిటర్న్ వెహికల్ కోసం గంట కొట్టిన వాళ్ళు',
  cars: 'కార్ కోసం గంట కొట్టిన వాళ్ళు',
  'work-wanted': 'పని కోసం గంట కొట్టిన వాళ్ళు',
  'work-offered': 'పని ఇస్తాను అని టచ్ చేసిన వాళ్ళు',
  'service-providers': 'నా సర్వీస్ కోసం గంట కొట్టిన వాళ్ళు',
  'service-wanted': 'సర్వీస్ కోసం గంట కొట్టిన వాళ్ళు',
} as const;

export type BellBoardSection = keyof typeof BELL_BOARD_LABELS;

export function bellBoardSection(value: unknown): BellBoardSection {
  if (typeof value === 'string' && value in BELL_BOARD_LABELS) {
    return value as BellBoardSection;
  }
  return 'goods';
}

export const BELL_BOARD_SECTIONS: BellBoardSection[] = [
  'goods',
  'returns',
  'cars',
  'work-wanted',
  'work-offered',
  'service-providers',
  'service-wanted',
];

/** Every section shows the route exactly as typed in From / To, for vehicle owners and traders alike. */
export function displayBellArea(_section: BellBoardSection, area: string): string {
  return area;
}
