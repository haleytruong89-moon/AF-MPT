import { describe, it, expect } from 'vitest';
import { validateCase, isAdhocProgram, adhocReview, isAdhocCaseProgram, caseChip, caseActivityText, setCase, caseListRows, labelOf, REQUEST_TYPES, canSeeAdhocReview } from '../../src/adhoc.js';

const full = {
  source: 'department', requesterDept: 'HR', requestType: 'data_report', processKey: 'P-01',
  cause: 'unforeseen', planNextYear: false, note: 'ok',
};

describe('validateCase', () => {
  it('accepts a full case, and a null processKey', () => {
    expect(validateCase(full)).toBeNull();
    expect(validateCase({ ...full, processKey: null })).toBeNull();
  });
  it('rejects unknown codes, ADHOC / unknown process, long note', () => {
    expect(validateCase({ ...full, source: 'x' })).not.toBeNull();
    expect(validateCase({ ...full, requesterDept: 'x' })).not.toBeNull();
    expect(validateCase({ ...full, requestType: 'x' })).not.toBeNull();
    expect(validateCase({ ...full, cause: 'x' })).not.toBeNull();
    expect(validateCase({ ...full, processKey: 'ADHOC' })).not.toBeNull();
    expect(validateCase({ ...full, processKey: 'nope' })).not.toBeNull();
    expect(validateCase({ ...full, note: 'a'.repeat(2001) })).not.toBeNull();
    expect(validateCase({ ...full, note: 'a'.repeat(2000) })).toBeNull();
    expect(validateCase(null)).not.toBeNull();
  });
});

describe('isAdhocProgram', () => {
  it('matches functionKey ADHOC only', () => {
    expect(isAdhocProgram({ functionKey: 'ADHOC' })).toBe(true);
    expect(isAdhocProgram({ functionKey: 'P-01' })).toBe(false);
    expect(isAdhocProgram(null)).toBe(false);
  });
});

describe('adhocReview', () => {
  const done = (end, submittedAt) => ({
    status: 'Completed', end, approvedAt: '2027-02-20T05:00:00.000Z',
    closeRequestHistory: [{ status: 'Approved', submittedAt, decidedAt: '2027-02-20T05:00:00.000Z' }],
  });
  const project = {
    programs: [
      { id: 'other', functionKey: 'P-01', workstreams: [{ id: 'x', name: 'X', adhoc: full, tasks: [{ status: 'Planned', estHours: 99 }] }] },
      {
        id: 'ah', functionKey: 'ADHOC',
        workstreams: [
          // case 1: two tasks on time, one open; one dropped (ignored)
          {
            id: 'w1', name: 'Case 1', adhoc: { ...full, planNextYear: true },
            tasks: [
              { ...done('2027-02-10', '2027-02-09T05:00:00.000Z'), estHours: 2 },
              { ...done('2027-02-10', '2027-02-10T05:00:00.000Z'), estHours: 3 },
              { status: 'InProgress', estHours: 1.5 },
              { status: 'Dropped', estHours: 40 },
            ],
          },
          // case 2: no adhoc details, one late task
          { id: 'w2', name: 'Case 2', tasks: [{ ...done('2027-02-10', '2027-02-15T05:00:00.000Z'), estHours: 4 }] },
          // case 3: different codes, no tasks
          { id: 'w3', name: 'Case 3', adhoc: { ...full, requestType: 'tax_inquiry', requesterDept: 'FIN', cause: 'regulatory_change', processKey: null }, tasks: [] },
        ],
      },
    ],
  };
  const r = adhocReview(project, { now: new Date('2027-03-01T00:00:00Z') });

  it('counts tasks, hours (non-Dropped), on time, late, open per case', () => {
    expect(r.cases.map((c) => c.wsId)).toEqual(['w1', 'w2', 'w3']);
    expect(r.cases[0]).toMatchObject({ tasks: 3, hours: 6.5, onTime: 2, late: 0, open: 1, overdue: 0, pending: 0 });
    expect(r.cases[1]).toMatchObject({ tasks: 1, hours: 4, onTime: 0, late: 1, open: 0, adhoc: null });
    expect(r.cases[2]).toMatchObject({ tasks: 0, hours: 0 });
  });
  it('aggregates by code, with unspecified for cases without adhoc; ignores non-ADHOC programs', () => {
    expect(r.byType).toEqual({ data_report: { cases: 1, hours: 6.5 }, unspecified: { cases: 1, hours: 4 }, tax_inquiry: { cases: 1, hours: 0 } });
    expect(r.byRequester.HR).toEqual({ cases: 1, hours: 6.5 });
    expect(r.byRequester.unspecified).toEqual({ cases: 1, hours: 4 });
    expect(r.byCause.regulatory_change).toEqual({ cases: 1, hours: 0 });
    expect(r.byProcess['P-01']).toEqual({ cases: 1, hours: 6.5 });
    expect(r.byProcess.unspecified).toEqual({ cases: 2, hours: 4 });
  });
  it('lists cases to plan for next year', () => {
    expect(r.planNextYear).toEqual([{ wsId: 'w1', name: 'Case 1' }]);
  });
});

