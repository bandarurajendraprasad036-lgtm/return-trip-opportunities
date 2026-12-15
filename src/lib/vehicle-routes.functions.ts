import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

/** Right after a vehicle is posted: save its main and alternate highway routes so matching starts immediately. */
export const saveMyVehicleRoutes = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ postId: z.string().uuid() }).strict().parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const points = await supabaseAdmin.from('vehicle_post_points').select('post_id,user_id,from_lat,from_lng,to_lat,to_lng').eq('post_id', data.postId).maybeSingle();
    if (points.error || !points.data || points.data.user_id !== context.userId) throw new Error('OWN_VEHICLE_ONLY');
    const { saveRoutesFor } = await import('./route-paths.server');
    return { saved: await saveRoutesFor(supabaseAdmin, points.data) };
  });

/** During searches: fills in routes for at most two vehicles still missing them (no input; bounded work). */
export const fillPendingVehicleRoutes = createServerFn({ method: 'POST' })
  .handler(async () => {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { saveVehiclePaths } = await import('./route-paths.server');
    return saveVehiclePaths(supabaseAdmin, 2);
  });
