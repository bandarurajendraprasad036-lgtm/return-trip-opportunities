import { useSyncExternalStore } from 'react';
import { browserPermission, PERMISSION_CHANGED_EVENT } from '@/lib/browser-notifications';

function subscribe(onChange: () => void) {
  window.addEventListener(PERMISSION_CHANGED_EVENT, onChange);
  window.addEventListener('focus', onChange);
  document.addEventListener('visibilitychange', onChange);
  let status: PermissionStatus | undefined;
  // Chrome reports Allow / Block changes made from the address bar too.
  void navigator.permissions?.query({ name: 'notifications' }).then(result => { status = result; status.addEventListener('change', onChange); }).catch(() => {});
  return () => {
    window.removeEventListener(PERMISSION_CHANGED_EVENT, onChange);
    window.removeEventListener('focus', onChange);
    document.removeEventListener('visibilitychange', onChange);
    status?.removeEventListener('change', onChange);
  };
}

/** True once this phone has pressed Allow; the server render (and first paint) assumes not yet. */
export function useNotificationsAllowed() {
  return useSyncExternalStore(subscribe, () => browserPermission() === 'granted', () => false);
}
