import { useState } from 'react';
import { CircleHelp } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';

const ADMIN_CHAT = `https://wa.me/917032436036?text=${encodeURIComponent('💰 పేమెంట్ చేయడం అర్థం కాలేదు, సహాయం కావాలి')}`;

/**
 * Under the QR scanner / Razorpay screen: signed-in members alert the admin on WhatsApp in one tap;
 * signed-out visitors open a WhatsApp chat with the admin instead.
 */
export function PaymentHelpButton() {
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');

  const askHelp = async () => {
    const token = (await supabase.auth.getSession()).data.session?.access_token;
    if (!token) { window.open(ADMIN_CHAT, '_blank', 'noopener,noreferrer'); return; }
    setState('sending');
    try {
      const response = await fetch('/api/send-whatsapp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ type: 'payment_help' }),
      });
      if (!response.ok) throw new Error(String(response.status));
      setState('sent');
      toast.success('అడ్మిన్ కి తెలియజేశాం. త్వరలో మీకు వాట్సాప్‌లో ఫోన్/మెసేజ్ వస్తుంది 🙏');
    } catch {
      setState('idle');
      window.open(ADMIN_CHAT, '_blank', 'noopener,noreferrer');
    }
  };

  return <div className="flex flex-col gap-1">
    <Button type="button" variant="outline" className="h-auto min-h-12 w-full gap-2 whitespace-normal py-2 text-base font-bold"
      onClick={() => void askHelp()} disabled={state !== 'idle'}>
      <CircleHelp aria-hidden="true" className="size-5 shrink-0" />
      <span>{state === 'sent' ? 'అడ్మిన్ కి తెలియజేశాం ✓' : state === 'sending' ? 'పంపుతున్నాం…' : 'పేమెంట్ చేయడం అర్థం కావడం లేదా? ఇక్కడ నొక్కండి (Need Payment Help)'}</span>
    </Button>
    <p role="status" className="sr-only">{state === 'sent' ? 'అడ్మిన్ కి సహాయం కోసం తెలియజేశాం' : ''}</p>
  </div>;
}
