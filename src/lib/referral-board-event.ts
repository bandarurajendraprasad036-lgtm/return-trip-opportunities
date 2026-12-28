/** Opens the full referral dhamaka board behind the small home box (see HomeQuickTiles). */
export const OPEN_REFERRAL_BOARD = 'gayatri:open-referral-board';
export const openReferralBoard = () => window.dispatchEvent(new Event(OPEN_REFERRAL_BOARD));
