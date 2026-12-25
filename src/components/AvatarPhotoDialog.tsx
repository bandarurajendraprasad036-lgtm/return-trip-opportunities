import { useEffect, useId, useState } from 'react';
import { ImagePlus, Lock, Plus } from 'lucide-react';
import { PHOTO_RULE_REPLY } from '@/lib/family-assistant';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { clearCustomAvatar, photoToAvatar, saveCustomAvatar, type CustomAvatar } from '@/lib/custom-avatar';
import type { AvatarGender } from '@/lib/family-voice';

const VOICES: { value: AvatarGender; label: string }[] = [
  { value: 'female', label: 'స్త్రీ గొంతు · Female voice' },
  { value: 'male', label: 'పురుష గొంతు · Male voice' },
];

const PHOTO_ERRORS: Record<string, string> = {
  NOT_IMAGE: 'ఇది ఫోటో కాదు. గ్యాలరీ నుండి ఒక ఫోటో ఎంచుకోండి.',
  TOO_BIG: 'ఫోటో చాలా పెద్దది (15 MB కంటే ఎక్కువ). వేరే ఫోటో ఎంచుకోండి.',
};

/** "ఫోటో మార్చుకోండి": the member's own photo + voice for the avatar, saved only on this phone. */
export function AvatarPhotoDialog({ open, onOpenChange, current, defaultVoice, rule = false }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  current: CustomAvatar | null;
  defaultVoice: AvatarGender;
  /** Opened by the official-photo rule (personal / vulgar talk): show why. */
  rule?: boolean;
}) {
  const id = useId();
  const [photo, setPhoto] = useState<string | null>(null);
  const [voice, setVoice] = useState<AvatarGender>(defaultVoice);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPhoto(current?.photo ?? null);
    setVoice(current?.voice ?? defaultVoice);
    setName(current?.name ?? '');
  }, [open, current, defaultVoice]);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try { setPhoto(await photoToAvatar(file)); }
    catch (error) { toast.error(PHOTO_ERRORS[error instanceof Error ? error.message : ''] ?? PHOTO_ERRORS['NOT_IMAGE']); }
    finally { setBusy(false); }
  };

  const save = () => {
    if (!photo) { toast.error('ముందు ఒక ఫోటో ఎంచుకోండి'); return; }
    if (!saveCustomAvatar({ photo, voice, name })) { toast.error('ఫోన్‌లో స్థలం లేదు. ఫోటో సేవ్ కాలేదు.'); return; }
    toast.success('మీ ఫోటో, గొంతు సేవ్ అయ్యాయి');
    onOpenChange(false);
  };

  const reset = () => {
    clearCustomAvatar();
    toast.success('అసలు ఫోటో, గొంతుకి మార్చాం');
    onOpenChange(false);
  };

  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[90dvh] overflow-y-auto">
      <DialogTitle>ఫోటో మార్చుకోండి · Change photo</DialogTitle>
      <DialogDescription className="flex items-start gap-2 text-sm leading-relaxed">
        <Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        మీ అమ్మ, ఆత్మీయుల ఫోటో పెట్టుకోండి. ఈ ఫోటో మీ ఫోన్‌లో మాత్రమే ఉంటుంది — ఎక్కడికీ అప్‌లోడ్ కాదు, ఎవరికీ కనిపించదు.
      </DialogDescription>

      {rule && <p role="alert" className="rounded-lg border-2 border-gold p-3 text-sm font-bold leading-relaxed text-gold">{PHOTO_RULE_REPLY}</p>}

      <div className="flex flex-col items-center gap-3">
        {photo ? <>
          <div className="size-28 overflow-hidden rounded-full border-2 border-gold">
            <img src={photo} alt="మీరు ఎంచుకున్న ఫోటో" width={112} height={112} className="size-28 object-cover" />
          </div>
          <Button asChild variant="outline" className="min-h-11" disabled={busy}>
            <label htmlFor={`${id}-file`} className="cursor-pointer">
              <ImagePlus className="size-4" aria-hidden="true" />{busy ? 'ఫోటో సిద్ధం అవుతోంది…' : 'వేరే ఫోటో ఎంచుకోండి'}
            </label>
          </Button>
        </> : <label htmlFor={`${id}-file`}
          className="flex size-36 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-gold text-gold focus-within:outline-2 focus-within:outline-gold">
          <Plus className="size-14" strokeWidth={2.5} aria-hidden="true" />
          <span className="text-center text-xs font-bold">{busy ? 'ఫోటో సిద్ధం అవుతోంది…' : 'గ్యాలరీ నుండి ఫోటో'}</span>
          <span className="sr-only">ఫోటో అప్‌లోడ్ చేయండి</span>
        </label>}
        <input id={`${id}-file`} type="file" accept="image/*" className="sr-only"
          onChange={event => { void pick(event.target.files?.[0]); event.target.value = ''; }} />
      </div>

      <div className="flex flex-col gap-2">
        <p id={`${id}-voice`} className="text-sm font-bold">ఈ ఫోటోకి ఏ గొంతు కావాలి?</p>
        <div role="radiogroup" aria-labelledby={`${id}-voice`} className="grid grid-cols-2 gap-2">
          {VOICES.map(option => <Button key={option.value} type="button" role="radio" aria-checked={voice === option.value}
            variant={voice === option.value ? 'default' : 'outline'} className="h-auto min-h-12 whitespace-normal py-2" onClick={() => setVoice(option.value)}>
            {option.label}
          </Button>)}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-name`}>పేరు (ఐచ్ఛికం) · Name</Label>
        <Input id={`${id}-name`} maxLength={30} value={name} placeholder="ఉదా: అమ్మ" onChange={event => setName(event.target.value)} />
      </div>

      <div className="flex flex-col gap-2">
        <Button type="button" className="min-h-12" disabled={busy || !photo} onClick={save}>సేవ్ చేయండి · Save</Button>
        {current && <Button type="button" variant="ghost" className="min-h-11" onClick={reset}>అసలు ఫోటోకి మార్చు · Use default</Button>}
      </div>
    </DialogContent>
  </Dialog>;
}
