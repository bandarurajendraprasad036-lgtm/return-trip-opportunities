export type BiodataKind = 'marriage' | 'job';
export type FieldType = 'text' | 'date' | 'time' | 'tel' | 'email' | 'textarea';
export type BiodataField = { key: string; label: string; type?: FieldType; max?: number };
export type BiodataSection = { title: string; fields: BiodataField[] };
export type BiodataValues = Record<string, string>;

export const BIODATA_STORAGE_KEY = 'gayatri-one-biodata-v1';
export const MAX_PHOTO_SIDE = 480;

export const BIODATA_FORMS: Record<BiodataKind, { title: string; sections: BiodataSection[] }> = {
  marriage: {
    title: 'వివాహ బయోడేటా',
    sections: [
      { title: 'వ్యక్తిగత వివరాలు', fields: [
        { key: 'fullName', label: 'పూర్తి పేరు' },
        { key: 'birthDate', label: 'పుట్టిన తేదీ', type: 'date' },
        { key: 'birthTime', label: 'పుట్టిన సమయం', type: 'time' },
        { key: 'birthPlace', label: 'పుట్టిన ఊరు' },
        { key: 'height', label: 'ఎత్తు' },
        { key: 'religion', label: 'మతం / కులం' },
        { key: 'gotram', label: 'గోత్రం' },
        { key: 'rashi', label: 'రాశి' },
        { key: 'nakshatra', label: 'నక్షత్రం' },
      ] },
      { title: 'చదువు & ఉద్యోగం', fields: [
        { key: 'education', label: 'చదువు' },
        { key: 'occupation', label: 'ఉద్యోగం / వృత్తి' },
        { key: 'income', label: 'సంపాదన' },
      ] },
      { title: 'కుటుంబ వివరాలు', fields: [
        { key: 'fatherName', label: 'తండ్రి పేరు' },
        { key: 'fatherOccupation', label: 'తండ్రి వృత్తి' },
        { key: 'motherName', label: 'తల్లి పేరు' },
        { key: 'motherOccupation', label: 'తల్లి వృత్తి' },
        { key: 'siblings', label: 'అన్నదమ్ములు / అక్కచెల్లెళ్లు', type: 'textarea', max: 300 },
      ] },
      { title: 'సంప్రదింపు', fields: [
        { key: 'address', label: 'చిరునామా', type: 'textarea', max: 300 },
        { key: 'phone', label: 'ఫోన్ నంబర్', type: 'tel' },
        { key: 'expectations', label: 'భాగస్వామి గురించి అంచనాలు', type: 'textarea', max: 500 },
      ] },
    ],
  },
  job: {
    title: 'రెజ్యూమ్ · Resume',
    sections: [
      { title: 'వ్యక్తిగత వివరాలు', fields: [
        { key: 'fullName', label: 'పూర్తి పేరు' },
        { key: 'phone', label: 'ఫోన్ నంబర్', type: 'tel' },
        { key: 'email', label: 'ఈమెయిల్', type: 'email' },
        { key: 'birthDate', label: 'పుట్టిన తేదీ', type: 'date' },
        { key: 'address', label: 'చిరునామా', type: 'textarea', max: 300 },
      ] },
      { title: 'ఉద్యోగ లక్ష్యం', fields: [
        { key: 'objective', label: 'ఎలాంటి ఉద్యోగం కావాలి', type: 'textarea', max: 400 },
      ] },
      { title: 'చదువు & అనుభవం', fields: [
        { key: 'education', label: 'చదువు', type: 'textarea', max: 500 },
        { key: 'experience', label: 'పని అనుభవం', type: 'textarea', max: 800 },
        { key: 'skills', label: 'నైపుణ్యాలు', type: 'textarea', max: 400 },
        { key: 'languages', label: 'వచ్చిన భాషలు' },
      ] },
    ],
  },
};

export type BiodataStore = Record<BiodataKind, BiodataValues>;
const EMPTY: BiodataStore = { marriage: {}, job: {} };

