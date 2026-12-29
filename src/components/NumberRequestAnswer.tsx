import { useId, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { typedMobile } from '@/lib/horoscope-offer';

type HelperView = { id: string; name: string; category: string; town: string; answered: boolean };

const ERRORS: Record<string, string> = {
  VALID_MOBILE_REQUIRED: 'సరైన 10 అంకెల మొబైల్ నంబర్ ఇవ్వండి (ఫేక్ నంబర్లు అంగీకరించం)',
  OWN_NUMBER: 'మీ సొంత నంబర్ లేదా అడిగిన వారి నంబర్ ఇవ్వకూడదు',
  ALREADY_ANSWERED: 'మీరు ఇప్పటికే నంబర్ ఇచ్చారు. ధన్యవాదాలు!',
  NUMBER_ALREADY_SHARED: 'ఈ నంబర్ ఇంకొకరు ఇప్పటికే ఇచ్చారు',
  REQUEST_CLOSED: 'ఈ అభ్యర్థన గడువు ముగిసింది',
  BAD_CONTENT: 'అసభ్య పదాలు వాడకండి',
};

/** "శ్రీనివాస్ గారికి ప్లంబర్ కావాలి": an asked member shares a number; the asker gets it and the helper earns points. */
export function NumberRequestAnswer({ request }: { request: string }) {
  const id = useId();
  const qc = useQueryClient();
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const view = useQuery({
    queryKey: ['number-request', request],
    queryFn: async () => {
      const { data, error: failed } = await supabase.rpc('number_request_for_helper', { _request: request });
      if (failed) throw failed;
      return data as HelperView | null;
    },
  });
  // The asker's own "here is your number" notice: nothing to answer.
  if (!view.data) return null;
  if (view.data.answered) return <p className="text-sm font-bold text-live">మీరు నంబర్ ఇచ్చారు — ధన్యవాదాలు! రివార్డ్ మీ వాలెట్‌లో జమ అయింది.</p>;

  const submit = async () => {
    const digits = phone.replace(/\D/g, '').slice(-10);
    if (!/^[6-9]\d{9}$/.test(digits)) { setError(ERRORS['VALID_MOBILE_REQUIRED']!); return; }
    setBusy(true); setError('');
    try {
      const { data, error: failed } = await supabase.rpc('answer_number_request', { _request: request, _phone: digits, _name: name.trim() });
      if (failed) throw failed;
      toast.success(`ధన్యవాదాలు! మీ వాలెట్‌కి ${(data as { reward?: number } | null)?.reward ?? 10} పాయింట్లు జమ అయ్యాయి`);
      await qc.invalidateQueries({ queryKey: ['number-request', request] });
    } catch (failure) {
      const text = failure && typeof failure === 'object' && 'message' in failure ? String((failure as { message: unknown }).message) : '';
      setError(ERRORS[Object.keys(ERRORS).find(key => text.includes(key)) ?? ''] ?? 'నంబర్ పంపలేకపోయాం. మళ్ళీ ప్రయత్నించండి');
    } finally { setBusy(false); }
  };

  return <form className="flex flex-col gap-2 rounded-lg border border-gold p-2" onSubmit={event => { event.preventDefault(); void submit(); }}>
    <p className="text-sm font-bold">{view.data.town} లో {view.data.category} నంబర్ మీ దగ్గర ఉందా?</p>
    <div className="flex flex-col gap-1">
      <Label htmlFor={`${id}-phone`}>{view.data.category} మొబైల్ నంబర్</Label>
      <Input id={`${id}-phone`} type="tel" inputMode="tel" maxLength={18} value={phone} placeholder="10 అంకెల నంబర్" className="min-h-11 text-base"
        onChange={event => { setPhone(typedMobile(event.target.value)); setError(''); }} />
    </div>
    <div className="flex flex-col gap-1">
      <Label htmlFor={`${id}-name`}>వారి పేరు (ఐచ్ఛికం)</Label>
      <Input id={`${id}-name`} maxLength={60} value={name} onChange={event => setName(event.target.value)} className="min-h-11 text-base" />
    </div>
    {error && <p role="alert" className="text-sm font-bold text-destructive">{error}</p>}
    <Button type="submit" disabled={busy || phone.length !== 10} className="min-h-11">{busy ? 'పంపుతున్నాం…' : 'నంబర్ ఇవ్వండి · రివార్డ్ పొందండి'}</Button>
  </form>;
}
