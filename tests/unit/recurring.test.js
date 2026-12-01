import { describe, it, expect } from 'vitest';
import {
  FREQUENCIES, periodEnd, periodLabel, addWorkingDays, dueDate, validateTemplate,
  periodsDueInQuarter, generateQuarter, remapTemplates, describeRule, diffTemplates, appendGenerated, generationInputs,
} from '../../src/recurring.js';

const md = (monthsAfter, day) => ({ type: 'monthDay', monthsAfter, day });
const tpl = (over = {}) => ({
  id: 'r1', name: 'VAT return', programId: 'p1', workstreamId: 'w1', picUid: null,
  frequency: 'monthly', due: md(1, 20), startOffsetDays: 7, estHours: null, active: true, ...over,
});
let n = 0;
const idOf = (p) => `${p}${++n}`;

describe('periods', () => {
  it('end and label', () => {
    expect(FREQUENCIES).toEqual(['monthly', 'quarterly', 'yearly']);
    expect(periodEnd('monthly', '2027-02')).toBe('2027-02-28');
    expect(periodEnd('quarterly', '2027-Q2')).toBe('2027-06-30');
    expect(periodEnd('yearly', '2027')).toBe('2027-12-31');
    expect(periodLabel('monthly', '2027-01')).toBe('Jan 2027');
    expect(periodLabel('quarterly', '2027-Q1')).toBe('Q1 2027');
    expect(periodLabel('yearly', '2027')).toBe('FY 2027');
  });
});

describe('dueDate', () => {
  it('monthDay 20, weekend moves to Monday', () => {
    expect(dueDate(md(1, 20), '2027-01-31')).toBe('2027-02-22');
    expect(dueDate(md(1, 20), '2026-12-31')).toBe('2027-01-20');
  });
  it('last day and clamping', () => {
    expect(dueDate(md(1, 'last'), '2027-03-31')).toBe('2027-04-30');
    expect(dueDate(md(3, 'last'), '2026-12-31')).toBe('2027-03-31');
    expect(dueDate(md(1, 31), '2027-01-31')).toBe('2027-03-01');
  });
  it('workday', () => {
    expect(dueDate({ type: 'workday', n: 5 }, '2027-01-31')).toBe('2027-02-05');
    expect(addWorkingDays('2027-01-29', 1)).toBe('2027-02-01');
  });
  it('invalid rule is null', () => {
    expect(dueDate(md(0, 20), '2027-01-31')).toBeNull();
    expect(dueDate({ type: 'workday', n: 0 }, '2027-01-31')).toBeNull();
    expect(dueDate({ type: 'x' }, '2027-01-31')).toBeNull();
  });
});

describe('periodsDueInQuarter', () => {
  it('monthly 20th, Q1 2027', () => {
    const r = periodsDueInQuarter(tpl(), 2027, 'Q1');
    expect(r.map((x) => x.period)).toEqual(['2026-12', '2027-01', '2027-02']);
    expect(r.map((x) => x.end)).toEqual(['2027-01-20', '2027-02-22', '2027-03-22']);
    expect(r[0].start).toBe('2027-01-13');
  });
  it('quarterly last day, Q1 2027', () => {
    const r = periodsDueInQuarter(tpl({ frequency: 'quarterly', due: md(1, 'last') }), 2027, 'Q1');
    expect(r.map((x) => x.period)).toEqual(['2026-Q4']);
    expect(r[0].end).toBe('2027-02-01');
  });
  it('yearly 3/last', () => {
    const t = tpl({ frequency: 'yearly', due: md(3, 'last') });
    const r = periodsDueInQuarter(t, 2027, 'Q1');
    expect(r.map((x) => x.period)).toEqual(['2026']);
    expect(r[0].end).toBe('2027-03-31');
    expect(periodsDueInQuarter(t, 2027, 'Q2')).toEqual([]);
  });
  it('missing startOffsetDays defaults to 7', () => {
    const t = tpl();
    delete t.startOffsetDays;
    expect(periodsDueInQuarter(t, 2027, 'Q1')[0].start).toBe('2027-01-13');
  });
});

