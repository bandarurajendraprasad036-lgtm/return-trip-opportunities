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
import { useEffect, useState, type ReactNode } from "react";

import { Toaster } from "@/components/ui/sonner";
import { Analytics } from "@vercel/analytics/react";
import { supabase } from "@/integrations/supabase/client";
import appCss from "../styles.css?url";
import { setupOfflineSupport } from "@/lib/offline";
import { INSTALL_CAPTURE_SCRIPT } from "@/lib/install-prompt";
import { PushSoundSync } from '@/components/PushSoundSync';
import { AccountBlockGate } from '@/components/AccountBlockGate';
import { restoreLanguage } from '@/lib/language';
import { ProfileAccessGate } from '@/components/TopProfileBox';
import { useMe } from '@/lib/session';
import { IncomingNotice } from '@/components/IncomingNotice';
import { LiveShareKeeper } from '@/components/LiveTracking';
import { AccountPushLink } from '@/components/AccountPushLink';
import { BellAllowReminder } from '@/components/BellAllowReminder';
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
      { name: "viewport", content: "width=device-width, initial-scale=1, interactive-widget=resizes-content" },
      { name: "theme-color", content: "#000000" },
      { title: "గాయత్రి వన్ · Gayatri One" },
      { name: "description", content: "గాయత్రి వన్ · Gayatri One — Jobs and return vehicle trips near you — Telugu + English." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/favicon.png", type: "image/png" },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "preconnect", href: "https://googleapis.com" },
      { rel: "preconnect", href: "https://gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://googleapis.com",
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
        <script dangerouslySetInnerHTML={{ __html: INSTALL_CAPTURE_SCRIPT }} />
        <HeadContent />
      </head>
      <body>
        {children}
        <Analytics />
        <Scripts />
      </body>
    </html>
  );
}
type PolicyType = "contact" | "privacy" | "terms" | "refund" | null;

