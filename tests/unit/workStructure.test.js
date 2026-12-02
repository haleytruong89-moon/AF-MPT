import { describe, it, expect } from 'vitest';
import {
  FUNCTIONS, FUNCTION_GROUPS, functionLabel, projectKind, creditEnabled, currentYearVN,
  groupProjects, settingsKindPatch, isValidYear, NEEDS_ALL_VIEWS, needsAllProjects, bootIds,
} from '../../src/workStructure.js';

describe('workStructure', () => {
  it('kind defaults to change', () => { expect(projectKind({})).toBe('change'); expect(projectKind({ kind: 'x' })).toBe('change'); expect(projectKind({ kind: 'operation' })).toBe('operation'); });
  it('credit off only for operation', () => { expect(creditEnabled({ kind: 'operation' })).toBe(false); expect(creditEnabled({})).toBe(true); });
  it('current year is VN time', () => { expect(currentYearVN(new Date('2026-12-31T17:30:00Z'))).toBe(2027); expect(currentYearVN(new Date('2026-12-31T16:59:00Z'))).toBe(2026); });
  it('groups change / operation current / previous', () => {
    const projects = { c: {}, o26: { kind: 'operation', year: 2026 }, o27: { kind: 'operation', year: 2027 } };
    expect(groupProjects({ projects, activeIds: ['c', 'o26', 'o27'], now: new Date('2027-01-10T00:00:00Z') }))
      .toEqual({ change: ['c'], operationCurrent: ['o27'], operationPrevious: ['o26'] });
  });
  it('in December with next year created early, both years stay current (R1)', () => {
    const projects = { o26: { kind: 'operation', year: 2026 }, o27: { kind: 'operation', year: 2027 } };
    const r = groupProjects({ projects, activeIds: ['o27', 'o26'], now: new Date('2026-12-15T00:00:00Z') });
    expect(r.operationCurrent).toEqual(['o26', 'o27']);
    expect(r.operationPrevious).toEqual([]);
  });
  it('no operation project in the calendar year → highest year is current', () => {
    const projects = { o25: { kind: 'operation', year: 2025 }, o26: { kind: 'operation', year: 2026 } };
    const r = groupProjects({ projects, activeIds: ['o25', 'o26'], now: new Date('2027-02-01T00:00:00Z') });
    expect(r.operationCurrent).toEqual(['o26']);
    expect(r.operationPrevious).toEqual(['o25']);
  });
  it('operation without year is current', () => {
    expect(groupProjects({ projects: { o: { kind: 'operation' } }, activeIds: ['o'], now: new Date() }).operationCurrent).toEqual(['o']);
  });
  it('settingsKindPatch: operation 2027 → pool 0; operation 2026 keeps pool; change drops year, keeps pool', () => {
    expect(settingsKindPatch({ kind: 'operation', year: 2027, creditPoints: 100 })).toEqual({ kind: 'operation', year: 2027, creditPoints: 0 });
    expect(settingsKindPatch({ kind: 'operation', year: 2026, creditPoints: 100 })).toEqual({ kind: 'operation', year: 2026, creditPoints: 100 });
    expect(settingsKindPatch({ kind: 'change', year: 2027, creditPoints: 100 })).toEqual({ kind: 'change', year: null, creditPoints: 100 });
  });
  it('needsAllProjects', () => { expect(needsAllProjects('credit-report')).toBe(true); expect(needsAllProjects('outline')).toBe(false); expect(needsAllProjects('portfolio')).toBe(false); expect(NEEDS_ALL_VIEWS).toEqual(['credit-report', 'activity', 'team-overview']); expect(needsAllProjects('key-results')).toBe(false); });
  it('function list = 18 processes + ADHOC, unique keys, groups A–F', () => {
    expect(FUNCTIONS.length).toBe(19);
    expect(new Set(FUNCTIONS.map((f) => f.key)).size).toBe(19);
    expect(FUNCTIONS[0]).toEqual({ key: 'P-01', label: 'General ledger, journals & reconciliations', group: 'A' });
    expect(FUNCTIONS.find((f) => f.key === 'P-07')).toEqual({ key: 'P-07', label: 'Treasury', group: 'B' });
    expect(FUNCTIONS.at(-1)).toEqual({ key: 'ADHOC', label: 'Add-hoc', group: null });
    expect(FUNCTIONS.filter((f) => f.group).every((f) => FUNCTION_GROUPS[f.group])).toBe(true);
  });
  it('settingsKindPatch normalises the year', () => {
    expect(settingsKindPatch({ kind: 'operation', year: '2027', creditPoints: 50 })).toEqual({ kind: 'operation', year: 2027, creditPoints: 0 });
    for (const bad of [0, NaN, '', undefined, 1999]) {
      expect(settingsKindPatch({ kind: 'operation', year: bad, creditPoints: 50 })).toEqual({ kind: 'operation', year: null, creditPoints: 50 });
    }
    expect(isValidYear(2026)).toBe(true); expect(isValidYear(2101)).toBe(false); expect(isValidYear('x')).toBe(false);
  });
  it('groupProjects skips unknown ids, sorts previous newest first, accepts string year', () => {
    const projects = {
      a: { kind: 'operation', year: 2024 }, b: { kind: 'operation', year: 2025 }, c: { kind: 'operation', year: 2025 },
      d: { kind: 'operation', year: '2026' },
    };
    const r = groupProjects({ projects, activeIds: ['a', 'ghost', 'b', 'c', 'd'], now: new Date('2026-06-01T00:00:00Z') });
    expect(r.operationCurrent).toEqual(['d']);
    expect(r.operationPrevious).toEqual(['b', 'c', 'a']);
  });
  it('functionLabel', () => { expect(functionLabel('P-10')).toBe('P-10 Tax compliance & tax accounting'); expect(functionLabel('ADHOC')).toBe('Add-hoc'); expect(functionLabel('X')).toBe('X'); });
  it('bootIds skips closed', () => {
    expect(bootIds({ projectIds: ['a', 'b', 'c'], closedIds: ['b'], currentId: 'a' })).toEqual(['a', 'c']);
  });
  it('boot ids include the current closed project', () => {
    expect(bootIds({ projectIds: ['a', 'b', 'c'], closedIds: ['b'], currentId: 'b' })).toEqual(['a', 'b', 'c']);
    expect(bootIds({ projectIds: ['a'], closedIds: undefined, currentId: null })).toEqual(['a']);
  });
});
