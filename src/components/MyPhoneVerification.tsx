import { useQuery } from '@tanstack/react-query';
import { BadgeCheck } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useMe } from '@/lib/session';
import { WhatsAppOtp } from '@/components/WhatsAppOtp';
import type { OtpPurpose } from '@/lib/firebase-phone';

export function useMyMobileVerified() {
  const { data: me } = useMe();
  return useQuery({
    queryKey: ['my-mobile-verified', me?.id, me?.profile?.phone],
    enabled: !!me,
    queryFn: async () => (await supabase.rpc('my_mobile_verified')).data === true,
  });
}

/** The signed-in member's mobile: verified badge, or the SMS-code form to verify it. */
export function MyPhoneVerification({ purpose = 'register', onDone }: { purpose?: OtpPurpose; onDone?: () => void }) {
  const { data: me } = useMe();
  const verified = useMyMobileVerified();
  if (!me) return null;
  const phone = me.profile?.phone ?? '';
  if (verified.data) return <p className="flex items-center gap-2 rounded-lg border border-live p-3 font-bold text-live">
    <BadgeCheck className="size-5" aria-hidden="true" />+91 {phone.slice(-10)} ధృవీకరించబడింది · Verified
  </p>;
  return <WhatsAppOtp mode="verify" initialPhone={phone} onDone={onDone}
    title={phone ? 'మీ మొబైల్ నంబర్‌ను WhatsApp కోడ్‌తో ధృవీకరించండి' : 'మీ మొబైల్ నంబర్ ఇవ్వండి (WhatsApp కోడ్‌తో ధృవీకరణ)'} />;
}
