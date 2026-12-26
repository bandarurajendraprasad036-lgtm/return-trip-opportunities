import sharingImage from '@/assets/gayatri-one-sharing-clean.jpg';

const SHARE_TEXT = 'గాయత్రి వన్: మీ ఊరిలో ప్లంబర్, ఎలక్ట్రిషియన్, వాహనాలు, ఉద్యోగాల నంబర్లు ఉచితంగా. మీరూ చేరండి\nhttps://gayatrione.com';

/**
 * Shares the Gayatri One image (phone share sheet with the picture; WhatsApp text where files cannot be shared).
 * Returns false only when the member closed the share sheet without sharing.
 */
export async function shareGayatriImage(): Promise<boolean> {
  try {
    const blob = await (await fetch(sharingImage)).blob();
    const file = new File([blob], 'gayatri-one.jpg', { type: blob.type || 'image/jpeg' });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], text: SHARE_TEXT, title: 'Gayatri One' });
      return true;
    }
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') return false;
  }
  window.open(`https://wa.me/?text=${encodeURIComponent(SHARE_TEXT)}`, '_blank', 'noopener,noreferrer');
  return true;
}
