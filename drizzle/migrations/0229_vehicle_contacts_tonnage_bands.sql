-- Tonnage search: the vehicles page passes "ton:<band>" (2-3, 5-10, 16-20, 25-30) as the vehicle filter.
-- Members match by the tonnage of their latest vehicle post; directory numbers (which have no tonnage) match by
-- vehicle name: generic "Goods Vehicle" numbers show for every band, Tata Ace / Bolero / mini for 2-3,
-- Eicher / DCM for 5-10, Lorry for 16-20 and 25-30, Container / Trailer for 25-30.
-- Everything else (area match, phone visibility, cars split, ordering, limit) is unchanged.
CREATE OR REPLACE FUNCTION public.village_vehicle_contacts(_town text, _vehicle text DEFAULT NULL::text, _section text DEFAULT NULL::text)
 RETURNS SETOF jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH raw AS (
    SELECT lower(nullif(trim(coalesce(_vehicle, '')), '')) AS v
  ), args AS (
    SELECT public.free_work_area_key(_town) AS k,
      CASE WHEN r.v LIKE 'ton:%' THEN NULL ELSE r.v END AS v,
      CASE WHEN r.v IN ('ton:2-3', 'ton:5-10', 'ton:16-20', 'ton:25-30') THEN substr(r.v, 5) END AS b,
      CASE WHEN _section IN ('goods', 'returns', 'cars') THEN _section END AS s,
      (auth.uid() IS NOT NULL AND (public.has_role(auth.uid(), 'admin') OR public.vehicle_contact_access(auth.uid()))) AS can_see_members
    FROM raw r
  ), cars AS (
    SELECT unnest(ARRAY['car', 'innova', 'swift dzire', 'ertiga', 'bolero', 'suv', 'sedan', 'hatchback', 'taxi']) AS name
  ), listed AS (
    SELECT l.id::text AS id, 'listing' AS source, l.name, coalesce(nullif(l.vehicle_type, ''), l.category) AS vehicle, l.phone, l.claimed_by, l.created_at,
      NULL::numeric AS tons
    FROM public.village_listings l, args a
    WHERE l.active AND l.kind = 'vehicle' AND char_length(coalesce(_town, '')) >= 2 AND public.free_work_area_key(l.town) = a.k
  ), members AS (
    SELECT DISTINCT ON (p.user_id) p.user_id::text AS id, 'member' AS source,
      coalesce(nullif(trim(pr.full_name), ''), 'Driver / Member') AS name, coalesce(nullif(p.vehicle_type, ''), 'వాహనం') AS vehicle,
      CASE WHEN a.can_see_members AND NOT coalesce(pr.hide_phone, false) AND pr.phone ~ '^[6-9][0-9]{9}$' THEN pr.phone END AS phone,
      p.user_id AS claimed_by, p.created_at, p.capacity_tons AS tons
    FROM public.posts p JOIN public.profiles pr ON pr.id = p.user_id, args a
    WHERE p.module = 'vehicle' AND p.status = 'active' AND char_length(coalesce(_town, '')) >= 2 AND public.account_allowed(p.user_id)
      AND (public.free_work_area_key(p.from_place) = a.k OR public.free_work_area_key(pr.location) = a.k)
    ORDER BY p.user_id, p.created_at DESC
  ), everyone AS (
    SELECT * FROM listed
    UNION ALL
    SELECT m.* FROM members m WHERE NOT EXISTS (SELECT 1 FROM listed l WHERE l.claimed_by::text = m.id OR (m.phone IS NOT NULL AND l.phone = m.phone))
  )
  SELECT jsonb_build_object('id', e.id, 'source', e.source, 'name', e.name, 'vehicle', e.vehicle, 'phone', e.phone)
  FROM everyone e, args a
  WHERE (a.v IS NULL OR strpos(lower(e.vehicle), a.v) > 0 OR strpos(a.v, lower(e.vehicle)) > 0)
    AND (a.s IS NULL OR (a.s = 'cars') = (lower(trim(e.vehicle)) IN (SELECT name FROM cars)))
    AND (a.b IS NULL OR CASE
      WHEN e.tons IS NOT NULL AND e.tons > 0 THEN CASE a.b
        WHEN '2-3' THEN e.tons <= 3
        WHEN '5-10' THEN e.tons > 3 AND e.tons <= 10
        WHEN '16-20' THEN e.tons > 10 AND e.tons <= 20
        ELSE e.tons > 20 END
      WHEN lower(trim(e.vehicle)) ~ '^(goods vehicles?|other goods vehicle|సరకు వాహనం|ఇతర సరకు వాహనం|వాహనం)$' THEN true
      ELSE lower(e.vehicle) ~ CASE a.b
        WHEN '2-3' THEN '(ace|bolero|mini|pick ?up|dost|chhota|goods auto|ఏస్|బొలెరో|మినీ|ఆటో|\m[123] ?ton)'
        WHEN '5-10' THEN '(eicher|dcm|407|tempo|mini truck|ఐషర్|\m(5|8|10) ?ton)'
        WHEN '16-20' THEN '(lorry|tipper|wheeler|లారీ|\m(16|18|20) ?ton)'
        ELSE '(lorry|container|trailer|లారీ|కంటైనర్|ట్రైలర్|\m(25|30|35) ?ton)' END
      END)
  ORDER BY (e.phone IS NULL), e.created_at
  LIMIT 300
$function$;
