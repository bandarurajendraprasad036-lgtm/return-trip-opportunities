import { useEffect, useId, useState } from 'react';
import { ImageUp, RotateCcw, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import {
  DEFAULT_BANNER_TEXT, DEFAULT_POSTER, DEFAULT_PROMO, DEFAULT_SHARE_TEXT, POSTER_BUCKET, useCompetitionPromo, useSaveCompetitionPromo,
  type CompetitionPromo,
} from '@/lib/competition-promo';

const MAX_BYTES = 10 * 1024 * 1024;
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** Admin: the home competition banner and the WhatsApp share poster + message, editable any time. */
export function AdminCompetitionPromo() {
  const { data } = useCompetitionPromo();
  const save = useSaveCompetitionPromo();
  const [form, setForm] = useState<CompetitionPromo>(data ?? DEFAULT_PROMO);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (data) setForm(data); }, [data]);

  const persist = async (next: CompetitionPromo, message: string) => {
    setBusy(true);
    try { await save(next); setForm(next); toast.success(message); }
    catch { toast.error('సేవ్ కాలేదు; మళ్లీ ప్రయత్నించండి'); }
    finally { setBusy(false); }
  };

  return <div className="flex flex-col gap-4">
    <section aria-labelledby="promo-banner-title" className="flex flex-col gap-3 rounded-xl border bg-card p-3">
      <div className="flex items-center justify-between gap-2">
        <h2 id="promo-banner-title" className="text-lg font-bold text-gold">హోమ్ పోటీ బ్యానర్ · Competition Banner</h2>
        <Switch aria-label="బ్యానర్ హోమ్ పేజీలో చూపించాలా?" checked={form.bannerEnabled} disabled={busy}
          onCheckedChange={bannerEnabled => void persist({ ...form, bannerEnabled }, bannerEnabled ? 'బ్యానర్ ON — హోమ్ పేజీలో కనిపిస్తుంది' : 'బ్యానర్ OFF')} />
      </div>
      <PosterSlot label="బ్యానర్ పోస్టర్" url={form.bannerImage} busy={busy} setBusy={setBusy}
        onChange={(bannerImage, message) => persist({ ...form, bannerImage }, message)} />
      <TextSlot label="బ్యానర్ మ్యాటర్ (Banner text)" value={form.bannerText} fallback={DEFAULT_BANNER_TEXT} busy={busy} rows={9}
        onSave={(bannerText, message) => persist({ ...form, bannerText }, message)} />
    </section>

    <section aria-labelledby="promo-share-title" className="flex flex-col gap-3 rounded-xl border bg-card p-3">
      <h2 id="promo-share-title" className="text-lg font-bold text-gold">WhatsApp Share Poster & Matter</h2>
      <p className="text-sm leading-relaxed text-muted-foreground">&quot;📲 WhatsApp లో షేర్ చేయండి&quot; నొక్కినప్పుడు ఈ పోస్టర్ + మెసేజ్ వెళ్తాయి. ఫోన్ ఫైల్ షేర్ సపోర్ట్ చేయకపోతే మెసేజ్ మాత్రమే WhatsApp లో తెరుచుకుంటుంది.</p>
      <PosterSlot label="షేర్ పోస్టర్" url={form.shareImage} busy={busy} setBusy={setBusy}
        onChange={(shareImage, message) => persist({ ...form, shareImage }, message)} />
      <TextSlot label="WhatsApp షేర్ మెసేజ్" value={form.shareText} fallback={DEFAULT_SHARE_TEXT} busy={busy} rows={14}
        onSave={(shareText, message) => persist({ ...form, shareText }, message)} />
    </section>
  </div>;
}

const storedPath = (url: string | null) => {
  const marker = `/storage/v1/object/public/${POSTER_BUCKET}/`;
  return url?.includes(marker) ? decodeURIComponent(url.split(marker)[1] ?? '') : null;
};

