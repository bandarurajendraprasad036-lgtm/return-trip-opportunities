import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useMe } from "@/lib/session";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { safeLocal } from '@/lib/safe-storage';

const REF_KEY = "g1_ref";
/** Capture own-code referrals after sign-in; no unsolicited old-offer popups. */
export function Referral() {
  const { data: me } = useMe();
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get('ref');
    if (code && /^[A-Za-z0-9]{4,40}$/.test(code)) safeLocal.setItem(REF_KEY, code.toUpperCase());
  }, []);
  useEffect(() => {
    if (!me?.id) return;
    void supabase.rpc('ensure_my_referral_code');
  }, [me?.id]);
  // A link's referral counts once the new member is signed in with a saved mobile; retried when the mobile arrives.
  const phone = me?.profile?.phone ?? '';
  useEffect(() => {
    const code = safeLocal.getItem(REF_KEY);
    if (!me?.id || !code || !phone) return;
    void supabase.rpc('claim_my_referral', { _code: code }).then(({ data, error }) => {
      if (error || data === 'MOBILE_REQUIRED' || data === 'SIGN_IN_REQUIRED') return;
      safeLocal.removeItem(REF_KEY);
    });
  }, [me?.id, phone]);
  return null;
}
