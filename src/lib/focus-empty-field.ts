/** Window event that opens the home "మీ వివరాలు నింపండి" panel from anywhere (e.g. the awards dialog). */
export const OPEN_PROFILE_DETAILS = 'gayatri:open-profile-details';
const FIELDS = 'input[required], select[required], textarea[required], [data-required-field]';

function isEmpty(field: Element) {
  if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement) {
    return !field.disabled && field.value.trim() === '';
  }
  return false;
}

function visible(field: Element) {
  return field instanceof HTMLElement && field.offsetParent !== null;
}

/**
 * "పూర్తి వివరాలు నింపండి": scroll straight to the first empty required field inside `rootId` and focus it.
 * The form may still be loading, so it keeps looking for a short while; with nothing empty it shows the form top.
 */
export function focusFirstEmptyField(rootId: string, waitMs = 2500) {
  if (typeof window === 'undefined') return;
  const started = Date.now();
  const look = () => {
    const root = document.getElementById(rootId);
    const fields = root ? [...root.querySelectorAll(FIELDS)].filter(visible) : [];
    const empty = fields.find(isEmpty);
    if (empty instanceof HTMLElement) {
      empty.scrollIntoView({ behavior: 'smooth', block: 'center' });
      empty.focus({ preventScroll: true });
      return;
    }
    if (Date.now() - started < waitMs && (!root || !fields.length)) { window.setTimeout(look, 150); return; }
    root?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  // Let the form fill in the saved values first, so a field that is about to be filled is not picked.
  window.setTimeout(look, 300);
}
