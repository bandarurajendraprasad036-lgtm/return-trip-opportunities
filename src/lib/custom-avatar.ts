import { useSyncExternalStore } from 'react';
import type { AvatarGender } from '@/lib/family-voice';
import { safeJson, safeLocal } from '@/lib/safe-storage';

/**
 * A member's own avatar photo (mother, a loved one…) and the voice it speaks with. Kept ONLY on this phone:
 * the photo is shrunk in the browser and never uploaded anywhere.
 */
export type CustomAvatar = { photo: string; voice: AvatarGender; name: string };

const KEY = 'gayatri-custom-avatar';
const EVENT = 'gayatri:custom-avatar';
export const MAX_PHOTO_BYTES = 15 * 1024 * 1024;
const SIDE = 320;

function read(): CustomAvatar | null {
  const raw = safeJson<Partial<CustomAvatar> | null>(safeLocal.getItem(KEY), null);
  if (!raw || typeof raw.photo !== 'string' || !raw.photo.startsWith('data:image/')) return null;
  return { photo: raw.photo, voice: raw.voice === 'male' ? 'male' : 'female', name: typeof raw.name === 'string' ? raw.name.slice(0, 30) : '' };
}

let cached: { raw: string | null; value: CustomAvatar | null } = { raw: null, value: null };
function snapshot() {
  const raw = safeLocal.getItem(KEY);
  if (raw !== cached.raw) cached = { raw, value: read() };
  return cached.value;
}

function subscribe(onChange: () => void) {
  const storage = (event: StorageEvent) => { if (event.key === KEY) onChange(); };
  window.addEventListener(EVENT, onChange);
  window.addEventListener('storage', storage);
  return () => { window.removeEventListener(EVENT, onChange); window.removeEventListener('storage', storage); };
}

export function useCustomAvatar() {
  return useSyncExternalStore(subscribe, snapshot, () => null);
}

/** False when the phone's storage is full or blocked (private mode). */
export function saveCustomAvatar(avatar: CustomAvatar): boolean {
  safeLocal.setItem(KEY, JSON.stringify({ ...avatar, name: avatar.name.trim().slice(0, 30) }));
  const ok = safeLocal.getItem(KEY) !== null;
  window.dispatchEvent(new Event(EVENT));
  return ok;
}

export function clearCustomAvatar() {
  safeLocal.removeItem(KEY);
  window.dispatchEvent(new Event(EVENT));
}

/** Gallery photo → small centred square JPEG (about 20–40 KB), entirely in the browser. */
export async function photoToAvatar(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('NOT_IMAGE');
  if (file.size > MAX_PHOTO_BYTES) throw new Error('TOO_BIG');
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('NOT_IMAGE'));
      img.src = url;
    });
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    if (!side) throw new Error('NOT_IMAGE');
    // Portraits keep the upper part, where the face usually is.
    const sx = (image.naturalWidth - side) / 2;
    const sy = image.naturalHeight > image.naturalWidth ? Math.min((image.naturalHeight - side) * 0.2, image.naturalHeight - side) : (image.naturalHeight - side) / 2;
    const canvas = document.createElement('canvas');
    canvas.width = SIDE; canvas.height = SIDE;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('NOT_IMAGE');
    context.drawImage(image, sx, sy, side, side, 0, 0, SIDE, SIDE);
    return canvas.toDataURL('image/jpeg', 0.85);
  } finally { URL.revokeObjectURL(url); }
}
