import { Brand } from "@/components/Brand";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { PhoneOtp } from "@/components/PhoneOtp";
import { takeAuthReturn } from "@/lib/auth-navigation";
import { DesignFooter } from "@/components/DesignFooter";
import { GoogleSignIn } from "@/components/GoogleSignIn";
import { useMe } from "@/lib/session";
import { Button } from '@/components/ui/button';

export const Route = createFileRoute("/auth")({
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
  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col bg-background">
      <header className="bg-royal px-5 py-8 text-on-royal">
        <h1 className="text-4xl font-bold"><Brand /></h1>
        {me?.isAdmin === true && (
          <Link to="/admin" className="block py-3 text-lg font-bold underline">
            నిర్వాహకుల ప్రవేశం
          </Link>
        )}
        <p className="mt-3 text-lg">మొబైల్ నంబర్ (SMS కోడ్) లేదా Gmail తో కొనసాగించండి</p>
      </header>
      <main className="flex flex-1 flex-col gap-5 px-5 py-8">
        {me ? <Button asChild className="h-12"><Link to="/" search={{}}>మీరు లాగిన్ అయ్యారు · హోమ్‌కు వెళ్లండి</Link></Button> : <>
          <PhoneOtp mode="login" purpose="login" title="మొబైల్ నంబర్‌తో లాగిన్ / కొత్త ఖాతా" onDone={() => void navigate({ href: takeAuthReturn('/'), replace: true })} />
          <p className="text-center text-sm">లేదా</p>
          <GoogleSignIn />
        </>}
        <Button asChild variant="outline" className="h-auto min-h-12 w-full whitespace-normal">
          <Link to="/" search={{}}>లాగిన్ లేకుండా చూడండి · Browse without login</Link>
        </Button>
      </main>
      <DesignFooter />
    </div>
  );
}
