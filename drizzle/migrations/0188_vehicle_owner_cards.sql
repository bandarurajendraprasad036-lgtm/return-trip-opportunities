-- Owner name, photo and mobile for vehicle cards in search results, each field only when the
-- existing privacy rule allows it (owner's consent, ₹749 viewers, admins). Live posts only.
CREATE OR REPLACE FUNCTION public.vehicle_owner_cards(_posts uuid[])
RETURNS TABLE(post_id uuid, owner_id uuid, full_name text, phone text, photo text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
  SELECT po.id, po.user_id,
    CASE WHEN public.contact_field_allowed(po.user_id, 'name', true) THEN coalesce(pr.full_name, '') ELSE '' END,
    CASE WHEN public.contact_field_allowed(po.user_id, 'phone', true) THEN right(regexp_replace(coalesce(pr.phone, ''), '\D', '', 'g'), 10) ELSE '' END,
    CASE WHEN NOT public.contact_field_allowed(po.user_id, 'photo', true) THEN ''
         WHEN coalesce(pr.photo_path, '') <> '' THEN pr.photo_path
         WHEN pr.public_photo ~ '^https://' THEN pr.public_photo ELSE '' END
  FROM public.posts po LEFT JOIN public.profiles pr ON pr.id = po.user_id
  WHERE po.id = ANY ((_posts)[1:60]) AND po.module = 'vehicle' AND po.status = 'active' AND public.post_listing_visible(po)
$function$;
REVOKE ALL ON FUNCTION public.vehicle_owner_cards(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.vehicle_owner_cards(uuid[]) TO anon, authenticated, service_role;
