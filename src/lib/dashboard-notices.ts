export const DASHBOARD_NOTICES_KEY = 'user_dashboard_script';

export const DEFAULT_DASHBOARD_NOTICE =
  '🌐 భాషా సదుపాయం: మీరు భారతదేశంలోని ఏ రాష్ట్రానికి వెళ్లినా (మహారాష్ట్ర, ఒడిశా, కర్ణాటక, తమిళనాడు మొదలైనవి), మీరు మీ తెలుగు భాషలో చాట్ చేస్తే అవతలి వారికి వారి ప్రాంతీయ భాషలో కనిపిస్తుంది — అలాగే వారు తమ భాషలో పంపిన మెసేజ్ మీకు తిరిగి స్వచ్ఛమైన తెలుగులో అర్థమయ్యేలా కనిపిస్తుంది!';

const SEPARATOR = '\n---\n';

/** Notices users read on their dashboard; written only from the admin panel. */
export function parseDashboardNotices(value: string | null | undefined) {
  const raw = value?.trim() || DEFAULT_DASHBOARD_NOTICE;
  return raw.split(SEPARATOR).map(block => block.trim()).filter(Boolean);
}

export const joinDashboardNotices = (blocks: string[]) => blocks.map(block => block.trim()).filter(Boolean).join(SEPARATOR);
