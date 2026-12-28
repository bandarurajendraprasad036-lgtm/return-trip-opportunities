// The service a member asked for ("ప్లంబర్") when they open the admin chat from the requested-numbers box, so
// that chat can say "మీరు అడిగిన నంబర్‌ను (ప్లంబర్) నేను పంపిస్తున్నాను". Kept for this tab only.
const KEY = 'gayatri-admin-ask';
export const DEFAULT_ASK_LABEL = 'ప్లంబర్ / ఎలక్ట్రీషియన్ / డ్రైవర్';

export function rememberAdminAsk(label: string) {
  try { if (label.trim()) sessionStorage.setItem(KEY, label.trim().slice(0, 40)); else sessionStorage.removeItem(KEY); } catch { /* private mode */ }
}

export function readAdminAsk() {
  try { return sessionStorage.getItem(KEY)?.trim().slice(0, 40) || DEFAULT_ASK_LABEL; } catch { return DEFAULT_ASK_LABEL; }
}

export const adminAskNote = (label: string) => `మీరు అడిగిన నంబర్‌ను (${label}) నేను పంపిస్తున్నాను`;
export const ADMIN_ASK_PLACEHOLDER = 'మీరు అడిగిన నెంబర్ను నేను పంపిస్తున్నాను';
