import { useId, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';

type Route = { from: string; to: string; vehicle: string | null; tons: number | null; enabled: boolean };
type MemberProfile = {
  full_name: string | null; phone: string | null; email: string | null; location: string | null; gender: string | null;
  work_category: string | null; vehicle_number: string | null; regular_tons: number | null;
  member_kind: string | null; occupation: string | null; category: string | null; categories: string[];
  completed_at: string | null;
  service: { display_name: string | null; service: string | null; category: string | null; town: string | null; bio: string | null; published: boolean } | null;
  routes: Route[];
} | null;

const KIND_LABEL: Record<string, string> = {
  service: 'పని విభాగం (సర్వీస్ / ఉద్యోగం)', owner: 'వాహన యజమాని', business: 'వ్యాపారస్తుడు', driver: 'డ్రైవర్', seeker: 'ఉద్యోగం కోసం',
};

function Row({ label, value }: { label: string; value: string | number | null | undefined }) {
  const shown = value === null || value === undefined || value === '' ? '—' : String(value);
  return <div className="flex flex-col gap-0.5 border-b py-1.5 last:border-b-0">
    <dt className="text-xs text-muted-foreground">{label}</dt>
    <dd className="break-words text-sm font-semibold" translate="no">{shown}</dd>
  </div>;
}

/** Admin: everything the member filled in their profile — work / business section, categories, vehicle, routes. */
export function AdminMemberProfile({ userId }: { userId: string }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const query = useQuery({
    queryKey: ['admin-member-profile', userId], enabled: open,
    queryFn: async () => { const r = await supabase.rpc('admin_member_profile', { _user: userId }); if (r.error) throw r.error; return r.data as unknown as MemberProfile; },
  });
  const p = query.data;
  return <div className="flex flex-col gap-2">
    <Button type="button" variant="outline" size="sm" className="min-h-10 justify-between" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(value => !value)}>
      పూర్తి ప్రొఫైల్ · Full profile
      <ChevronDown aria-hidden="true" className={`size-4 transition-transform ${open ? 'rotate-180' : ''}`} />
    </Button>
    {open && <div id={panelId} className="rounded-md border p-3">
      {query.isPending && <p role="status" className="text-sm">వస్తోంది…</p>}
      {query.isError && <p role="alert" className="text-sm">ప్రొఫైల్ రాలేదు. <Button variant="link" className="px-1" onClick={() => void query.refetch()}>మళ్ళీ</Button></p>}
      {query.isSuccess && !p && <p className="text-sm">ప్రొఫైల్ లేదు</p>}
      {p && <dl className="flex flex-col">
        <Row label="పేరు" value={p.full_name} />
        <Row label="ఊరు" value={p.location} />
        <Row label="విభాగం" value={p.member_kind ? KIND_LABEL[p.member_kind] ?? p.member_kind : null} />
        <Row label="పని / వ్యాపారం" value={p.occupation} />
        <Row label="ముఖ్య కేటగిరీ" value={p.category} />
        <Row label="అన్ని కేటగిరీలు" value={p.categories.length ? p.categories.join(', ') : null} />
        <Row label="పని కేటగిరీ (ప్రొఫైల్)" value={p.work_category} />
        {(p.member_kind === 'owner' || p.vehicle_number) && <Row label="వాహనం నంబర్" value={p.vehicle_number} />}
        {(p.member_kind === 'business' || p.regular_tons) && <Row label="రెగ్యులర్‌గా కావలసిన టన్నులు" value={p.regular_tons} />}
        {p.service && <Row label="సర్వీస్ జాబితా" value={[p.service.display_name, p.service.category || p.service.service, p.service.town, p.service.published ? 'అందరికీ కనిపిస్తుంది' : 'దాచారు'].filter(Boolean).join(' · ')} />}
        {p.service?.bio && <Row label="సర్వీస్ వివరణ" value={p.service.bio} />}
        <Row label="ప్రొఫైల్ పూర్తి చేసిన తేదీ" value={p.completed_at ? new Date(p.completed_at).toLocaleDateString('te-IN') : null} />
        <div className="flex flex-col gap-1 pt-2">
          <dt className="text-xs text-muted-foreground">రూట్లు</dt>
          <dd>{p.routes.length
            ? <ul className="flex flex-col gap-1">{p.routes.map((r, i) => <li key={i} className="text-sm font-semibold" translate="no">{r.from} → {r.to}{r.vehicle ? ` | ${r.vehicle}` : ''}{r.tons ? ` - ${r.tons} టన్నులు` : ''}{r.enabled ? '' : ' (ఆఫ్)'}</li>)}</ul>
            : <span className="text-sm">—</span>}</dd>
        </div>
      </dl>}
    </div>}
  </div>;
}
