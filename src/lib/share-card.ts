import QRCode from 'qrcode';
import sharingImage from '@/assets/gayatri-one-sharing-clean.jpg';
import { supabase } from '@/integrations/supabase/client';
import { referralLink } from '@/lib/account-program';
import { whatsappTextUrl } from '@/lib/competition-promo';

export type CardOwner = { code: string; name?: string | null | undefined; photoPath?: string | null | undefined };
export type CardShareResult = 'shared' | 'cancelled' | 'whatsapp';

const loadImage = async (src: string, cors = false) => {
  const image = new Image();
  if (cors) image.crossOrigin = 'anonymous';
  image.src = src;
  await image.decode();
  return image;
};

/** Theme colour as #rrggbb (canvas and the QR code need a plain hex value). */
function themeHex(token: string, fallback: string) {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
  const ctx = document.createElement('canvas').getContext('2d');
  if (!raw || !ctx) return fallback;
  ctx.fillStyle = raw;
  ctx.fillRect(0, 0, 1, 1);
  return '#' + Array.from(ctx.getImageData(0, 0, 1, 1).data).slice(0, 3).map(v => v.toString(16).padStart(2, '0')).join('');
}

async function ownPhoto(path: string | null | undefined) {
  if (!path) return null;
  try {
    const signed = await supabase.storage.from('profile-photos').createSignedUrl(path, 300);
    return signed.data?.signedUrl ? await loadImage(signed.data.signedUrl, true) : null;
  } catch { return null; }
}

/** One image: the Gayatri One artwork + the member's photo + their referral code, link and QR. */
export async function buildShareCard(owner: CardOwner): Promise<File> {
  const [art, photo] = await Promise.all([loadImage(sharingImage), ownPhoto(owner.photoPath)]);
  const canvas = document.createElement('canvas');
  canvas.width = art.naturalWidth;
  canvas.height = art.naturalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('NO_CANVAS');
  const gold = themeHex('--gold', '#d4a72c');
  const royal = themeHex('--royal', '#1b2a6b');
  const w = canvas.width, h = canvas.height;
  ctx.drawImage(art, 0, 0);

  // Bottom band over the artwork's empty dark strip: photo | name + referral code | QR.
  const band = Math.round(h * 0.24), top = h - band, pad = Math.round(w * 0.045), qr = Math.round(band * 0.78);
  ctx.fillStyle = royal; ctx.fillRect(0, top, w, band);
  ctx.fillStyle = gold; ctx.fillRect(0, top, w, Math.max(4, Math.round(h * 0.004)));

  const r = Math.round(band * 0.34), cx = pad + r, cy = top + band / 2;
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.closePath();
  ctx.fillStyle = royal; ctx.fill(); ctx.clip();
  if (photo) {
    const side = Math.min(photo.naturalWidth, photo.naturalHeight);
    ctx.drawImage(photo, (photo.naturalWidth - side) / 2, (photo.naturalHeight - side) / 2, side, side, cx - r, cy - r, r * 2, r * 2);
  } else {
    ctx.fillStyle = gold; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `bold ${Math.round(r)}px sans-serif`;
    ctx.fillText((owner.name ?? '').trim().slice(0, 1).toUpperCase() || 'G', cx, cy);
  }
  ctx.restore();
  ctx.lineWidth = Math.max(6, Math.round(w * 0.012)); ctx.strokeStyle = gold;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();

  // Card text stays Latin: phones without a Telugu canvas font would draw boxes.
  const textX = cx + r + pad, textWidth = w - textX - qr - pad * 2;
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = gold;
  if (owner.name?.trim()) { ctx.font = `bold ${Math.round(band * 0.12)}px sans-serif`; ctx.fillText(owner.name.trim(), textX, top + band * 0.27, textWidth); }
  ctx.font = `${Math.round(band * 0.09)}px sans-serif`; ctx.fillText('Referral code', textX, top + band * 0.44, textWidth);
  ctx.font = `bold ${Math.round(band * 0.19)}px sans-serif`; ctx.fillText(owner.code, textX, top + band * 0.66, textWidth);
  ctx.font = `bold ${Math.round(band * 0.09)}px sans-serif`; ctx.fillText('gayatrione.com', textX, top + band * 0.84, textWidth);
  const code = document.createElement('canvas');
  await QRCode.toCanvas(code, referralLink(owner.code), { width: qr, margin: 2, color: { dark: royal, light: gold } });
  ctx.drawImage(code, w - qr - pad, top + (band - qr) / 2, qr, qr);

  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.92));
  if (!blob) throw new Error('NO_IMAGE');
  return new File([blob], `gayatri-one-${owner.code}.jpg`, { type: 'image/jpeg' });
}

/** Shares the personal card with the text; WhatsApp text only when the phone cannot share pictures. */
export async function shareMyCard(text: string, owner: CardOwner): Promise<CardShareResult> {
  const fallback = () => { window.open(whatsappTextUrl(text), '_blank', 'noopener,noreferrer'); return 'whatsapp' as const; };
  if (typeof navigator === 'undefined' || !navigator.share || !navigator.canShare) return fallback();
  let file: File;
  try { file = await buildShareCard(owner); } catch { return fallback(); }
  if (!navigator.canShare({ files: [file] })) return fallback();
  try {
    await navigator.share({ files: [file], text, title: 'Gayatri One' });
    return 'shared';
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
    return fallback();
  }
}
