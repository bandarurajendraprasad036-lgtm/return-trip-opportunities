// Current receiving address supplied by the owner (Paytm merchant); QR codes are not receipts.
export const PAYMENT_UPI = 'paytm.s58h7ik@pty';
export const PAYMENT_NAME = 'Gayatri One';

/** upi:// link that opens PhonePe / GPay / Paytm with the amount filled in, e.g. `…&am=30&cu=INR&tn=AI%20Jatakam%20365%20Days`. */
export function upiPayLink(amount: number, note = PAYMENT_NAME) {
  const field = (value: string) => encodeURIComponent(value);
  return `upi://pay?pa=${PAYMENT_UPI}&pn=${field(PAYMENT_NAME)}&am=${amount}&cu=INR&tn=${field(note)}`;
}

export function paymentDestination(amount: number, note = PAYMENT_NAME) {
  return upiPayLink(amount, note);
}
