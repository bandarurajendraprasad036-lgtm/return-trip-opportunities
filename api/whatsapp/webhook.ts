// `/api/whatsapp/webhook`: the address saved in Authkey's incoming webhook. Same handler as `/api/whatsapp-webhook`.
// The `.js` extension is required: Vercel runs these functions as plain ES modules.
export { default } from '../whatsapp-webhook.js';
