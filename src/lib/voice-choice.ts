import { useSyncExternalStore } from 'react';
import { safeLocal } from '@/lib/safe-storage';
import type { AvatarGender } from '@/lib/family-voice';

const KEY = 'gayatri-avatar-voice';
const listeners = new Set<() => void>();

function read(): AvatarGender | null {
  try {
    const value = safeLocal.getItem(KEY);
    return value === 'female' || value === 'male' ? value : null;
  } catch { return null; }
}

/** The member's own pick of a female or male avatar voice on this phone (null = the default for their gender). */
export function useVoiceChoice() {
  return useSyncExternalStore(listener => { listeners.add(listener); return () => { listeners.delete(listener); }; }, read, () => null);
}

export function setVoiceChoice(value: AvatarGender) {
  try { safeLocal.setItem(KEY, value); } catch { /* Optional on this phone. */ }
  listeners.forEach(listener => listener());
}
