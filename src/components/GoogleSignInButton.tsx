import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

function oauthRedirect() {
  // In v0 previews the dev redirect proxy forwards Google's callback into the sandbox.
  const devRedirect = import.meta.env["VITE_DEV_SUPABASE_REDIRECT_URL"] as string | undefined;
  return devRedirect || `${window.location.origin}/auth/callback`;
}

export function GoogleSignInButton({ destination }: { destination?: "/feed" | "/admin-login" }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    setLoading(true);
    setError(null);
    if (destination === "/admin-login") sessionStorage.setItem("gayatri-auth-destination", destination);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: oauthRedirect() },
    });
    if (error) {
      setError(
        error.message.toLowerCase().includes("provider is not enabled")
          ? "Google లాగిన్ ఇంకా ఆన్ కాలేదు. కొద్దిసేపటి తర్వాత ప్రయత్నించండి."
          : "Google లాగిన్ మొదలు కాలేదు. మళ్ళీ ప్రయత్నించండి.",
      );
      setLoading(false);
    }
  };

  return (
    <section className="flex flex-col gap-3" aria-label="Google లాగిన్">
      <h2 className="text-xl font-bold text-balance">మీ Gmail తో లాగిన్ అవ్వండి</h2>
      <p className="text-base leading-relaxed text-muted-foreground">
        లాగిన్ అయ్యాక మీ 10 అంకెల మొబైల్ నంబర్ తప్పనిసరిగా ఇవ్వాలి. అడ్మిన్ మీకు ఫోన్ చేసి చెక్ చేస్తారు.
      </p>
      <Button
        type="button"
        onClick={handleGoogleLogin}
        disabled={loading}
        className="h-auto min-h-14 w-full text-lg font-bold"
      >
        {loading ? "Google కి వెళ్తోంది…" : "Google తో కొనసాగించండి"}
      </Button>
      {error && (
        <p role="alert" className="text-base font-medium text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
