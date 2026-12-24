import { Brand } from "@/components/Brand";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { LoginChoices } from "@/components/LoginChoices";
import { takeAuthReturn } from "@/lib/auth-navigation";
import { DesignFooter } from "@/components/DesignFooter";
import { useMe } from "@/lib/session";
import { Button } from '@/components/ui/button';
import { sendWelcomeWhatsApp } from "@/lib/whatsapp-notify";
import { useLoginConfig } from "@/lib/use-public-settings";
import type { LoginConfig } from "@/lib/login-config";

export const Route = createFileRoute("/auth")({
  // "?fallback=sms": Google sign-in failed on its own page, so open the SMS code login straight away.
  validateSearch: (search: Record<string, unknown>): { fallback?: 'sms' } => (search['fallback'] === 'sms' ? { fallback: 'sms' } : {}),
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: "లాగిన్ · Login — గాయత్రి వన్ · Gayatri One" },
      { name: "description", content: "గాయత్రి వన్‌లో మీ మొబైల్ నంబర్‌తో ప్రవేశించండి." },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const { data: me } = useMe();
  const navigate = useNavigate();
  const login = useLoginConfig();
  const search = Route.useSearch();
  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col bg-background">
      <header className="bg-royal px-5 py-8 text-on-royal">
        <h1 className="text-4xl font-bold"><Brand /></h1>
        {me?.isAdmin === true && (
          <Link to="/admin" className="block py-3 text-lg font-bold underline">
            నిర్వాహకుల ప్రవేశం
          </Link>
        )}
        <p className="mt-3 text-lg">{loginIntro(login)}</p>
      </header>
      <main className="flex flex-1 flex-col gap-5 px-5 py-8">
        {me ? <Button asChild className="h-12"><Link to="/dashboard" hash="account-profile">మీరు లాగిన్ అయ్యారు · నా ప్రొఫైల్ తెరవండి</Link></Button> : <>
          <LoginChoices purpose="login" startWith={search.fallback === 'sms' ? 'sms' : 'whatsapp'} onDone={() => { sendWelcomeWhatsApp(); void navigate({ href: takeAuthReturn('/'), replace: true }); }} />
          <p className="text-sm leading-relaxed">ఏ విధంగా లాగిన్ అయినా, మీ 10 అంకెల మొబైల్ నంబర్ ప్రొఫైల్‌లో తప్పనిసరి.</p>
        </>}
        <Button asChild variant="outline" className="h-auto min-h-12 w-full whitespace-normal">
          <Link to="/" search={{}}>లాగిన్ లేకుండా చూడండి · Browse without login</Link>
        </Button>
      </main>
      <DesignFooter />
    </div>
  );
}

/** Header line naming only the login methods the admin has switched on. */
function loginIntro(login: LoginConfig) {
  const methods = [
    login.enable_google_login && 'Google',
    login.enable_whatsapp_otp_login && 'WhatsApp కోడ్',
    login.enable_otp_login && 'SMS కోడ్',
  ].filter((method): method is string => !!method);
  return `${methods.join(' లేదా ')} తో లాగిన్ అవ్వండి`;
}
