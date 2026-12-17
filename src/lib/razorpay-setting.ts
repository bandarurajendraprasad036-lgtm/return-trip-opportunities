export const RAZORPAY_KEY = 'razorpay_enabled';

/** Admin ON/OFF for paying through Razorpay. ON unless saved OFF. */
export function parseRazorpay(value: string | null | undefined): boolean {
  try { return (JSON.parse(value ?? 'null') as { enabled?: unknown } | null)?.enabled !== false; }
  catch { return true; }
}
