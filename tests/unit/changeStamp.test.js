import { describe, it, expect } from 'vitest';
import { stampOf, changedSince, keepStamps } from '../../src/changeStamp.js';

// Review 03/12 R1 (ops wave 1 B): re-read on focus only projects whose stamp moved.
const ts = (ms) => ({ toMillis: () => ms });

describe('changeStamp', () => {
  it('CS-1 stamp joins updatedAt and changedAt; missing parts are empty', () => {
    expect(stampOf({ updatedAt: ts(5), changedAt: ts(9) })).toBe('5|9');
    expect(stampOf({ updatedAt: ts(5) })).toBe('5|');
    expect(stampOf({ updatedAt: '2026-12-03T00:00:00.000Z' })).toBe(`${Date.parse('2026-12-03T00:00:00.000Z')}|`);
    expect(stampOf({})).toBe('|');
    expect(stampOf(null)).toBe('|');
  });
  it('CS-2 changed = stamp moved, unknown before, or unknown now', () => {
    const prev = { a: '1|1', b: '1|1', c: '1|1' };
    const next = { a: '1|1', b: '1|2', d: '3|' };
    expect(changedSince(prev, next, ['a', 'b', 'c', 'd'])).toEqual(['b', 'c', 'd']);
  });
  it('CS-3 an empty stamp never counts as unchanged', () => {
    expect(changedSince({ a: '|' }, { a: '|' }, ['a'])).toEqual(['a']);
  });
  it('CS-4 keepStamps takes the new stamp only for projects now current', () => {
    expect(keepStamps({ a: '1|1', b: '1|1' }, { a: '1|2', b: '1|3', c: '4|' }, ['a', 'c'])).toEqual({ a: '1|2', b: '1|1', c: '4|' });
  });
});
