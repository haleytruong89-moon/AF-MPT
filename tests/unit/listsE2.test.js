import { describe, it, expect, afterEach } from 'vitest';
import { DEFAULT_ADHOC_LISTS, adhocListsFrom, setCurrentAdhocLists, activeDepartmentNames, departmentChoices } from '../../src/adhocLists.js';
import { validateCase, caseListRows, processLabel } from '../../src/adhoc.js';
import {
  FUNCTIONS, functionItemsFrom, functionListError, addFunction, setCurrentFunctionItems, currentFunctions,
  functionChoices, functionLabel, functionOptionLabel,
} from '../../src/workStructure.js';

// Ops wave 1 E2 (spec 2026-12-03 §3.5 Lists).
const L = (rows) => rows.map(([code, label, active = true]) => ({ code, label, active }));
const DEFAULT_ITEMS = functionItemsFrom(undefined);
afterEach(() => { setCurrentAdhocLists(null); setCurrentFunctionItems(null); });

describe('Add-hoc sources and causes are editable', () => {
  it('E2-1 defaults keep the codes of the first release', () => {
    const r = adhocListsFrom(undefined);
    expect(r.sources.map((x) => x.code)).toEqual(['department', 'bod', 'external', 'internal']);
    expect(r.causes.map((x) => x.code)).toEqual(['unforeseen', 'process_gap', 'planning_gap', 'regulatory_change', 'other']);
  });

  it('E2-2 stored sources / causes are used; a stored config without them (before E2) keeps the defaults', () => {
    const r = adhocListsFrom({ adhocLists: { sources: L([['bod', 'Board'], ['vendor', 'Vendor']]) } });
    expect(r.sources).toEqual(L([['bod', 'Board'], ['vendor', 'Vendor']]));
    expect(r.causes).toEqual(DEFAULT_ADHOC_LISTS.causes);
    expect(r.departments).toEqual(DEFAULT_ADHOC_LISTS.departments);
  });

  it('E2-3 validateCase and the Excel rows follow the current sources / causes; a hidden code stays valid', () => {
    const c = { source: 'vendor', requesterDept: 'HR', requestType: 'other', processKey: null, cause: 'late_input', planNextYear: false, note: '' };
    expect(validateCase(c)).toMatch(/source/i);
    setCurrentAdhocLists({ sources: L([['vendor', 'Vendor', false]]), causes: L([['late_input', 'Late input']]) });
    expect(validateCase(c)).toBeNull();
    const row = caseListRows({ cases: [{ name: 'A', adhoc: c, tasks: 0, hours: 0, onTime: 0, late: 0, open: 0 }] })[1];
    expect(row.slice(3, 5)).toEqual(['Vendor', 'Late input']);
  });
});

