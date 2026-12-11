/** App-shell caching is never registered in development or editor previews. */
export function isOfflinePreview(hostname: string, inFrame: boolean, production: boolean, disabled: boolean) {
  const host = hostname.toLowerCase();
  // v0 workspaces and Vercel preview deployments must never keep a stale cached app shell.
  return !production || inFrame || disabled ||
    ["v0.build", "vercel.run", "vercel.app", "vusercontent.net"].some(domain => host === domain || host.endsWith(`.${domain}`));
}

export async function setupOfflineSupport() {
  if (!("serviceWorker" in navigator)) return;
  const refused = isOfflinePreview(window.location.hostname, window.self !== window.top, import.meta.env.PROD, new URLSearchParams(window.location.search).get("sw") === "off");
  if (refused) {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(registrations.filter(registration => [registration.active, registration.waiting, registration.installing].some(worker => worker && new URL(worker.scriptURL).pathname === "/sw.js")).map(registration => registration.unregister()));
    return;
  }
  const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  await registration.update();
}
