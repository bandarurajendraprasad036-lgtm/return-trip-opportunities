// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { VitePWA } from "vite-plugin-pwa";
import { loadEnv } from "vite";

// The owner's Supabase project (connected through the Vercel Supabase integration) is the only
// backend. Its NEXT_PUBLIC_* variables win over stale VITE_*/Lovable values left in .env files or
// older Vercel settings, so browser and server code always talk to the same database.
// Only public browser values are copied into VITE_*; the service-role key stays server-only.
const fileEnv = loadEnv(process.env["NODE_ENV"] === "production" ? "production" : "development", process.cwd(), "");
const pick = (...names: string[]) => names.map(name => process.env[name] || fileEnv[name]).find(Boolean);
const ownSupabaseUrl = pick("NEXT_PUBLIC_SUPABASE_URL");
const ownSupabaseKey = pick("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "NEXT_PUBLIC_SUPABASE_ANON_KEY");
if (ownSupabaseUrl && ownSupabaseKey) {
  const projectId = new URL(ownSupabaseUrl).hostname.split(".")[0] ?? "";
  process.env["VITE_SUPABASE_URL"] = ownSupabaseUrl;
  process.env["VITE_SUPABASE_PUBLISHABLE_KEY"] = ownSupabaseKey;
  process.env["VITE_SUPABASE_PROJECT_ID"] = projectId;
  process.env["SUPABASE_URL"] = ownSupabaseUrl;
  process.env["SUPABASE_PUBLISHABLE_KEY"] = ownSupabaseKey;
  const devRedirect = process.env["NODE_ENV"] === "production" ? undefined : pick("NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL");
  if (devRedirect) process.env["VITE_DEV_SUPABASE_REDIRECT_URL"] = devRedirect;
  const serviceKey = pick("SUPABASE_SERVICE_ROLE_KEY");
  if (serviceKey) process.env["SUPABASE_SERVICE_ROLE_KEY"] = serviceKey;
}

export default defineConfig({
  vite: {
    // v0 preview sandboxes get new sb-*.vercel.run / *.v0.build hostnames per session.
    server: { allowedHosts: ["sb-7bk7gy3k8v9l.vercel.run", ".vercel.run", ".v0.build"] },
    // Vite 8 targets Chrome 111+ by default; Windows 8.1 cannot run newer than Chrome 109, so compile JS and CSS down.
    build: { target: ["chrome100", "edge100", "firefox100", "safari15"], cssTarget: ["chrome100", "edge100", "firefox100", "safari15"] },
    plugins: [{
      name: 'gayatri-localized-jsx',
      enforce: 'pre',
      transform(code, id) {
        if (!id.includes('/src/') || !id.split('?')[0]?.endsWith('.tsx') || id.includes('/lib/localized-') || id.includes('/test/')) return;
        const localizedCode = code.replace(/from\s+['"]sonner['"]/g, "from '@/lib/localized-toast'");
        return { code: `/** @jsxImportSource /src/lib/localized */\n${localizedCode}`, map: null };
      },
      resolveId(id) {
        if (id === '/src/lib/localized/jsx-runtime' || id === '/src/lib/localized/jsx-dev-runtime') return `${process.cwd()}/src/lib/localized-jsx.tsx`;
        return null;
      },
    }, VitePWA({
      strategies: "generateSW",
      filename: "sw.js",
      registerType: "autoUpdate",
      injectRegister: null,
      manifest: false,
      devOptions: { enabled: false },
      includeAssets: ["offline.html", "icon-192.png", "icon-512.png", "icon-maskable-512.png", "apple-touch-icon.png"],
      workbox: {
        globPatterns: ["**/*.{js,css,png,jpg,woff2}"],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallback: null,
        runtimeCaching: [{
          urlPattern: ({ request, url }) => request.mode === "navigate" && url.origin === self.location.origin && !url.pathname.startsWith("/~oauth") && ["/", "/auth", "/feed"].includes(url.pathname),
          handler: "NetworkFirst",
          options: { cacheName: "gayatri-public-pages", networkTimeoutSeconds: 4, expiration: { maxEntries: 8, maxAgeSeconds: 86400 }, precacheFallback: { fallbackURL: "/offline.html" } },
        }],
      },
    })],
  },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
