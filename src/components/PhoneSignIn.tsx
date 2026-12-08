import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { PhoneCall, X } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { hasValidMobile } from '@/lib/phone';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { takeAuthReturn } from '@/lib/auth-navigation';

export function PhoneSignIn({ destination = '/dashboard', returnTo }: { destination?: '/dashboard' | '/admin-login'; returnTo?: string }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const clear = () => {
    setPhone(''); setMessage(''); setError('');
  };

  const continueWithPhone = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!hasValidMobile(phone) || busy) {
      setError('సరైన 10 అంకెల మొబైల్ నంబరు ఇవ్వండి');
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');

    const pseudoEmail = `${phone}@gayatrione.app`;
    const pseudoPassword = `GayatriOne#${phone}#2026`;

    try {
      let authResult = await supabase.auth.signInWithPassword({
        email: pseudoEmail,
        password: pseudoPassword,
      });

      if (authResult.error) {
        authResult = await supabase.auth.signUp({
          email: pseudoEmail,
          password: pseudoPassword,
          options: {
            data: { phone },
          },
        });
      }

      if (authResult.error || !authResult.data.session) {
        throw authResult.error ?? new Error('LOGIN_FAILED');
      }

      const userId = authResult.data.session.user.id;
      await supabase.from('profiles').upsert(
        { id: userId, phone },
        { onConflict: 'id' }
      );

      setMessage('మీ మొబైల్ నంబర్ నమోదైంది. అడ్మిన్ మీకు కాల్ చేస్తారు. అడ్మిన్ కాల్ చేసిన తర్వాతనే మీ గంట లేదా పోస్ట్ ఓకే అవుతుంది.');
      await queryClient.invalidateQueries();

      window.setTimeout(() => {
        void navigate({
          href: returnTo || takeAuthReturn(destination === '/admin-login' ? '/admin-login' : '/dashboard'),
          replace: true,
        });
      }, 1500);
    } catch {
      setError('ప్రవేశం విఫలమైంది. దయచేసి మళ్లీ ప్రయత్నించండి.');
      setBusy(false);
    }
  };

  return (
    <section className="space-y-3 border-y py-4" aria-label="మొబైల్ నంబరుతో ప్రవేశం">
      <h2 className="text-xl font-bold">మొబైల్ నంబరుతో ప్రవేశం (OTP అవసరం లేదు)</h2>
      <p className="rounded-lg bg-amber-50 p-3 text-sm font-medium text-amber-900 border border-amber-200">
        📞 మీ మొబైల్ నంబర్ ఇచ్చిన తర్వాత అడ్మిన్ మీకు కాల్ చేస్తారు. అడ్మిన్ కాల్ చేసి నిర్ధారించిన తర్వాతనే మీ గంట లేదా పోస్ట్ ఓకే అవుతుంది.
      </p>
      <form className="space-y-3" onSubmit={continueWithPhone}>
        <div className="space-y-1">
          <Label htmlFor="login-phone">మీ 10 అంకెల మొబైల్ నంబరు</Label>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            <Input
              id="login-phone"
              type="tel"
              inputMode="numeric"
              autoComplete="tel"
              value={phone}
              onChange={event => {
                setPhone(event.target.value.replace(/\D/g, '').slice(0, 10));
                setError('');
              }}
              disabled={busy}
              pattern="[6-9][0-9]{9}"
              maxLength={10}
              placeholder="మీ మొబైల్ నంబర్ రాయండి"
              className="h-12 text-base"
            />
            <Button type="button" variant="outline" onClick={clear} disabled={busy || !phone}>
              <X />తుడిచేయండి
            </Button>
          </div>
        </div>
        <Button type="submit" className="h-12 w-full text-lg font-bold" disabled={busy || !hasValidMobile(phone)}>
          <PhoneCall className="mr-2 size-5" />
          {busy ? 'నా పేజీ తెరుస్తున్నాం…' : 'కొనసాగించండి · నా పేజీలోకి వెళ్ళండి'}
        </Button>
        {message && (
          <p role="status" className="rounded-lg bg-green-50 p-3 text-sm font-semibold text-green-900 border border-green-200">
            {message}
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
        )}
      </form>
    </section>
  );
}
