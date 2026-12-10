import { TECHNICIAN_WORKS } from '@/lib/november-profile';
import { freeWorkCategory } from '@/lib/free-work';

/** Roles shown in the profile. Each maps onto the database member_kind values the alert rules already understand. */
export type AccountRole = 'service' | 'business' | 'owner' | 'driver' | 'customer' | 'seeker';
type MemberKind = 'service' | 'business' | 'owner' | 'employer' | 'seeker';

export const ACCOUNT_ROLES: { value: Exclude<AccountRole, 'seeker'>; te: string; en: string }[] = [
  { value: 'service', te: 'సర్వీస్ / టెక్నీషియన్', en: 'Service / Technician' },
  { value: 'business', te: 'వ్యాపారస్తులు', en: 'Business' },
  { value: 'owner', te: 'వాహన యజమాని', en: 'Vehicle Owner' },
  { value: 'driver', te: 'డ్రైవర్', en: 'Driver' },
  { value: 'customer', te: 'వినియోగదారు', en: 'Customer' },
];

export const LEGACY_SEEKER_ROLE = { value: 'seeker' as const, te: 'పని కావాలి', en: 'Job Seeker' };

export function isVehicleRole(role: AccountRole) {
  return role === 'owner' || role === 'driver';
}

export function roleToStorage(role: AccountRole, category: string, legacyOccupation: string): { kind: MemberKind; occupation: string } {
  switch (role) {
    case 'service': return { kind: 'service', occupation: category };
    case 'business': return { kind: 'business', occupation: 'Business' };
    case 'owner': return { kind: 'owner', occupation: 'Vehicle Owner' };
    case 'driver': return { kind: 'owner', occupation: 'Driver' };
    case 'customer': return { kind: 'employer', occupation: 'Customer' };
    case 'seeker': return { kind: 'seeker', occupation: legacyOccupation || 'Job' };
  }
}

export function storageToRole(kind: string | null | undefined, occupation: string | null | undefined): AccountRole {
  switch (kind) {
    case 'service': return 'service';
    case 'business': return 'business';
    case 'owner': return occupation?.trim().toLowerCase() === 'driver' ? 'driver' : 'owner';
    case 'employer': return 'customer';
    case 'seeker': return 'seeker';
    default: return 'service';
  }
}

export type CategoryOption = { value: string; te: string; en: string };

/** The 15 pamphlet services, followed by older technician works that are not already covered. */
export const PAMPHLET_SERVICES: CategoryOption[] = [
  { value: 'Electrician', te: 'ఎలక్ట్రికల్ వర్క్స్', en: 'Electrical Works' },
  { value: 'Plumber', te: 'ప్లంబింగ్ వర్క్స్', en: 'Plumbing Works' },
  { value: 'AC Servicing', te: 'ఏసి సర్వీసింగ్', en: 'AC Servicing' },
  { value: 'Lift Servicing', te: 'లిఫ్ట్ సర్వీసింగ్', en: 'Lift Servicing' },
  { value: 'Carpenter', te: 'కార్పెంటర్ వర్క్స్', en: 'Carpenter Works' },
  { value: 'Painter', te: 'పెయింటింగ్ వర్క్స్', en: 'Painting Works' },
  { value: 'Pest Control', te: 'పెస్ట్ కంట్రోల్ వర్క్స్', en: 'Pest Control Works' },
  { value: 'Water Tank Cleaning', te: 'వాటర్ ట్యాంక్ క్లీనింగ్', en: 'Water Tank Cleaning' },
  { value: 'House Shifting', te: 'ఇల్లు షిఫ్టింగ్ (ప్యాకర్స్ & మూవర్స్)', en: 'House Shifting (Packers & Movers)' },
  { value: 'Washing Machine & Fridge Servicing', te: 'వాషింగ్ మెషీన్ & రిఫ్రిజిరేటర్ సర్వీసింగ్', en: 'Washing Machine & Refrigerator Servicing' },
  { value: 'RO Water Servicing', te: 'RO వాటర్ సర్వీసింగ్', en: 'RO Water Servicing' },
  { value: 'Waterproofing Works', te: 'వాటర్ ప్రూఫింగ్ వర్క్స్', en: 'Waterproofing Works' },
  { value: 'AMC Works', te: 'AMC వర్క్స్ (మెయింటెనెన్స్)', en: 'AMC Works (Maintenance)' },
  { value: 'House Cleaning', te: 'హౌస్ క్లీనింగ్ సర్వీసెస్', en: 'House Cleaning Services' },
  { value: 'Gardening & Landscaping', te: 'గార్డెనింగ్ & ల్యాండ్ స్కేపింగ్ వర్క్స్', en: 'Gardening & Landscaping Works' },
];

