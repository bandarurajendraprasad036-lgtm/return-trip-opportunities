import { createPublicKey, verify } from 'node:crypto';

const CERTS_URL = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
let certCache: { at: number; maxAge: number; certs: Record<string, string> } | null = null;

async function googleCerts() {
  if (certCache && Date.now() - certCache.at < certCache.maxAge) return certCache.certs;
  const response = await fetch(CERTS_URL, { signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error('FIREBASE_CERTS_UNAVAILABLE');
  const maxAge = Number(/max-age=(\d+)/.exec(response.headers.get('cache-control') ?? '')?.[1] ?? 3600) * 1000;
  certCache = { at: Date.now(), maxAge, certs: await response.json() as Record<string, string> };
  return certCache.certs;
}

const decode = (part: string) => JSON.parse(Buffer.from(part, 'base64url').toString('utf8')) as Record<string, unknown>;

/**
 * Checks a Firebase Auth ID token signed by Google for this project and returns the
 * verified 10-digit Indian mobile number it was issued for.
 */
export async function verifiedPhoneFromFirebaseToken(idToken: string): Promise<string> {
  const payload = await verifiedFirebaseClaims(idToken);
  const phone = typeof payload['phone_number'] === 'string' ? payload['phone_number'] : '';
  const match = /^\+91([6-9]\d{9})$/.exec(phone);
  if (!match) throw new Error('INDIAN_MOBILE_REQUIRED');
  return match[1]!;
}

/** Checks a Firebase ID token from "Continue with Google" and returns the Gmail address Google verified. */
export async function verifiedGoogleFromFirebaseToken(idToken: string): Promise<{ email: string; name: string }> {
  const payload = await verifiedFirebaseClaims(idToken);
  const firebase = payload['firebase'] as { sign_in_provider?: unknown } | undefined;
  if (firebase?.sign_in_provider !== 'google.com') throw new Error('GOOGLE_SIGN_IN_REQUIRED');
  const email = typeof payload['email'] === 'string' ? payload['email'].trim().toLowerCase() : '';
  if (payload['email_verified'] !== true || !/^[^\s@]{1,64}@[^\s@]{1,190}$/.test(email)) throw new Error('GOOGLE_EMAIL_NOT_VERIFIED');
  const name = typeof payload['name'] === 'string' ? payload['name'].trim().slice(0, 80) : '';
  return { email, name };
}

async function verifiedFirebaseClaims(idToken: string): Promise<Record<string, unknown>> {
  const projectId = process.env['VITE_FIREBASE_PROJECT_ID'] ?? import.meta.env['VITE_FIREBASE_PROJECT_ID'];
  if (!projectId) throw new Error('FIREBASE_NOT_CONFIGURED');
  const parts = idToken.split('.');
  if (parts.length !== 3) throw new Error('INVALID_TOKEN');
  const [headerPart, payloadPart, signaturePart] = parts as [string, string, string];
  const header = decode(headerPart);
  const payload = decode(payloadPart);
  if (header['alg'] !== 'RS256' || typeof header['kid'] !== 'string') throw new Error('INVALID_TOKEN');
  const cert = (await googleCerts())[header['kid']];
  if (!cert) throw new Error('INVALID_TOKEN');
  const valid = verify('RSA-SHA256', Buffer.from(`${headerPart}.${payloadPart}`), createPublicKey(cert), Buffer.from(signaturePart, 'base64url'));
  if (!valid) throw new Error('INVALID_TOKEN');
  const now = Math.floor(Date.now() / 1000);
  if (payload['aud'] !== projectId || payload['iss'] !== `https://securetoken.google.com/${projectId}`) throw new Error('INVALID_TOKEN');
  if (typeof payload['exp'] !== 'number' || payload['exp'] < now || typeof payload['iat'] !== 'number' || payload['iat'] > now + 60) throw new Error('INVALID_TOKEN');
  // The code must have been typed within the last 10 minutes; older tokens cannot be replayed to claim a number.
  if (typeof payload['auth_time'] !== 'number' || payload['auth_time'] < now - 600) throw new Error('STALE_TOKEN');
  return payload;
}
