import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { rememberAuthReturn } from '@/lib/auth-navigation';

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data: sessionData } = await supabase.auth.getSession();
    if (sessionData.session?.user) return;
    const { data } = await supabase.auth.getUser();
    if (!data.user) {
      if (location.pathname === "/admin" || location.pathname.startsWith("/admin-")) throw redirect({ to: "/admin-login" });
      rememberAuthReturn(location.href);
      throw redirect({ to: "/auth" });
    }
  },
  component: () => (
    <AppShell>
      <Outlet />
    </AppShell>
  ),
});
