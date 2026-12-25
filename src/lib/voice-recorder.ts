/**
 * The app's microphone: records with MediaRecorder (every Android and iPhone browser in use; Android records webm,
 * iPhone mp4) and turns the recording into text on the server (/api/transcribe). The browser's own
 * SpeechRecognition is not used: on many Android Chrome phones it fails or reports a false "mic blocked".
 */

/** Nothing said for this long after the mic opens: it stops by itself. */
export const NO_SPEECH_MS = 3000;
/** Words heard, then this much silence: the turn is over and the recording is sent. */
export const SILENCE_MS = 1500;
/** One turn is never longer than this. */
export const MAX_RECORD_MS = 15_000;

/** Only shown when the phone really refused the mic (permission "denied"). */
export const MIC_DENIED = 'మైక్ అనుమతి ఇవ్వండి: బ్రౌజర్ పైన తాళం గుర్తు నొక్కి Microphone → Allow చేయండి';

export function canRecord() {
  return typeof window !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined';
}

export function recorderType() {
  const types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
  return types.find(type => typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(type)) ?? '';
}

async function permissionDenied() {
  try {
    const status = await navigator.permissions?.query({ name: 'microphone' as PermissionName });
    return status ? status.state === 'denied' : null;
  } catch { return null; }
}

/** Why the mic did not open; "blocked" only when the permission is truly denied. */
export async function micErrorMessage(error: unknown) {
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    const denied = await permissionDenied();
    // iPhone Safari has no permission query: a refusal there is a real "deny".
    if (denied !== false) return MIC_DENIED;
    return 'మైక్ వాడటానికి "Allow" నొక్కండి. మళ్ళీ మైక్ నొక్కండి.';
  }
  if (name === 'NotFoundError') return 'మైక్ దొరకలేదు. కింద టైప్ చేసి అడగండి.';
  if (name === 'NotReadableError' || name === 'AbortError') return 'మైక్ వేరే యాప్ వాడుతోంది. ఆ యాప్ మూసి మళ్ళీ నొక్కండి.';
  return 'మైక్ మొదలు కాలేదు. మళ్ళీ నొక్కండి.';
}

/** Recorded speech → text through the server. */
export async function transcribeAudio(audio: Blob, lang: string) {
  const form = new FormData();
  form.append('audio', audio, audio.type.includes('mp4') ? 'speech.m4a' : 'speech.webm');
  form.append('lang', lang);
  const response = await fetch('/api/transcribe', { method: 'POST', body: form }).catch(() => null);
  if (!response) throw new Error('ఇంటర్నెట్ లేదు. ఇంటర్నెట్ ఆన్ చేసి మళ్ళీ నొక్కండి');
  if (response.status === 429) throw new Error('కొంచెం సేపు ఆగి మళ్ళీ చెప్పండి, లేదా కింద టైప్ చేయండి.');
  if (response.status === 413) throw new Error('చాలా పెద్దగా ఉంది. చిన్నగా మళ్ళీ చెప్పండి.');
  const body = await response.json().catch(() => ({})) as { text?: string };
  if (!response.ok) throw new Error('వినిపించలేదు. మైక్ నొక్కి మళ్ళీ చెప్పండి, లేదా కింద టైప్ చేయండి.');
  return (body.text ?? '').trim();
}

export type RecordPhase = 'listening' | 'thinking' | 'idle';

/**
 * Records one turn and returns what was said ('' if nothing). Stops after 3 s with no speech, 1.5 s of silence
 * after speaking, 15 s, or when `onReady`'s end(true) is called (a second tap); end(false) throws it away.
 * Rejects with a clear message when the mic cannot open or the text could not be made.
 */
export async function recordSpeech(lang: string, { onPhase, onReady }: {
  onPhase?: (phase: RecordPhase) => void;
  onReady?: (end: (send: boolean) => void) => void;
} = {}): Promise<string> {
  if (!canRecord()) throw new Error('ఈ బ్రౌజర్‌లో మైక్ పని చేయదు. కింద టైప్ చేసి అడగండి.');
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  } catch (error) {
    throw new Error(await micErrorMessage(error));
  }
  const type = recorderType();
  let recorder: MediaRecorder;
  try { recorder = new MediaRecorder(stream, type ? { mimeType: type } : undefined); }
  catch { stream.getTracks().forEach(track => track.stop()); throw new Error('మైక్ మొదలు కాలేదు. మళ్ళీ నొక్కండి.'); }

  // A small loudness meter tells speech from silence; without one, the turn ends on time or tap.
  const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  let context: AudioContext | null = null;
  let meter: AnalyserNode | null = null;
  try {
    if (Context) {
      context = new Context();
      meter = context.createAnalyser();
      meter.fftSize = 1024;
      context.createMediaStreamSource(stream).connect(meter);
      void context.resume().catch(() => {});
    }
  } catch { meter = null; }

  return new Promise<string>((resolve, reject) => {
    const chunks: Blob[] = [];
    const started = Date.now();
    const samples = new Float32Array(meter?.fftSize ?? 0);
    let floor = 0;
    let lastLoud = started;
    let spoke = false;
    let send = true;
    const loudness = () => {
      if (!meter) return 0;
      meter.getFloatTimeDomainData(samples);
      let sum = 0;
      for (const sample of samples) sum += sample * sample;
      return Math.sqrt(sum / samples.length);
    };
    const end = (keep: boolean) => {
      send = keep;
      // A tap to stop after at least 0.6 s always sends, even if the meter missed quiet speech.
      if (keep && Date.now() - started > 600) spoke = true;
      if (recorder.state !== 'inactive') recorder.stop();
    };
    const tick = setInterval(() => {
      const now = Date.now();
      const level = loudness();
      if (now - started < 300) floor = Math.max(floor, level);
      else if (level > Math.max(0.015, Math.min(floor * 2.5, 0.06))) { spoke = true; lastLoud = now; }
      if (meter && !spoke && now - started > NO_SPEECH_MS) end(false);
      else if (spoke && now - lastLoud > SILENCE_MS) end(true);
      else if (now - started > MAX_RECORD_MS) end(true);
    }, 100);
    const release = () => {
      clearInterval(tick);
      stream.getTracks().forEach(track => track.stop());
      void context?.close().catch(() => {});
    };
    recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
    recorder.onerror = () => { release(); onPhase?.('idle'); reject(new Error('మైక్ రికార్డ్ కాలేదు. మళ్ళీ నొక్కండి.')); };
    recorder.onstop = () => {
      release();
      if (!send || !spoke || !chunks.length) { onPhase?.('idle'); resolve(''); return; }
      onPhase?.('thinking');
      transcribeAudio(new Blob(chunks, { type: recorder.mimeType || type || 'audio/webm' }), lang)
        .then(resolve, reject)
        .finally(() => onPhase?.('idle'));
    };
    onReady?.(end);
    onPhase?.('listening');
    recorder.start(250);
  });
}
