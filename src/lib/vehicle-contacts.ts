export type VehicleContact = { id: string; source: 'listing' | 'member'; name: string; vehicle: string; phone: string | null };

export const NAMELESS_CONTACT = 'Driver / Member';

/** Village names arrive with trailing slashes or spaces from the place picker. */
export function contactTown(town: string) {
  return town.replace(/[\s/]+$/, '').trim();
}

export function displayContactName(contact: Pick<VehicleContact, 'name'>) {
  const name = contact.name.trim();
  return name && name !== NAMELESS_CONTACT ? name : 'డ్రైవర్ / మెంబర్ · Driver / Member';
}

export function contactWhatsAppUrl(phone: string) {
  return `https://wa.me/91${phone}?text=${encodeURIComponent('నమస్తే! గాయత్రి వన్ (Gayatri One) లో మీ వాహనం చూశాను. వాహనం కావాలి.')}`;
}

/** Contacts the search shows as Call / WhatsApp rows, numbers first. */
export function sortContacts(contacts: VehicleContact[]) {
  return [...contacts].sort((a, b) => Number(!a.phone) - Number(!b.phone));
}
