export const CHAT_PACKAGE_AMOUNT = 100;
export const FULL_PACKAGE_AMOUNT = 349;
export const RETURN_TRIP_PACKAGE_AMOUNT = 749;
export const VEHICLE_PACKAGE_MONTHS = 3;
export function validVehiclePackage(amount: number) {
  return amount === CHAT_PACKAGE_AMOUNT || amount === FULL_PACKAGE_AMOUNT || amount === RETURN_TRIP_PACKAGE_AMOUNT;
}
export function vehiclePackagePermissions(amount: number, approved: boolean) {
  const full = approved && (amount === FULL_PACKAGE_AMOUNT || amount === RETURN_TRIP_PACKAGE_AMOUNT);
  return { chat: approved && validVehiclePackage(amount), bell: full, identity: full, calls: full };
}
