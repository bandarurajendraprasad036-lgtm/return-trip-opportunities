import { ADMIN_DISPLAY_NAME, isAdminNumber } from '@/lib/phone';
import { Phone } from 'lucide-react';

/** One of the first 3 providers in a category: name and number shown openly, with a tap-to-call link. */
export function VisibleProvider({ name, phone }: { name: string; phone: string }) {
  if (isAdminNumber(phone)) return <div className="flex min-w-0 shrink-0 basis-36 flex-col gap-1"><p className="break-words font-bold">{ADMIN_DISPLAY_NAME}</p></div>;
  return (
    <div className="flex min-w-0 shrink-0 basis-36 flex-col gap-1">
      <p translate="no" className="break-words font-bold">{name}</p>
      <a
        href={`tel:+91${phone}`}
        translate="no"
        className="inline-flex min-h-10 items-center gap-1 self-start rounded-md border border-primary px-2 font-bold text-primary"
        aria-label={`${name} కి కాల్ చేయండి ${phone}`}
      >
        <Phone aria-hidden="true" className="size-4" />
        {phone}
      </a>
    </div>
  );
}
