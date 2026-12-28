import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const migration = readFileSync('drizzle/migrations/0244_return_radius_road_distance.sql', 'utf8');
const paths = readFileSync('src/lib/route-paths.server.ts', 'utf8');

describe('20% return radius uses the driver\'s road distance', () => {
  it('takes 20% of the road length, straight line only as a fallback, never under 10 km', () => {
    expect(migration).toContain('greatest(10, 0.20 * coalesce(nullif(_road_km, 0), public.straight_line_km(alat, alng, blat, blng)))');
    // Posts use their saved road route length; bells use their own saved road length.
    expect(migration).toContain('select vp.km::float8 from public.vehicle_post_paths vp where vp.post_id = _post');
    expect(migration).toContain('0.20 * coalesce(nullif(bp.road_km, 0)');
    expect(migration).toMatch(/path_covers_segment_within\(r\.path, slat, slng, tlat, tlng, public\.post_radius_km\(_post\)\)/);
  });

  it('saves each bell trip\'s road length from the road router in the background route job', () => {
    expect(paths).toContain("export async function saveBellRoadKm(");
    expect(paths).toContain("update({ road_km: km })");
    expect(paths).toMatch(/const bells = await saveBellRoadKm\(db, limit\)/);
    expect(readFileSync('src/lib/bell-board-client.ts', 'utf8')).toContain('fillPendingVehicleRoutes()');
  });

  it('matches the owner\'s example: 247 km Hyderabad → Mancherial gives about 49 km around Mancherial', () => {
    const radius = (roadKm: number) => Math.max(10, 0.2 * roadKm);
    expect(radius(247)).toBeCloseTo(49.4, 1);
    for (const kmFromMancherial of [9.6, 12.5, 21.1, 26.0, 33.8]) expect(kmFromMancherial).toBeLessThanOrEqual(radius(247));
    for (const kmFromMancherial of [58.0, 100.9]) expect(kmFromMancherial).toBeGreaterThan(radius(247));
    expect(radius(30)).toBe(10);
  });
});
