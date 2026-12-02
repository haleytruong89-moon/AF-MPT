import { describe, it, expect } from 'vitest';
import { validateKR, krProgress, sharesValid, latestCheckIn, newKrId, mergeKrStatus, checkInDateError, checkInMaxDate, voidCheckInList, suggestSplit, roundShares, krCp } from '../../src/keyResults.js';

const ci = (date, value, byUid = 'u1') => ({ id: `c_${date}`, date, value, note: '', byUid });
const kr = (over = {}) => ({
  id: 'kr_1', year: 2027, name: 'Close in 5 days', ownerUid: 'u1', unit: 'days', baseline: 10, target: 5,
  direction: 'down', checkIns: [], status: null, functionKeys: ['P-01'], workstreamIds: [], creditPool: 20,
  outcome: null, archived: false, ...over,
});

describe('krProgress', () => {
  it('no check-in -> null', () => {
    expect(krProgress(kr())).toBeNull();
  });
  it('down: 10 -> 5, latest 7 = 60%', () => {
    expect(krProgress(kr({ checkIns: [ci('2027-02-01', 7)] }))).toBe(60);
  });
  it('up: 0 -> 200, latest by date (not list order) wins', () => {
    const k = kr({ direction: 'up', baseline: 0, target: 200, checkIns: [ci('2027-03-01', 50), ci('2027-01-01', 190)] });
    expect(krProgress(k)).toBe(25);
  });
  it('clamps to 0..100 and rounds to 1 decimal', () => {
    expect(krProgress(kr({ direction: 'up', baseline: 0, target: 3, checkIns: [ci('2027-01-01', 1)] }))).toBe(33.3);
    expect(krProgress(kr({ checkIns: [ci('2027-01-01', 2)] }))).toBe(100);
    expect(krProgress(kr({ checkIns: [ci('2027-01-01', 12)] }))).toBe(0);
  });
  it('target = baseline: 100 when reached in the direction, else 0', () => {
    expect(krProgress(kr({ direction: 'up', baseline: 5, target: 5, checkIns: [ci('2027-01-01', 5)] }))).toBe(100);
    expect(krProgress(kr({ direction: 'up', baseline: 5, target: 5, checkIns: [ci('2027-01-01', 4)] }))).toBe(0);
    expect(krProgress(kr({ direction: 'down', baseline: 5, target: 5, checkIns: [ci('2027-01-01', 4)] }))).toBe(100);
  });
  it('same date: the entry added last wins', () => {
    expect(latestCheckIn(kr({ checkIns: [ci('2027-01-01', 9), ci('2027-01-01', 6)] })).value).toBe(6);
  });
});

describe('validateKR', () => {
  it('valid KR -> null', () => {
    expect(validateKR(kr())).toBeNull();
    expect(validateKR(kr({ status: 'at_risk', outcome: 'met', checkIns: [ci('2027-01-01', 8)] }))).toBeNull();
  });
  it('refuses missing name, owner, bad year, non-numbers, wrong direction vs target', () => {
    expect(validateKR(kr({ name: '  ' }))).toMatch(/name/);
    expect(validateKR(kr({ ownerUid: '' }))).toMatch(/owner/);
    expect(validateKR(kr({ year: 1999 }))).toMatch(/year/);
    expect(validateKR(kr({ year: '2027' }))).toMatch(/year/);
    expect(validateKR(kr({ target: 'x' }))).toMatch(/Target/);
    expect(validateKR(kr({ direction: 'sideways' }))).toMatch(/Direction/);
    expect(validateKR(kr({ direction: 'down', target: 20 }))).toMatch(/below/);
    expect(validateKR(kr({ direction: 'up', target: 1 }))).toMatch(/above/);
    expect(validateKR(kr({ creditPool: -1 }))).toMatch(/Credit/);
    expect(validateKR(kr({ status: 'great' }))).toMatch(/status/);
    expect(validateKR(kr({ outcome: 'partial' }))).toMatch(/outcome/);
    expect(validateKR(kr({ checkIns: [{ date: '2027-01-01', value: 'x', byUid: 'u1' }] }))).toMatch(/check-in/);
  });
});

