import { describe, it, expect, afterEach } from 'vitest';
import {
  DEFAULT_ADHOC_LISTS, adhocListsFrom, addItem, renameItem, setItemActive, listError, optionsFor,
  setCurrentAdhocLists, currentAdhocLists,
} from '../../src/adhocLists.js';
import { validateCase, caseChip, caseActivityText, caseListRows } from '../../src/adhoc.js';

// HOD 02/12: Add-hoc departments / request types are editable by the Owner (workspaces/main.config.adhocLists).
const L = (items) => items.map(([code, label, active = true]) => ({ code, label, active }));

describe('adhocListsFrom', () => {
  it('AL-1 no config -> defaults (codes of the first release kept)', () => {
    const r = adhocListsFrom(undefined);
    expect(r).toEqual(DEFAULT_ADHOC_LISTS);
    expect(r.departments.map((x) => x.code)).toEqual(['HR', 'QA', 'GA', 'LEGAL', 'IT', 'FIN', 'AF', 'BOD', 'SALES', 'DELIVERY', 'OTHER']);
    expect(r.requestTypes.map((x) => x.code)).toContain('tax_inquiry');
    expect(r.departments.every((x) => x.active === true)).toBe(true);
  });
  it('AL-2 stored lists are used; bad entries dropped; active defaults to true; an empty list falls back', () => {
    const r = adhocListsFrom({ adhocLists: {
      departments: [{ code: 'HR', label: 'Human resources' }, { code: 'X', label: 'Gone', active: false }, { code: '', label: 'bad' }, null, { code: 'Y' }],
      requestTypes: [],
    } });
    expect(r.departments).toEqual(L([['HR', 'Human resources'], ['X', 'Gone', false]]));
    expect(r.requestTypes).toEqual(DEFAULT_ADHOC_LISTS.requestTypes);
  });
});

describe('edit helpers', () => {
  const base = L([['HR', 'HR'], ['IT', 'IT']]);
  it('AL-3 add makes a stable code from the label, unique; refuses an empty or duplicate label', () => {
    const a = addItem(base, '  Phòng Mua hàng ');
    expect(a.error).toBeUndefined();
    expect(a.list.at(-1)).toEqual({ code: 'phong_mua_hang', label: 'Phòng Mua hàng', active: true });
    const b = addItem(a.list, ' it ');
    expect(b.error).toMatch(/already/i);
    expect(addItem(base, '   ').error).toMatch(/name/i);
    const c = addItem(L([['hr', 'Other HR']]), 'HR ');
    expect(c.list.at(-1).code).toBe('hr_2');
  });
  it('AL-4 rename keeps the code; hide / show flips active', () => {
    expect(renameItem(base, 'HR', 'Human resources').list[0]).toEqual({ code: 'HR', label: 'Human resources', active: true });
    expect(renameItem(base, 'HR', 'it').error).toMatch(/already/i);
    expect(setItemActive(base, 'IT', false)[1]).toEqual({ code: 'IT', label: 'IT', active: false });
  });
  it('AL-5 listError: needs one active item, labels 1-60 chars, at most 60 items', () => {
    expect(listError(base)).toBeNull();
    expect(listError(L([['A', 'A', false]]))).toMatch(/at least one/i);
    expect(listError(L([['A', 'x'.repeat(61)]]))).toMatch(/60/);
    expect(listError(Array.from({ length: 61 }, (_, i) => ({ code: `c${i}`, label: `L${i}`, active: true })))).toMatch(/60/);
  });
  it('AL-6 options: active items, plus the current value when it is hidden', () => {
    const list = L([['HR', 'HR'], ['X', 'Old dept', false]]);
    expect(optionsFor(list, 'HR').map((x) => x.code)).toEqual(['HR']);
    expect(optionsFor(list, 'X')).toEqual([{ code: 'HR', label: 'HR', active: true }, { code: 'X', label: 'Old dept (hidden)', active: false }]);
  });
});

describe('adhoc.js reads the current lists', () => {
  afterEach(() => setCurrentAdhocLists(DEFAULT_ADHOC_LISTS));
  const full = { source: 'department', requesterDept: 'PUR', requestType: 'vendor_check', processKey: null, cause: 'unforeseen', planNextYear: false, note: '' };
  it('AL-7 validateCase / labels follow the lists set by the app; a hidden code stays valid on an old case', () => {
    expect(validateCase(full)).toMatch(/department/i);
    setCurrentAdhocLists({ departments: L([['PUR', 'Purchasing', false]]), requestTypes: L([['vendor_check', 'Vendor check']]) });
    expect(currentAdhocLists().departments[0].code).toBe('PUR');
    expect(validateCase(full)).toBeNull();
    expect(caseChip(full)).toBe('Vendor check');
    expect(caseActivityText('Case A', full)).toBe('Case "Case A": Vendor check from Purchasing');
    expect(caseListRows({ cases: [{ name: 'A', adhoc: full, tasks: 0, hours: 0, onTime: 0, late: 0, open: 0 }] })[1].slice(1, 3)).toEqual(['Vendor check', 'Purchasing']);
  });
});
