import { useEffect, useId, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { useMe } from '@/lib/session';
import { REFERRAL_BOARD_QUERY } from '@/components/ReferralDhamaka';

/** College / shop / business / village name shown with the member's photo on the referral scoreboard. */
export function PublicPlaceBox() {
  const id = useId();
  const qc = useQueryClient();
  const { data: me } = useMe();
  const saved = me?.profile?.public_place ?? '';
  const [place, setPlace] = useState(saved);
  const [busy, setBusy] = useState(false);
  useEffect(() => setPlace(saved), [saved]);
  if (!me) return null;
  const save = async () => {
    setBusy(true);
    const { error } = await supabase.rpc('set_my_public_place', { _place: place });
    setBusy(false);
    if (error) { toast.error('సేవ్ కాలేదు; మళ్లీ ప్రయత్నించండి'); return; }
    toast.success('సేవ్ అయింది — స్కోర్‌బోర్డ్‌లో కనిపిస్తుంది');
    await Promise.all([qc.invalidateQueries({ queryKey: ['me'] }), qc.invalidateQueries({ queryKey: REFERRAL_BOARD_QUERY })]);
  };
  return <form className="flex flex-col gap-1.5" onSubmit={event => { event.preventDefault(); void save(); }}>
    <Label htmlFor={`${id}-place`}>కాలేజీ పేరు / కిరాణా షాపు / వ్యాపారం / ఊరి పేరు</Label>
    <div className="flex gap-2">
      <Input id={`${id}-place`} value={place} maxLength={60} onChange={event => setPlace(event.target.value)}
        placeholder="ఉదా: SR Degree College, Mancherial" className="min-h-11 text-base" aria-describedby={`${id}-hint`} />
      <Button type="submit" className="min-h-11 shrink-0" disabled={busy || place.trim() === saved}>{busy ? 'సేవ్…' : 'సేవ్'}</Button>
    </div>
    <p id={`${id}-hint`} className="text-xs text-muted-foreground">మీ ఫోటోతో పాటు రిఫరల్ స్కోర్‌బోర్డ్‌లో కనిపిస్తుంది.</p>
  </form>;
}