describe('Operation functions are editable', () => {
  it('E2-4 nothing stored -> FUNCTIONS (ADHOC fixed, last)', () => {
    expect(DEFAULT_ITEMS.map((f) => f.key)).toEqual(FUNCTIONS.filter((f) => f.key !== 'ADHOC').map((f) => f.key));
    expect(currentFunctions().at(-1)).toMatchObject({ key: 'ADHOC', label: 'Add-hoc' });
    expect(functionLabel('P-07')).toBe('P-07 Treasury');
  });

  it('E2-5 stored list: bad rows dropped, ADHOC cannot be stored, all hidden -> defaults', () => {
    const items = functionItemsFrom({ functions: { items: [
      { key: 'P-07', label: ' Treasury & FX ', group: 'B' }, { key: 'ADHOC', label: 'x', group: 'A' },
      { key: 'P-19', label: 'Payroll', group: 'Z' }, { key: 'P-07', label: 'dup', group: 'B' }, { key: 'P-20', label: 'Old', group: 'E', active: false },
    ] } });
    expect(items).toEqual([{ key: 'P-07', label: 'Treasury & FX', group: 'B', active: true }, { key: 'P-20', label: 'Old', group: 'E', active: false }]);
    expect(functionItemsFrom({ functions: { items: [{ key: 'P-01', label: 'A', group: 'A', active: false }] } })).toEqual(DEFAULT_ITEMS);
  });

  it('E2-6 rename keeps the key; labels and the Add-hoc process follow', () => {
    setCurrentFunctionItems(DEFAULT_ITEMS.map((f) => (f.key === 'P-07' ? { ...f, label: 'Treasury & FX' } : f)));
    expect(functionLabel('P-07')).toBe('P-07 Treasury & FX');
    expect(processLabel('P-07')).toBe('P-07 Treasury & FX');
    expect(functionLabel('ADHOC')).toBe('Add-hoc');
  });

  it('E2-7 hidden: not offered, except as the current value; still valid on an old case; label kept', () => {
    setCurrentFunctionItems(DEFAULT_ITEMS.map((f) => (f.key === 'P-09' ? { ...f, active: false } : f)));
    const keys = (ch) => ch.groups.flatMap((g) => g.items.map((f) => f.key));
    expect(keys(functionChoices())).not.toContain('P-09');
    expect(keys(functionChoices(['P-09']))).toContain('P-09');
    expect(functionChoices().other.map((f) => f.key)).toEqual(['ADHOC']);
    const hidden = currentFunctions().find((f) => f.key === 'P-09');
    expect(functionOptionLabel(hidden)).toBe('P-09 Revenue quality & income audit (hidden)');
    expect(functionLabel('P-09')).toBe('P-09 Revenue quality & income audit');
    const c = { source: 'bod', requesterDept: 'HR', requestType: 'other', processKey: 'P-09', cause: 'other', planNextYear: false, note: '' };
    expect(validateCase(c)).toBeNull();
    expect(validateCase({ ...c, processKey: 'P-99' })).toMatch(/process/i);
  });

  it('E2-8 add: next free key, in the chosen group; empty / duplicate / no group refused', () => {
    const r = addFunction(DEFAULT_ITEMS, 'Payroll', 'F');
    expect(r.items.at(-1)).toEqual({ key: 'P-19', label: 'Payroll', group: 'F', active: true });
    expect(addFunction(r.items, 'Other', 'A').items.at(-1).key).toBe('P-20');
    expect(addFunction(DEFAULT_ITEMS, ' treasury ', 'B').error).toMatch(/already/);
    expect(addFunction(DEFAULT_ITEMS, '', 'B').error).toMatch(/name/);
    expect(addFunction(DEFAULT_ITEMS, 'X', 'Z').error).toMatch(/group/);
  });

  it('E2-9 functionListError', () => {
    expect(functionListError(DEFAULT_ITEMS)).toBeNull();
    expect(functionListError(DEFAULT_ITEMS.map((f) => ({ ...f, active: false })))).toMatch(/at least one/);
    expect(functionListError(DEFAULT_ITEMS.map((f) => (f.key === 'P-02' ? { ...f, label: 'Treasury' } : f)))).toMatch(/twice/);
    expect(functionListError(DEFAULT_ITEMS.map((f) => (f.key === 'P-02' ? { ...f, label: ' ' } : f)))).toMatch(/P-02 needs a name/);
  });
});

describe('One department list', () => {
  it('E2-10 contributor defaults = shown departments of Settings → Lists', () => {
    expect(activeDepartmentNames()).toEqual(DEFAULT_ADHOC_LISTS.departments.map((x) => x.label));
    setCurrentAdhocLists({ departments: L([['HR', 'Human resources'], ['QA', 'QA', false], ['PUR', 'Purchasing']]) });
    expect(activeDepartmentNames()).toEqual(['Human resources', 'Purchasing']);
  });

  it('E2-11 People directory picker keeps an old free-text value as its own choice', () => {
    setCurrentAdhocLists({ departments: L([['HR', 'HR'], ['AF', 'AF']]) });
    expect(departmentChoices('AF')).toEqual([{ value: 'HR', label: 'HR' }, { value: 'AF', label: 'AF' }]);
    expect(departmentChoices('Kế toán').at(-1)).toEqual({ value: 'Kế toán', label: 'Kế toán (not in list)' });
    expect(departmentChoices('')).toHaveLength(2);
  });
});
