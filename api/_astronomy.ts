import { createRequire } from 'node:module';
import type * as AstronomyEngine from 'astronomy-engine';

// The package's ESM file (`esm/astronomy.js`) has no "type": "module" of its own, so Vercel's function runtime loads
// it as CommonJS and every function importing it crashed (FUNCTION_INVOCATION_FAILED). Its CommonJS build loads cleanly.
// The website build swaps this file for src/lib/astronomy-esm.ts (see vite.config.ts), since browsers have no `require`.
export const Astronomy = createRequire(import.meta.url)('astronomy-engine') as typeof AstronomyEngine;
