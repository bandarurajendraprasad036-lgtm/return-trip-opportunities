import { useId, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';

type Member = { id: string; full_name: string; phone: string; location: string };
type Grant = { amount: number; ends_at: string } | null;

/** Admin: put any member on ₹349 or ₹749 (3 months) without payment, or end that free plan. */
export function AdminPlanGrant() {
  const id = useId();
  const [phone, setPhone] = useState('');
  const [member, setMember] = useState<Member | null>(null);
  const [grant, setGrant] = useState<Grant>(null);
  const [busy, setBusy] = useState(false);

  const loadGrant = async (userId: string) => {
    const { data } = await supabase.from('admin_plan_grants').select('amount,ends_at').eq('user_id', userId).is('revoked_at', null).gt('ends_at', new Date().toISOString()).order('ends_at', { ascending: false }).limit(1);
    setGrant(data?.[0] ?? null);
  };

  const find = async (event: React.FormEvent) => {
    event.preventDefault();
    const mobile = phone.replace(/\D/g, '').slice(-10);
    if (!/^[6-9]\d{9}$/.test(mobile)) { toast.error('సరైన 10 అంకెల మొబైల్ నంబర్ ఇవ్వండి'); return; }
    setBusy(true);
    const { data, error } = await supabase.from('profiles').select('id,full_name,phone,location').like('phone', `%${mobile}`).limit(1).maybeSingle();
    setBusy(false);
    if (error) { toast.error('వెతకడం కుదరలేదు'); return; }
    if (!data) { setMember(null); toast.error('ఈ నంబర్‌తో మెంబర్ లేరు'); return; }
    setMember(data as Member);
    await loadGrant(data.id);
  };

  const apply = async (amount: 349 | 749, enable: boolean) => {
    if (!member) return;
    if (!enable && !window.confirm('ఈ ఉచిత ప్లాన్ ఆపేయాలా?')) return;
    setBusy(true);
    const { error } = await supabase.rpc('admin_grant_plan', { _user: member.id, _amount: amount, _enable: enable });
    setBusy(false);
    if (error) { toast.error(error.message.includes('ADMIN_ONLY') ? 'అడ్మిన్‌కు మాత్రమే' : 'చేయలేకపోయాం. మళ్ళీ ప్రయత్నించండి'); return; }
    toast.success(enable ? `₹${amount} ప్లాన్ 3 నెలలు ఉచితంగా యాక్టివేట్ చేశాం` : 'ఉచిత ప్లాన్ ఆపేశాం');
    await loadGrant(member.id);
  };

  return <section className="flex flex-col gap-3 border-y py-4" aria-labelledby={`${id}-title`}>
    <h2 id={`${id}-title`} className="text-xl font-bold">ఉచితంగా ప్లాన్ యాక్టివేట్ · Free plan activation</h2>
    <form onSubmit={find} className="flex gap-2">
      <Label htmlFor={`${id}-phone`} className="sr-only">మెంబర్ మొబైల్ నంబర్</Label>
      <Input id={`${id}-phone`} type="tel" inputMode="numeric" maxLength={14} value={phone} onChange={e => setPhone(e.target.value)} placeholder="మెంబర్ మొబైల్ నంబర్" className="h-11 min-w-0 flex-1" />
      <Button type="submit" disabled={busy} className="h-11">వెతకండి</Button>
    </form>
    {member && <div className="flex flex-col gap-3 rounded-lg border p-3">
      <p className="break-words font-bold" translate="no">{member.full_name || 'పేరు లేదు'} · {member.phone} · {member.location}</p>
      <p className="text-sm">{grant ? `ప్రస్తుతం: ₹${grant.amount} ఉచిత ప్లాన్ — ${new Date(grant.ends_at).toLocaleDateString('en-IN')} వరకు` : 'అడ్మిన్ ఇచ్చిన ఉచిత ప్లాన్ లేదు'}</p>
      <div className="grid grid-cols-2 gap-2">
        <Button disabled={busy} variant={grant?.amount === 349 ? 'default' : 'outline'} className="min-h-11" onClick={() => void apply(349, true)}>₹349 ఉచితం</Button>
        <Button disabled={busy} variant={grant?.amount === 749 ? 'default' : 'outline'} className="min-h-11" onClick={() => void apply(749, true)}>₹749 ఉచితం</Button>
      </div>
      {grant && <Button disabled={busy} variant="outline" className="min-h-11" onClick={() => void apply(grant.amount === 349 ? 349 : 749, false)}>ఉచిత ప్లాన్ ఆపేయండి</Button>}
    </div>}
  </section>;
}
