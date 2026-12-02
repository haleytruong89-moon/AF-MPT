import { describe, it, expect } from 'vitest';
import { DEFAULT_CAPACITY_HOURS, workingDaysBetween, hoursByMonth, personHours, loadLevel, currentMonthVN, normCapacity, parseCapacityInput, capacityFor, hoursLabel, worseLevel, countLevel, personLevel } from '../../src/loadHours.js';

const proj = (tasks, actionItems = []) => ({ id: 'p1', programs: [{ id: 'pg', workstreams: [{ id: 'ws', tasks }] }], actionItems });

describe('workingDaysBetween', () => {
  it('lists Mon-Fri days inclusive', () => {
    const d = workingDaysBetween('2027-01-25', '2027-02-05');
    expect(d).toHaveLength(10);
    expect(d[0]).toBe('2027-01-25');
    expect(d[d.length - 1]).toBe('2027-02-05');
    expect(d).not.toContain('2027-01-30');
  });
  it('is empty for a weekend-only or reversed range', () => {
    expect(workingDaysBetween('2027-01-30', '2027-01-31')).toEqual([]);
    expect(workingDaysBetween('2027-02-05', '2027-01-25')).toEqual([]);
  });
});

describe('hoursByMonth', () => {
  it('spreads hours evenly over working days across months', () => {
    expect(hoursByMonth({ estHours: 10, start: '2027-01-25', end: '2027-02-05' })).toEqual({ '2027-01': 5, '2027-02': 5 });
  });
  it('weekend-only range puts all hours on the end month', () => {
    expect(hoursByMonth({ estHours: 6, start: '2027-01-30', end: '2027-01-31' })).toEqual({ '2027-01': 6 });
  });
  it('no start puts all hours on the end month', () => {
    expect(hoursByMonth({ estHours: 8, end: '2027-03-10' })).toEqual({ '2027-03': 8 });
  });
  it('no end or estHours 0 gives nothing', () => {
    expect(hoursByMonth({ estHours: 8, start: '2027-03-01' })).toEqual({});
    expect(hoursByMonth({ estHours: 0, start: '2027-03-01', end: '2027-03-05' })).toEqual({});
    expect(hoursByMonth({ start: '2027-03-01', end: '2027-03-05' })).toEqual({});
  });
});

describe('personHours', () => {
  it('sums open tasks for the month and counts tasks without dates', () => {
    const p = proj([
      { pic: 'A', status: 'InProgress', estHours: 10, start: '2027-01-25', end: '2027-02-05' },
      { pic: 'A', status: 'Planned', estHours: 4, end: '2027-02-20' },
      { pic: 'A', status: 'Planned', estHours: 3 },
      { pic: 'A', status: 'Completed', estHours: 50, end: '2027-02-10' },
      { pic: 'A', status: 'Submitted', estHours: 50, end: '2027-02-10' },
      { pic: 'B', status: 'Planned', end: '2027-02-10' },
    ]);
    const m = personHours([p], { month: '2027-02' });
    expect(m.get('A')).toEqual({ hours: 9, tasksWithHours: 2, noDates: 1 });
    expect(m.has('B')).toBe(false);
  });
  it('groups by keyOf', () => {
    const p = proj([
      { pic: 'a', status: 'Planned', estHours: 2, end: '2027-02-01' },
      { pic: 'A', status: 'Planned', estHours: 3, end: '2027-02-02' },
    ]);
    const m = personHours([p], { month: '2027-02', keyOf: (s) => s.toLowerCase() });
    expect(m.get('a').hours).toBe(5);
  });
});

describe('loadLevel', () => {
  it('uses % of capacity', () => {
    expect(DEFAULT_CAPACITY_HOURS).toBe(140);
    expect(loadLevel({ hours: 141, capacity: 140, fallback: 'balanced' })).toBe('overloaded');
    expect(loadLevel({ hours: 140, capacity: 140, fallback: 'balanced' })).toBe('stretched');
    expect(loadLevel({ hours: 112, capacity: 140, fallback: 'balanced' })).toBe('stretched');
    expect(loadLevel({ hours: 111, capacity: 140, fallback: 'overloaded' })).toBe('balanced');
  });
  it('falls back to the count-based level with no hours', () => {
    expect(loadLevel({ hours: 0, capacity: 140, fallback: 'stretched' })).toBe('stretched');
    expect(loadLevel({ hours: 0, capacity: 140 })).toBe('balanced');
  });
  it('uses the default capacity when capacity is missing', () => {
    expect(loadLevel({ hours: 141, fallback: 'balanced' })).toBe('overloaded');
  });
});

