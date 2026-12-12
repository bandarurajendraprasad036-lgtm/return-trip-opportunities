import { describe, expect, it } from 'vitest';
import { FREE_WORK_FIRST_MATCHES, JOB_CATEGORIES_TE, SERVICE_CATEGORIES_TE, freeWorkCategory, freeWorkMatch, freeWorkNames, sectionCategories } from '@/lib/free-work';

describe('four free home work boxes', () => {
  it('keeps jobs and services as separate lists', () => {
    expect([...JOB_CATEGORIES_TE]).toEqual(['సెక్యూరిటీ గార్డు', 'సాఫ్ట్వేర్ ఇంజనీర్', 'షాప్ కీపర్', 'శాశ్వత డ్రైవర్', 'టీచర్', 'ఆఫీస్ స్టాఫ్']);
    expect([...SERVICE_CATEGORIES_TE]).toEqual(['ప్లంబర్', 'ఎలక్ట్రీషియన్', 'ఏసీ మెకానిక్', 'కార్పెంటర్', 'మేసన్', 'వెల్డర్', 'వాటర్ ప్రూఫింగ్', 'హౌస్ క్లీనింగ్']);
    const jobKeys = new Set(sectionCategories('work-wanted').map(freeWorkCategory));
    expect(sectionCategories('service-providers').some(name => jobKeys.has(freeWorkCategory(name)))).toBe(false);
  });
  it('adds new occupations without repeating an existing one', () => {
    const names = freeWorkNames([{ name: 'plumber' }, { name: 'వంట పని' }], 'service-providers');
    expect(names).toHaveLength(9); expect(names).toContain('వంట పని');
  });
  it('matches opposite work in the same town and occupation', () => {
    const a = { section: 'work-wanted' as const, category: 'టీచర్', area: 'చిత్తూరు' };
    expect(freeWorkMatch(a, { section: 'work-offered', category: 'teacher', area: 'చిత్తూరు' })).toBe(true);
    expect(freeWorkMatch(a, { section: 'work-offered', category: 'driver', area: 'చిత్తూరు' })).toBe(false);
    expect(freeWorkMatch(a, { section: 'work-offered', category: 'teacher', area: 'తిరుపతి' })).toBe(false);
  });
  it('lets "Anywhere" match every town', () => {
    const a = { section: 'work-wanted' as const, category: 'టీచర్', area: 'ఎక్కడైనా / ' };
    expect(freeWorkMatch(a, { section: 'work-offered', category: 'teacher', area: 'తిరుపతి' })).toBe(true);
  });
  it('keeps the first five genuine matches', () => { expect(FREE_WORK_FIRST_MATCHES).toBe(5); });
});
