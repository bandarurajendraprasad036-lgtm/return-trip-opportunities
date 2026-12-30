import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_GEMINI_MODEL, geminiModel, geminiModelId } from '../../api/_gemini';

const saved = { key: process.env['GEMINI_API_KEY'], alt: process.env['GOOGLE_GENERATIVE_AI_API_KEY'], model: process.env['GEMINI_MODEL'] };
const restore = (name: string, value: string | undefined) => { if (value === undefined) delete process.env[name]; else process.env[name] = value; };
afterEach(() => { restore('GEMINI_API_KEY', saved.key); restore('GOOGLE_GENERATIVE_AI_API_KEY', saved.alt); restore('GEMINI_MODEL', saved.model); });

describe('AI జాతకం and AI chat use our own Gemini key, not the AI Gateway', () => {
  it('no AI జాతకం / chat call passes a Gateway model string any more', () => {
    for (const file of ['api/_horoscope.ts', 'api/_rashi.ts', 'src/lib/assistant.functions.ts', 'src/lib/family-assistant.functions.ts']) {
      const source = readFileSync(file, 'utf8');
      expect(source, file).not.toMatch(/['"]google\/gemini/);
      expect(source, file).toMatch(/geminiModel\(\)|horoscopeModel\(\)|assistantModel\(\)/);
    }
  });

  it('uses GEMINI_API_KEY, falls back to GOOGLE_GENERATIVE_AI_API_KEY, and fails clearly without a key', () => {
    delete process.env['GEMINI_MODEL'];
    process.env['GEMINI_API_KEY'] = 'test-key';
    expect(geminiModel().modelId).toBe(DEFAULT_GEMINI_MODEL);
    delete process.env['GEMINI_API_KEY'];
    process.env['GOOGLE_GENERATIVE_AI_API_KEY'] = 'other-key';
    expect(geminiModel().provider).toContain('google');
    delete process.env['GOOGLE_GENERATIVE_AI_API_KEY'];
    expect(() => geminiModel()).toThrow('GEMINI_API_KEY is not set');
  });

  it('GEMINI_MODEL can switch the model without a code change', () => {
    process.env['GEMINI_MODEL'] = 'google/gemini-flash-latest';
    expect(geminiModelId()).toBe('gemini-flash-latest');
    delete process.env['GEMINI_MODEL'];
    expect(geminiModelId()).toBe('gemini-3.5-flash');
  });
});
