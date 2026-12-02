import { describe, it, expect } from 'vitest';
import { validateCase, isAdhocProgram, adhocReview } from '../../src/adhoc.js';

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
    expect(r.cases[0]).toMatchObject({ tasks: 3, hours: 6.5, onTime: 2, late: 0, open: 1 });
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
