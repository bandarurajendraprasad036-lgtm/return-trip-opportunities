import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

/** Admin panel → a member's "మా సంస్థతో చాట్" thread: the admin's own reply, shown in the member's chat window. */
export const replyToOrgChat = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ memberId: z.string().uuid(), message: z.string().trim().min(1).max(1000) }).strict().parse(input))
  .handler(async ({ data, context }) => {
    const { saveAdminReply } = await import('./org-chat.server');
    await saveAdminReply(context.userId, data.memberId, data.message);
    return { sent: true };
  });
