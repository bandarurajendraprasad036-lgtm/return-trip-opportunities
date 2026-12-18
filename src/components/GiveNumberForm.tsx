import { useId, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { contactErrorMessage, type ContactKind } from '@/lib/village-contacts';

type Target = { ask: string } | { town: string; kind: ContactKind; category?: string | undefined };

/** Name + mobile of someone the member knows. Saved in the village directory and, for a request, sent to whoever asked. */
export function GiveNumberForm({ target, submitLabel = 'సబ్మిట్ చేయండి · Submit', onSaved }: { target: Target; submitLabel?: string; onSaved?: () => void }) {
  const id = useId();
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const digits = phone.replace(/\D/g, '').slice(-10);
  const valid = /^[6-9]\d{9}$/.test(digits);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    const args = 'ask' in target
      ? { _town: '', _kind: '', _category: '', _name: name, _phone: digits, _ask: target.ask }
      : { _town: target.town, _kind: target.kind, _category: target.category ?? '', _name: name, _phone: digits };
    const { data, error } = await supabase.rpc('submit_village_contact', args);
    setBusy(false);
    if (error) { toast.error(contactErrorMessage(error)); return; }
    const result = data as { saved?: boolean; answered?: number } | null;
    toast.success(result?.answered ? 'ధన్యవాదాలు! నంబర్ అడిగిన వారికి పంపాము.' : result?.saved ? 'ధన్యవాదాలు! నంబర్ ఊరి డైరెక్టరీలో సేవ్ అయింది.' : 'ఈ నంబర్ ఇప్పటికే ఉంది. ధన్యవాదాలు!');
    setName(''); setPhone('');
    void qc.invalidateQueries({ queryKey: ['village-contacts'] });
    onSaved?.();
  };

  return <form onSubmit={e => void submit(e)} className="flex flex-col gap-2" aria-label="నంబర్ ఇవ్వండి">
    <div className="flex flex-col gap-1">
      <Label htmlFor={`${id}-name`}>పేరు · Name (ఐచ్ఛికం)</Label>
      <Input id={`${id}-name`} value={name} maxLength={60} autoComplete="off" onChange={e => setName(e.target.value)} placeholder="ఉదా: రవి ఎలక్ట్రిషన్" className="min-h-11 text-base" />
    </div>
    <div className="flex flex-col gap-1">
      <Label htmlFor={`${id}-phone`}>మొబైల్ నంబర్ · Mobile</Label>
      <Input id={`${id}-phone`} value={phone} inputMode="tel" autoComplete="off" maxLength={16} aria-invalid={phone.length > 0 && !valid} aria-describedby={`${id}-phone-hint`} onChange={e => setPhone(e.target.value)} placeholder="98XXXXXXXX" className="min-h-11 text-base" />
      <p id={`${id}-phone-hint`} className="text-xs text-muted-foreground">10 అంకెల నంబర్ (6, 7, 8, 9 తో మొదలవ్వాలి)</p>
    </div>
    <Button type="submit" className="min-h-12 text-base" disabled={!valid || busy}>{busy ? 'పంపుతున్నాం…' : submitLabel}</Button>
  </form>;
}
