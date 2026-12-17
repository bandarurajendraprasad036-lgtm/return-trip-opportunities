export const COMPETITION_KEY = 'competition_enabled';

/** Admin ON/OFF for everything about the competition (awards, voting, vote popup). ON unless saved OFF. */
export function parseCompetition(value: string | null | undefined): boolean {
  try { return (JSON.parse(value ?? 'null') as { enabled?: unknown } | null)?.enabled !== false; }
  catch { return true; }
}
