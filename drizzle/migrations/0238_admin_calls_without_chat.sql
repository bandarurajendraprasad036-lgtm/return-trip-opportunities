-- Applied to Supabase. Admins call any active member (bell ringers included) without a previous chat.
CREATE OR REPLACE FUNCTION public.can_call_member(_other uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT auth.uid() IS NOT NULL AND _other IS NOT NULL AND auth.uid() <> _other
    AND public.account_allowed(auth.uid()) AND public.account_allowed(_other)
    AND (
      public.has_role(auth.uid(), 'admin')
      OR ((public.has_role(_other, 'admin') OR public.plan_tier(auth.uid()) = 'p749'
          OR EXISTS (SELECT 1 FROM public.app_calls c WHERE c.caller_id = _other AND c.callee_id = auth.uid() AND c.ended_at IS NULL
            AND c.created_at > now() - interval '2 hours' AND public.plan_tier(c.caller_id) = 'p749'))
        AND (public.can_post_chat(NULL, _other) OR EXISTS (SELECT 1 FROM public.messages
          WHERE (sender_id = auth.uid() AND receiver_id = _other) OR (sender_id = _other AND receiver_id = auth.uid()))))
    )
$function$;
