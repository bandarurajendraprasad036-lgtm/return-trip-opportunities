import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Send, Globe, Sparkles } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';

export function AdminRegionalBroadcast() {
  const qc = useQueryClient();
  const [scope, setScope] = useState<'all' | 'state' | 'district'>('all');
  const [targetArea, setTargetArea] = useState('');
  const [titleTe, setTitleTe] = useState('');
  const [bodyTe, setBodyTe] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [bodyEn, setBodyEn] = useState('');
  const [translating, setTranslating] = useState(false);
  const [sending, setSending] = useState(false);

  const history = useQuery({
    queryKey: ['admin-broadcasts'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('admin_broadcasts')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(10);
      if (error) throw error;
      return data ?? [];
    },
  });

  // తెలుగు నుండి ఇంగ్లీష్ / ఇతర ప్రాంతీయ భాషల కోసం ఆటో-ట్రాన్స్‌లేట్
  const autoTranslateToEnglish = async () => {
    if (!titleTe.trim() && !bodyTe.trim()) {
      toast.error('ముందుగా తెలుగులో శీర్షిక మరియు సందేశం రాయండి');
      return;
    }
    setTranslating(true);
    try {
      const translateText = async (text: string) => {
        if (!text.trim()) return '';
        const res = await fetch(
          `https://googleapis.com{encodeURIComponent(text)}`
        );
        const json = await res.json();
        return (json?.[0] || []).map((item: unknown[]) => item[0]).join('');
      };
      const [enT, enB] = await Promise.all([translateText(titleTe), translateText(bodyTe)]);
      setTitleEn(enT);
      setBodyEn(enB);
      toast.success('ఆటోమేటిక్‌గా అనువాదం పూర్తయింది (మహారాష్ట్ర, ఒడిశా, కర్ణాటక, తమిళనాడు ప్రాంతాలకు ఆయా భాషల్లో వెళ్తుంది)');
    } catch {
      toast.error('అనువాదం కాలేదు; మీరే ఇంగ్లీష్/హిందీలో టైప్ చేయవచ్చు');
    } finally {
      setTranslating(false);
    }
  };

  const handleSend = async () => {
    if (!titleTe.trim() || !bodyTe.trim()) {
      toast.error('నోటిఫికేషన్ శీర్షిక మరియు సందేశం తప్పనిసరి');
      return;
    }
    if (scope !== 'all' && !targetArea.trim()) {
      toast.error(scope === 'district' ? 'జిల్లా పేరు రాయండి (ఉదా: Mancherial)' : 'రాష్ట్రం పేరు రాయండి (ఉదా: Maharashtra)');
      return;
    }
    setSending(true);
    try {
      let finalEnTitle = titleEn.trim();
      let finalEnBody = bodyEn.trim();

      // ఇంగ్లీష్ అనువాదం ఖాళీగా ఉంటే పంపే ముందు ఆటోమేటిక్‌గా అనువదించడం
      if (!finalEnTitle || !finalEnBody) {
        try {
          const tr = async (txt: string) => {
            const r = await fetch(
              `https://googleapis.com{encodeURIComponent(txt)}`
            );
            const j = await r.json();
            return (j?.[0] || []).map((x: unknown[]) => x[0]).join('');
          };
          finalEnTitle = await tr(titleTe);
          finalEnBody = await tr(bodyTe);
        } catch {
          // fallback to Telugu
        }
      }

      const { data: count, error } = await supabase.rpc('send_regional_broadcast', {
        _scope: scope,
        _target_area: targetArea.trim(),
        _title_te: titleTe.trim(),
        _body_te: bodyTe.trim(),
        _title_en: finalEnTitle,
        _body_en: finalEnBody,
      });

      if (error) throw error;
      toast.success(`మొత్తం ${count ?? 0} మంది వినియోగదారులకు వారి ప్రాంతీయ భాషలో నోటిఫికేషన్ వెళ్లింది!`);
      setTitleTe('');
      setBodyTe('');
      setTitleEn('');
      setBodyEn('');
      await qc.invalidateQueries({ queryKey: ['admin-broadcasts'] });
    } catch {
      toast.error('నోటిఫికేషన్ పంపడం విఫలమైంది');
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="space-y-2.5 rounded-lg border border-emerald-500/40 bg-emerald-500/5 p-2.5">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 font-bold text-emerald-900 dark:text-emerald-200">
          <Globe className="size-4" /> ప్రాంతీయ నోటిఫికేషన్లు (జిల్లా / రాష్ట్రం / దేశం)
        </p>
      </div>
      <p className="text-[11px] text-muted-foreground">
        యూజర్ ఉన్న ప్రాంతాన్ని బట్టి (మహారాష్ట్ర -&gt; మరాఠీ, ఒడిశా -&gt; ఒడియా, కర్ణాటక -&gt; కన్నడ, తెలంగాణ/AP -&gt; తెలుగు) ఆటోమేటిక్‌గా ఆ ప్రాంతపు భాషలో నోటిఫికేషన్ వెళ్తుంది.
      </p>

      <div className="grid grid-cols-3 gap-1.5">
        <Button type="button" size="sm" variant={scope === 'district' ? 'default' : 'outline'} className="h-8 text-xs" onClick={() => setScope('district')}>
          జిల్లా వారీగా
        </Button>
        <Button type="button" size="sm" variant={scope === 'state' ? 'default' : 'outline'} className="h-8 text-xs" onClick={() => setScope('state')}>
          రాష్ట్ర వారీగా
        </Button>
        <Button type="button" size="sm" variant={scope === 'all' ? 'default' : 'outline'} className="h-8 text-xs" onClick={() => setScope('all')}>
          దేశం మొత్తం (All)
        </Button>
      </div>

      {scope !== 'all' && (
        <Input
          placeholder={scope === 'district' ? 'జిల్లా పేరు (ఉదా: Mancherial, Hyderabad, Nagpur)' : 'రాష్ట్రం పేరు (ఉదా: Maharashtra, Telangana, Odisha)'}
          value={targetArea}
          onChange={e => setTargetArea(e.target.value)}
          className="h-8 text-xs"
        />
      )}

      <Input
        placeholder="నోటిఫికేషన్ శీర్షిక (తెలుగులో రాయండి)"
        value={titleTe}
        onChange={e => setTitleTe(e.target.value)}
        className="h-8 text-xs"
      />
      <textarea
        rows={3}
        placeholder="సందేశం (తెలుగులో రాయండి - మహారాష్ట్ర/ఇతర రాష్ట్రాలకు ఆటోమేటిక్‌గా కన్వర్ట్ అవుతుంది)"
        value={bodyTe}
        onChange={e => setBodyTe(e.target.value)}
        className="w-full rounded-md border bg-background p-2 text-xs"
      />

      <div className="flex flex-wrap gap-1.5">
        <Button type="button" variant="outline" size="sm" className="h-8 gap-1 text-xs" disabled={translating} onClick={() => void autoTranslateToEnglish()}>
          <Sparkles className="size-3.5" />
          {translating ? 'అనువదిస్తోంది...' : 'ఇతర భాషలకు కన్వర్ట్ చేయండి'}
        </Button>
        <Button type="button" size="sm" className="h-8 flex-1 gap-1 text-xs" disabled={sending} onClick={() => void handleSend()}>
          <Send className="size-3.5" />
          {sending ? 'పంపుతోంది...' : 'నోటిఫికేషన్ పంపండి'}
        </Button>
      </div>

      {(titleEn || bodyEn) && (
        <div className="space-y-1 rounded border bg-background p-2 text-[11px]">
          <p className="font-semibold text-muted-foreground">ఇతర రాష్ట్రాలకు వెళ్లే అనువాదం (Preview):</p>
          <p className="font-bold">{titleEn}</p>
          <p>{bodyEn}</p>
        </div>
      )}

      {history.data && history.data.length > 0 && (
        <div className="max-h-32 space-y-1 overflow-y-auto border-t pt-1.5 text-[11px]">
          <p className="font-semibold text-muted-foreground">ఇటీవల పంపినవి:</p>
          {history.data.map((b: Record<string, unknown>) => (
            <div key={String(b.id)} className="border-b pb-1">
              <span className="font-bold">[{String(b.scope).toUpperCase()}{b.target_area ? `: ${String(b.target_area)}` : ''}]</span> {String(b.title_te)} — <b>{String(b.sent_count)} మందికి చేరింది</b>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