export const BUSINESS_CATEGORIES: CategoryOption[] = [
  { value: 'Kirana Shop', te: 'కిరాణా షాప్', en: 'Kirana Shop' },
  { value: 'Wholesale Trader', te: 'హోల్‌సేల్ వ్యాపారం', en: 'Wholesale Trader' },
  { value: 'Hotel / Restaurant', te: 'హోటల్ / రెస్టారెంట్', en: 'Hotel / Restaurant' },
  { value: 'Hardware Shop', te: 'హార్డ్‌వేర్ షాప్', en: 'Hardware Shop' },
  { value: 'Textiles', te: 'బట్టల షాప్', en: 'Textiles' },
  { value: 'Agriculture Produce', te: 'వ్యవసాయ ఉత్పత్తులు', en: 'Agriculture Produce' },
  { value: 'Building Materials', te: 'బిల్డింగ్ మెటీరియల్స్', en: 'Building Materials' },
];

const pamphletKeys = new Set(PAMPHLET_SERVICES.map(item => normalizeCategory(item.value)));
export const SERVICE_CATEGORIES: CategoryOption[] = [
  ...PAMPHLET_SERVICES,
  ...TECHNICIAN_WORKS.filter(item => !pamphletKeys.has(normalizeCategory(item.value))).map(item => ({ value: item.value, te: item.te, en: item.en })),
];

const SYNONYMS: Record<string, string[]> = {
  Electrician: ['కరెంటు పని', 'కరెంట్ పని', 'కరెంటు', 'కరెంట్', 'ఎలక్ట్రీషియన్', 'ఎలక్ట్రిషియన్', 'ఎలక్ట్రికల్', 'వైరింగ్', 'wiring', 'electrical', 'electrition'],
  Plumber: ['ప్లంబర్', 'ప్లంబింగ్', 'నల్లా పని', 'పైపుల పని', 'plumbing'],
  'AC Servicing': ['ఏసీ', 'ఏసి', 'ఏసీ రిపేర్', 'ac repair', 'air conditioner'],
  'Lift Servicing': ['లిఫ్ట్', 'ఎలివేటర్', 'lift', 'elevator'],
  Carpenter: ['కార్పెంటర్', 'వడ్రంగి', 'చెక్క పని', 'wood work', 'furniture'],
  Painter: ['పెయింటర్', 'పెయింటింగ్', 'రంగుల పని', 'painting'],
  'Pest Control': ['పెస్ట్ కంట్రోల్', 'చెదలు', 'పురుగుల మందు', 'pest'],
  'Water Tank Cleaning': ['వాటర్ ట్యాంక్', 'ట్యాంక్ క్లీనింగ్', 'నీళ్ల ట్యాంక్', 'tank cleaning'],
  'House Shifting': ['ఇల్లు షిఫ్టింగ్', 'ప్యాకర్స్', 'మూవర్స్', 'packers', 'movers', 'shifting'],
  'Washing Machine & Fridge Servicing': ['వాషింగ్ మెషీన్', 'ఫ్రిడ్జ్', 'రిఫ్రిజిరేటర్', 'fridge', 'refrigerator', 'washing machine'],
  'RO Water Servicing': ['ఆర్వో', 'వాటర్ ఫిల్టర్', 'వాటర్ ప్యూరిఫైయర్', 'water purifier', 'ro water', 'water filter'],
  'Waterproofing Works': ['వాటర్ ప్రూఫింగ్', 'లీకేజీ', 'స్లాబ్ లీకేజీ', 'waterproofing', 'leakage'],
  'AMC Works': ['ఏఎంసి', 'మెయింటెనెన్స్', 'maintenance'],
  'House Cleaning': ['హౌస్ క్లీనింగ్', 'ఇల్లు శుభ్రం', 'cleaning'],
  'Gardening & Landscaping': ['గార్డెనింగ్', 'ల్యాండ్ స్కేపింగ్', 'తోటపని', 'gardening', 'landscaping'],
  Mason: ['తాపీ పని', 'తాపీ మేస్త్రి', 'మేస్త్రి', 'మేస్త్రీ', 'మేసన్', 'mestri'],
  Welder: ['వెల్డర్', 'వెల్డింగ్', 'ఇనుప పని', 'welding'],
};

export function normalizeCategory(text: string) {
  return freeWorkCategory(text).replace(/[^a-z0-9\u0C00-\u0C7F]/g, '');
}

function termsFor(option: CategoryOption) {
  return [option.value, option.en, option.te, ...(SYNONYMS[option.value] ?? [])].map(normalizeCategory).filter(Boolean);
}

/**
 * Finds a category that already means the same work, in Telugu or English.
 * Exact matches always count; partial matches need at least 4 characters so short words never collide.
 */
export function findExistingCategory(input: string, options: readonly CategoryOption[]): CategoryOption | null {
  const key = normalizeCategory(input);
  if (key.length < 2) return null;
  for (const option of options) {
    if (termsFor(option).includes(key)) return option;
  }
  if (key.length < 4) return null;
  for (const option of options) {
    const hit = termsFor(option).some(term => term.length >= 4 && (key.includes(term) || term.includes(key)));
    if (hit) return option;
  }
  return null;
}

export function categoryLabel(value: string, options: readonly CategoryOption[]) {
  const option = options.find(item => normalizeCategory(item.value) === normalizeCategory(value));
  return option ? `${option.te} / ${option.en}` : value;
}
