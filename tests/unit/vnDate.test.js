import { describe, it, expect } from 'vitest';
import { vnDate, vnYear, todayVN, currentMonthVN, currentYearVN } from '../../src/vnDate.js';
import { vnYear as vnYearCY } from '../../src/creditYears.js';
import { vnDate as vnDateXL } from '../../src/excelColumns.js';
import { currentMonthVN as cmLH } from '../../src/loadHours.js';
import { currentYearVN as cyWS } from '../../src/workStructure.js';

describe('vnDate', () => {
  it('VD-1 converts UTC instants to the Vietnam calendar date', () => {
    expect(vnDate('2026-12-02T17:30:00Z')).toBe('2026-12-03'); // 00:30 in Vietnam
    expect(vnDate('2026-12-02T16:59:59Z')).toBe('2026-12-02');
    expect(vnDate(new Date('2026-12-31T18:00:00Z'))).toBe('2027-01-01');
    expect(vnDate('2026-12-03')).toBe('2026-12-03'); // date-only strings keep their day
    expect(vnDate(null)).toBe('');
    expect(vnDate('nonsense')).toBe('');
  });
  it('VD-2 year, month and today in Vietnam', () => {
    const now = new Date('2026-12-31T18:00:00Z');
    expect(vnYear('2026-12-31T18:00:00Z')).toBe(2027);
    expect(vnYear('')).toBeNull();
    expect(todayVN(now)).toBe('2027-01-01');
    expect(currentMonthVN(now)).toBe('2027-01');
    expect(currentYearVN(now)).toBe(2027);
  });
  it('VD-3 old module exports are the same functions', () => {
    expect(vnYearCY).toBe(vnYear);
    expect(vnDateXL).toBe(vnDate);
    expect(cmLH).toBe(currentMonthVN);
    expect(cyWS).toBe(currentYearVN);
  });
});
