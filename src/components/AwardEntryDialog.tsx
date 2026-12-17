import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import { useMe } from '@/lib/session';
import { AWARD_STATES, awardErrorMessage, type AwardCategory, type AwardState } from '@/lib/awards';
import { useAwardCategories } from '@/lib/use-award-categories';
import { ProfilePhotoBox } from '@/components/ProfilePhotoBox';
import { ReferralCodePicker } from '@/components/ReferralCodePicker';
import { GoogleSignIn } from '@/components/GoogleSignIn';
import { OPEN_PROFILE_DETAILS, focusFirstEmptyField } from '@/lib/focus-empty-field';

export function AwardEntryDialog({ open, onOpenChange, initialCategory }: { open: boolean; onOpenChange: (open: boolean) => void; initialCategory?: string }) {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const { data: categories = [] } = useAwardCategories();
  const entry = useQuery({
    queryKey: ['award-my-entry', me?.id],
    enabled: open && !!me,
    queryFn: async () => (await supabase.from('award_entries').select('category,state,profession,town,about').maybeSingle()).data,
  });
  const verified = useQuery({ queryKey: ['my-mobile-verified', me?.id], enabled: open && !!me, queryFn: async () => (await supabase.rpc('my_mobile_verified')).data === true });
  const [category, setCategory] = useState<AwardCategory>('influencer');
  const [state, setState] = useState<AwardState>('TG');
  const [profession, setProfession] = useState('');
  const [town, setTown] = useState('');
  const [about, setAbout] = useState('');
  useEffect(() => {
    if (open && initialCategory && !entry.data) setCategory(initialCategory);
  }, [open, initialCategory, entry.data]);
  useEffect(() => {
    if (!entry.data) return;
    setCategory(entry.data.category as AwardCategory); setState(entry.data.state as AwardState);
    setProfession(entry.data.profession ?? ''); setTown(entry.data.town ?? ''); setAbout(entry.data.about ?? '');
  }, [entry.data]);

  const refresh = () => Promise.all(['award-my-entry', 'award-board', 'award-leaders'].map(key => qc.invalidateQueries({ queryKey: [key] })));
  const save = useMutation({
    mutationFn: async () => {
      if (category === 'other' && profession.trim().length < 2) throw new Error('PROFESSION');
      if (entry.data && entry.data.category !== category && !window.confirm('కేటగిరీ మార్చితే పాత కేటగిరీ ఓట్లు పోతాయి. మార్చాలా?')) throw new Error('CANCELLED');
      const { error } = await supabase.rpc('save_my_award_entry', { _category: category, _state: state, _profession: profession, _town: town, _about: about });
      if (error) throw error;
    },
    onSuccess: async () => { toast.success('పోటీలో మీ వివరాలు భద్రపరిచాం'); await refresh(); },
    onError: error => {
      if (error instanceof Error && error.message === 'CANCELLED') return;
      toast.error(error instanceof Error && error.message === 'PROFESSION' ? 'మీ వృత్తి పేరు రాయండి' : awardErrorMessage(error));
    },
  });
  const remove = useMutation({
    mutationFn: async () => { const { error } = await supabase.rpc('remove_my_award_entry'); if (error) throw error; },
    onSuccess: async () => { toast.success('పోటీ నుండి తొలగించాం'); await refresh(); },
    onError: error => toast.error(awardErrorMessage(error)),
  });

  const hasMobile = /^\d{10}$/.test((me?.profile?.phone ?? '').replace(/\D/g, '').slice(-10));
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[90svh] overflow-y-auto">
      <DialogTitle>పోటీలో చేరండి</DialogTitle>
      <DialogDescription>మీ కేటగిరీ, రాష్ట్రం ఎంచుకోండి. మీ రిఫరల్ కోడ్ ద్వారా జాయిన్ అయినవారు మీ పాయింట్లు పెంచుతారు.</DialogDescription>
      {!me ? <><p>ముందుగా పైన గంట కొట్టి Gmail తో లాగిన్ అవ్వండి.</p><GoogleSignIn returnTo="/#awards" /></>
        : !hasMobile ? <><p>ముందుగా &quot;మీ వివరాలు నింపండి&quot; లో మీ 10 అంకెల మొబైల్ నంబర్ ఇవ్వండి.</p>
          <Button type="button" onClick={() => { onOpenChange(false); window.dispatchEvent(new Event(OPEN_PROFILE_DETAILS)); focusFirstEmptyField('top-profile-box'); }}>మీ వివరాలు నింపండి</Button></>
        : <form className="flex flex-col gap-4" onSubmit={event => { event.preventDefault(); save.mutate(); }}>
          {verified.data === false && <p role="note" className="rounded-lg border border-gold p-3 text-sm leading-relaxed">మీ మొబైల్ నంబర్ ఇంకా ధృవీకరించలేదు. ధృవీకరణ అయ్యే వరకు మీకు వచ్చే ఓట్లు, మీరు వేసే ఓట్లు లెక్కలోకి రావు.</p>}
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 font-bold">కేటగిరీ</legend>
            <div className="grid grid-cols-2 gap-2">
              {categories.map(c => <Button key={c.key} type="button" variant={category === c.key ? 'default' : 'outline'} aria-pressed={category === c.key}
                className="h-auto min-h-11 whitespace-normal px-2 text-xs" translate="no" onClick={() => setCategory(c.key)}>{c.label}</Button>)}
            </div>
          </fieldset>
          {category === 'other' && <div className="flex flex-col gap-1.5"><Label htmlFor="award-profession">మీ వృత్తి పేరు</Label>
            <Input id="award-profession" value={profession} maxLength={60} required onChange={e => setProfession(e.target.value)} placeholder="ఉదా: Tailor" /></div>}
          <div className="flex flex-col gap-1.5"><p className="font-bold">మీ ఫోటో (లీడర్‌బోర్డ్‌లో కనిపిస్తుంది)</p><ProfilePhotoBox /></div>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 font-bold">రాష్ట్రం</legend>
            <div className="grid grid-cols-3 gap-2">
              {AWARD_STATES.map(s => <Button key={s.key} type="button" variant={state === s.key ? 'default' : 'outline'} aria-pressed={state === s.key}
                className="h-auto min-h-11 whitespace-normal px-1 text-xs" onClick={() => setState(s.key)}>{s.label}</Button>)}
            </div>
          </fieldset>
          <div className="flex flex-col gap-1.5"><Label htmlFor="award-town">మీ ఊరు</Label>
            <Input id="award-town" value={town} maxLength={80} onChange={e => setTown(e.target.value)} /></div>
          <div className="flex flex-col gap-1.5"><Label htmlFor="award-about">మీ గురించి (మీ సాధనలు)</Label>
            <Textarea id="award-about" value={about} maxLength={300} rows={3} onChange={e => setAbout(e.target.value)} /></div>
          <Button type="submit" disabled={save.isPending}>{save.isPending ? 'భద్రపరుస్తున్నాం…' : entry.data ? 'మార్పులు భద్రపరచండి' : 'పోటీలో చేరండి'}</Button>
          {entry.data && <Button type="button" variant="outline" disabled={remove.isPending} onClick={() => { if (window.confirm('పోటీ నుండి తొలగించాలా? మీకు వచ్చిన ఓట్లు పోతాయి.')) remove.mutate(); }}>పోటీ నుండి తొలగించండి</Button>}
          <ReferralCodePicker />
        </form>}
    </DialogContent>
  </Dialog>;
}
