import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export function useMe() {
  return useQuery({
    queryKey: ["me"],
    refetchInterval: 15000,
    queryFn: async () => {
      const { data: local } = await supabase.auth.getSession();
      const user = local.session?.user;
      if (!user) return null;

      const [{ data: profile }, { data: roles, error: rolesError }] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", user.id),
      ]);

      // Admin access comes only from user_roles; a failed lookup fails closed.
      const isAdmin = !rolesError && (roles ?? []).some((r) => r.role === "admin");

      return {
        id: user.id,
        block: null,
        profile,
        isAdmin,
      };
    },
  });
}
