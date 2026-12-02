import { describe, it, expect } from 'vitest';
import { validateKR, krProgress, sharesValid, latestCheckIn, newKrId, mergeKrStatus, checkInDateError, checkInMaxDate, voidCheckInList } from '../../src/keyResults.js';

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
