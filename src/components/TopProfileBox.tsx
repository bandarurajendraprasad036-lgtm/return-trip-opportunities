import { useEffect, useState } from 'react';
import { ScanLine, Plus, UserRound, LayoutDashboard } from 'lucide-react';
import { Link } from '@tanstack/react-router';
import { useMe } from '@/lib/session';
import { supabase } from '@/integrations/supabase/client';
import { AccountProfile } from '@/components/AccountProfile';
import { GoogleSignIn } from '@/components/GoogleSignIn';
import { MyPhoneVerification } from '@/components/MyPhoneVerification';
import { Button } from '@/components/ui/button';
import { useRouterState } from '@tanstack/react-router';
import { PROFILE_ACCESS_MESSAGE } from '@/lib/profile-access';
import { Prime99Payment } from '@/components/Prime99Payment';
import { AdminChatButton } from '@/components/AdminChatButton';
import { HomeHelpVideoBox } from '@/components/HomeHelpVideoBox';
import { OPEN_PROFILE_DETAILS, focusFirstEmptyField } from '@/lib/focus-empty-field';

export function useProfileAccess() {
  const { data: me } = useMe();
  return { me, ready: true, loading: false };
}

export function TopProfileBox({ compact = false }: { compact?: boolean }) {
  const { me, ready, loading } = useProfileAccess();
  const [selected, setSelected] = useState<'payment' | 'profile' | null>(null);
  // The admin bell links here with #admin-notices: open the details box so the notices show.
  // "మీ వివరాలు నింపండి": open the details and jump straight to the first empty required field.
  const openProfileDetails = () => { setSelected('profile'); focusFirstEmptyField('home-profile-details'); };
  useEffect(() => {
    window.addEventListener(OPEN_PROFILE_DETAILS, openProfileDetails);
    return () => window.removeEventListener(OPEN_PROFILE_DETAILS, openProfileDetails);
  });
  useEffect(() => { if (window.location.hash === '#admin-notices') { setSelected('profile'); window.setTimeout(() => document.getElementById('admin-notices')?.scrollIntoView({ block: 'start' }), 300); } }, []);

  if (!compact) return <section id="top-profile-box" className="space-y-3 border-y bg-background px-4 py-4 text-foreground" aria-label="పైన ప్రొఫైల్ బాక్స్">
    <h2 className="text-xl font-bold">{ready ? 'పేమెంట్ చేయండి / చందా పొందండి' : 'మీ పూర్తి వివరాలు'}</h2>
    {loading ? <p role="status">మీ వివరాలు చూస్తున్నాం…</p> : ready ? <Prime99Payment /> : <>
      <p className="text-lg">{PROFILE_ACCESS_MESSAGE}</p>
      {me ? <><AccountProfile completionOnly /><MyPhoneVerification /></> : <GoogleSignIn />}
    </>}
  </section>;

  const open = selected;
  return <section id="top-profile-box" className="space-y-3 border-y bg-background px-3 py-3 text-foreground" aria-label="చెల్లింపు మరియు ప్రొఫైల్">
    <div className="grid grid-cols-3 gap-2">
      <Button type="button" variant={open === 'payment' ? 'default' : 'outline'} className="h-auto min-h-24 flex-col gap-1 whitespace-normal px-1 py-3 text-base" aria-expanded={open === 'payment'} aria-controls="home-payment-details" onClick={() => setSelected(open === 'payment' ? null : 'payment')}><ScanLine className="size-6" /><span>స్కానర్</span></Button>
      <Button type="button" variant={open === 'profile' ? 'default' : 'outline'} className="h-auto min-h-24 flex-col gap-1 whitespace-normal px-1 py-3 text-base" aria-expanded={open === 'profile'} aria-controls="home-profile-details" onClick={() => { if (open === 'profile') { setSelected(null); return; } openProfileDetails(); }}><UserRound className="size-6" /><span>మీ వివరాలు నింపండి</span></Button>
      <Button asChild variant="outline" className="h-auto min-h-24 flex-col gap-1 whitespace-normal px-1 py-3 text-base"><Link to="/dashboard"><LayoutDashboard className="size-6" /><span>నా పేజీ తెరవండి</span></Link></Button>
    </div>
    {open !== 'payment' && <Button type="button" variant="ghost" className="h-auto min-h-11 w-full justify-center gap-2 whitespace-normal px-2 py-2 text-sm" aria-controls="home-payment-details" onClick={() => setSelected('payment')}><Plus className="size-4 shrink-0" />మీ పేమెంట్ స్కానర్ అటాచ్ చేయండి</Button>}
    {open === 'payment' && <div id="home-payment-details"><Prime99Payment compact />{!loading && !me && <GoogleSignIn />}</div>}
    {open === 'profile' && <div id="home-profile-details">
      {me && <div className="mb-3"><AdminChatButton /></div>}
      <p className="mb-3 text-lg">{PROFILE_ACCESS_MESSAGE}</p>
      {loading ? <p role="status">మీ వివరాలు చూస్తున్నాం…</p> : me ? <>
        {!ready && <p className="mb-3 text-lg">{PROFILE_ACCESS_MESSAGE}</p>}
        <AccountProfile completionOnly={!ready} />
        {!ready && <MyPhoneVerification />}
      </> : <GoogleSignIn />}
    </div>}
  </section>;
}

export function GuestCategories() {
  const [requested, setRequested] = useState(false);
  return <section className="space-y-3 px-4 py-4" aria-label="బయటి వర్గాలు"><HomeHelpVideoBox /><div className="grid grid-cols-2 gap-3">{['వాహనాలు', 'ఉద్యోగాలు', 'షాప్', 'వ్యాపారం', 'సేవలు'].map(label => <Button key={label} variant="outline" className="min-h-16 whitespace-normal text-lg" onClick={() => { setRequested(true); document.getElementById('top-profile-box')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}>{label}</Button>)}</div>{requested && <p role="alert" className="text-lg">పైన ఉన్న ప్రొఫైల్ బాక్స్ ఫిలప్ చేయండి</p>}</section>;
}

export function ProfileAccessGate({ children }: { children: React.ReactNode }) {
  const { ready, loading } = useProfileAccess();
  const pathname = useRouterState({ select: state => state.location.pathname });
  const excluded = ['/', '/admin-login', '/admin', '/reset-password', '/auth', '/auth/callback', '/~oauth/initiate'];
  if (excluded.includes(pathname) || ready) return children;
  if (loading) return <main className="p-6" role="status">మీ వివరాలు చూస్తున్నాం…</main>;
  return <main className="mx-auto min-h-screen max-w-md bg-background"><TopProfileBox /><GuestCategories /></main>;
    }
