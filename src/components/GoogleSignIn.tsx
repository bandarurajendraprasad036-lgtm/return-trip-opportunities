import { useEffect } from 'react';
import { GoogleSignInButton } from '@/components/GoogleSignInButton';
import { rememberAuthReturn } from '@/lib/auth-navigation';

export function GoogleSignIn({
  destination,
  returnTo,
}: {
  destination?: '/feed' | '/admin-login';
  redirectPath?: '/' | '/admin-login';
  returnTo?: string;
}) {
  useEffect(() => {
    if (returnTo) rememberAuthReturn(returnTo);
  }, [returnTo]);
  return <GoogleSignInButton {...(destination ? { destination } : {})} />;
}
