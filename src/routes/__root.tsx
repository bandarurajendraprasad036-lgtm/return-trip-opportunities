import { Referral } from "@/components/Referral";
import { DailyInvitePrompt } from "@/components/DailyInvitePrompt";
import { ExistingNumberPrompt } from "@/components/ExistingNumberPrompt";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import { Toaster } from "@/components/ui/sonner";
import { supabase } from "@/integrations/supabase/client";
import appCss from "../styles.css?url";
import { setupOfflineSupport } from "@/lib/offline";
import { INSTALL_CAPTURE_SCRIPT } from "@/lib/install-prompt";
import { PushSoundSync } from '@/components/PushSoundSync';
import {AccountBlockGate} from '@/components/AccountBlockGate';
import { restoreLanguage } from '@/lib/language';
import { ProfileAccessGate } from '@/components/TopProfileBox';
import { useMe } from '@/lib/session';
import { IncomingNotice } from '@/components/IncomingNotice';
import { AccountPushLink } from '@/components/AccountPushLink';
import { installBellAudioUnlock } from '@/lib/bell';
import { SubscriptionActionGate } from '@/components/SubscriptionActionGate';
import { PageReturnControls } from '@/components/PageReturnControls';
import { MobileNumberGate } from '@/components/MobileNumberGate';
import { WelcomeGreeting } from '@/components/WelcomeGreeting';

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      // The page shrinks above the phone keyboard, so popups and their buttons stay visible.
      { name: "viewport", content: "width=device-width, initial-scale=1, interactive-widget=resizes-content" },
      { name: "theme-color", content: "#000000" },
      { title: "గాయత్రి వన్ · Gayatri One" },
      { name: "description", content: "గాయత్రి వన్ · Gayatri One — Jobs and return vehicle trips near you — Telugu + English." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.png", type: "image/png" },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Baloo+Tammudu+2:wght@600;700;800&family=Noto+Sans+Telugu:wght@400;500;600;700&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="te">
      <head>
        {/* Must run before the app loads so the browser's one-time install offer is never missed. */}
        <script dangerouslySetInnerHTML={{ __html: INSTALL_CAPTURE_SCRIPT }} />
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();
  useEffect(() => { void setupOfflineSupport().catch(() => {}); }, []);
  useEffect(() => { restoreLanguage(); }, []);
  useEffect(() => installBellAudioUnlock(), []);
  useEffect(() => {
    let refresh: ReturnType<typeof setTimeout> | undefined;
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      // Leave the auth client's lock before refetches call getSession/getUser.
      clearTimeout(refresh);
      refresh = setTimeout(() => {
        if (event === "SIGNED_OUT") queryClient.clear();
        else void queryClient.invalidateQueries();
        void router.invalidate();
      }, 0);
    });
    return () => { clearTimeout(refresh); data.subscription.unsubscribe(); };
  }, [router, queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <SignedInPushLink />
      <PageReturnControls />
      <AccountBlockGate><ProfileAccessGate><Outlet /></ProfileAccessGate><PushSoundSync /><Referral /><DailyInvitePrompt /><ExistingNumberPrompt /><MobileNumberGate /></AccountBlockGate>
      <AccountIncomingNotice />
      <SubscriptionActionGate />
      <Toaster position="top-center" richColors />
      <WelcomeGreeting />
    </QueryClientProvider>
  );
}
function SignedInPushLink() {
  const { data: me } = useMe();
  return me ? <AccountPushLink userId={me.id} /> : null;
}
function AccountIncomingNotice() {
  const { data: me } = useMe();
  return me ? <IncomingNotice key={me.id} userId={me.id} /> : null;
}
