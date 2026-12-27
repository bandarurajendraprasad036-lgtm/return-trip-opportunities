/** GAYATRI1 / gayatri1 / GAYATRIONE, any letter case, spaces ignored. Server-only so the browser never ships it. */
export const isFreeCode = (code: string) => ['GAYATRI1', 'GAYATRIONE'].includes(code.replace(/\s+/g, '').toUpperCase());