function CompliancePolicyFooter() {
  const [activePolicy, setActivePolicy] = useState<PolicyType>(null);

  return (
    <>
      <footer className="mt-8 border-t border-slate-200 bg-slate-50 px-4 py-6 text-center text-xs text-slate-600">
        <div className="mx-auto max-w-3xl space-y-3">
          <div className="font-semibold text-slate-800">
            Gayatri One (Return Connect) — Local Service, Vehicle &amp; Business Directory
          </div>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 font-medium text-blue-700">
            <button type="button" onClick={() => setActivePolicy("contact")} className="underline hover:text-blue-900">
              Contact Us
            </button>
            <span>•</span>
            <button type="button" onClick={() => setActivePolicy("privacy")} className="underline hover:text-blue-900">
              Privacy Policy
            </button>
            <span>•</span>
            <button type="button" onClick={() => setActivePolicy("terms")} className="underline hover:text-blue-900">
              Terms &amp; Conditions
            </button>
            <span>•</span>
            <button type="button" onClick={() => setActivePolicy("refund")} className="underline hover:text-blue-900">
              Refund &amp; Cancellation Policy
            </button>
          </div>
          <p className="text-[11px] text-slate-500">
            © {new Date().getFullYear()} Gayatri One · Mancherial, Telangana, India. All rights reserved.
          </p>
        </div>
      </footer>

      {activePolicy && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setActivePolicy(null)}
        >
          <div
            className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-5 text-left text-sm text-slate-800 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between border-b pb-2">
              <h3 className="text-base font-bold text-slate-900">
                {activePolicy === "contact" && "Contact Us"}
                {activePolicy === "privacy" && "Privacy Policy"}
                {activePolicy === "terms" && "Terms & Conditions"}
                {activePolicy === "refund" && "Refund & Cancellation Policy"}
              </h3>
              <button
                type="button"
                onClick={() => setActivePolicy(null)}
                className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200"
              >
                ✕ Close
              </button>
            </div>

            {activePolicy === "contact" && (
              <div className="space-y-2 text-xs leading-relaxed text-slate-700">
                <p><strong>Business Name:</strong> Gayatri One (Return Connect)</p>
                <p><strong>Proprietor / Owner:</strong> Rajendra Prasad Bandaru</p>
                <p><strong>Registered Address:</strong> Mancherial, Telangana, India - 504208</p>
                <p><strong>Phone / WhatsApp Support:</strong> +91 9032436036</p>
                <p><strong>Website:</strong> https://gayatrione.com</p>
                <p><strong>Support Hours:</strong> Monday – Sunday, 9:00 AM to 8:00 PM IST</p>
              </div>
            )}

            {activePolicy === "privacy" && (
              <div className="space-y-2 text-xs leading-relaxed text-slate-700">
                <p>
                  Gayatri One respects your privacy. This Privacy Policy describes how we collect, use, and protect your information when you use www.gayatrione.com.
                </p>
                <p>
                  <strong>1. Information Collected:</strong> We collect mobile numbers, names, business/service categories, and city/village details provided voluntarily for directory listings, return vehicle alerts, and subscription memberships.
                </p>
                <p>
                  <strong>2. Use of Information:</strong> Information is used strictly to display verified local service listings, send service notifications/OTPs, and manage active subscriptions. We never sell or rent user data to third parties.
                </p>
                <p>
                  <strong>3. Payment Security:</strong> Online payments are processed securely through authorized payment gateways (such as Razorpay). We do not store card or UPI PIN credentials on our servers.
                </p>
              </div>
            )}

            {activePolicy === "terms" && (
              <div className="space-y-2 text-xs leading-relaxed text-slate-700">
                <p>
                  Welcome to Gayatri One (www.gayatrione.com). By accessing or using our platform, you agree to comply with these Terms &amp; Conditions.
                </p>
                <p>
                  <strong>1. Directory &amp; Lead Service:</strong> Gayatri One acts as a local information directory and lead-connection platform for goods vehicles, local technicians, and jobs. Users are advised to verify details independently before entering into direct service agreements.
                </p>
                <p>
                  <strong>2. Subscription Plans:</strong> Paid subscription plans (such as ₹99, ₹349, or ₹749 plans) provide priority directory listing, lead alerts, and promotional visibility for the selected validity period.
                </p>
                <p>
                  <strong>3. Community Engagement:</strong> Any sports or community polls hosted on the site are strictly for free, friendly fan engagement with no entry fees, betting, or cash wagering.
                </p>
              </div>
            )}

            {activePolicy === "refund" && (
              <div className="space-y-2 text-xs leading-relaxed text-slate-700">
                <p>
                  <strong>1. No Refund After Activation:</strong> Gayatri One offers digital directory listing and notification subscription plans. Once a subscription plan is activated on your account, the fee is generally non-refundable.
                </p>
                <p>
                  <strong>2. Cancellation Policy:</strong> Users may choose not to renew their subscription at the end of the active validity period. No automatic recurring deductions are charged without user consent.
                </p>
                <p>
                  <strong>3. Failed or Duplicate Transactions:</strong> In case of duplicate payment, technical error, or non-activation of service within 24 hours of successful payment, users can contact us at +91 9032436036. Approved refunds will be credited back to the original payment method within 5–7 business days.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </>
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
      <SignedInPushLink />
      <PageReturnControls />
      <AccountBlockGate>
        <ProfileAccessGate>
          <Outlet />
          <CompliancePolicyFooter />
        </ProfileAccessGate>
        <PushSoundSync />
        <Referral />
        <DailyInvitePrompt />
        <ExistingNumberPrompt />
        <MobileNumberGate />
      </AccountBlockGate>
      <AccountIncomingNotice />
      <SubscriptionActionGate />
      <Toaster position="top-center" richColors />
      <WelcomeGreeting />
    </QueryClientProvider>
  );
}

function SignedInPushLink() {
  const { data: me } = useMe();
  return me ? <><AccountPushLink userId={me.id} /><BellAllowReminder userId={me.id} /></> : null;
}

function AccountIncomingNotice() {
  const { data: me } = useMe();
  return me ? <><IncomingNotice key={me.id} userId={me.id} /><LiveShareKeeper key={`share-${me.id}`} /></> : null;
}