describe('sharesValid', () => {
  it('sum 100 within 0.01', () => {
    expect(sharesValid({ a: 50, b: 50 })).toBe(true);
    expect(sharesValid({ a: 33.3, b: 33.3, c: 33.3 })).toBe(false);
    expect(sharesValid({ a: 33.334, b: 33.333, c: 33.333 })).toBe(true);
    expect(sharesValid({ a: 100, b: 0 })).toBe(true);
  });
  it('refuses empty, negative, non-number, wrong sum', () => {
    expect(sharesValid({})).toBe(false);
    expect(sharesValid(null)).toBe(false);
    expect(sharesValid({ a: 110, b: -10 })).toBe(false);
    expect(sharesValid({ a: '100' })).toBe(false);
    expect(sharesValid({ a: 60, b: 30 })).toBe(false);
  });
});

describe('newKrId', () => {
  it('kr_ prefix, stable format', () => {
    expect(newKrId(0, () => 0)).toBe('kr_00000');
    expect(newKrId()).toMatch(/^kr_[0-9a-z]+$/);
  });
});

describe('mergeKrStatus', () => {
  it('keeps the server status when the form did not change it', () => {
    expect(mergeKrStatus('at_risk', 'on_track', 'on_track')).toBe('at_risk');
    expect(mergeKrStatus('off_track', null, null)).toBe('off_track');
    expect(mergeKrStatus(undefined, null, undefined)).toBe(null);
  });
  it('writes the form status when the form changed it', () => {
    expect(mergeKrStatus('at_risk', 'off_track', 'on_track')).toBe('off_track');
    expect(mergeKrStatus('at_risk', null, 'on_track')).toBe(null);
    expect(mergeKrStatus(undefined, 'on_track', null)).toBe('on_track');
  });
  it('no base known: the form status is written', () => {
    expect(mergeKrStatus('at_risk', 'on_track', undefined)).toBe('on_track');
  });
});

describe('fix wave: voided check-ins and date bounds', () => {
  it('latestCheckIn and krProgress ignore voided entries', () => {
    const k = kr({ checkIns: [ci('2027-02-01', 8), { ...ci('2072-02-01', 5), voided: true }] });
    expect(latestCheckIn(k).value).toBe(8);
    expect(krProgress(k)).toBe(40);
    expect(krProgress(kr({ checkIns: [{ ...ci('2027-02-01', 5), voided: true }] }))).toBeNull();
  });
  it('checkInDateError: format, year, not in the future', () => {
    expect(checkInDateError('2027-03-01', 2027, '2027-06-01')).toBeNull();
    expect(checkInDateError('', 2027, '2027-06-01')).toMatch(/Choose/);
    expect(checkInDateError('2072-02-01', 2027, '2027-06-01')).toMatch(/in 2027/);
    expect(checkInDateError('2027-07-01', 2027, '2027-06-01')).toMatch(/future/);
  });
  it('checkInMaxDate: today, capped at 31 Dec of the KR year', () => {
    expect(checkInMaxDate(2027, '2027-06-01')).toBe('2027-06-01');
    expect(checkInMaxDate(2026, '2027-06-01')).toBe('2026-12-31');
  });
  it('voidCheckInList marks one entry; missing or already voided -> null', () => {
    const list = [ci('2027-01-01', 9), { ...ci('2027-02-01', 8), id: 'x' }];
    const out = voidCheckInList(list, 'x');
    expect(out[1]).toMatchObject({ id: 'x', voided: true });
    expect(out[0]).toBe(list[0]);
    expect(list[1].voided).toBeUndefined();
    expect(voidCheckInList(out, 'x')).toBeNull();
    expect(voidCheckInList(list, 'nope')).toBeNull();
  });
});

