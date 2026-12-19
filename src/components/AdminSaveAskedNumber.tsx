import { useId, useState } from 'react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { isWrongQuestion } from '@/lib/wrong-question';

const ERRORS: Record<string, string> = {
  VILLAGE_REQUIRED: 'ఊరి పేరు ఇవ్వండి',
  PROFESSION_REQUIRED: 'కేటగిరీ (ఉదా: ప్లంబర్) ఇవ్వండి',
  INVALID_PHONE: 'సరైన 10 అంకెల మొబైల్ నంబర్ ఇవ్వండి',
  WRONG_QUESTION: 'ఈ నంబర్ డైరెక్టరీలో సేవ్ చేయలేం',
  ADMIN_ONLY: 'అడ్మిన్ మాత్రమే సేవ్ చేయగలరు',
};

/**
 * Admin, inside a member's chat: save the local worker / provider number the member asked for.
 * It goes into the service directory once (no duplicates) and everyone who asked or rang for it is notified.
 */
export function AdminSaveAskedNumber() {
  const id = useId();
  const [town, setTown] = useState('');
  const [category, setCategory] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (isWrongQuestion(`${category} ${name}`)) { toast.error(ERRORS['WRONG_QUESTION']); return; }
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc('admin_save_asked_number', { _name: name, _phone: phone, _town: town, _category: category });
      if (error) {
        const code = Object.keys(ERRORS).find(key => error.message.includes(key));
        toast.error(code ? ERRORS[code] : 'సేవ్ కాలేదు. మళ్లీ ప్రయత్నించండి');
        return;
      }
      const result = data as { saved: boolean; duplicate: boolean; notified: number };
      toast.success(`${result.duplicate ? 'ఈ నంబర్ ఆల్రెడీ డైరెక్టరీలో ఉంది' : 'డైరెక్టరీలో సేవ్ అయింది'} · ${result.notified} మందికి నోటిఫికేషన్ వెళ్లింది`);
      setName(''); setPhone('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <details className="border-b bg-card px-3 py-2">
      <summary className="cursor-pointer py-1 font-bold">అడిగిన నంబర్ డైరెక్టరీలో సేవ్ చేయండి · Save asked number</summary>
      <form className="flex flex-col gap-2 pt-2" onSubmit={event => void save(event)}>
        <div className="grid grid-cols-2 gap-2">
          <div className="flex flex-col gap-1">
            <Label htmlFor={`${id}-town`}>ఊరు</Label>
            <Input id={`${id}-town`} value={town} maxLength={80} required placeholder="Mancherial" onChange={event => setTown(event.target.value)} />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor={`${id}-category`}>కేటగిరీ</Label>
            <Input id={`${id}-category`} value={category} maxLength={40} required placeholder="ప్లంబర్" onChange={event => setCategory(event.target.value)} />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor={`${id}-name`}>పేరు</Label>
            <Input id={`${id}-name`} value={name} maxLength={60} placeholder="Ravi" onChange={event => setName(event.target.value)} />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor={`${id}-phone`}>మొబైల్</Label>
            <Input id={`${id}-phone`} value={phone} inputMode="numeric" maxLength={14} required placeholder="98480 12345" onChange={event => setPhone(event.target.value)} />
          </div>
        </div>
        <Button type="submit" className="min-h-11" disabled={busy}>{busy ? 'సేవ్ అవుతోంది…' : 'సేవ్ చేసి అడిగినవాళ్ళకు తెలియజేయండి'}</Button>
      </form>
    </details>
  );
}
