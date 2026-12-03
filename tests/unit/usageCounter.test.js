import { describe, it, expect, vi } from 'vitest';
import { createUsageCounter, usageLevel, USAGE_AMBER, USAGE_RED, SPARK_DAILY_READS } from '../../src/usageCounter.js';
import { activityLoadIds } from '../../src/usageCounter.js';

// Review 03/12 R1 (ops wave 1 B): approximate daily read counter, flushed with increment().
describe('usageCounter', () => {
  it('UC-1 adds reads and flushes at most every 5 minutes, per Vietnam day', async () => {
    const flush = vi.fn(async () => {});
    let now = Date.parse('2026-12-03T01:00:00Z');
    const c = createUsageCounter({ flush, now: () => now });
    c.add(10); c.add(5);
    await c.maybeFlush();
    expect(flush).toHaveBeenCalledWith('2026-12-03', 15);
    c.add(3);
    now += 60 * 1000;
    await c.maybeFlush();
    expect(flush).toHaveBeenCalledTimes(1);
    now += 5 * 60 * 1000;
    await c.maybeFlush();
    expect(flush).toHaveBeenLastCalledWith('2026-12-03', 3);
  });
  it('UC-2 flushNow sends what is pending; nothing pending = no write', async () => {
    const flush = vi.fn(async () => {});
    const c = createUsageCounter({ flush, now: () => Date.parse('2026-12-03T01:00:00Z') });
    await c.flushNow();
    expect(flush).not.toHaveBeenCalled();
    c.add(2);
    await c.flushNow();
    expect(flush).toHaveBeenCalledWith('2026-12-03', 2);
  });
  it('UC-3 a failed flush keeps the reads for the next try', async () => {
    const flush = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue();
    const c = createUsageCounter({ flush, now: () => Date.parse('2026-12-03T01:00:00Z') });
    c.add(7);
    await c.flushNow();
    await c.flushNow();
    expect(flush).toHaveBeenLastCalledWith('2026-12-03', 7);
  });
  it('UC-4 ignores non-positive or non-numeric counts', async () => {
    const flush = vi.fn(async () => {});
    const c = createUsageCounter({ flush, now: () => 0 });
    c.add(0); c.add(-3); c.add(NaN); c.add('x');
    await c.flushNow();
    expect(flush).not.toHaveBeenCalled();
  });
  it('UC-5 level against the Spark limit', () => {
    expect(SPARK_DAILY_READS).toBe(50000);
    expect(usageLevel(USAGE_AMBER - 1)).toBe('ok');
    expect(usageLevel(USAGE_AMBER)).toBe('amber');
    expect(usageLevel(USAGE_RED)).toBe('red');
  });
});

describe('activityLoadIds', () => {
  it('AW-1 one project when filtered, else the first N', () => {
    expect(activityLoadIds(['a', 'b', 'c'], 'b', 5)).toEqual(['b']);
    expect(activityLoadIds(['a', 'b', 'c', 'd', 'e', 'f'], '', 5)).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(activityLoadIds(['a', 'b'], 'zz', 5)).toEqual([]);
  });
});