/** The member asked for their details to stay on their own phone, so they can come back and edit any time. */
export function loadBiodata(): BiodataStore {
  try {
    const raw = JSON.parse(window.localStorage.getItem(BIODATA_STORAGE_KEY) ?? '{}') as Partial<BiodataStore>;
    const clean = (values: unknown): BiodataValues => Object.fromEntries(
      Object.entries(values && typeof values === 'object' ? values : {}).filter(([, v]) => typeof v === 'string'),
    ) as BiodataValues;
    return { marriage: clean(raw.marriage), job: clean(raw.job) };
  } catch { return EMPTY; }
}

export function saveBiodata(store: BiodataStore) {
  try { window.localStorage.setItem(BIODATA_STORAGE_KEY, JSON.stringify(store)); return true; }
  catch { return false; }
}

/** Boxes the member removed (kept in the same saved record so they stay removed, and can be brought back). */
export const HIDDEN_KEY = '__hidden';
/** Boxes the member added: their own heading and details, e.g. "ఆస్తి వివరాలు". */
export const CUSTOM_KEY = '__custom';
export const MAX_CUSTOM_FIELDS = 20;
export type CustomField = { id: string; title: string; body: string };

export function hiddenKeys(values: BiodataValues) {
  return new Set((values[HIDDEN_KEY] ?? '').split(',').filter(Boolean));
}

export function withHidden(values: BiodataValues, key: string, hidden: boolean) {
  const keys = hiddenKeys(values);
  if (hidden) keys.add(key); else keys.delete(key);
  return [...keys].join(',');
}

export function customFields(values: BiodataValues): CustomField[] {
  try {
    const raw = JSON.parse(values[CUSTOM_KEY] ?? '[]') as unknown;
    if (!Array.isArray(raw)) return [];
    return raw.flatMap(item => {
      const entry = item as Partial<CustomField> | null;
      return entry && typeof entry.id === 'string' && typeof entry.title === 'string' && typeof entry.body === 'string'
        ? [{ id: entry.id.slice(0, 40), title: entry.title.slice(0, 80), body: entry.body.slice(0, 800) }] : [];
    }).slice(0, MAX_CUSTOM_FIELDS);
  } catch { return []; }
}

export const serializeCustom = (fields: CustomField[]) => JSON.stringify(fields.slice(0, MAX_CUSTOM_FIELDS));

/** What goes on the sheet: filled boxes that were not removed, and custom boxes with a heading or details. */
export const visibleValue = (values: BiodataValues, key: string) => (hiddenKeys(values).has(key) ? '' : values[key]?.trim() ?? '');
export const filledCustom = (values: BiodataValues) => customFields(values).filter(field => field.title.trim() || field.body.trim());

export const hasDetails = (values: BiodataValues) =>
  Object.keys(values).some(key => key !== 'photo' && !key.startsWith('__') && visibleValue(values, key) !== '') || filledCustom(values).length > 0;

/** DD-MM-YYYY for dates, 12-hour clock for times; everything else as typed. */
export function displayValue(type: FieldType | undefined, value: string) {
  if (type === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value.split('-').reverse().join('-');
  if (type === 'time' && /^\d{2}:\d{2}$/.test(value)) {
    const [h, m] = value.split(':').map(Number) as [number, number];
    return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
  }
  return value;
}

export async function shrinkPhoto(file: File) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_PHOTO_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.82);
}

/** Renders the on-screen sheet (with header, footer and watermark) to an A4 PDF; Telugu and every script stay exact. */
export async function sheetToPdf(sheet: HTMLElement, fileName: string) {
  const [{ toJpeg }, { jsPDF }] = await Promise.all([import('html-to-image'), import('jspdf')]);
  // JPEG keeps the file small enough to send on WhatsApp while staying sharp when printed.
  const jpeg = await toJpeg(sheet, { pixelRatio: 2, quality: 0.9, cacheBust: true, backgroundColor: '#ffffff' });
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const image = pdf.getImageProperties(jpeg);
  const height = (image.height * pageWidth) / image.width;
  // A long resume continues onto extra A4 pages.
  for (let offset = 0, page = 0; offset < height; offset += pageHeight, page += 1) {
    if (page > 0) pdf.addPage();
    pdf.addImage(jpeg, 'JPEG', 0, -offset, pageWidth, height);
  }
  const blob = pdf.output('blob');
  return new File([blob], fileName, { type: 'application/pdf' });
}
