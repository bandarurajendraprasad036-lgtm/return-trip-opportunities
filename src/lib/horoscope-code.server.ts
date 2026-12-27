/** jaivaasavi / JAIVAASAVI / JaiVaasavi / "jai vaasavi": any letter case, spaces ignored. Server-only so the browser never ships it. */
export const isFreeCode = (code: string) => code.replace(/\s+/g, '').toUpperCase() === 'JAIVAASAVI';
