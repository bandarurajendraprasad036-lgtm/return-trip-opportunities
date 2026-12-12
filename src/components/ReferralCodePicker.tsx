import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { useMe } from '@/lib/session';
import { referralLink } from '@/lib/account-program';
import { awardErrorMessage, isAutoReferralCode } from '@/lib/awards';

const AVAILABILITY: Record<string, string> = {
  OK: 'ఈ కోడ్ అందుబాటులో ఉంది',
  INVALID: 'ఇంగ్లీష్ అక్షరంతో మొదలై 3–12 అక్షరాలు/అంకెలు (ఉదా: SUNIL99)',
  RESERVED: 'ఈ కోడ్ వాడలేము',
  TAKEN: 'ఈ కోడ్ ఇప్పటికే వేరొకరు తీసుకున్నారు',
};

/** One-time pick of an own referral code such as SUNIL99, checked live against duplicates. */
export function ReferralCodePicker() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const current = me?.profile?.referral_code ?? '';
  const [draft, setDraft] = useState('');
  const [debounced, setDebounced] = useState('');
  useEffect(() => { const t = window.setTimeout(() => setDebounced(draft.trim().toUpperCase()), 400); return () => window.clearTimeout(t); }, [draft]);
  const availability = useQuery({
    queryKey: ['referral-code-available', debounced],
    enabled: debounced.length >= 3,
    queryFn: async () => { const { data, error } = await supabase.rpc('referral_code_available', { _code: debounced }); if (error) throw error; return data as string; },
  });
  const save = useMutation({
    mutationFn: async () => { const { error } = await supabase.rpc('set_my_referral_code', { _code: draft }); if (error) throw error; },
    onSuccess: async () => { toast.success('మీ రిఫరల్ కోడ్ సిద్ధం'); await qc.invalidateQueries({ queryKey: ['me'] }); },
    onError: error => toast.error(awardErrorMessage(error)),
  });
  if (!me) return null;

  if (!isAutoReferralCode(current)) return <div className="rounded-lg border border-gold p-3">
    <p className="font-bold">మీ రిఫరల్ కోడ్: <span translate="no">{current}</span></p>
    <p className="break-all text-sm" translate="no">{referralLink(current)}</p>
  </div>;

  const status = draft.trim().length < 3 ? null : availability.isPending ? 'చూస్తున్నాం…' : availability.data ? AVAILABILITY[availability.data] : null;
  return <div className="flex flex-col gap-2 rounded-lg border border-gold p-3">
    <Label htmlFor="custom-referral-code" className="font-bold">మీకు ఇష్టమైన రిఫరల్ కోడ్ ఎంచుకోండి</Label>
    <p className="text-sm">ఒక్కసారి మాత్రమే ఎంచుకోవచ్చు. మీ పాత లింక్ కూడా పనిచేస్తుంది.</p>
    <div className="flex gap-2">
      <Input id="custom-referral-code" value={draft} maxLength={12} autoCapitalize="characters" autoComplete="off" spellCheck={false}
        placeholder="SUNIL99" aria-describedby="custom-referral-status" onChange={e => setDraft(e.target.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase())} />
      <Button type="button" disabled={availability.data !== 'OK' || debounced !== draft.trim().toUpperCase() || save.isPending} onClick={() => save.mutate()}>ఎంచుకోండి</Button>
    </div>
    <p id="custom-referral-status" role="status" className="min-h-5 text-sm">{status}</p>
  </div>;
}
