import { useId, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { MessageSquareText, Pencil, Plus, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { supabase } from '@/integrations/supabase/client';
import { useMe } from '@/lib/session';
import { WHATSAPP_MAX_MESSAGE } from '@/lib/whatsapp-notify';
import { DEFAULT_HI_REPLY, TEMPLATES_KEY, parseJson, type WhatsAppTemplates } from '@/lib/whatsapp-settings';

export const WELCOME_MENU_QUERY = ['admin-whatsapp-templates'];

async function readTemplates() {
  const { data, error } = await supabase.from('app_settings').select('value').eq('key', TEMPLATES_KEY).maybeSingle();
  if (error) throw error;
  return parseJson<WhatsAppTemplates>(data?.value, {});
}

/** Saves only the given fields on top of the latest stored templates, so other admin edits are never overwritten. */
async function saveTemplateFields(patch: Partial<WhatsAppTemplates>) {
  const latest = await readTemplates();
  const next: WhatsAppTemplates = { ...latest, ...patch };
  if (!next.hiReply?.trim()) delete next.hiReply;
  const { error } = await supabase.from('app_settings').upsert({ key: TEMPLATES_KEY, value: JSON.stringify(next), updated_at: new Date().toISOString() }, { onConflict: 'key' });
  if (error) throw error;
  return next;
}

/** Admin: add / edit / delete the WhatsApp "Hi" auto-reply, and whether the full menu goes below every OTP. */
export function AdminWhatsAppWelcomeMenu() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const saved = useQuery({ queryKey: WELCOME_MENU_QUERY, enabled: !!me?.isAdmin, queryFn: readTemplates });

  const custom = saved.data?.hiReply?.trim() ?? '';
  const otpWithMenu = !!saved.data?.otpWithMenu;

  const store = async (patch: Partial<WhatsAppTemplates>, done: string) => {
    setBusy(true);
    try {
      const next = await saveTemplateFields(patch);
      qc.setQueryData(WELCOME_MENU_QUERY, next);
      toast.success(done);
      return true;
    } catch {
      toast.error('సేవ్ కాలేదు. మళ్ళీ ప్రయత్నించండి');
      return false;
    } finally { setBusy(false); }
  };

  const saveDraft = async () => {
    const text = (draft ?? '').trim();
    if (!text) { toast.error('మెసేజ్ ఖాళీగా ఉంది'); return; }
    if (text.length > WHATSAPP_MAX_MESSAGE) { toast.error(`మెసేజ్ ${WHATSAPP_MAX_MESSAGE} అక్షరాల లోపు ఉండాలి`); return; }
    if (await store({ hiReply: text }, 'Welcome Menu సేవ్ అయింది')) setDraft(null);
  };

  return <section className="flex flex-col gap-4 rounded-xl border bg-card p-4" aria-labelledby={`${id}-title`}>
    <h3 id={`${id}-title`} className="flex items-center gap-2 text-xl font-bold text-balance">
      <MessageSquareText aria-hidden="true" className="size-5 shrink-0 text-primary" />
      WhatsApp Welcome Menu (&quot;Hi&quot; Auto-Reply) మేనేజర్
    </h3>
    {saved.isPending && <p role="status">చూస్తున్నాం…</p>}
    {saved.isError && <p role="alert">సెట్టింగ్ రాలేదు</p>}

    {saved.data && <>
      <div className="flex items-start justify-between gap-3 rounded-lg border p-3">
        <Label htmlFor={`${id}-otp`} className="flex flex-col gap-1">
          <span className="text-base font-bold">OTP తో పాటు ఈ పూర్తి Welcome Menu కూడా పంపండి</span>
          <span className="text-sm font-normal leading-relaxed text-muted-foreground">
            {otpWithMenu ? 'ON: OTP కింద ఈ పూర్తి మెనూ వెళ్తుంది.' : 'OFF: OTP + "వివరాల కోసం Hi అని రిప్లై ఇవ్వండి" మాత్రమే వెళ్తుంది.'}
          </span>
        </Label>
        <Switch id={`${id}-otp`} checked={otpWithMenu} disabled={busy}
          onCheckedChange={on => void store({ otpWithMenu: on }, on ? 'OTP తో మెనూ: ON' : 'OTP తో మెనూ: OFF')} />
      </div>

      {draft === null ? <div className="flex flex-col gap-3">
        <p className="flex flex-wrap items-center gap-2 text-sm font-bold">
          ఇప్పుడు &quot;Hi&quot; కి వెళ్తున్న మెసేజ్:
          <span className="rounded-full border border-primary px-2 py-0.5 text-xs text-primary">{custom ? 'మీ మెసేజ్ (Custom)' : 'డిఫాల్ట్ (Default)'}</span>
        </p>
        <pre className="max-h-72 overflow-y-auto whitespace-pre-wrap break-words rounded-lg border bg-background p-3 font-sans text-sm leading-relaxed">{custom || DEFAULT_HI_REPLY}</pre>
        <p className="text-xs text-muted-foreground">దీని కింద 3 స్టెప్స్ యాప్ గైడ్ ఎప్పుడూ వెళ్తుంది.</p>
        <div className="flex flex-wrap gap-2">
          {custom
            ? <Button type="button" className="min-h-11 gap-2" disabled={busy} onClick={() => setDraft(custom)}><Pencil aria-hidden="true" />Edit చేయండి</Button>
            : <Button type="button" className="min-h-11 gap-2" disabled={busy} onClick={() => setDraft(DEFAULT_HI_REPLY)}><Plus aria-hidden="true" />కొత్త మెసేజ్ Add చేయండి</Button>}
          {custom && <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button type="button" variant="outline" className="min-h-11 gap-2" disabled={busy}><RotateCcw aria-hidden="true" />Delete / Default కి Reset</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>మీ Welcome Menu డిలీట్ చేయాలా?</AlertDialogTitle>
                <AlertDialogDescription>డిలీట్ చేస్తే &quot;Hi&quot; కి డిఫాల్ట్ 1-8 మెనూ వెళ్తుంది.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>వద్దు</AlertDialogCancel>
                <AlertDialogAction onClick={() => void store({ hiReply: '' }, 'డిఫాల్ట్ మెనూకి మార్చాం')}>అవును, డిలీట్ చేయండి</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>}
        </div>
      </div> : <form className="flex flex-col gap-2" onSubmit={event => { event.preventDefault(); void saveDraft(); }}>
        <Label htmlFor={`${id}-text`}>&quot;Hi&quot; పంపినప్పుడు వెళ్లే పూర్తి మేటర్</Label>
        <Textarea id={`${id}-text`} rows={12} value={draft} maxLength={WHATSAPP_MAX_MESSAGE}
          onChange={event => setDraft(event.target.value)} className="text-base leading-relaxed" />
        <p className="text-xs text-muted-foreground">{draft.length}/{WHATSAPP_MAX_MESSAGE} అక్షరాలు</p>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" className="min-h-11" disabled={busy}>{busy ? 'సేవ్ చేస్తున్నాం…' : 'సేవ్ చేయండి'}</Button>
          <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={() => setDraft(null)}>రద్దు</Button>
        </div>
      </form>}
    </>}
  </section>;
}
