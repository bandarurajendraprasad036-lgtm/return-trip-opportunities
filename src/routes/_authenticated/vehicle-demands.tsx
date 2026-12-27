import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { queryOptions, useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { ContactActions } from '@/components/ContactActions';
import { fetchVehicleDemands } from '@/lib/vehicle-demand.functions';
import { VEHICLE_DEMAND_SECTIONS, VEHICLE_DEMAND_TITLE } from '@/lib/vehicle-demand';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { vehicleTypeLabel } from '@/lib/vehicle-types';
import { useMasterArea } from '@/lib/master-area';
const options=(area='')=>queryOptions({queryKey:['vehicle-demands',area],queryFn:()=>fetchVehicleDemands({data:{area}}),staleTime:0,refetchInterval:15000});
export const Route=createFileRoute('/_authenticated/vehicle-demands')({
 loader:({context})=>context.queryClient.ensureQueryData(options()),
 head:()=>({meta:[{title:`${VEHICLE_DEMAND_TITLE} — గాయత్రి వన్`},{name:'description',content:'గంట కొట్టిన వారి వాహన అవసరాలు, మార్గాలు, వ్యక్తిగత చాట్.'},{property:'og:title',content:`${VEHICLE_DEMAND_TITLE} — గాయత్రి వన్`},{property:'og:description',content:'చెల్లించినవారి కోసం వాహనాలు కావాలి జాబితా.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary_large_image'}]}),
 component:DemandPage,errorComponent:DemandError,notFoundComponent:()=> <p className="p-4">జాబితా కనిపించలేదు</p>,
});
function DemandError(){return null;}
function DemandPage(){const [area]=useMasterArea();const {data}=useSuspenseQuery(options(area));const nav=useNavigate();const [busy,setBusy]=useState<string|null>(null);
 async function chat(id:string){if(busy)return;setBusy(id);try{const result=await supabase.rpc('open_vehicle_demand_chat',{_demand:id});if(result.error||!result.data){toast.error('చాట్ తెరుచుకోలేదు');return;}await nav({to:'/chat/$userId',params:{userId:result.data},search:{post:undefined}});}finally{setBusy(null);}}
 // Anonymous rows: the member is found only when Video Call is pressed (same rule as opening a chat).
 async function demandPeer(id:string){const result=await supabase.rpc('open_vehicle_demand_chat',{_demand:id});if(result.error||!result.data){toast.error('వీడియో కాల్ కనెక్ట్ కాలేదు. మళ్ళీ ప్రయత్నించండి.');return null;}return result.data;}
 return <div className="space-y-6 p-4"><h1 className="break-words text-2xl font-bold">{VEHICLE_DEMAND_TITLE}</h1>{!data.paid?<div className="space-y-3"><p>₹100 పే చేసి చాట్ చేయండి</p><Button asChild><Link to="/dashboard">₹100 చెల్లింపు</Link></Button></div>:Object.entries(VEHICLE_DEMAND_SECTIONS).map(([category,title])=>{const rows=data.rows.filter(row=>row.category===category);return <section key={category} className="space-y-3"><h2 className="border-b pb-2 text-xl font-bold">{title}</h2>{!rows.length&&<p className="text-muted-foreground">ఇంకా ఎవరూ గంట కొట్టలేదు</p>}{rows.map(row=><article key={row.id} className="flex flex-col gap-2 rounded-lg border bg-card p-3"><div className="min-w-0 space-y-1"><p translate="no" className="break-words">{row.area}</p><p translate="no" className="break-words">{vehicleTypeLabel(row.need)} కావాలి</p></div><ContactActions phone={null} name="గంట కొట్టిన వారు" busy={busy!==null} onChat={()=>void chat(row.id)} resolvePeer={()=>demandPeer(row.id)} /></article>)}</section>;})}</div>;
}
