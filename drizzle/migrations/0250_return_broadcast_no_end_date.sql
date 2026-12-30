-- Applied to Supabase on 2026-12-30 (migration return_broadcast_no_end_date).
-- Vehicle-request broadcasts to owners used to stop on 3 Jan 2027 (see 0213); they now stay on with no end date.
CREATE OR REPLACE FUNCTION public.return_broadcast_open(_at timestamp with time zone DEFAULT now())
 RETURNS boolean LANGUAGE sql IMMUTABLE
AS $function$ SELECT true $function$;
