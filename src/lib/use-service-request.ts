import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useMe } from '@/lib/session';

/** Rings the service bell for one service in an area; opens the payment notice when a paid plan is needed. */
export function useServiceRequest() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const request = async (service: string, area: string) => {
    if (!me) { setPaymentOpen(true); return; }
    if (!area.trim()) { toast.error('మీ ప్రాంతం పేరు రాయండి'); return; }
    setBusy(true);
    try {
      const result = await supabase.rpc('request_service', { _service: service, _area: area.trim() });
      if (result.error) throw result.error;
      await qc.invalidateQueries({ queryKey: ['service-requests'] });
      toast.success('గంట మోగింది · Bell sent');
    } catch (error) {
      if (error && typeof error === 'object' && 'message' in error && String(error.message).includes('PAID_BELL_REQUIRED')) setPaymentOpen(true);
      else toast.error('సంభాషణ ప్రారంభం కాలేదు');
    } finally { setBusy(false); }
  };
  return { request, busy, setBusy, paymentOpen, setPaymentOpen };
}
