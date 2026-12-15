export const HELP_VIDEO_KEY = 'home_help_video';

/** Only real YouTube links (youtube.com / youtu.be over https) are accepted for the home "how to post" box. */
export function parseHelpVideo(value: string | null | undefined): string {
  const url = (value ?? '').trim();
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return '';
    const host = parsed.hostname.replace(/^(www\.|m\.)/, '');
    return host === 'youtube.com' || host === 'youtu.be' ? parsed.toString() : '';
  } catch { return ''; }
}