function PosterSlot({ label, url, busy, setBusy, onChange }: {
  label: string; url: string | null; busy: boolean; setBusy: (busy: boolean) => void;
  onChange: (url: string | null, message: string) => Promise<void>;
}) {
  const id = useId();

  const upload = async (file: File | undefined) => {
    if (!file) return;
    if (!TYPES.includes(file.type)) { toast.error('JPG, PNG లేదా WEBP ఫోటో ఎంచుకోండి'); return; }
    if (file.size > MAX_BYTES) { toast.error('ఫోటో 10 MB లోపు ఉండాలి'); return; }
    setBusy(true);
    const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
    const path = `poster-${Date.now()}.${ext}`;
    // Uploaded byte-for-byte: no resizing or re-compression, so the poster keeps its full quality.
    const result = await supabase.storage.from(POSTER_BUCKET).upload(path, file, { contentType: file.type, cacheControl: '31536000', upsert: false });
    if (result.error) { setBusy(false); toast.error('పోస్టర్ అప్‌లోడ్ కాలేదు'); return; }
    const previous = storedPath(url);
    const publicUrl = supabase.storage.from(POSTER_BUCKET).getPublicUrl(path).data.publicUrl;
    await onChange(publicUrl, 'కొత్త పోస్టర్ సేవ్ అయింది');
    if (previous) await supabase.storage.from(POSTER_BUCKET).remove([previous]);
  };

  const remove = async () => {
    const previous = storedPath(url);
    await onChange(null, 'పోస్టర్ తొలగించాం');
    if (previous) await supabase.storage.from(POSTER_BUCKET).remove([previous]);
  };

  return <div className="flex flex-col gap-2">
    <p className="text-sm font-bold">{label}</p>
    {url
      ? <img src={url} alt={`${label} ప్రివ్యూ`} className="h-auto w-full max-w-48 rounded-md border" />
      : <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">పోస్టర్ లేదు</p>}
    <div className="flex flex-wrap gap-2">
      <Button asChild variant="outline" size="sm" className="min-h-10 gap-1" aria-disabled={busy}>
        <label htmlFor={`${id}-file`} className={busy ? 'pointer-events-none opacity-50' : 'cursor-pointer'}>
          <ImageUp aria-hidden="true" />{url ? 'మార్చండి (Replace)' : 'అప్‌లోడ్ (Upload)'}
        </label>
      </Button>
      <input id={`${id}-file`} type="file" accept={TYPES.join(',')} className="sr-only" disabled={busy}
        onChange={event => { void upload(event.target.files?.[0]); event.target.value = ''; }} />
      {url && <Button type="button" variant="outline" size="sm" className="min-h-10 gap-1 text-destructive" disabled={busy} onClick={() => void remove()}>
        <Trash2 aria-hidden="true" />తొలగించు (Delete)
      </Button>}
      {url !== DEFAULT_POSTER && <Button type="button" variant="ghost" size="sm" className="min-h-10 gap-1" disabled={busy}
        onClick={() => void onChange(DEFAULT_POSTER, 'IPL పోస్టర్ మళ్లీ పెట్టాం')}>
        <RotateCcw aria-hidden="true" />IPL పోస్టర్ తిరిగి పెట్టు
      </Button>}
    </div>
    <p className="text-xs text-muted-foreground">JPG / PNG / WEBP, 10 MB లోపు. అసలు క్వాలిటీ మారదు.</p>
  </div>;
}

function TextSlot({ label, value, fallback, busy, rows, onSave }: {
  label: string; value: string; fallback: string; busy: boolean; rows: number; onSave: (value: string, message: string) => Promise<void>;
}) {
  const id = useId();
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return <div className="flex flex-col gap-2">
    <Label htmlFor={`${id}-text`}>{label}</Label>
    <Textarea id={`${id}-text`} rows={rows} maxLength={3000} value={text} onChange={event => setText(event.target.value)} className="text-base leading-relaxed" />
    <div className="flex flex-wrap gap-2">
      <Button type="button" size="sm" className="min-h-10" disabled={busy || text === value} onClick={() => void onSave(text, 'మ్యాటర్ సేవ్ అయింది')}>సేవ్ (Save)</Button>
      <Button type="button" size="sm" variant="outline" className="min-h-10 gap-1 text-destructive" disabled={busy || !value}
        onClick={() => void onSave('', 'మ్యాటర్ తొలగించాం')}><Trash2 aria-hidden="true" />తొలగించు (Delete)</Button>
      <Button type="button" size="sm" variant="ghost" className="min-h-10 gap-1" disabled={busy || value === fallback}
        onClick={() => void onSave(fallback, 'అసలు మ్యాటర్ తిరిగి పెట్టాం')}><RotateCcw aria-hidden="true" />అసలు మ్యాటర్</Button>
    </div>
  </div>;
}
