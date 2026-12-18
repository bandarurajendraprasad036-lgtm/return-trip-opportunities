import { useState } from 'react';
import { BellRing } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { TEST_RING_MS, startTestRing, stopMatchedRing } from '@/lib/bell-ringtone';

/** "Test Bell Sound": rings the real Gayatri bell on this phone at full volume for a few seconds. */
export function AdminTestBell() {
  const [ringing, setRinging] = useState(false);
  const ring = async () => {
    if (ringing) { stopMatchedRing(); setRinging(false); return; }
    const result = await startTestRing();
    if (result === 'blocked') { toast.error('ఫోన్ శబ్దాన్ని ఆపింది. ఫోన్ సౌండ్ పెంచి, సైలెంట్ మోడ్ తీసి మళ్ళీ నొక్కండి.'); return; }
    setRinging(true);
    setTimeout(() => setRinging(false), TEST_RING_MS);
  };
  return <Button type="button" onClick={() => void ring()} aria-pressed={ringing} className="min-h-11 w-full gap-2 text-sm font-bold">
    <BellRing aria-hidden="true" className={`size-5 ${ringing ? 'animate-bounce' : ''}`} />
    {ringing ? 'మోగుతోంది… ఆపడానికి నొక్కండి' : 'బెల్ శబ్దం టెస్ట్ చేయండి · Test Bell Sound'}
  </Button>;
}
