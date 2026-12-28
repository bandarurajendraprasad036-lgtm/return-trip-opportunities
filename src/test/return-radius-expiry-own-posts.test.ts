import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const migration = readFileSync('drizzle/migrations/0243_return_radius_20pct_expiry_own_posts.sql', 'utf8');

describe('return vehicles within 20% of the driver\'s own trip', () => {
  it('matches around the driver\'s destination or start at 20% of its trip length', () => {
    expect(migration).toContain('<= 0.20 * public.straight_line_km(bp.from_lat, bp.from_lng, bp.to_lat, bp.to_lng)');
    expect(migration).toContain('width := greatest(10, 0.20 * len_km);');
  });

  it('asks the bell board with the searched town\'s coordinates', () => {
    const client = readFileSync('src/lib/bell-board-client.ts', 'utf8');
    expect(client).toContain("rpc('list_area_bell_board_near'");
    expect(client).toContain("rpc('list_vehicle_bell_contacts_near'");
    expect(client).toContain('placePoint(trimmed)');
  });
});

describe('post expiry', () => {
  it('ends vehicle and service posts after 72 hours and keeps jobs 60 days', () => {
    expect(migration).toMatch(/p\.module = 'job' and p\.service_type = 'service' then p\.created_at \+ interval '72 hours'/);
    expect(migration).toMatch(/p\.module = 'job' then p\.created_at \+ interval '60 days'/);
    expect(migration).toMatch(/p\.module = 'vehicle' then p\.created_at \+ interval '72 hours'/);
    expect(migration).toContain("case when _section = 'goods' then interval '1 day' else interval '72 hours' end");
  });
});

describe('members manage their own posts', () => {
  it('changes only safe fields, on the server, for the owner', () => {
    expect(migration).toContain("where id = _post and user_id = auth.uid();\n  if not found then raise exception 'NOT_OWNER'");
    expect(migration).not.toMatch(/allowed text\[\] := array\[[^\]]*'status'/);
    expect(readFileSync('src/components/EditOwnPost.tsx', 'utf8')).toContain("rpc('update_own_post'");
    expect(readFileSync('src/components/DeleteOwnPost.tsx', 'utf8')).toContain("rpc('delete_own_post'");
    const page = readFileSync('src/routes/_authenticated/my-posts.tsx', 'utf8');
    expect(page).toContain("rpc('close_own_post'");
    expect(page).toContain('to="/post/new"');
  });
});
