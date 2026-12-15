export const BULK_CONTACTS_KEY = 'bulk_contact_sync';

/** Admin master switch for picking many phone contacts at once (contact picker, .vcf upload). Off unless saved on. */
export function parseBulkContacts(value: string | null | undefined): boolean {
  try { return (JSON.parse(value ?? 'null') as { enabled?: unknown } | null)?.enabled === true; }
  catch { return false; }
}

/** Default text of the admin's WhatsApp message (send now or schedule). */
export const ADMIN_WHATSAPP_DEFAULT_MESSAGE = `నమస్కారం! 🙏

మీకు ఏది కావాలన్నా www.gayatrione.com open చేయండి.గంట కొట్టండి — 1 నిమిషం వీడియో చూడండి:
🎥 https://youtube.com/shorts/2CyZUshmrrU?si=9qq3llD4CcI_Jr9r

🔗 మా వెబ్‌సైట్ లింక్:
https://www.gayatrione.com

(ఒకవేళ మీకు ఇది నచ్చకుంటే లేదా అవసరం లేకపోతే NO అని రిప్లై ఇవ్వండి, మీకు మరోసారి ఏ msg పంపము).`;
