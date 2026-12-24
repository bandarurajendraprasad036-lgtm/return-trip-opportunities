/** Admin-edited compact scoreboard on the home page (app_settings key). */
export const HOME_SCOREBOARD_KEY = 'home_scoreboard';

export type HomeScoreboard = {
  /** OFF: only a small "కాంపిటీషన్" bar with an open button is shown. */
  enabled: boolean;
  title: string;
  /** One short line; empty = the live leader line. */
  text: string;
};

export const DEFAULT_HOME_SCOREBOARD: HomeScoreboard = {
  enabled: true,
  title: 'స్కోర్‌బోర్డ్ · Scoreboard',
  text: '',
};

const clean = (value: unknown, max: number) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '');

export function parseHomeScoreboard(value: unknown): HomeScoreboard {
  try {
    const raw = (typeof value === 'string' ? JSON.parse(value) : value) as Partial<HomeScoreboard> | null;
    if (!raw || typeof raw !== 'object') return DEFAULT_HOME_SCOREBOARD;
    return {
      enabled: raw.enabled !== false,
      title: clean(raw.title, 60) || DEFAULT_HOME_SCOREBOARD.title,
      text: clean(raw.text, 140),
    };
  } catch { return DEFAULT_HOME_SCOREBOARD; }
}
