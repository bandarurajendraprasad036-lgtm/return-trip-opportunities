import { z } from 'zod';
import { useJsonSetting, useSaveJsonSetting } from '@/lib/app-setting';

export const COMPETITION_PROMO_KEY = 'competition_promo';
export const POSTER_BUCKET = 'site-posters';
export const DEFAULT_POSTER = '/images/ipl-fan-voting-poster.jpg';

export const DEFAULT_BANNER_TEXT = `🏏 SRH (4) vs RCB (18) vs CSK vs MI — నువ్వా నేనా! 🔥 మన మంచిర్యాల & పరిసర ప్రాంతాలలో మీ ఫేవరెట్ IPL టీమ్ ఏది? ఎవరి హవా ఎక్కువ ఉందో ఇప్పుడే లైవ్‌లో చూడండి! 🏆
👇 ఓటు వేసే విధానం (కేవలం 10 సెకన్లు):
1️⃣ కింద ఉన్న Visit Website బటన్ నొక్కి www.gayatrione.com ఓపెన్ చేయండి.
2️⃣ పైన ఉన్న బెల్ (🔔) కొట్టి, మీ మొబైల్ నంబర్ ఇవ్వండి.
3️⃣ మీ అభిమాన IPL టీమ్‌కు ఓటు వేసి, లైవ్ స్కోర్‌బోర్డ్ (Victory Box) లో ఏ టీమ్ నంబర్ 1 ఉందో చూడండి!
(గమనిక: ఇది కేవలం స్నేహపూర్వకంగా జరిగే పోటీ మాత్రమే.)`;

export const DEFAULT_SHARE_TEXT = `🗳️ "🏏 మీ ఫేవరెట్ IPL టీమ్ ఏది? — నువ్వా నేనా!" — లైవ్ ఓటింగ్ జరుగుతోంది! 🔥

మీ ఫేవరెట్ ఎవరు? ఇప్పుడే మా www.gayatrione.com open చేసి గంట కొట్టి, మీ మొబైల్ నంబర్ ఇచ్చి మీ ఓటు వేయండి — ఎవరు ముందంజలో ఉన్నారో లైవ్ స్కోర్ చూడండి! 🏆

ఏదైనా ప్రాబ్లమ్ ఉంటే మా whatsapp no 9032436036 కు Hi అని పెడితే full డీటెయిల్స్ వస్తాయి

🚚 (అలాగే మీ ఊరిలో Return goods vehicles (Tata Ace, Echer, Lorry Etc) Up to 70% డిస్కౌంట్, ప్లంబర్, ఎలక్ట్రీషియన్, Ac mechanic etc & స్థానిక ఉద్యోగాల సమాచారం ఒక్క క్లిక్‌తో పొందండి — Return Connect!)

👉
https://www.gayatrione.com`;

const imageUrl = z.string().max(600).refine(value => value.startsWith('/images/') || value.startsWith('https://'), 'image url').nullable();

export const promoSchema = z.object({
  bannerEnabled: z.boolean(),
  bannerText: z.string().max(2000),
  bannerImage: imageUrl,
  shareText: z.string().max(3000),
  shareImage: imageUrl,
});
export type CompetitionPromo = z.infer<typeof promoSchema>;

export const DEFAULT_PROMO: CompetitionPromo = {
  bannerEnabled: true, bannerText: DEFAULT_BANNER_TEXT, bannerImage: DEFAULT_POSTER, shareText: DEFAULT_SHARE_TEXT, shareImage: DEFAULT_POSTER,
};

export const useCompetitionPromo = () => useJsonSetting(COMPETITION_PROMO_KEY, promoSchema, DEFAULT_PROMO);
export const useSaveCompetitionPromo = () => useSaveJsonSetting(COMPETITION_PROMO_KEY, promoSchema);

/** The admin's share message (or the default), led by the member's own choice right after voting. */
export function promoShareText(shareText: string | undefined, votedFor?: string | null) {
  const body = shareText?.trim() || DEFAULT_SHARE_TEXT;
  return votedFor ? `✅ నేను *${votedFor}* కి ఓటు వేశాను!\n\n${body}` : body;
}

export const whatsappTextUrl = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;

const absolute = (url: string) => new URL(url, window.location.origin).href;
const extension = (type: string) => (type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : 'jpg');

/** The poster exactly as stored (no resizing or re-encoding), as a file for sharing or saving. */
async function posterFile(url: string) {
  const response = await fetch(absolute(url), { mode: 'cors' });
  if (!response.ok) throw new Error('POSTER_UNAVAILABLE');
  const blob = await response.blob();
  const fromName = /\.png(\?|$)/i.test(url) ? 'image/png' : /\.webp(\?|$)/i.test(url) ? 'image/webp' : 'image/jpeg';
  const type = blob.type.startsWith('image/') ? blob.type : fromName;
  return new File([blob], `gayatri-one-poster.${extension(type)}`, { type });
}

export type ShareResult = 'shared' | 'whatsapp' | 'cancelled';

/**
 * Phones that can share files get the poster + message in one share sheet (WhatsApp included);
 * everywhere else WhatsApp opens with the message.
 */
export async function sharePosterWithText(text: string, image: string | null): Promise<ShareResult> {
  // Opened during the tap, so the popup is not blocked while the poster downloads.
  const fallback = () => { window.open(whatsappTextUrl(text), '_blank', 'noopener,noreferrer'); return 'whatsapp' as const; };
  if (!image || typeof navigator === 'undefined' || !navigator.share || !navigator.canShare) return fallback();
  let file: File;
  try { file = await posterFile(image); } catch { return fallback(); }
  if (!navigator.canShare({ files: [file] })) return fallback();
  try {
    await navigator.share({ files: [file], text });
    return 'shared';
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
    return fallback();
  }
}

/** Saves the original poster file on the phone/computer. */
export async function downloadPoster(image: string) {
  const file = await posterFile(image);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}
