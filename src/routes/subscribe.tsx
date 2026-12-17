import { createFileRoute, redirect } from '@tanstack/react-router';

/**
 * Subscription link from WhatsApp (https://www.gayatrione.com/subscribe?phone=9XXXXXXXXX): opens the plans and
 * payment page. The number in the link is not trusted for anything; payment happens on the signed-in account.
 */
export const Route = createFileRoute('/subscribe')({
  beforeLoad: () => { throw redirect({ to: '/payment', replace: true }); },
});
