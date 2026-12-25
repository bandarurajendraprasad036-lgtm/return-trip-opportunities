/** Which full list a quick-tap pill opens, filled with the member's own town when the card shows it. */
export type QuickListKind = 'work-seeker' | 'work-employer' | 'goods' | 'returns' | 'cars' | 'services';

export type QuickPill = { id: string; icon: string; label: string; ask: string; list: QuickListKind };

/** One-touch requests under the home search bar; each goes to the avatar like a typed question. */
export const QUICK_PILLS: QuickPill[] = [
  { id: 'work', icon: '👷', label: 'పని కావాలి', ask: 'నాకు పని కావాలి', list: 'work-seeker' },
  { id: 'hire', icon: '🏢', label: 'పని ఇస్తాను', ask: 'నా దగ్గర పని ఉంది, వర్కర్లు కావాలి', list: 'work-employer' },
  { id: 'vehicle', icon: '🚚', label: 'వెహికల్ కావాలి', ask: 'నాకు సరుకు వాహనం కావాలి', list: 'goods' },
  { id: 'return', icon: '🔄', label: 'రిటర్న్ వెహికల్', ask: 'నాకు రిటర్న్ వాహనం కావాలి', list: 'returns' },
  { id: 'car', icon: '🚗', label: 'కార్ బుకింగ్', ask: 'నాకు కార్ బుకింగ్ కావాలి', list: 'cars' },
  { id: 'plumber', icon: '🔧', label: 'ప్లంబర్ కావాలి', ask: 'నాకు ప్లంబర్ కావాలి', list: 'services' },
  { id: 'electrician', icon: '⚡', label: 'ఎలక్ట్రీషియన్', ask: 'నాకు ఎలక్ట్రీషియన్ కావాలి', list: 'services' },
  { id: 'ac', icon: '❄️', label: 'ఏసీ మెకానిక్', ask: 'నాకు ఏసీ మెకానిక్ కావాలి', list: 'services' },
  { id: 'provider', icon: '🛠️', label: 'సర్వీస్ ప్రొవైడర్', ask: 'నాకు సర్వీస్ ప్రొవైడర్ కావాలి', list: 'services' },
];

export const LIST_LABEL: Record<QuickListKind, string> = {
  'work-seeker': 'పని ప్రకటనల జాబితా చూడండి',
  'work-employer': 'పని కోసం చూస్తున్న వాళ్ళ జాబితా',
  goods: 'సరుకు వాహనాల జాబితా చూడండి',
  returns: 'రిటర్న్ వాహనాల జాబితా చూడండి',
  cars: 'కార్ల జాబితా చూడండి',
  services: 'సర్వీస్ ప్రొవైడర్ల జాబితా చూడండి',
};
