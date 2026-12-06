import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';

export function GoogleSignInButton() {
  const navigate = useNavigate();
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || password.length < 6) {
      setError('సరైన ఈమెయిల్ మరియు కనీసం 6 అక్షరాల పాస్‌వర్డ్ రాయండి');
      return;
    }

    setBusy(true);
    setError('');

    try {
      if (isSignUp) {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
        });
        if (signUpError) throw signUpError;
        if (data.session) {
          toast.success('కొత్త ఖాతా తెరిచారు!');
          void navigate({ to: '/auth/callback', replace: true });
        } else {
          toast.success('ఖాతా నమోదైంది! ఇప్పుడు లాగిన్ అవ్వండి.');
          setIsSignUp(false);
        }
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInError) throw signInError;
        toast.success('లాగిన్ విజయవంతమైంది!');
        void navigate({ to: '/auth/callback', replace: true });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('Invalid login')) {
        setError('ఈమెయిల్ లేదా పాస్‌వర్డ్ తప్పుగా ఉంది');
      } else if (msg.includes('already registered')) {
        setError('ఈ ఈమెయిల్‌తో ఇప్పటికే ఖాతా ఉంది; లాగిన్ అవ్వండి');
      } else {
        setError('లాగిన్ కాలేదు; మళ్లీ ప్రయత్నించండి');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3 rounded-lg border bg-card p-4">
      <h2 className="text-base font-bold">
        {isSignUp ? 'కొత్త ఖాతా తెరవండి (Sign Up)' : 'లాగిన్ అవ్వండి (Login)'}
      </h2>

      <div className="space-y-1.5">
        <Input
          type="email"
          placeholder="మీ ఈమెయిల్ (Email)"
          value={email}
          onChange={e => setEmail(e.target.value)}
          disabled={busy}
          required
          className="h-9 text-sm"
        />
        <Input
          type="password"
          placeholder="పాస్‌వర్డ్ (కనీసం 6 అక్షరాలు)"
          value={password}
          onChange={e => setPassword(e.target.value)}
          disabled={busy}
          minLength={6}
          required
          className="h-9 text-sm"
        />
      </div>

      {error && (
        <p role="alert" className="text-xs font-medium text-destructive">
          {error}
        </p>
      )}

      <Button type="submit" disabled={busy} className="h-9 w-full text-sm font-semibold">
        {busy ? 'వేచి ఉండండి…' : isSignUp ? 'ఖాతా క్రియేట్ చేయండి' : 'లాగిన్ చేయండి'}
      </Button>

      <button
        type="button"
        onClick={() => {
          setIsSignUp(v => !v);
          setError('');
        }}
        className="w-full pt-1 text-center text-xs font-medium text-primary underline"
      >
        {isSignUp ? 'ఇప్పటికే ఖాతా ఉందా? ఇక్కడ లాగిన్ అవ్వండి' : 'కొత్త వారా? కొత్త ఖాతా తెరవండి (Sign Up)'}
      </button>
    </form>
  );
}
