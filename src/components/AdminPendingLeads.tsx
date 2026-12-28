import { useId, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { MessageSquare, Phone, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { listPendingLeads, type PendingLead } from '@/lib/admin-leads.functions';
import { useMe } from '@/lib/session';

type Filter = 'all' | 'pending' | 'whatsapp';
const FOLLOW_UP = 'నమస్కారం 🙏 గాయత్రి వన్ నుండి. మీ ప్లాన్ ఇంకా యాక్టివ్ కాలేదు. పేమెంట్‌లో ఏమైనా ఇబ్బంది ఉంటే చెప్పండి, మేము సహాయం చేస్తాం.';
const JOIN_FOLLOW_UP = 'నమస్కారం 🙏 గాయత్రి వన్ నుండి. WhatsApp లో రిజిస్టర్ అయినందుకు ధన్యవాదాలు. యాప్‌లో పూర్తి సేవల కోసం gayatrione.com లో మీ నంబర్‌తో లాగిన్ అవ్వండి.';

const digits = (phone: string) => phone.replace(/\D/g, '').slice(-10);

/** Admin: members who stopped before paying (no active plan), newest first, with WhatsApp and call follow-up. */
export function AdminPendingLeads() {
  const { data: me } = useMe();
  const id = useId();
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const leads = useQuery({ queryKey: ['admin-pending-leads'], enabled: !!me?.isAdmin, staleTime: 60_000, queryFn: () => listPendingLeads() });

  const shown = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (leads.data ?? []).filter(lead => (filter === 'all' || (filter === 'pending' ? lead.payment === 'pending' : lead.whatsappOnly))
      && (!term || `${lead.name} ${lead.phone} ${lead.place}`.toLowerCase().includes(term)));
  }, [leads.data, filter, search]);
  const pendingCount = (leads.data ?? []).filter(lead => lead.payment === 'pending').length;
  const whatsappCount = (leads.data ?? []).filter(lead => lead.whatsappOnly).length;

  if (!me?.isAdmin) return null;
  return <section aria-labelledby={`${id}-title`} className="flex flex-col gap-3">
    <div className="flex items-center justify-between gap-2">
      <h3 id={`${id}-title`} className="text-lg font-bold">Pending / Unsubscribed Leads ({leads.data?.length ?? 0})</h3>
      <Button type="button" variant="outline" size="icon" className="size-11" aria-label="మళ్ళీ లోడ్ చేయండి" onClick={() => void leads.refetch()} disabled={leads.isFetching}>
        <RefreshCw className={leads.isFetching ? 'animate-spin' : ''} aria-hidden="true" />
      </Button>
    </div>
    <p className="text-pretty text-sm leading-relaxed text-muted-foreground">లాగిన్ అయి కూడా ప్లాన్ కొనకుండా ఆగిపోయిన వారు, మరియు WhatsApp లో రిజిస్టర్ అయి యాప్‌లో చేరని వారు (కొత్తవారు ముందు). వాట్సాప్‌లో ఒక్క టచ్‌తో ఫాలో-అప్ చేయండి.</p>
    <div className="flex flex-wrap gap-2" role="group" aria-label="ఫిల్టర్">
      <Button type="button" size="sm" className="min-h-11" variant={filter === 'all' ? 'default' : 'outline'} aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>అందరూ</Button>
      <Button type="button" size="sm" className="min-h-11" variant={filter === 'pending' ? 'default' : 'outline'} aria-pressed={filter === 'pending'} onClick={() => setFilter('pending')}>పేమెంట్ పెండింగ్ ({pendingCount})</Button>
      <Button type="button" size="sm" className="min-h-11" variant={filter === 'whatsapp' ? 'default' : 'outline'} aria-pressed={filter === 'whatsapp'} onClick={() => setFilter('whatsapp')}>WhatsApp లో మాత్రమే ({whatsappCount})</Button>
    </div>
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={`${id}-search`}>పేరు / నంబర్ / ఊరు వెతకండి</Label>
      <Input id={`${id}-search`} value={search} onChange={event => setSearch(event.target.value)} className="h-11" />
    </div>
    {leads.isPending && <p role="status" className="text-sm">వస్తోంది…</p>}
    {leads.isError && <p role="alert" className="text-sm text-destructive">లీడ్స్ రాలేదు. మళ్ళీ లోడ్ చేయండి.</p>}
    {leads.data && shown.length === 0 && <p className="text-sm text-muted-foreground">ఎవరూ లేరు.</p>}
    <ul className="flex flex-col divide-y">{shown.map(lead => <LeadRow key={lead.id} lead={lead} />)}</ul>
  </section>;
}

function LeadRow({ lead }: { lead: PendingLead }) {
  const phone = digits(lead.phone);
  const dial = /^[6-9]\d{9}$/.test(phone);
  return <li className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
    <span className="min-w-0">
      <b>{lead.name}</b>{phone && <> · <span translate="no">{phone}</span></>}{lead.place && <> · {lead.place}</>}
      {lead.payment && <span className={`ml-1 rounded-full px-2 py-0.5 text-xs font-bold ${lead.payment === 'pending' ? 'bg-primary text-primary-foreground' : 'bg-muted'}`}>
        {lead.payment === 'pending' ? 'పేమెంట్ పెండింగ్' : 'పేమెంట్ తిరస్కరించారు'}{lead.paymentAmount ? ` ₹${lead.paymentAmount}` : ''}
      </span>}
      {lead.whatsappOnly && <span className="ml-1 rounded-full bg-muted px-2 py-0.5 text-xs font-bold">యాప్ అకౌంట్ లేదు</span>}
      {lead.joinedAt && <span className="block text-xs text-muted-foreground">చేరారు: {new Date(lead.joinedAt).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })}</span>}
    </span>
    {dial && <span className="flex gap-1">
      <Button asChild size="sm" variant="outline" className="min-h-11"><a href={`https://wa.me/91${phone}?text=${encodeURIComponent(lead.whatsappOnly ? JOIN_FOLLOW_UP : FOLLOW_UP)}`} target="_blank" rel="noopener noreferrer"><MessageSquare aria-hidden="true" />WhatsApp</a></Button>
      <Button asChild size="sm" variant="outline" className="min-h-11"><a href={`tel:+91${phone}`}><Phone aria-hidden="true" />Call</a></Button>
    </span>}
  </li>;
}
