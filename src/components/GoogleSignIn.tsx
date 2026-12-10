import { useEffect } from 'react';
import { PhonePasswordAuth } from '@/components/PhonePasswordAuth';
import { rememberAuthReturn } from '@/lib/auth-navigation';

export function GoogleSignIn({
  returnTo,
}: {
  destination?: '/feed' | '/admin-login';
  redirectPath?: '/' | '/admin-login';
  returnTo?: string;
}) {
  useEffect(() => {
    if (returnTo) rememberAuthReturn(returnTo);
  }, [returnTo]);
  return <PhonePasswordAuth />;
}
