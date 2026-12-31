import { ADMIN_DISPLAY_NAME, isAdminNumber } from '@/lib/phone';
import { Link } from '@tanstack/react-router';
import { LockKeyhole, MessageCircle, Phone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { contactWhatsAppUrl, displayContactName } from '@/lib/vehicle-contacts';
import type { ContactEntry } from '@/lib/village-contacts';

/** One person with direct Call and WhatsApp, shown even when their name is missing. */
export function ContactCallRow({ contact }: { contact: ContactEntry }) {
  if (isAdminNumber(contact.phone)) return <li className="rounded-lg border bg-background p-2 font-bold">{ADMIN_DISPLAY_NAME}</li>;
  const name = displayContactName(contact);
  return <li className="flex flex-col gap-2 rounded-lg border bg-background p-2 sm:flex-row sm:items-center sm:justify-between">
    <span className="min-w-0" translate="no">
      <span className="block truncate font-bold">{name}</span>
      <span className="block truncate text-sm text-muted-foreground">{[contact.label, contact.phone].filter(Boolean).join(' · ')}</span>
    </span>
    {contact.locked
      ? <span className="flex min-h-11 shrink-0 items-center gap-1 rounded-md border border-gold px-3 text-sm font-bold"><LockKeyhole aria-hidden="true" className="size-4 text-gold" />XXXXX XXXXX · లాక్</span>
      : contact.phone
      ? <span className="flex shrink-0 gap-2">
        <Button asChild size="sm" className="min-h-11 flex-1 gap-1 sm:flex-none"><a href={`tel:+91${contact.phone}`} aria-label={`${name} కు కాల్ చేయండి`}><Phone aria-hidden="true" className="size-4" />కాల్ · Call</a></Button>
        <Button asChild size="sm" variant="outline" className="min-h-11 flex-1 gap-1 sm:flex-none"><a href={contactWhatsAppUrl(contact.phone)} target="_blank" rel="noopener noreferrer" aria-label={`${name} కు WhatsApp చేయండి`}><MessageCircle aria-hidden="true" className="size-4" />WhatsApp</a></Button>
      </span>
      : contact.source === 'member'
        ? <Button asChild size="sm" variant="outline" className="min-h-11 shrink-0"><Link to="/profile/$userId" params={{ userId: contact.id }}>చూడండి · View</Link></Button>
        : null}
  </li>;
}
