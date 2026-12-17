import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { safeSession } from '@/lib/safe-storage';

function oauthRedirect() {
  // In v0 previews the dev redirect proxy forwards Google's callback into the sandbox.
  const devRedirect = import.meta.env["VITE_DEV_SUPABASE_REDIRECT_URL"] as string | undefined;
  return devRedirect || `${window.location.origin}/auth/callback`;
}

/** WhatsApp, Instagram, Facebook… open links in their own browser, where Google blocks sign-in (disallowed_useragent). */
export function inAppBrowser(userAgent = typeof navigator === "undefined" ? "" : navigator.userAgent) {
  return /WhatsApp|FBAN|FBAV|FB_IAB|Instagram|Line\/|Telegram|Snapchat|; wv\)/i.test(userAgent);
}

const isAndroid = () => typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);

/** Android: reopens this page in Chrome (falls back to the normal page when Chrome is missing). */
export function chromeIntentUrl(href: string) {
  const url = new URL(href);
  return `intent://${url.host}${url.pathname}${url.search}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(href)};end`;
}

export const IN_APP_NOTICE = "WhatsApp/Instagram లోపల Google లాగిన్ పనిచేయదు. Chrome లేదా Safari లో తెరిచి లాగిన్ అవ్వండి.";

export const GOOGLE_NEW_TAB_NOTICE = "Google లాగిన్ కొత్త ట్యాబ్‌లో తెరుచుకుంది. అక్కడ మీ Gmail ఎంచుకుని, ఆ ట్యాబ్‌లోనే యాప్ వాడండి.";

/**
 * Page-based Google sign-in through Supabase: the page goes to Google and comes back to /auth/callback.
 * Resolves to "redirecting", "new-tab" (framed pages), or a Telugu error message.
 */
export async function startGoogleOAuth(destination?: "/feed" | "/admin-login"): Promise<"redirecting" | "new-tab" | { error: string }> {
  if (inAppBrowser()) return { error: IN_APP_NOTICE };
  if (destination === "/admin-login") safeSession.setItem("gayatri-auth-destination", destination);
  // Google refuses to render inside frames (e.g. the v0 preview), so framed pages sign in in a new tab.
  // The tab is opened synchronously so the browser does not treat it as an unwanted popup.
  const framed = window.self !== window.top;
  const authTab = framed ? window.open("about:blank", "_blank") : null;
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: oauthRedirect(), skipBrowserRedirect: framed },
  });
  if (!error && framed && data.url) {
    if (authTab) authTab.location.href = data.url;
    else window.open(data.url, "_blank");
    return "new-tab";
  }
  authTab?.close();
  if (error) {
    return {
      error: error.message.toLowerCase().includes("provider is not enabled")
        ? "Google లాగిన్ ఇంకా ఆన్ కాలేదు. కొద్దిసేపటి తర్వాత ప్రయత్నించండి."
        : "Google లాగిన్ మొదలు కాలేదు. మళ్ళీ ప్రయత్నించండి.",
    };
  }
  return "redirecting";
}

/** Shown with IN_APP_NOTICE: Android reopens the page in Chrome; iPhone users are told how to open Safari. */
export function OpenInBrowserHelp() {
  return isAndroid()
    ? <Button asChild variant="outline" className="h-auto min-h-12 w-full text-base font-bold">
        <a href={chromeIntentUrl(window.location.href)}>Chrome లో తెరవండి · Open in Chrome</a>
      </Button>
    : <p className="text-base leading-relaxed text-muted-foreground">
        పైన కుడివైపు ఉన్న మెనూ (⋯ లేదా ⋮) నొక్కి &quot;Open in Safari / Browser&quot; ఎంచుకోండి.
      </p>;
}

export function GoogleSignInButton({ destination }: { destination?: "/feed" | "/admin-login" }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openedInNewTab, setOpenedInNewTab] = useState(false);

  const handleGoogleLogin = async () => {
    setLoading(true);
    setError(null);
    const result = await startGoogleOAuth(destination);
    if (result === "redirecting") return;
    setLoading(false);
    if (result === "new-tab") setOpenedInNewTab(true);
    else setError(result.error);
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
      {openedInNewTab && (
        <p role="status" className="text-base leading-relaxed">
          {GOOGLE_NEW_TAB_NOTICE}
        </p>
      )}
      {error && (
        <p role="alert" className="text-base font-medium text-destructive">
          {error}
        </p>
      )}
      {error === IN_APP_NOTICE && <OpenInBrowserHelp />}
    </section>
  );
}
