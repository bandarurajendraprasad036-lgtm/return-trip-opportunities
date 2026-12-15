-- Alternate highways now also come from left/right corridor routes (not only OSRM's own alternatives),
-- so up to 5 alternates are stored per vehicle, and every saved vehicle is re-checked once to add them.
ALTER TABLE public.vehicle_post_alt_paths DROP CONSTRAINT IF EXISTS vehicle_post_alt_paths_rank_check;
ALTER TABLE public.vehicle_post_alt_paths ADD CONSTRAINT vehicle_post_alt_paths_rank_check CHECK (rank BETWEEN 1 AND 5);
UPDATE public.vehicle_post_paths SET alternates_checked = false WHERE alternates_checked;