describe('case UI helpers', () => {
  const op = { kind: 'operation', programs: [{ id: 'pa', functionKey: 'ADHOC', workstreams: [{ id: 'w1', name: 'C1', tasks: [] }, { id: 'w2', name: 'C2' }] }, { id: 'pb', functionKey: 'P-01', workstreams: [] }] };
  it('isAdhocCaseProgram: ADHOC program of an Operation project only', () => {
    expect(isAdhocCaseProgram(op, 'pa')).toBe(true);
    expect(isAdhocCaseProgram(op, 'pb')).toBe(false);
    expect(isAdhocCaseProgram(op, 'zz')).toBe(false);
    expect(isAdhocCaseProgram(op, null)).toBe(false);
    expect(isAdhocCaseProgram({ ...op, kind: 'change' }, 'pa')).toBe(false);
  });
  it('caseChip / caseActivityText / labelOf', () => {
    expect(caseChip(null)).toBe('Case details missing');
    expect(caseChip({ requestType: 'nope' })).toBe('nope'); // retired code: shown raw (review M3)
    expect(caseChip({ source: 'bod' })).toBe('Case details missing');
    expect(caseChip(full)).toBe('Data / report request');
    expect(caseActivityText('C1', full)).toBe('Case "C1": Data / report request from HR');
    expect(labelOf(REQUEST_TYPES, undefined)).toBe('Unspecified');
    expect(labelOf(REQUEST_TYPES, 'unspecified')).toBe('Unspecified');
    expect(labelOf(REQUEST_TYPES, 'old_code')).toBe('old_code');
  });
  it('setCase changes only adhoc of that work stream; null when gone', () => {
    const next = setCase(op, 'pa', 'w2', full);
    expect(next.programs[0].workstreams[1]).toEqual({ id: 'w2', name: 'C2', adhoc: full });
    expect(next.programs[0].workstreams[0]).toBe(op.programs[0].workstreams[0]);
    expect(next.programs[1]).toBe(op.programs[1]);
    expect(setCase(op, 'pa', 'gone', full)).toBeNull();
    expect(setCase(op, 'pb', 'w1', full)).toBeNull();
  });
  it('caseListRows: header + one row per case', () => {
    const rows = caseListRows({ cases: [{ name: 'C1', adhoc: full, tasks: 2, hours: 3, onTime: 1, late: 0, open: 1 }, { name: 'C2', adhoc: null, tasks: 0, hours: 0, onTime: 0, late: 0, open: 0 }] });
    expect(rows).toHaveLength(3);
    expect(rows[1].slice(0, 7)).toEqual(['C1', 'Data / report request', 'HR', 'Department', 'Unforeseen', 'P-01 General ledger, journals & reconciliations', 'No']);
    expect(rows[2][1]).toBe('Unspecified');
    expect(rows[2][5]).toBe('Unspecified');
  });
});

describe('canSeeAdhocReview (R-p)', () => {
  const base = {
    kind: 'operation',
    programs: [{ id: 'pa', functionKey: 'ADHOC', workstreams: [] }, { id: 'pb', functionKey: 'P-01', workstreams: [] }],
    __v2: { roles: { programs: { pa: { pmUid: 'P', deputyUid: null }, pb: { pmUid: 'PB', deputyUid: 'DB' } } } },
  };
  it('Owner, PM / Deputy of the ADHOC program', () => {
    expect(canSeeAdhocReview(base, { isOwner: true })).toBe(true);
    expect(canSeeAdhocReview(base, { uid: 'P' })).toBe(true);
    const dep = { ...base, __v2: { roles: { programs: { pa: { pmUid: 'P', deputyUid: 'D' } } } } };
    expect(canSeeAdhocReview(dep, { uid: 'D' })).toBe(true);
  });
  it('PM of another program, member, no uid: no', () => {
    expect(canSeeAdhocReview(base, { uid: 'PB' })).toBe(false);
    expect(canSeeAdhocReview(base, { uid: 'DB' })).toBe(false);
    expect(canSeeAdhocReview(base, { uid: 'M' })).toBe(false);
    expect(canSeeAdhocReview(base, { uid: null })).toBe(false);
  });
  it('not Operation, or no ADHOC program: nobody', () => {
    expect(canSeeAdhocReview({ ...base, kind: 'change' }, { isOwner: true })).toBe(false);
    expect(canSeeAdhocReview({ ...base, programs: [base.programs[1]] }, { isOwner: true })).toBe(false);
    expect(canSeeAdhocReview(null, { isOwner: true })).toBe(false);
  });
});

describe('adhocReview open / overdue / pending (review M2)', () => {
  const project = {
    programs: [{
      id: 'ah', functionKey: 'ADHOC',
      workstreams: [{
        id: 'w1', name: 'C',
        tasks: [
          { status: 'Planned', end: '2027-02-28' }, // overdue
          { status: 'InProgress', end: '2027-03-01' }, // due today: not overdue
          { status: 'Planned', end: null }, // no end: open, not overdue
          { status: 'Submitted', end: '2027-01-01' }, // awaiting approval: not open, not rated
          { status: 'Dropped', end: '2027-01-01' },
        ],
      }],
    }],
  };
  it('counts open = Planned / InProgress, overdue among them, Submitted as pending', () => {
    const r = adhocReview(project, { now: new Date(2027, 2, 1, 10, 0) });
    expect(r.cases[0]).toMatchObject({ tasks: 4, open: 3, overdue: 1, pending: 1, onTime: 0, late: 0 });
  });
  it('now decides what is overdue', () => {
    expect(adhocReview(project, { now: new Date(2027, 2, 2) }).cases[0].overdue).toBe(2);
    expect(adhocReview(project, { now: new Date(2027, 1, 1) }).cases[0].overdue).toBe(0);
  });
});
