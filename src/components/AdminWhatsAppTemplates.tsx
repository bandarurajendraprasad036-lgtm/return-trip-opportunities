import { useEffect, useId, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import { useMe } from '@/lib/session';
import { WHATSAPP_MAX_MESSAGE } from '@/lib/whatsapp-notify';
import { scheduleWhatsAppCampaign } from '@/components/AdminWhatsAppCampaigns';
import { CONTACT_CATEGORIES, MENU_CHOICES, TEMPLATES_KEY, isHttpsUrl, parseJson, type ContactCategory, type MenuKey, type WhatsAppTemplates } from '@/lib/whatsapp-settings';

const QUERY = ['admin-whatsapp-templates'];
const COUNTS_QUERY = ['admin-saved-contact-counts'];
const PAGE = 1000;

async function categoryPhones(category: ContactCategory) {
  const phones: string[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from('saved_contacts').select('phone').eq('category', category).order('phone').range(from, from + PAGE - 1);
    if (error) throw error;
    phones.push(...(data ?? []).map(row => row.phone));
    if ((data?.length ?? 0) < PAGE) return phones;
  }
}

/** Auto-reply texts (Hi menu, Video 1-8, vehicle post guide) and each contact category's WhatsApp template + YouTube link. */
export function AdminWhatsAppTemplates() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const id = useId();
  const [form, setForm] = useState<WhatsAppTemplates | null>(null);
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState<ContactCategory | null>(null);
  const saved = useQuery({
    queryKey: QUERY,
    enabled: !!me?.isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase.from('app_settings').select('value').eq('key', TEMPLATES_KEY).maybeSingle();
      if (error) throw error;
      return parseJson<WhatsAppTemplates>(data?.value, {});
    },
  });
  const counts = useQuery({
    queryKey: COUNTS_QUERY,
    enabled: !!me?.isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('admin_saved_contact_counts');
      if (error) throw error;
      return Object.fromEntries((data ?? []).map((row: { category: string; total: number }) => [row.category, Number(row.total)])) as Record<string, number>;
    },
  });
  useEffect(() => { if (saved.data && !form) setForm(saved.data); }, [saved.data, form]);

  if (!form) return <section className="rounded-xl border bg-card p-4"><p role="status">{saved.isError ? 'సెట్టింగ్ రాలేదు' : 'చూస్తున్నాం…'}</p></section>;

  const setMenu = (key: MenuKey, value: string) => setForm({ ...form, menu: { ...form.menu, [key]: value } });
  const setCategory = (key: ContactCategory, field: 'template' | 'video', value: string) =>
    setForm({ ...form, categories: { ...form.categories, [key]: { ...form.categories?.[key], [field]: value } } });

  const save = async () => {
    const links = [...Object.values(form.menu ?? {}), form.vehicleGuideVideo ?? '', ...Object.values(form.categories ?? {}).map(entry => entry?.video ?? '')];
    if (links.some(link => link && !isHttpsUrl(link))) { toast.error('వీడియో లింక్ https:// తో మొదలవ్వాలి'); return; }
    const texts = Object.values(form.categories ?? {}).map(entry => entry?.template ?? '');
    if (texts.some(text => text.length > WHATSAPP_MAX_MESSAGE)) { toast.error(`మెసేజ్ ${WHATSAPP_MAX_MESSAGE} అక్షరాల లోపు ఉండాలి`); return; }
    setBusy(true);
    // The Hi text and the OTP-menu switch belong to the Welcome Menu manager: keep whatever it saved last.
    const latest = await supabase.from('app_settings').select('value').eq('key', TEMPLATES_KEY).maybeSingle();
    if (latest.error) { setBusy(false); toast.error('సేవ్ కాలేదు. మళ్ళీ ప్రయత్నించండి'); return; }
    const stored = parseJson<WhatsAppTemplates>(latest.data?.value, {});
    const next: WhatsAppTemplates = { ...stored };
    if (form.menu) next.menu = form.menu;
    if (form.vehicleGuideVideo !== undefined) next.vehicleGuideVideo = form.vehicleGuideVideo;
    if (form.categories) next.categories = form.categories;
    const { error } = await supabase.from('app_settings').upsert({ key: TEMPLATES_KEY, value: JSON.stringify(next), updated_at: new Date().toISOString() }, { onConflict: 'key' });
    setBusy(false);
    if (error) { toast.error('సేవ్ కాలేదు. మళ్ళీ ప్రయత్నించండి'); return; }
    qc.setQueryData(QUERY, next);
    toast.success('వాట్సాప్ మెసేజ్‌లు సేవ్ అయ్యాయి');
  };

  /** Queues the category's saved template (+ video) to every saved number of that category, from the bulk SIMs. */
  const sendToCategory = async (key: ContactCategory) => {
    if (!me || sending) return;
    const entry = form.categories?.[key];
    const message = [entry?.template?.trim(), entry?.video?.trim() ? `🎥 ${entry.video.trim()}` : '', 'https://www.gayatrione.com'].filter(Boolean).join('\n\n');
    if (!entry?.template?.trim()) { toast.error('ముందు ఈ విభాగానికి మెసేజ్ రాసి సేవ్ చేయండి'); return; }
    if (message.length > WHATSAPP_MAX_MESSAGE) { toast.error(`మెసేజ్ ${WHATSAPP_MAX_MESSAGE} అక్షరాల లోపు ఉండాలి`); return; }
    setSending(key);
    try {
      const phones = await categoryPhones(key);
      if (!phones.length) { toast.info('ఈ విభాగంలో ఇంకా నంబర్లు లేవు'); return; }
      if (!window.confirm(`${phones.length} నంబర్లకు ఈ మెసేజ్ పంపాలా? (NO అన్నవారికి వెళ్లదు)`)) return;
      // A minute from now: the scheduler picks it up and sends in small batches from the bulk SIMs.
      await scheduleWhatsAppCampaign(me.id, phones, message, new Date(Date.now() + 60_000));
    } catch { toast.error('నంబర్లు రాలేదు. మళ్ళీ ప్రయత్నించండి'); }
    finally { setSending(null); }
  };

  return <section className="flex flex-col gap-4 rounded-xl border bg-card p-4" aria-labelledby={`${id}-title`}>
    <h3 id={`${id}-title`} className="text-xl font-bold">వాట్సాప్ మెసేజ్‌లు & వీడియోలు · Templates</h3>
    <form className="flex flex-col gap-4" onSubmit={event => { event.preventDefault(); void save(); }}>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 font-bold">1-8 మెనూ వీడియోలు (&quot;Hi&quot; మెసేజ్ పైన ఉన్న Welcome Menu మేనేజర్‌లో)</legend>
        <p className="text-sm text-muted-foreground">యూజర్ ఏ నంబర్ రిప్లై ఇస్తే ఆ Option వీడియో లింక్ + gayatrione.com వెళ్ళి, ఊరు అడిగి రిజిస్టర్ చేస్తుంది (8 అయితే గైడ్ మాత్రమే). లింక్ ఖాళీగా ఉంటే 1 నిమిషం మెయిన్ వీడియో వెళ్తుంది.</p>
        {MENU_CHOICES.map(choice => <div key={choice.key} className="flex flex-col gap-1">
          <Label htmlFor={`${id}-menu-${choice.key}`}>{choice.label} · ఇక్కడ YouTube లింక్ పేస్ట్ చేయండి</Label>
          <Input id={`${id}-menu-${choice.key}`} type="url" inputMode="url" placeholder="https://youtube.com/shorts/…" value={form.menu?.[choice.key] ?? ''}
            onChange={event => setMenu(choice.key, event.target.value)} className="h-11" />
        </div>)}
        <div className="flex flex-col gap-1 rounded-lg border p-3">
          <Label htmlFor={`${id}-vehicle-guide`}>Vehicle Post Guide Video · ఇక్కడ YouTube లింక్ పేస్ట్ చేయండి</Label>
          <p className="text-sm text-muted-foreground">వెహికల్ ఓనర్లు 'తెలియదు' అని రిప్లై ఇస్తే ఈ వీడియో వెళ్తుంది (ఉదయం 8 గంటల రిమైండర్ తర్వాత)</p>
          <Input id={`${id}-vehicle-guide`} type="url" inputMode="url" placeholder="https://youtube.com/shorts/…" value={form.vehicleGuideVideo ?? ''}
            onChange={event => setForm({ ...form, vehicleGuideVideo: event.target.value })} className="h-11" />
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 font-bold">విభాగాల వారీగా మెసేజ్ & వీడియో · Per category</legend>
        {CONTACT_CATEGORIES.map(category => <div key={category.key} className="flex flex-col gap-2 rounded-lg border p-3">
          <p className="flex flex-wrap items-center justify-between gap-2 font-semibold">
            <span>{category.label}</span>
            <span className="text-sm font-normal text-muted-foreground">{counts.data ? `${counts.data[category.key] ?? 0} నంబర్లు` : ''}</span>
          </p>
          <Label htmlFor={`${id}-${category.key}-text`} className="sr-only">{category.label} మెసేజ్</Label>
          <Textarea id={`${id}-${category.key}-text`} rows={3} placeholder="ఈ విభాగానికి పంపే మెసేజ్" value={form.categories?.[category.key]?.template ?? ''}
            onChange={event => setCategory(category.key, 'template', event.target.value.slice(0, WHATSAPP_MAX_MESSAGE))} className="text-base" />
          <Label htmlFor={`${id}-${category.key}-video`} className="sr-only">{category.label} YouTube లింక్</Label>
          <Input id={`${id}-${category.key}-video`} type="url" inputMode="url" placeholder="YouTube లింక్ https://…" value={form.categories?.[category.key]?.video ?? ''}
            onChange={event => setCategory(category.key, 'video', event.target.value)} className="h-11" />
          <Button type="button" variant="outline" className="h-11" disabled={sending !== null || !counts.data?.[category.key]}
            onClick={() => void sendToCategory(category.key)}>
            {sending === category.key ? 'సిద్ధం చేస్తున్నాం…' : 'ఈ విభాగం నంబర్లకు పంపు (బల్క్ SIM ల నుండి)'}
          </Button>
        </div>)}
      </fieldset>
      <Button type="submit" className="h-12" disabled={busy}>{busy ? 'సేవ్ చేస్తున్నాం…' : 'మెసేజ్‌లు సేవ్ చేయి'}</Button>
    </form>
  </section>;
}