describe('suggestSplit (Task 5)', () => {
  const uids = { An: 'uA', Binh: 'uB', Chi: 'uC' };
  const uidOf = (n) => uids[n] || null;
  const task = (id, pic, over = {}) => ({ id, name: `Task ${id}`, pic, status: 'Completed', ...over });
  const opProject = (tasks, over = {}) => ({
    id: 'op27', name: 'AF 2027 Operation', kind: 'operation', year: 2027,
    programs: [
      { id: 'pg1', name: 'GL', functionKey: 'P-01', workstreams: [{ id: 'ws1', name: 'Close', tasks }] },
      { id: 'pg2', name: 'Tax', functionKey: 'P-02', workstreams: [{ id: 'ws2', name: 'VAT', tasks: [task('x', 'Chi', { estHours: 50 })] }] },
    ],
    ...over,
  });
  const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);

  it('hours 6 and 2 -> 75 / 25', () => {
    const r = suggestSplit(kr(), { op27: opProject([task('t1', 'An', { estHours: 6 }), task('t2', 'Binh', { estHours: 2 })]) }, { uidOf });
    expect(r.reason).toBeNull();
    expect(r.shares).toEqual({ uA: 75, uB: 25 });
    expect(r.basis.map((b) => [b.taskId, b.weight])).toEqual([['t1', 6], ['t2', 2]]);
  });

  it('a task with contributors uses creditSharesOf; missing hours weigh 1', () => {
    const t = task('t1', 'An', { creditShares: { An: 70, Binh: 30 } });
    const r = suggestSplit(kr(), [opProject([t, task('t2', 'Binh')])], { uidOf });
    // weights: An 0.7, Binh 0.3 + 1 = 1.3 of 2
    expect(r.shares).toEqual({ uA: 35, uB: 65 });
    expect(r.basis[0].people).toEqual({ uA: 70, uB: 30 });
  });

  it('no qualifying task -> empty shares with the reason', () => {
    const open = task('t1', 'An', { status: 'In Progress', estHours: 4 });
    const projects = [
      opProject([open]),
      opProject([task('t2', 'An')], { id: 'op26', year: 2026 }),
      opProject([task('t3', 'An')], { id: 'chg', kind: 'change' }),
      opProject([task('t4', 'An')], { id: 'del', deletedAt: '2027-01-01' }),
    ];
    expect(suggestSplit(kr(), projects, { uidOf })).toEqual({ shares: {}, basis: [], unmapped: [], reason: 'no-tasks' });
  });

  it('workstreamIds are honoured when set; other functions are not counted', () => {
    const r = suggestSplit(kr({ functionKeys: [], workstreamIds: ['ws2'] }), [opProject([task('t1', 'An')])], { uidOf });
    expect(r.shares).toEqual({ uC: 100 });
  });

  it('people without a uid are listed as unmapped and excluded', () => {
    const r = suggestSplit(kr(), [opProject([task('t1', 'An', { estHours: 3 }), task('t2', 'Ghost', { estHours: 1 })])], { uidOf });
    expect(r.shares).toEqual({ uA: 100 });
    expect(r.unmapped).toEqual([{ name: 'Ghost', weight: 1 }]);
    const only = suggestSplit(kr(), [opProject([task('t2', 'Ghost')])], { uidOf });
    expect(only.reason).toBe('unmapped');
    expect(only.shares).toEqual({});
  });

  it('two names of one person (same uid) add up', () => {
    const r = suggestSplit(kr(), [opProject([task('t1', 'An'), task('t2', 'an.alias')])], { uidOf: (n) => (n === 'an.alias' ? 'uA' : uidOf(n)) });
    expect(r.shares).toEqual({ uA: 100 });
  });

  it('rounding to 0.1 sums to exactly 100 (thirds, sevenths)', () => {
    const three = suggestSplit(kr(), [opProject([task('t1', 'An'), task('t2', 'Binh'), task('t3', 'Chi')])], { uidOf });
    expect(three.shares).toEqual({ uA: 33.4, uB: 33.3, uC: 33.3 });
    expect(Math.round(sum(three.shares) * 10)).toBe(1000);
    const w = { a: 1, b: 1, c: 1, d: 1, e: 1, f: 1, g: 1 };
    const s7 = roundShares(w);
    expect(Math.round(sum(s7) * 10)).toBe(1000);
    expect(sharesValid(s7)).toBe(true);
    expect(Object.values(s7).every((v) => Number.isInteger(Math.round(v * 10)) && Math.abs(v * 10 - Math.round(v * 10)) < 1e-9)).toBe(true);
  });

  it('roundShares ignores zero / bad weights and never returns NaN', () => {
    expect(roundShares({})).toEqual({});
    expect(roundShares({ a: 0, b: NaN })).toEqual({});
    expect(roundShares({ a: 2, b: 0 })).toEqual({ a: 100 });
  });

  it('krCp = pool x pct / 100, 1 decimal', () => {
    expect(krCp(20, 33.3)).toBe(6.7);
    expect(krCp(20, 75)).toBe(15);
    expect(krCp(0, 50)).toBe(0);
  });
});