describe('currentMonthVN', () => {
  it('uses UTC+7', () => {
    expect(currentMonthVN(new Date('2027-01-31T17:30:00Z'))).toBe('2027-02');
    expect(currentMonthVN(new Date('2027-01-31T16:30:00Z'))).toBe('2027-01');
  });
});

describe('capacity helpers', () => {
  it('normCapacity keeps integers 1..300 only', () => {
    expect(normCapacity(120)).toBe(120);
    expect(normCapacity(0)).toBeNull();
    expect(normCapacity(301)).toBeNull();
    expect(normCapacity(12.5)).toBeNull();
    expect(normCapacity('120')).toBeNull();
    expect(normCapacity(undefined)).toBeNull();
  });
  it('parseCapacityInput: empty = default, else integer 1..300', () => {
    expect(parseCapacityInput('')).toEqual({ value: null, error: null });
    expect(parseCapacityInput(' 120 ')).toEqual({ value: 120, error: null });
    expect(parseCapacityInput('0').error).toBeTruthy();
    expect(parseCapacityInput('301').error).toBeTruthy();
    expect(parseCapacityInput('7.5').error).toBeTruthy();
    expect(parseCapacityInput('abc').error).toBeTruthy();
  });
  it('capacityFor reads the directory index, default otherwise', () => {
    const index = { people: [{ id: 'a@x.com', capacityHours: 100 }, { id: 'b@x.com', capacityHours: null }] };
    expect(capacityFor(index, 'a@x.com')).toBe(100);
    expect(capacityFor(index, 'b@x.com')).toBe(140);
    expect(capacityFor(index, 'n:someone')).toBe(140);
    expect(capacityFor(null, 'a@x.com')).toBe(140);
  });
  it('hoursLabel', () => {
    expect(hoursLabel(33.96, 140)).toBe('34 / 140 h this month');
  });
});

describe('overdue tasks count now', () => {
  it('an open task that ended before the month counts all its hours in the month', () => {
    const p = proj([
      { pic: 'A', status: 'InProgress', estHours: 10, start: '2027-01-25', end: '2027-02-05' },
      { pic: 'A', status: 'Planned', estHours: 4, end: '2027-01-10' },
      { pic: 'A', status: 'Completed', estHours: 50, end: '2027-01-10' },
    ]);
    expect(personHours([p], { month: '2027-03' }).get('A')).toEqual({ hours: 14, tasksWithHours: 2, noDates: 0 });
    expect(personHours([p], { month: '2027-02' }).get('A').hours).toBe(9);
  });
});

describe('worseLevel / personLevel', () => {
  it('worseLevel picks the worse level', () => {
    expect(worseLevel('balanced', 'overloaded')).toBe('overloaded');
    expect(worseLevel('stretched', 'balanced')).toBe('stretched');
    expect(worseLevel('overloaded', 'stretched')).toBe('overloaded');
    expect(worseLevel(undefined, undefined)).toBe('balanced');
  });
  it('countLevel keeps the W3-D2 thresholds', () => {
    expect(countLevel({ openTasks: 6 })).toBe('overloaded');
    expect(countLevel({ openTasks: 1, overdueTasks: 2 })).toBe('overloaded');
    expect(countLevel({ openTasks: 3 })).toBe('stretched');
    expect(countLevel({ openTasks: 2 })).toBe('balanced');
  });
  it('mixed case: 8 open, 2 overdue, one 10 h task -> overloaded', () => {
    expect(personLevel({ openTasks: 8, overdueTasks: 2, hours: 10, capacity: 140 })).toBe('overloaded');
  });
  it('hours can raise the level above the count level', () => {
    expect(personLevel({ openTasks: 1, overdueTasks: 0, hours: 141, capacity: 140 })).toBe('overloaded');
    expect(personLevel({ openTasks: 1, overdueTasks: 0, hours: 0, capacity: 140 })).toBe('balanced');
  });
});
