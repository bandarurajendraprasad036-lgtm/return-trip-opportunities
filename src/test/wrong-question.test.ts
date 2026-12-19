import { describe, expect, it } from 'vitest';
import { isWrongQuestion } from '@/lib/wrong-question';

describe('admin chat wrong-question filter', () => {
  it.each([
    'CM number kavali', 'PM gari phone', 'minister number ivvandi', 'MLA contact', 'Collector office number', 'IAS officer',
    'ముఖ్యమంత్రి నంబర్', 'ప్రధానమంత్రి', 'మంత్రి గారి నంబర్', 'ఎమ్మెల్యే నంబర్', 'terrorist', 'bomb', 'ఉగ్రవాది', 'బాంబ్',
  ])('blocks "%s"', text => expect(isWrongQuestion(text)).toBe(true));

  it.each([
    'ప్లంబర్ నంబర్ కావాలి', 'electrician in Mancherial', 'lorry driver kavali 5pm', 'MP3 song', 'computer repair', 'ఆటో డ్రైవర్', 'ampm store',
  ])('allows "%s"', text => expect(isWrongQuestion(text)).toBe(false));
});
