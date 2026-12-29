import { useId, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { supabase } from '@/integrations/supabase/client';
import { anyLoginEnabled, LOGIN_CONFIG_KEY, parseLoginConfig, type LoginConfig } from '@/lib/login-config';
import { PUBLIC_SETTINGS_QUERY } from '@/lib/use-public-settings';
import { useMe } from '@/lib/session';

const METHODS: { key: keyof LoginConfig; label: string; hint: string }[] = [
  { key: 'enable_whatsapp_member_login', label: 'WhatsApp 1-Tap Member Login (917995799088)', hint: 'హోమ్ గంట కింద ఆకుపచ్చ బటన్: \'Hi\' పంపితే ఆటో-లాగిన్' },
  { key: 'enable_google_login', label: 'Google Login', hint: 'Continue with Google · గూగుల్‌తో లాగిన్' },
  { key: 'enable_whatsapp_otp_login', label: 'Authkey WhatsApp OTP Login (917995799088)', hint: 'WhatsApp కు 6 అంకెల కోడ్' },
  { key: 'enable_otp_login', label: 'Firebase SMS OTP Login (fallback)', hint: 'WhatsApp & Google విఫలమైతే SMS కోడ్' },
];

/** Login & Authentication Controls: admin on/off switches for each login method; at least one always stays on. */
export function AdminLoginMethods() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const id = useId();
  const [busy, setBusy] = useState(false);
  const queryKey = ['admin-login-config'];
  const config = useQuery({
    queryKey,
    enabled: !!me?.isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase.from('app_settings').select('value').eq('key', LOGIN_CONFIG_KEY).maybeSingle();
      if (error) throw error;
      return parseLoginConfig(data?.value);
    },
  });

  const toggle = async (key: keyof LoginConfig, on: boolean) => {
    if (!config.data) return;
    const next = { ...config.data, [key]: on };
    if (!anyLoginEnabled(next)) { toast.error('కనీసం ఒక లాగిన్ పద్ధతి ఆన్‌లో ఉండాలి'); return; }
    setBusy(true);
    const { error } = await supabase.from('app_settings').upsert({ key: LOGIN_CONFIG_KEY, value: JSON.stringify(next) }, { onConflict: 'key' });
    setBusy(false);
    if (error) { toast.error('సేవ్ కాలేదు. మళ్ళీ ప్రయత్నించండి'); return; }
    qc.setQueryData(queryKey, next);
    await qc.invalidateQueries({ queryKey: PUBLIC_SETTINGS_QUERY });
    toast.success(on ? 'ఆన్ చేశాం' : 'ఆఫ్ చేశాం');
  };

  return <section className="flex flex-col gap-3 rounded-xl border bg-card p-4" aria-labelledby={`${id}-title`}>
    <h3 id={`${id}-title`} className="text-xl font-bold">లాగిన్ & ధృవీకరణ నియంత్రణలు · Login & Authentication Controls</h3>
    {config.isPending && <p role="status">చూస్తున్నాం…</p>}
    {config.isError && <p role="alert">సెట్టింగ్స్ రాలేదు</p>}
    {config.data && <ul className="flex flex-col gap-2">
      {METHODS.map(method => {
        const on = config.data[method.key];
        const lastOn = on && Object.values(config.data).filter(Boolean).length === 1;
        return <li key={method.key} className="flex items-center justify-between gap-3 rounded-lg border p-3">
          <Label htmlFor={`${id}-${method.key}`} className="flex flex-col gap-0.5">
            <span className="text-base font-bold">{method.label}</span>
            <span className="text-sm font-normal text-muted-foreground">{method.hint} · {on ? 'ON' : 'OFF'}</span>
            {lastOn && <span className="text-xs font-normal text-muted-foreground">ఇది ఒక్కటే ఆన్‌లో ఉంది</span>}
          </Label>
          <Switch id={`${id}-${method.key}`} checked={on} disabled={busy || lastOn} onCheckedChange={value => void toggle(method.key, value)} />
        </li>;
      })}
    </ul>}
  </section>;
}
