export function rotateServicePriority<T extends { priority: number }>(rows: readonly T[], rotation: number): T[] {
  const paid = rows.filter(row => row.priority > 0).sort((a,b) => a.priority-b.priority);
  const ordinary = rows.filter(row => row.priority <= 0);
  const rotate = (list: T[]) => list.length ? [...list.slice(rotation % list.length), ...list.slice(0, rotation % list.length)] : [];
  return [...rotate(paid), ...rotate(ordinary)];
}

/** The open top 3 of each category stay first in server order; the locked rest keep the paid-first rotation. */
export function orderServiceProviders<T extends { priority: number; shown?: boolean | null }>(rows: readonly T[], rotation: number): T[] {
  return [...rows.filter(row => row.shown), ...rotateServicePriority(rows.filter(row => !row.shown), rotation)];
}
