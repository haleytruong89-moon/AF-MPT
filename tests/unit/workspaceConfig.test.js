import { describe, it, expect, afterEach, vi } from 'vitest';
import { DEFAULT_CONFIG, configFrom, sectionError, fieldError, setCurrentConfig, currentConfig } from '../../src/workspaceConfig.js';
import { isWorkdayIso, holidaySet } from '../../src/workdays.js';
import { workingDaysSince, escalationDays } from '../../src/approvalsInbox.js';
import { workingDaysBetween, loadLevel, countLevel, capacityFor } from '../../src/loadHours.js';
import { dueDate, addWorkingDays } from '../../src/recurring.js';
import { staleDays } from '../../src/managerInbox.js';
import { rejectedCloseItem } from '../../src/myWorkItems.js';
import { buildDirectoryIndex } from '../../src/directory.js';

// Ops wave 1 E (review 03/12 S1, C1-C4).
const TET_2027 = [
  { date: '2027-02-05', label: 'Tet' }, { date: '2027-02-08', label: 'Tet' }, { date: '2027-02-09', label: 'Tet' },
  { date: '2027-02-10', label: 'Tet' }, { date: '2027-02-11', label: 'Tet' },
];
const withConfig = (raw) => setCurrentConfig(configFrom(raw));
afterEach(() => { setCurrentConfig(null); vi.restoreAllMocks(); });

describe('configFrom', () => {
  it('WC-1 nothing stored -> the defaults the code used before', () => {
    const c = configFrom(undefined);
    expect(c).toEqual({ calendar: { holidays: [] }, capacity: { ...DEFAULT_CONFIG.capacity }, workload: { ...DEFAULT_CONFIG.workload }, reminders: { ...DEFAULT_CONFIG.reminders } });
    expect(c.capacity.defaultHours).toBe(150);
    expect(c.reminders).toEqual({ escalationDays: 3, staleDays: 7, raidReviewDays: 7, rejectedKeepDays: 14, sentKeepDays: 7 });
  });

  it('WC-2 invalid values fall back per field, with a console warning', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const c = configFrom({ capacity: { defaultHours: 0 }, reminders: { escalationDays: 5, staleDays: 'x' }, workload: { hoursAmberPct: 120, hoursRedPct: 100 } });
    expect(c.capacity.defaultHours).toBe(150);
    expect(c.reminders.escalationDays).toBe(5);
    expect(c.reminders.staleDays).toBe(7);
    expect(c.workload.hoursAmberPct).toBe(80);
    expect(warn).toHaveBeenCalled();
  });

  it('WC-3 holidays: bad dates dropped, duplicates merged, sorted', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const c = configFrom({ calendar: { holidays: [{ date: '2027-02-09', label: 'b' }, { date: '2027-02-30' }, { date: '2027-02-05', label: 'a' }, { date: '2027-02-09', label: 'c' }] } });
    expect(c.calendar.holidays.map((h) => h.date)).toEqual(['2027-02-05', '2027-02-09']);
  });

  it('WC-4 sectionError / fieldError', () => {
    expect(fieldError('reminders', 'escalationDays', 3)).toBeNull();
    expect(fieldError('reminders', 'escalationDays', 3.5)).toMatch(/whole number from 1 to 30/);
    expect(sectionError('workload', { stretchedOpen: 3, overloadOpen: 6, overloadOverdue: 2, hoursAmberPct: 100, hoursRedPct: 100 })).toMatch(/amber/);
    expect(sectionError('workload', { stretchedOpen: 6, overloadOpen: 6, overloadOverdue: 2, hoursAmberPct: 80, hoursRedPct: 100 })).toMatch(/Stretched must start below/);
    expect(sectionError('calendar', { holidays: [{ date: '2027-01-01', label: 'New year' }, { date: '2027-01-01', label: 'x' }] })).toMatch(/twice/);
    expect(sectionError('calendar', { holidays: [{ date: '1/1/2027', label: '' }] })).toMatch(/not a date/);
    expect(sectionError('capacity', { defaultHours: 160 })).toBeNull();
  });
});

describe('working days with holidays (Tet 2027)', () => {
  it('WD-1 weekend and holiday are not working days', () => {
    const h = holidaySet(configFrom({ calendar: { holidays: TET_2027 } }));
    expect(isWorkdayIso('2027-02-04', h)).toBe(true);
    expect(isWorkdayIso('2027-02-05', h)).toBe(false);
    expect(isWorkdayIso('2027-02-06', h)).toBe(false);
    expect(isWorkdayIso('bad', h)).toBe(false);
  });

  it('WD-2 every consumer skips the holidays', () => {
    withConfig({ calendar: { holidays: TET_2027 } });
    // Close request sent Thu 4 Feb 2027; on Fri 12 Feb only the 12th is a working day.
    expect(workingDaysSince('2027-02-04T09:00:00', new Date(2027, 1, 12, 10))).toBe(1);
    expect(workingDaysBetween('2027-02-04', '2027-02-12')).toEqual(['2027-02-04', '2027-02-12']);
    expect(addWorkingDays('2027-02-04', 1)).toBe('2027-02-12');
    // 5th of the month after January = 5 Feb 2027 (holiday) -> next working day.
    expect(dueDate({ type: 'monthDay', monthsAfter: 1, day: 5 }, '2027-01-31')).toBe('2027-02-12');
  });

  it('WD-3 without holidays: weekends only, as before', () => {
    expect(addWorkingDays('2027-02-04', 1)).toBe('2027-02-05');
    expect(dueDate({ type: 'monthDay', monthsAfter: 1, day: 6 }, '2027-01-31')).toBe('2027-02-08');
  });
});

describe('thresholds follow Settings', () => {
  it('TH-1 reminders', () => {
    expect([escalationDays(), staleDays()]).toEqual([3, 7]);
    withConfig({ reminders: { escalationDays: 5, staleDays: 10, rejectedKeepDays: 3 } });
    expect([escalationDays(), staleDays()]).toEqual([5, 10]);
    const task = { status: 'InProgress', closeRequestHistory: [{ status: 'Rejected', requestedByUid: 'u1', decidedAt: '2027-03-01T00:00:00Z' }] };
    expect(rejectedCloseItem(task, { uid: 'u1', now: new Date('2027-03-05T00:00:00Z') })).toBeNull();
    expect(rejectedCloseItem(task, { uid: 'u1', now: new Date('2027-03-03T00:00:00Z') })).not.toBeNull();
  });

  it('TH-2 workload and capacity', () => {
    expect(countLevel({ openTasks: 6 })).toBe('overloaded');
    expect(countLevel({ openTasks: 3 })).toBe('stretched');
    withConfig({ workload: { stretchedOpen: 5, overloadOpen: 8, overloadOverdue: 3, hoursAmberPct: 70, hoursRedPct: 110 }, capacity: { defaultHours: 120 } });
    expect(countLevel({ openTasks: 4 })).toBe('balanced');
    expect(countLevel({ openTasks: 6 })).toBe('stretched');
    expect(countLevel({ overdueTasks: 3 })).toBe('overloaded');
    expect(loadLevel({ hours: 130, capacity: 120 })).toBe('stretched');
    expect(loadLevel({ hours: 133, capacity: 120 })).toBe('overloaded');
    expect(loadLevel({ hours: 84, capacity: 120 })).toBe('stretched');
    expect(capacityFor(buildDirectoryIndex([{ email: 'a@smartosc.com', displayName: 'A' }]), 'a@smartosc.com')).toBe(120);
    expect(currentConfig().capacity.defaultHours).toBe(120);
  });
});
