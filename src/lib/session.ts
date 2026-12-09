import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

const ADMIN_PHONES = ["9030952010"];

export function useMe() {
  return useQuery({
    queryKey: ["me"],
    refetchInterval: 15000,
    queryFn: async () => {
      const { data: local } = await supabase.auth.getSession();
      const user = local.session?.user;
      if (!user) return null;

      const [{ data: profile }, { data: roles }] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", user.id),
      ]);

      const rawPhone = String(profile?.phone || user.phone || "").replace(/\D/g, "");
      const isConfiguredAdmin = ADMIN_PHONES.some((p) => rawPhone.endsWith(p));

      return {
        id: user.id,
        block: null,
        profile,
        isAdmin: isConfiguredAdmin || (roles ?? []).some((r) => r.role === "admin"),
      };
    },
  });
}
