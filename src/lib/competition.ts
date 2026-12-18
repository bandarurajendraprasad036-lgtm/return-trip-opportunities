export const COMPETITION_KEY = 'competition_enabled';

/** Each competition feature the admin can switch ON/OFF on its own (all follow the master switch too). */
export const COMPETITION_PARTS = [
  { key: 'awards', label: 'అవార్డులు & ఓటింగ్ (హోమ్ పేజీ) · Awards & Voting' },
  { key: 'votePopup', label: 'గంట కొట్టాక "ఓటు వేస్తాను / తర్వాత" పాప్-అప్ · Vote popup' },
  { key: 'reelsBattle', label: 'వీడియోల పోటీ (Reels Battle) పేజీ & బటన్ · Reels Battle' },
] as const;
export type CompetitionPart = typeof COMPETITION_PARTS[number]['key'];
export type CompetitionSetting = { enabled: boolean } & Record<CompetitionPart, boolean>;

function read(value: string | null | undefined): Record<string, unknown> | null {
  try { const parsed = JSON.parse(value ?? 'null') as unknown; return parsed && typeof parsed === 'object' ? parsed as Record<string, unknown> : null; }
  catch { return null; }
}

/** Admin ON/OFF for everything about the competition (awards, voting, vote popup, reels battle). ON unless saved OFF. */
export function parseCompetition(value: string | null | undefined): boolean {
  return read(value)?.['enabled'] !== false;
}

/** The master switch plus each part as saved (a part is ON unless switched OFF on its own). */
export function parseCompetitionSetting(value: string | null | undefined): CompetitionSetting {
  const saved = read(value);
  const setting = { enabled: saved?.['enabled'] !== false } as CompetitionSetting;
  for (const part of COMPETITION_PARTS) setting[part.key] = saved?.[part.key] !== false;
  return setting;
}

/** What the app shows: a part is visible only while both the master switch and its own switch are ON. */
export function competitionVisibility(value: string | null | undefined): Record<CompetitionPart, boolean> {
  const setting = parseCompetitionSetting(value);
  return Object.fromEntries(COMPETITION_PARTS.map(part => [part.key, setting.enabled && setting[part.key]])) as Record<CompetitionPart, boolean>;
}
