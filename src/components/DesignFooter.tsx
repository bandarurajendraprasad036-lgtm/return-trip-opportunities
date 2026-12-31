import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { COMPANY_ADDRESS_KEY, DEFAULT_COMPANY_ADDRESS } from '@/lib/custom-answers';

/** Footer: the company address (editable in Admin → కంపెనీ అడ్రస్) and the design credit. */
export function DesignFooter() {
  const address = useQuery({
    queryKey: ['company-address'],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('app_settings').select('value').eq('key', COMPANY_ADDRESS_KEY).maybeSingle();
      if (error) throw error;
      return data?.value?.trim() || DEFAULT_COMPANY_ADDRESS;
    },
  });
  const lines = (address.data ?? DEFAULT_COMPANY_ADDRESS).split('\n').map(line => line.trim()).filter(Boolean);
  return <footer className="design-footer flex flex-col items-center gap-2 px-4 py-5 text-center text-sm">
    <address className="flex flex-col gap-0.5 not-italic leading-relaxed" translate="no">
      {lines.map((line, index) => <span key={`${index}-${line}`} className={index === 0 ? 'text-base font-bold' : undefined}>{line}</span>)}
    </address>
    <span>డిజైన్ బై గాయత్రి వన్</span>
  </footer>;
}
