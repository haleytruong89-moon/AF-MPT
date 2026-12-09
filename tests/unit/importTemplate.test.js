import { describe, it, expect } from 'vitest';
import { IMPORT_COLUMNS, templateSheets, parseContributorsCell, parseDayFirstDate } from '../../src/importTemplate.js';

describe('import template', () => {
  it('IT-1 first sheet is the import sheet with the header row only', () => {
    const s = templateSheets();
    expect(s[0]).toEqual({ name: 'Import', rows: [IMPORT_COLUMNS] });
    expect(s.map((x) => x.name)).toEqual(['Import', 'Guide', 'Example', 'People', 'Lists']);
  });

  it('IT-2 headers are the ones Import reads', () => {
    for (const h of ['Project', 'Program Stream (PS)', 'Work Stream', 'Main Task', 'Status', 'PIC', 'Contributors', 'Start date', 'End date', 'Est. hours']) {
      expect(IMPORT_COLUMNS).toContain(h);
    }
  });

  it('IT-3 People lists active people only, sorted; Lists has statuses and departments', () => {
    const s = templateSheets({
      people: [
        { displayName: 'Lan', email: 'lan@x.com', department: 'AF', status: 'active' },
        { displayName: 'Old', email: 'old@x.com', status: 'deactivated' },
        { displayName: 'An', email: 'an@x.com', department: 'HR' },
      ],
      departments: ['AF', 'HR', 'IT', 'Legal', 'Sales'],
    });
    const people = s.find((x) => x.name === 'People').rows;
    expect(people.slice(1)).toEqual([['An', 'an@x.com', 'HR'], ['Lan', 'lan@x.com', 'AF']]);
    const lists = s.find((x) => x.name === 'Lists').rows;
    expect(lists[1]).toEqual(['Planned', 'AF']);
    expect(lists.length).toBe(6);
    expect(lists[5]).toEqual(['', 'Sales']);
  });

  it('IT-4 example rows have one cell per column', () => {
    const ex = templateSheets().find((x) => x.name === 'Example').rows;
    for (const r of ex) expect(r.length).toBe(IMPORT_COLUMNS.length);
  });
});

describe('import parsing helpers', () => {
  it('IT-5 contributors split on , and ; without duplicates', () => {
    expect(parseContributorsCell('Lan, HR; lan ;  ; IT')).toEqual(['Lan', 'HR', 'IT']);
    expect(parseContributorsCell(null)).toEqual([]);
  });

  it('IT-6 day-first text dates', () => {
    expect(parseDayFirstDate('05/01/2027')).toBe('2027-01-05');
    expect(parseDayFirstDate('5-1-2027')).toBe('2027-01-05');
    expect(parseDayFirstDate('29.01.2027')).toBe('2027-01-29');
    expect(parseDayFirstDate('31/02/2027')).toBeNull();
    expect(parseDayFirstDate('2027-01-05')).toBeNull();
  });
});
