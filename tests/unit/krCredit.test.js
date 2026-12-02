import { describe, it, expect } from 'vitest';
import { krCreditFor, krUnlockedMet, krTotal, krCpShares, splitVersionCheck } from '../../src/keyResults.js';
import { yearPrecheck, yearCloseRefusal, buildYearSnapshot, reportFromSnapshot, mergeReports, krByPerson, mergeKrPerPic, myKrFromSnapshot } from '../../src/creditYearClose.js';
import { effortMatrix, effortPeople, effortTable } from '../../src/effortReport.js';

// Task 6 (plan 2026-12-02-work-structure-part3-5, R-n), hand-computed.
const kr = (o) => ({ id: 'k1', year: 2026, name: 'Close in 5 days', creditPool: 30, outcome: 'met', archived: false, ...o });
const locked = (shares) => ({ shares, sharesLocked: true, lockedAt: '2026-12-01', lockedBy: 'uO' });
const KRS = [
  kr({ id: 'k1' }), // 30 cp: uA 60% = 18, uB 40% = 12
  kr({ id: 'k2', name: 'Cash forecast', creditPool: 10 }), // 10 cp: uA 33.3% = 3.3, uC 66.7% = 6.7
  kr({ id: 'k3', name: 'Not met', outcome: 'not_met' }),
  kr({ id: 'k4', name: 'Open', outcome: null }),
  kr({ id: 'k5', name: 'Archived', archived: true }),
  kr({ id: 'k6', name: 'Other year', year: 2025 }),
  kr({ id: 'k7', name: 'Unlocked' }),
];
const SPLITS = {
  k1: locked({ uA: 60, uB: 40 }),
  k2: locked({ uA: 33.3, uC: 66.7 }),
  k3: locked({ uA: 100 }),
  k4: locked({ uA: 100 }),
  k5: locked({ uA: 100 }),
  k6: locked({ uA: 100 }),
  k7: { shares: { uA: 100 }, sharesLocked: false },
};

describe('krCreditFor (R-n)', () => {
  it('KC-1 only met, not archived, locked splits of the year; cp = pool x pct / 100, 1 decimal', () => {
    const m = krCreditFor(KRS, SPLITS, 2026);
    expect([...m.keys()].sort()).toEqual(['uA', 'uB', 'uC']);
    expect(m.get('uA')).toEqual([{ krId: 'k1', name: 'Close in 5 days', cp: 18 }, { krId: 'k2', name: 'Cash forecast', cp: 3.3 }]);
    expect(m.get('uB')).toEqual([{ krId: 'k1', name: 'Close in 5 days', cp: 12 }]);
    expect(m.get('uC')).toEqual([{ krId: 'k2', name: 'Cash forecast', cp: 6.7 }]);
    expect(krTotal(m.get('uA'))).toBe(21.3);
  });

  it('KC-2 splits as a Map; missing split, not-met KR and other years add nothing', () => {
    const m = krCreditFor(KRS, new Map([['k1', SPLITS.k1]]), 2026);
    expect([...m.keys()].sort()).toEqual(['uA', 'uB']);
    expect(krCreditFor(KRS, SPLITS, 2025).get('uA')).toEqual([{ krId: 'k6', name: 'Other year', cp: 30 }]);
    expect(krCreditFor([kr({ outcome: 'not_met' })], { k1: locked({ uA: 100 }) }, 2026).size).toBe(0);
    expect(krCreditFor([], {}, 2026).size).toBe(0);
    expect(krCreditFor(null, null, 2026).size).toBe(0);
  });

  it('KC-3 met KRs without a locked split are listed (no split, unlocked); archived / not met are not', () => {
    expect(krUnlockedMet(KRS, SPLITS, 2026)).toEqual([{ krId: 'k7', name: 'Unlocked' }]);
    expect(krUnlockedMet([kr({ id: 'k9', name: 'No split' })], {}, 2026)).toEqual([{ krId: 'k9', name: 'No split' }]);
    expect(krUnlockedMet(KRS, SPLITS, 2025)).toEqual([]);
  });
});

describe('exact KR cp totals (review M-1)', () => {
  it('KC-11 largest remainder at 0.1: the people add up to the pool', () => {
    const shares = { uA: 33.4, uB: 33.3, uC: 33.3 };
    const c20 = krCpShares(20, shares);
    expect(c20).toEqual({ uA: 6.7, uB: 6.7, uC: 6.6 });
    expect(krTotal(Object.values(c20).map((cp) => ({ cp })))).toBe(20);
    const c10 = krCpShares(10, shares);
    expect(c10).toEqual({ uA: 3.4, uB: 3.3, uC: 3.3 });
    expect(krTotal(Object.values(c10).map((cp) => ({ cp })))).toBe(10);
    const m = krCreditFor([kr({ creditPool: 20 })], { k1: locked(shares) }, 2026);
    expect(krTotal([...m.values()].flat())).toBe(20);
    expect(krCpShares(0, shares)).toEqual({ uA: 0, uB: 0, uC: 0 });
    expect(krCpShares(7, { uA: 100 })).toEqual({ uA: 7 });
  });
});

