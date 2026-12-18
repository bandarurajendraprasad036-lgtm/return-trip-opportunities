import { bellSoundLive, bellVolume, stopBell } from '@/lib/bell';
import { volumeGain } from '@/lib/bell-tones';

const SAMPLE_RATE = 22050;
const LOOP_SECONDS = 2.4;
/** A matched-bell ring never runs forever if the phone is left alone. */
export const MATCHED_RING_MAX_MS = 2 * 60 * 1000;

let ringtoneUrl: string | undefined;
let ringtone: HTMLAudioElement | undefined;
let stopTimer: ReturnType<typeof setTimeout> | undefined;

/** Builds the Gayatri "ding-dong" once as a WAV loop so it can repeat through a normal audio element. */
function buildRingtoneUrl() {
  if (ringtoneUrl) return ringtoneUrl;
  const length = Math.floor(SAMPLE_RATE * LOOP_SECONDS);
  const samples = new Float32Array(length);
  const notes: [frequency: number, offset: number][] = [[1318.5, 0], [1046.5, 0.22], [1318.5, 1.0], [1046.5, 1.22]];
  for (const [frequency, offset] of notes) {
    const start = Math.floor(offset * SAMPLE_RATE);
    const duration = Math.floor(0.7 * SAMPLE_RATE);
    for (let i = 0; i < duration && start + i < length; i++) {
      const t = i / SAMPLE_RATE;
      const envelope = Math.min(1, t / 0.01) * Math.exp(-t * 6);
      const tone = Math.sin(2 * Math.PI * frequency * t) * 0.8 + Math.sin(2 * Math.PI * frequency * 2 * t) * 0.15;
      samples[start + i] = (samples[start + i] ?? 0) + tone * envelope * 0.6;
    }
  }
  const buffer = new ArrayBuffer(44 + length * 2);
  const view = new DataView(buffer);
  const text = (offset: number, value: string) => { for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i)); };
  text(0, 'RIFF'); view.setUint32(4, 36 + length * 2, true); text(8, 'WAVE');
  text(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, SAMPLE_RATE, true); view.setUint32(28, SAMPLE_RATE * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  text(36, 'data'); view.setUint32(40, length * 2, true);
  for (let i = 0; i < length; i++) view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i] ?? 0)) * 0x7fff, true);
  ringtoneUrl = URL.createObjectURL(new Blob([buffer], { type: 'audio/wav' }));
  return ringtoneUrl;
}

export type RingStart = 'ringing' | 'blocked' | 'silent';

/**
 * Starts the continuous matched-bell ringtone. Resolves 'blocked' when the browser refused autoplay
 * (the caller can retry from a user tap), and 'silent' when the device's bell is off or time-locked.
 */
export async function startMatchedRing(): Promise<RingStart> {
  if (typeof window === 'undefined' || !bellSoundLive()) return 'silent';
  stopBell();
  try {
    ringtone ??= new Audio(buildRingtoneUrl());
    ringtone.loop = true;
    ringtone.volume = volumeGain(bellVolume());
    await ringtone.play();
  } catch {
    return 'blocked';
  }
  clearTimeout(stopTimer);
  stopTimer = setTimeout(stopMatchedRing, MATCHED_RING_MAX_MS);
  return 'ringing';
}

export const TEST_RING_MS = 6000;

/**
 * Admin sound check: plays the real ringtone at full volume from a tap, even when the bell is muted or night-locked,
 * and stops by itself after a few seconds.
 */
export async function startTestRing(): Promise<'ringing' | 'blocked'> {
  if (typeof window === 'undefined') return 'blocked';
  stopMatchedRing();
  try {
    ringtone ??= new Audio(buildRingtoneUrl());
    ringtone.loop = true;
    ringtone.volume = 1;
    await ringtone.play();
  } catch {
    return 'blocked';
  }
  try { navigator.vibrate?.([400, 200, 400, 200, 400]); } catch { /* vibration is optional */ }
  stopTimer = setTimeout(stopMatchedRing, TEST_RING_MS);
  return 'ringing';
}

/** Stops the ringtone immediately and rewinds it, so the next match starts from the first strike. */
export function stopMatchedRing() {
  clearTimeout(stopTimer);
  stopTimer = undefined;
  stopBell();
  if (!ringtone) return;
  ringtone.pause();
  ringtone.currentTime = 0;
}
