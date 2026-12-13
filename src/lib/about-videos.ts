export type AboutVideo = { url: string; title: string };

export const YOUTUBE_VIDEOS_KEY = 'youtube_videos';
export const MAX_VIDEOS = 50;

/** One admin-managed Gayatri One YouTube video (app_settings `youtube_videos`). */
export type ManagedVideo = { id: string; url: string; titleTe: string; titleEn: string; visible: boolean };

/** The embeddable YouTube address for a video link, or null when it is not a YouTube video. */
export function youtubeEmbed(url: string): string | null {
  const source = aboutVideoSource(url);
  return source?.kind === 'youtube' ? source.src.replace('https://www.youtube.com/', 'https://www.youtube-nocookie.com/') : null;
}

export function parseManagedVideos(value: string | null | undefined): ManagedVideo[] {
  let rows: unknown;
  try { rows = JSON.parse(value ?? '[]'); } catch { return []; }
  if (!Array.isArray(rows)) return [];
  const seen = new Set<string>();
  return rows.slice(0, MAX_VIDEOS).flatMap((row: unknown): ManagedVideo[] => {
    if (!row || typeof row !== 'object') return [];
    const record = row as Record<string, unknown>;
    const url = typeof record['url'] === 'string' ? record['url'].trim() : '';
    const embed = youtubeEmbed(url);
    if (!embed || seen.has(embed)) return [];
    seen.add(embed);
    const text = (field: unknown) => (typeof field === 'string' ? field.trim().slice(0, 120) : '');
    const id = typeof record['id'] === 'string' && /^[\w-]{1,40}$/.test(record['id']) ? record['id'] : embed.slice(-11);
    return [{ id, url, titleTe: text(record['titleTe']), titleEn: text(record['titleEn']), visible: record['visible'] !== false }];
  });
}

export function aboutVideoSource(value: string): { kind: 'youtube' | 'file'; src: string } | null {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    const host = url.hostname.toLowerCase();
    if (['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'].includes(host)) {
      const id = host === 'youtu.be' ? url.pathname.slice(1) : url.searchParams.get('v') ?? url.pathname.match(/^\/(?:embed|shorts)\/([^/]+)/)?.[1];
      return id && /^[\w-]{11}$/.test(id) ? { kind: 'youtube', src: `https://www.youtube.com/embed/${id}` } : null;
    }
    if (/\.(mp4|webm)$/i.test(url.pathname)) return { kind: 'file', src: url.href };
    return null;
  } catch { return null; }
}

export function parseAboutVideos(value: string): AboutVideo[] {
  if (!value.trim()) return [];
  let rows: unknown;
  try { rows = JSON.parse(value); } catch { rows = [{ url: value, title: 'గాయత్రి వన్ గురించి' }]; }
  if (!Array.isArray(rows)) return [];
  const seen = new Set<string>();
  return rows.flatMap((row: unknown) => {
    if (!row || typeof row !== 'object' || !('url' in row) || typeof row.url !== 'string') return [];
    const source = aboutVideoSource(row.url);
    if (!source || seen.has(source.src)) return [];
    seen.add(source.src);
    return [{ url: row.url, title: 'title' in row && typeof row.title === 'string' ? row.title.slice(0, 120) : 'గాయత్రి వన్ గురించి' }];
  });
}
