-- The WhatsApp 1-8 menu changed meaning. Saved links move to the new options:
-- 1 return vehicles, 2 local goods, 3 drivers & lorry owners → the vehicle video (old 1-3);
-- 4 want work, 5 give work, 6 service providers → the work / service video (old 5-7);
-- 7 businesses and 8 app guide start empty (the 1-minute main video goes until the admin saves one).
UPDATE public.app_settings
SET value = (
      jsonb_set(value::jsonb, '{menu}', jsonb_strip_nulls(jsonb_build_object(
        '1', coalesce(value::jsonb #>> '{menu,2}', value::jsonb #>> '{menu,1}'),
        '2', value::jsonb #>> '{menu,1}',
        '3', coalesce(value::jsonb #>> '{menu,3}', value::jsonb #>> '{menu,2}'),
        '4', value::jsonb #>> '{menu,5}',
        '5', value::jsonb #>> '{menu,6}',
        '6', value::jsonb #>> '{menu,7}'
      )))
    )::text,
    updated_at = now()
WHERE key = 'whatsapp_templates'
  AND value::jsonb ? 'menu'
  AND NOT coalesce((value::jsonb ->> 'menuVersion') = '2', false);

UPDATE public.app_settings
SET value = jsonb_set(value::jsonb, '{menuVersion}', '"2"')::text
WHERE key = 'whatsapp_templates';
