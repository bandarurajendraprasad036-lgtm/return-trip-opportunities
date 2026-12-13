-- Regular members may only ADD listings. Editing or deleting existing posts, service listings, service photos,
-- reels, reel battles and comments is now limited to the admin (the app's admin dashboard), enforced here so the
-- API cannot be used to get around the hidden buttons. Personal items (likes, saved routes, chats, notes, profile
-- details and privacy settings) are not affected.

-- Posts
DROP POLICY IF EXISTS "own or admin update" ON public.posts;
DROP POLICY IF EXISTS "own or admin delete" ON public.posts;
DROP POLICY IF EXISTS "admin update posts" ON public.posts;
DROP POLICY IF EXISTS "admin delete posts" ON public.posts;
CREATE POLICY "admin update posts" ON public.posts FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "admin delete posts" ON public.posts FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE OR REPLACE FUNCTION public.delete_post_everywhere(_post uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE removed integer;
BEGIN
  IF auth.uid() IS NULL OR NOT public.account_allowed(auth.uid()) THEN RAISE EXCEPTION 'ACCOUNT_REQUIRED'; END IF;
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'ADMIN_ONLY'; END IF;
  DELETE FROM public.post_sharing_evidence WHERE post_id = _post;
  DELETE FROM public.free_work_interests WHERE source = 'post' AND entry_id = _post::text;
  DELETE FROM public.post_bell_interests WHERE post_id = _post;
  DELETE FROM public.vehicle_demand_chat_pairs WHERE demand_id IN (SELECT id FROM public.vehicle_bell_demands WHERE post_id = _post);
  DELETE FROM public.vehicle_bell_demands WHERE post_id = _post;
  DELETE FROM public.posts WHERE id = _post;
  GET DIAGNOSTICS removed = ROW_COUNT;
  RETURN removed > 0;
END $function$;

-- Service listings: a member creates their listing once; later changes go through the admin.
DROP POLICY IF EXISTS "service_profile_write" ON public.service_profiles;
DROP POLICY IF EXISTS "service_profile_insert_own" ON public.service_profiles;
DROP POLICY IF EXISTS "admin manages service profiles" ON public.service_profiles;
CREATE POLICY "service_profile_insert_own" ON public.service_profiles FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);
CREATE POLICY "admin manages service profiles" ON public.service_profiles FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- One-step creation used by the "My services" page: all details in a single insert, once.
CREATE OR REPLACE FUNCTION public.create_service_listing(_name text, _service text, _town text, _category text, _bio text, _photo text, _published boolean) RETURNS void LANGUAGE plpgsql SET search_path TO 'public' AS $function$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF length(trim(_service)) = 0 OR length(_service) > 100 OR length(trim(_town)) = 0 OR length(_town) > 80
    OR length(trim(_category)) = 0 OR length(_category) > 100 OR length(_name) > 80 OR length(_bio) > 1000
    OR (_photo <> '' AND _photo NOT LIKE auth.uid()::text || '/%') THEN RAISE EXCEPTION 'Invalid service listing'; END IF;
  IF EXISTS (SELECT 1 FROM public.service_profiles WHERE user_id = auth.uid()) THEN RAISE EXCEPTION 'LISTING_LOCKED'; END IF;
  INSERT INTO public.service_profiles (user_id, display_name, service, town, category, bio, photo_path, published)
    VALUES (auth.uid(), trim(_name), trim(_service), trim(_town), trim(_category), trim(_bio), _photo, _published);
END $function$;
GRANT EXECUTE ON FUNCTION public.create_service_listing(text, text, text, text, text, text, boolean) TO authenticated;

-- Registration still calls this for service members: it creates the listing once and leaves an existing one as is.
CREATE OR REPLACE FUNCTION public.save_service_listing(_name text, _service text, _town text, _category text, _published boolean) RETURNS void LANGUAGE plpgsql SET search_path TO 'public' AS $function$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF length(trim(_service)) = 0 OR length(_service) > 100 OR length(trim(_town)) = 0 OR length(_town) > 80
    OR length(trim(_category)) = 0 OR length(_category) > 100 OR length(_name) > 80 THEN RAISE EXCEPTION 'Invalid service listing'; END IF;
  IF EXISTS (SELECT 1 FROM public.service_profiles WHERE user_id = auth.uid()) THEN RETURN; END IF;
  INSERT INTO public.service_profiles (user_id, display_name, service, town, category, published)
    VALUES (auth.uid(), trim(_name), trim(_service), trim(_town), trim(_category), _published);
END $function$;

-- The old upsert used by the page: creates once, refuses changes to an existing listing.
CREATE OR REPLACE FUNCTION public.save_service_profile(_name text, _service text, _bio text, _photo text, _published boolean) RETURNS void LANGUAGE plpgsql SET search_path TO 'public' AS $function$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF length(_name) > 80 OR length(_service) > 100 OR length(_bio) > 1000 OR (_photo <> '' AND _photo NOT LIKE auth.uid()::text || '/%') THEN RAISE EXCEPTION 'Invalid profile'; END IF;
  IF EXISTS (SELECT 1 FROM public.service_profiles WHERE user_id = auth.uid()) THEN RAISE EXCEPTION 'LISTING_LOCKED'; END IF;
  INSERT INTO public.service_profiles (user_id, display_name, service, bio, photo_path, published)
    VALUES (auth.uid(), trim(_name), trim(_service), trim(_bio), _photo, _published);
END $function$;

-- Service photos: members can still add photos, only the admin removes them.
DROP POLICY IF EXISTS "service_photos_delete" ON public.service_photos;
DROP POLICY IF EXISTS "admin deletes service photos" ON public.service_photos;
CREATE POLICY "admin deletes service photos" ON public.service_photos FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- Reels, reel battles and comments
DROP POLICY IF EXISTS "reels_remove" ON public.reels;
CREATE POLICY "reels_remove" ON public.reels FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "battles_remove" ON public.reels_battle;
CREATE POLICY "battles_remove" ON public.reels_battle FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "comments_remove" ON public.comments;
CREATE POLICY "comments_remove" ON public.comments FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));