describe('split stale-write check (review M-7)', () => {
  it('KC-12 version must match what was loaded', () => {
    expect(splitVersionCheck(null, null)).toEqual({ ok: true, next: 1 });
    expect(splitVersionCheck({ shares: {} }, 0)).toEqual({ ok: true, next: 1 });
    expect(splitVersionCheck({ version: 3 }, 3)).toEqual({ ok: true, next: 4 });
    expect(splitVersionCheck({ version: 4 }, 3).ok).toBe(false);
    expect(splitVersionCheck({ version: 1 }, null).ok).toBe(false); // created in another tab
    expect(splitVersionCheck(null, 2).ok).toBe(false); // deleted in another tab
  });
});

describe('year close with KR credit', () => {
  const OP = { id: 'B', name: 'Op', weightsLocked: true, programs: [] };
  const perProject = new Map([['B', { project: OP, breakdown: [
    { picId: 'a@x', picName: 'An', taskId: 't1', taskName: 'T1', programName: 'G', workstreamName: 'W', sharePct: 100, taskCp: 5, actual: 5, projected: 5, credited: true, isProjectLead: false },
    { picId: 'd@x', picName: 'Dung', taskId: 't2', taskName: 'T2', programName: 'G', workstreamName: 'W', sharePct: 100, taskCp: 2, actual: 2, projected: 2, credited: true, isProjectLead: false },
  ] }]]);
  const uidOf = (k) => ({ 'a@x': 'uA', 'd@x': 'uD' }[k] || null);
  const personOfUid = (uid) => ({ uA: { personKey: 'a@x', name: 'An' }, uB: { personKey: 'b@x', name: 'Binh' } }[uid] || null);

  it('KC-4 precheck lists the unlocked met KR and close is refused with the R-n message', () => {
    const pc = yearPrecheck({ B: OP }, 2026, perProject, { krs: KRS, splits: SPLITS });
    expect(pc.krUnlocked).toEqual([{ krId: 'k7', name: 'Unlocked' }]);
    expect(yearCloseRefusal(pc)).toBe('Lock the split of KR “Unlocked” first.');
  });

  it('KC-5 a not-met KR (or no KR data) does not block the close', () => {
    const notMet = [kr({ id: 'k7', name: 'Unlocked', outcome: 'not_met' })];
    expect(yearCloseRefusal(yearPrecheck({ B: OP }, 2026, perProject, { krs: notMet, splits: {} }))).toBeNull();
    const pc = yearPrecheck({ B: OP }, 2026, perProject);
    expect(pc.krUnlocked).toEqual([]);
    expect(yearCloseRefusal(pc)).toBeNull();
  });

  it('KC-6 person docs gain krCp and kr; no KR credit = 0 / []; KR-only person gets a doc; year doc keys unchanged', () => {
    const krCredit = krCreditFor(KRS, SPLITS, 2026);
    const s = buildYearSnapshot({ perProject, year: 2026, uidOf, by: 'Ha', now: '2026-12-31T00:00:00.000Z', krCredit, personOfUid });
    const byId = Object.fromEntries(s.people.map((p) => [p.id, p.data]));
    expect(Object.keys(byId).sort()).toEqual(['uA', 'uB', 'uC', 'uD']);
    expect(byId.uA).toMatchObject({ personKey: 'a@x', cp: 5, tasks: 1, krCp: 21.3 });
    expect(byId.uA.kr).toEqual([{ krId: 'k1', name: 'Close in 5 days', cp: 18 }, { krId: 'k2', name: 'Cash forecast', cp: 3.3 }]);
    expect(byId.uD).toMatchObject({ cp: 2, krCp: 0, kr: [] });
    expect(byId.uB).toMatchObject({ personKey: 'b@x', name: 'Binh', cp: 0, tasks: 0, projects: [], rows: [], krCp: 12 });
    expect(byId.uC).toMatchObject({ personKey: 'uC', name: 'uC', krCp: 6.7 });
    expect(Object.keys(s.yearDoc).sort()).toEqual(['closedAt', 'closedBy', 'closedByUid', 'log', 'precheck', 'status', 'timezone', 'updatedAt', 'year']);
    expect(Object.keys(s.yearDoc.precheck).sort()).toEqual(['noDate', 'submitted', 'unlocked']);
    expect(s.yearDoc.log.at(-1).people).toBe(4);
  });

  it('KC-7 without krCredit every person doc has krCp 0 and kr []', () => {
    const s = buildYearSnapshot({ perProject, year: 2026, uidOf, by: 'Ha' });
    expect(s.people.map((p) => [p.id, p.data.krCp, p.data.kr])).toEqual([['uA', 0, []], ['uD', 0, []]]);
  });

  it('KC-8 two person keys with the same uid: one merged doc (project cp, tasks, rows, KR summed once)', () => {
    const s = buildYearSnapshot({ perProject, year: 2026, uidOf: () => 'uA', by: 'Ha', krCredit: new Map([['uA', [{ krId: 'k1', name: 'X', cp: 18 }]]]) });
    expect(s.people).toHaveLength(1);
    const d = s.people[0].data;
    expect(s.people[0].id).toBe('uA');
    expect(d).toMatchObject({ personKey: 'a@x', cp: 7, tasks: 2, krCp: 18 });
    expect(d.projects).toEqual([{ pid: 'B', name: 'Op', cp: 7, tasks: 2 }]);
    expect(d.rows.map((r) => r.taskId)).toEqual(['t1', 't2']);
    expect(d.kr).toEqual([{ krId: 'k1', name: 'X', cp: 18 }]);
    expect(new Set(s.people.map((p) => p.id)).size).toBe(s.people.length);
  });

  it('KC-9 snapshot reads back with krPerPic; Lifetime sums KR credit; my record reads krCp', () => {
    const krCredit = krCreditFor(KRS, SPLITS, 2026);
    const s = buildYearSnapshot({ perProject, year: 2026, uidOf, by: 'Ha', krCredit, personOfUid });
    const rep = reportFromSnapshot({ year: 2026, people: s.people.map((p) => p.data), projects: s.projects.map((p) => p.data) });
    expect(rep.totalCp).toBe(7);
    expect([...rep.krPerPic].map(([k, v]) => [k, v.cp])).toEqual([['a@x', 21.3], ['b@x', 12], ['uC', 6.7]]);
    const live2027 = { totalCp: 0, perPic: new Map(), perProject: new Map(), krPerPic: krByPerson(new Map([['uA', [{ krId: 'k8', name: 'Y', cp: 4 }]]]), personOfUid) };
    const life = mergeReports([rep, live2027]);
    expect(life.krPerPic.get('a@x')).toMatchObject({ name: 'An', cp: 25.3 });
    expect(life.krPerPic.get('a@x').kr.map((x) => x.krId)).toEqual(['k1', 'k2', 'k8']);
    expect(mergeReports([{ totalCp: 0, perPic: new Map(), perProject: new Map() }]).krPerPic.size).toBe(0);
    expect(mergeKrPerPic([null, undefined]).size).toBe(0);
    expect(myKrFromSnapshot(s.people.find((p) => p.id === 'uA').data)).toEqual({ cp: 21.3, kr: s.people.find((p) => p.id === 'uA').data.kr });
    expect(myKrFromSnapshot({ cp: 5, rows: [] })).toEqual({ cp: 0, kr: [] });
    expect(myKrFromSnapshot(null)).toEqual({ cp: 0, kr: [] });
  });

  it('KC-10 effort: KR credit column and total incl. KR; KR-only people added; by project a KR row', () => {
    const m = effortMatrix(perProject);
    const krMap = krByPerson(krCreditFor(KRS, SPLITS, 2026), personOfUid);
    expect(effortPeople(m, krMap).map((p) => [p.id, p.total.cp, p.kr, p.grand])).toEqual([
      ['a@x', 5, 21.3, 26.3], ['d@x', 2, 0, 2], ['b@x', 0, 12, 12], ['uC', 0, 6.7, 6.7],
    ]);
    const t = effortTable(m, 'person', { kr: krMap });
    expect(t.header).toEqual(['Person', 'Op', 'Total', 'KR credit', 'Total incl. KR']);
    expect(t.rows).toEqual([
      ['An', '5 (1)', '5 (1)', '21.3', '26.3'],
      ['Dung', '2 (1)', '2 (1)', '', '2'],
      ['Binh', '', '', '12', '12'],
      ['uC', '', '', '6.7', '6.7'],
    ]);
    const tp = effortTable(m, 'project', { kr: krMap });
    expect(tp.header).toEqual(['Project', 'An', 'Dung', 'Binh', 'uC', 'Total']);
    expect(tp.rows.at(-1)).toEqual(['KR credit', '21.3', '', '12', '6.7', '40']);
    expect(effortTable(m, 'person').header).toEqual(['Person', 'Op', 'Total']);
  });
});
