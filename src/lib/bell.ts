import { isBellNight } from '@/lib/bell-rules';
import { GAYATRI_RING, RING_GAP_SECONDS, ringStrikes, validBellVolume, volumeGain, type BellVolume } from '@/lib/bell-tones';
import { safeLocal } from '@/lib/safe-storage';
let audio: AudioContext | undefined;
export function bellVolume(): BellVolume { try { return validBellVolume(safeLocal.getItem('gayatri-bell-volume')); } catch { return 'high'; } }
export function setBellVolume(volume: BellVolume) {
  try { safeLocal.setItem('gayatri-bell-volume', validBellVolume(volume)); } catch { /* Storage may be unavailable. */ }
  window.dispatchEvent(new Event(BELL_PREFERENCE_EVENT));
}
export function bellMuted() { try { return safeLocal.getItem('gayatri-notices-muted') === 'yes'; } catch { return false; } }
export const BELL_PREFERENCE_EVENT = 'gayatri-bell-preference';
export function setBellMuted(muted: boolean) {
  try { safeLocal.setItem('gayatri-notices-muted', muted ? 'yes' : 'no'); } catch { /* Device storage may be unavailable. */ }
  window.dispatchEvent(new Event(BELL_PREFERENCE_EVENT));
}
export function enableBellAudio() {
  if (bellMuted()) return;
  try { audio ??= new AudioContext(); void audio.resume(); } catch { /* Browser may not support audio. */ }
}
export function installBellAudioUnlock() {
  const unlock = () => enableBellAudio();
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
  return () => { window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock); };
}
let ringTimer: ReturnType<typeof setInterval> | undefined;
function strike(ctx: AudioContext, level: number) {
  const out = ctx.createGain(); out.gain.value = level;
  let target: AudioNode = ctx.destination;
  try { const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 8; comp.connect(ctx.destination); target = comp; } catch { /* optional */ }
  out.connect(target);
  const t = ctx.currentTime;
  GAYATRI_RING.frequencies.forEach((frequency, index) => {
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = index === 0 ? 'triangle' : 'sine'; o.frequency.value = frequency;
    g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(0.95 / (index + 1), t + 0.008); g.gain.exponentialRampToValueAtTime(0.001, t + 1.5);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 1.5);
  });
  // Short bright noise crack ("lightning") so the ring is recognisably Gayatri One.
  const len = Math.floor(ctx.sampleRate * 0.18); const buf = ctx.createBuffer(1, len, ctx.sampleRate); const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
  const n = ctx.createBufferSource(); n.buffer = buf; const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2500; const ng = ctx.createGain(); ng.gain.value = 0.7;
  n.connect(hp); hp.connect(ng); ng.connect(out); n.start(t);
}
/** Delivery-app style alert: a bright two-note "ding-dong" chime. */
function chime(ctx: AudioContext, level: number) {
  const out = ctx.createGain(); out.gain.value = level; out.connect(ctx.destination);
  const t = ctx.currentTime;
  [[1318.5, 0], [1046.5, 0.2]].forEach(([frequency, offset]) => {
    [1, 2].forEach(harmonic => {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = harmonic === 1 ? 'sine' : 'triangle'; o.frequency.value = frequency! * harmonic;
      const start = t + offset!;
      g.gain.setValueAtTime(0.001, start); g.gain.exponentialRampToValueAtTime(harmonic === 1 ? 0.9 : 0.18, start + 0.01); g.gain.exponentialRampToValueAtTime(0.001, start + 0.55);
      o.connect(g); g.connect(out); o.start(start); o.stop(start + 0.6);
    });
  });
}
/** True when the bell may make sound now: not switched off, and 24-hour bell on or within 9:00 AM – 8:30 PM. */
export function bellSoundLive(now = new Date()) { return !bellMuted() && (bell24h() || !isBellNight(now)); }
const BELL_24H_KEY = 'gayatri-bell-24h';
/** 24-hour bell on this device: sound at any hour (only no internet stops it). */
export function bell24h() { try { return safeLocal.getItem(BELL_24H_KEY) === 'yes'; } catch { return false; } }
export function setBell24h(on: boolean) {
  try { if (on) safeLocal.setItem(BELL_24H_KEY, 'yes'); else safeLocal.removeItem(BELL_24H_KEY); } catch { /* storage blocked */ }
  window.dispatchEvent(new Event(BELL_PREFERENCE_EVENT));
}
export function stopBell() { if (ringTimer) clearInterval(ringTimer); ringTimer = undefined; }
/** Incoming alert: repeats like a phone call for 30 seconds. Outside the time lock it stays silent (screen notice only). */
export function playBell() {
  if (!audio || audio.state !== 'running' || !bellSoundLive()) return;
  const ctx = audio; const level = volumeGain(bellVolume());
  stopBell(); let count = 0; chime(ctx, level);
  ringTimer = setInterval(() => { if (++count >= ringStrikes() || bellMuted()) { stopBell(); return; } chime(ctx, level); }, RING_GAP_SECONDS * 1000);
}
/** User's own tap: one loud strike (also used as the settings preview). */
export function playTapBell() {
  if (bellMuted()) return;
  try { audio ??= new AudioContext(); } catch { return; }
  const ctx = audio; const level = volumeGain(bellVolume());
  if (ctx.state === 'running') strike(ctx, level); else void ctx.resume().then(() => strike(ctx, level), () => undefined);
}