describe('generateQuarter', () => {
  const base = { year: 2027, quarter: 'Q1', nameOfUid: (u) => ({ u1: 'Lybk' })[u], wsExists: (id) => id === 'w1', idOf };
  it('generate is idempotent incl. dropped', () => {
    const r = generateQuarter({ ...base, templates: [tpl()], existing: [{ recurringId: 'r1', period: '2027-01' }] });
    expect(r.skipped).toContainEqual({ templateId: 'r1', period: '2027-01', reason: 'exists' });
    expect(r.create.map((c) => c.task.period)).toEqual(['2026-12', '2027-02']);
  });
  it('skips inactive / missing work stream / invalid', () => {
    const r = generateQuarter({
      ...base, existing: [],
      templates: [tpl({ id: 'a', active: false }), tpl({ id: 'b', workstreamId: 'gone' }), tpl({ id: 'c', name: '' })],
    });
    expect(r.create).toEqual([]);
    expect(r.skipped).toEqual([
      { templateId: 'a', period: null, reason: 'inactive' },
      { templateId: 'b', period: null, reason: 'no-workstream' },
      { templateId: 'c', period: null, reason: 'invalid' },
    ]);
  });
  it('maps PIC and reports noPic', () => {
    const a = generateQuarter({ ...base, existing: [], templates: [tpl({ picUid: 'u1' })] });
    expect(a.create[0].task.pic).toBe('Lybk');
    expect(a.noPic).toEqual([]);
    const b = generateQuarter({ ...base, existing: [], templates: [tpl({ picUid: 'u9' })] });
    expect(b.create[0].task.pic).toBeNull();
    expect(b.noPic).toEqual(['r1']);
  });
  it('task shape', () => {
    const r = generateQuarter({ ...base, existing: [], templates: [tpl({ estHours: 6 })] });
    const t = r.create.find((c) => c.task.period === '2027-01').task;
    expect(r.create[0].workstreamId).toBe('w1');
    expect(t).toMatchObject({
      name: 'VAT return · Jan 2027', status: 'Planned', recurringId: 'r1', period: '2027-01', estHours: 6,
      creditSharesMode: 'auto', start: '2027-02-15', end: '2027-02-22', health: 'green', contributors: [],
    });
    const none = generateQuarter({ ...base, existing: [], templates: [tpl()] });
    expect('estHours' in none.create[0].task).toBe(false);
  });
});

describe('validateTemplate', () => {
  it('accepts valid and rejects bad fields', () => {
    expect(validateTemplate(tpl())).toBeNull();
    expect(validateTemplate(tpl({ name: ' ' }))).toBeTruthy();
    expect(validateTemplate(tpl({ name: 'x'.repeat(201) }))).toBeTruthy();
    expect(validateTemplate(tpl({ frequency: 'weekly' }))).toBeTruthy();
    expect(validateTemplate(tpl({ due: { type: 'x' } }))).toBeTruthy();
    expect(validateTemplate(tpl({ startOffsetDays: 61 }))).toBeTruthy();
    expect(validateTemplate(tpl({ startOffsetDays: 1.5 }))).toBeTruthy();
    expect(validateTemplate(tpl({ estHours: 1001 }))).toBeTruthy();
    expect(validateTemplate(tpl({ estHours: 0 }))).toBeNull();
    expect(validateTemplate(tpl({ programId: '' }))).toBeTruthy();
    expect(validateTemplate(tpl({ workstreamId: '' }))).toBeTruthy();
  });
});

describe('remapTemplates', () => {
  it('maps ids and drops unmapped work streams', () => {
    const out = remapTemplates(
      [tpl(), tpl({ id: 'r2', workstreamId: 'w9' })],
      { programs: { p1: 'P1n' }, workstreams: { w1: 'W1n' } }, idOf,
    );
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ programId: 'P1n', workstreamId: 'W1n' });
    expect(out[0].id).not.toBe('r1');
  });
});

describe('long monthsAfter reaches last year', () => {
  it('monthly 3 months after: Q1 2027 includes Oct-Dec 2026', () => {
    const t = { id: 'r', name: 'X', programId: 'p', workstreamId: 'w', picUid: null, frequency: 'monthly', due: { type: 'monthDay', monthsAfter: 3, day: 'last' }, startOffsetDays: 7, estHours: null, active: true };
    expect(periodsDueInQuarter(t, 2027, 'Q1').map((p) => p.period)).toEqual(['2026-10', '2026-11', '2026-12']);
  });
});

