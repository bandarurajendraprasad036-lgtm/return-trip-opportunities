export const FREE_WORK_SECTIONS = ['work-wanted', 'work-offered', 'service-providers', 'service-wanted'] as const;
export type FreeWorkSection = typeof FREE_WORK_SECTIONS[number];

/** Jobs (పని కావాలి / పని ఇస్తాను) and services (సర్వీస్) are separate lists and never mix. */
export const JOB_CATEGORIES_TE = ['సెక్యూరిటీ గార్డు', 'సాఫ్ట్వేర్ ఇంజనీర్', 'షాప్ కీపర్', 'శాశ్వత డ్రైవర్', 'టీచర్', 'ఆఫీస్ స్టాఫ్'] as const;
export const SERVICE_CATEGORIES_TE = ['ప్లంబర్', 'ఎలక్ట్రీషియన్', 'ఏసీ మెకానిక్', 'కార్పెంటర్', 'మేసన్', 'వెల్డర్', 'వాటర్ ప్రూఫింగ్', 'హౌస్ క్లీనింగ్'] as const;
export const FREE_WORK_CATEGORIES = [...JOB_CATEGORIES_TE, ...SERVICE_CATEGORIES_TE] as const;
export const isJobSection = (section: FreeWorkSection) => section === 'work-wanted' || section === 'work-offered';
export const sectionCategories = (section: FreeWorkSection): readonly string[] => isJobSection(section) ? JOB_CATEGORIES_TE : SERVICE_CATEGORIES_TE;

/** Job towns may be "ఎక్కడైనా / Anywhere", which matches every town. */
export const ANYWHERE_AREA = 'ఎక్కడైనా';
export const MAX_SERVICE_CATEGORIES = 3;

export const FREE_WORK_LABELS: Record<FreeWorkSection, string> = {
  'work-wanted': 'పని కావాలి', 'work-offered': 'పని ఇస్తాను',
  'service-providers': 'నేను సర్వీస్ ప్రొవైడర్ ను', 'service-wanted': 'నాకు సర్వీస్ ప్రొవైడర్ కావాలి',
};

const ALIASES: Record<string, string> = {
  'ప్లంబర్': 'plumber', 'ఎలక్ట్రీషియన్': 'electrician', 'ఎలక్ట్రిషియన్': 'electrician', electrition: 'electrician',
  'ఏసీ మెకానిక్': 'ac mechanic', 'ac మెకానిక్': 'ac mechanic', 'కార్పెంటర్': 'carpenter', 'మేసన్': 'mason', 'మేస్త్రీ': 'mason',
  'వెల్డర్': 'welder', 'వాటర్ ప్రూఫింగ్': 'water proofing', 'హౌస్ క్లీనింగ్': 'house cleaning', 'పెయింటర్': 'painter',
  'సెక్యూరిటీ గార్డు': 'security guard', 'సెక్యూరిటీ': 'security guard', 'సాఫ్ట్వేర్ ఇంజనీర్': 'software engineer', 'షాప్ కీపర్': 'shop keeper',
  'శాశ్వత డ్రైవర్': 'permanent driver', 'డ్రైవర్': 'permanent driver', driver: 'permanent driver',
  'టీచర్': 'teacher', 'ఉపాధ్యాయుడు': 'teacher', 'ఆఫీస్ స్టాఫ్': 'office staff',
};

/** Must stay in step with public.free_work_category in the database. */
export function freeWorkCategory(value: string) {
  const key = value.replaceAll('\u200C', '').trim().normalize('NFC').toLowerCase();
  return ALIASES[key] ?? key;
}

export function freeWorkNames(added: readonly { name: string }[], section?: FreeWorkSection) {
  const seen = new Set<string>();
  return [...(section ? sectionCategories(section) : FREE_WORK_CATEGORIES), ...added.map(row => row.name)].filter(name => {
    const key = freeWorkCategory(name); if (seen.has(key)) return false; seen.add(key); return true;
  });
}
export function freeWorkLabel(value: string) { return FREE_WORK_CATEGORIES.find(name => freeWorkCategory(name) === freeWorkCategory(value)) ?? value; }
export const FREE_WORK_FIRST_MATCHES = 5;

const areaKey = (value: string) => value.trim().replace(/[\s/]+$/, '').toLowerCase();
export const isAnywhere = (value: string) => ['anywhere', ANYWHERE_AREA].includes(areaKey(value));

export function freeWorkMatch(a: { section: FreeWorkSection; category: string; area: string }, b: { section: FreeWorkSection; category: string; area: string }) {
  const opposites: Record<FreeWorkSection, FreeWorkSection> = { 'work-wanted': 'work-offered', 'work-offered': 'work-wanted', 'service-providers': 'service-wanted', 'service-wanted': 'service-providers' };
  if (opposites[a.section] !== b.section || freeWorkCategory(a.category) !== freeWorkCategory(b.category)) return false;
  if (!areaKey(a.area) || !areaKey(b.area)) return false;
  return areaKey(a.area) === areaKey(b.area) || isAnywhere(a.area) || isAnywhere(b.area);
}