describe('describeRule', () => {
  it('the three plan examples', () => {
    expect(describeRule(md(1, 20))).toBe('20th of next month');
    expect(describeRule(md(1, 'last'))).toBe('Last day, 1 month after');
    expect(describeRule({ type: 'workday', n: 5 })).toBe('5th working day after');
  });
  it('other values and ordinals', () => {
    expect(describeRule(md(3, 'last'))).toBe('Last day, 3 months after');
    expect(describeRule(md(2, 1))).toBe('1st, 2 months after');
    expect(describeRule(md(1, 2))).toBe('2nd of next month');
    expect(describeRule(md(1, 3))).toBe('3rd of next month');
    expect(describeRule(md(1, 11))).toBe('11th of next month');
    expect(describeRule(md(1, 12))).toBe('12th of next month');
    expect(describeRule(md(1, 13))).toBe('13th of next month');
    expect(describeRule(md(1, 21))).toBe('21st of next month');
    expect(describeRule(md(1, 22))).toBe('22nd of next month');
    expect(describeRule({ type: 'workday', n: 1 })).toBe('1st working day after');
    expect(describeRule({ type: 'workday', n: 23 })).toBe('23rd working day after');
    expect(describeRule({ type: 'monthDay', monthsAfter: 0, day: 5 })).toBe('Invalid rule');
    expect(describeRule(null)).toBe('Invalid rule');
  });
});

describe('diffTemplates', () => {
  it('counts added, changed, removed by id', () => {
    const a = tpl({ id: 'a' });
    const b = tpl({ id: 'b' });
    const c = tpl({ id: 'c' });
    expect(diffTemplates([a, b, c], [a, { ...b, estHours: 3 }, tpl({ id: 'd' })])).toEqual({ added: 1, changed: 1, removed: 1 });
    expect(diffTemplates(undefined, [a])).toEqual({ added: 1, changed: 0, removed: 0 });
    expect(diffTemplates([a], [a])).toEqual({ added: 0, changed: 0, removed: 0 });
  });
});

describe('appendGenerated', () => {
  const tree = () => ({
    id: 'P', name: 'Op',
    programs: [
      { id: 'p1', workstreams: [{ id: 'w1', tasks: [{ id: 'a' }] }, { id: 'w2', tasks: [] }] },
      { id: 'p2', workstreams: [{ id: 'w3', tasks: [{ id: 'c' }] }] },
    ],
  });
  it('appends at the end of each work stream, leaves others untouched, ignores unknown', () => {
    const t = tree();
    const out = appendGenerated(t, [
      { workstreamId: 'w1', task: { id: 'n1' } },
      { workstreamId: 'w2', task: { id: 'n2' } },
      { workstreamId: 'w1', task: { id: 'n3' } },
      { workstreamId: 'zz', task: { id: 'n4' } },
    ]);
    expect(out.programs[0].workstreams[0].tasks.map((x) => x.id)).toEqual(['a', 'n1', 'n3']);
    expect(out.programs[0].workstreams[1].tasks.map((x) => x.id)).toEqual(['n2']);
    expect(out.programs[1]).toBe(t.programs[1]);
    expect(t.programs[0].workstreams[0].tasks).toHaveLength(1); // input not mutated
    expect(JSON.stringify(out)).not.toContain('n4');
  });
  it('nothing to create (or only unknown) returns the same tree', () => {
    const t = tree();
    expect(appendGenerated(t, [])).toBe(t);
    expect(appendGenerated(t, [{ workstreamId: 'zz', task: { id: 'x' } }])).toBe(t);
  });
});

describe('generationInputs', () => {
  it('collects (recurringId, period) of every task incl. dropped, and the work streams', () => {
    const t = { programs: [{ id: 'p1', workstreams: [{ id: 'w1', tasks: [
      { id: 'a', recurringId: 'r1', period: '2027-01', status: 'Dropped' }, { id: 'b' },
    ] }] }] };
    const { existing, wsExists } = generationInputs(t);
    expect(existing).toEqual([{ recurringId: 'r1', period: '2027-01' }]);
    expect(wsExists('w1')).toBe(true);
    expect(wsExists('w9')).toBe(false);
    const g = generateQuarter({ templates: [tpl({ id: 'r1' })], existing, year: 2027, quarter: 'Q1', nameOfUid: () => null, wsExists, idOf });
    expect(g.create.map((c) => c.task.period)).toEqual(['2026-12', '2027-02']);
    expect(g.skipped).toEqual([{ templateId: 'r1', period: '2027-01', reason: 'exists' }]);
  });
});
