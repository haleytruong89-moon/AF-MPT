import { describe, it, expect } from 'vitest';
import {
  FREQUENCIES, periodEnd, periodLabel, addWorkingDays, dueDate, validateTemplate,
  periodsDueInQuarter, generateQuarter, remapTemplates, describeRule, diffTemplates, appendGenerated, generationInputs,
  recurringTaskId, nothingToCreateText, previewChecks, rollForwardPatch, droppedTemplateCount,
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
  it('stable task ids (review I1): same ids on every run; an existing id counts as exists', () => {
    const a = generateQuarter({ ...base, existing: [], templates: [tpl()] });
    const b = generateQuarter({ ...base, existing: [], templates: [tpl()] });
    expect(a.create.map((c) => c.task.id)).toEqual(['t_rc_r1_2026-12', 't_rc_r1_2027-01', 't_rc_r1_2027-02']);
    expect(b.create.map((c) => c.task.id)).toEqual(a.create.map((c) => c.task.id));
    expect(recurringTaskId('rt_m1x.9/z', '2027-Q1')).toBe('t_rc_rt_m1x_9_z_2027-Q1');
    const c = generateQuarter({ ...base, existing: [], existingIds: ['t_rc_r1_2027-01'], templates: [tpl()] });
    expect(c.create.map((x) => x.task.period)).toEqual(['2026-12', '2027-02']);
    expect(c.skipped).toEqual([{ templateId: 'r1', period: '2027-01', reason: 'exists' }]);
  });
  it('ambiguous PIC name (review M2): no PIC, listed in ambiguousPic, not in noPic', () => {
    const r = generateQuarter({ ...base, existing: [], isAmbiguous: (u) => u === 'u1', templates: [tpl({ picUid: 'u1' })] });
    expect(r.create.every((c) => c.task.pic === null)).toBe(true);
    expect(r.ambiguousPic).toEqual(['r1']);
    expect(r.noPic).toEqual([]);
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
      { programs: { p1: 'P1n' }, workstreams: { w1: 'W1n' } }, (k) => `${k}_new`,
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
    const { existing, existingIds, wsExists } = generationInputs(t);
    expect(existing).toEqual([{ recurringId: 'r1', period: '2027-01' }]);
    expect(existingIds).toEqual(['a', 'b']);
    expect(wsExists('w1')).toBe(true);
    expect(wsExists('w9')).toBe(false);
    const g = generateQuarter({ templates: [tpl({ id: 'r1' })], existing, year: 2027, quarter: 'Q1', nameOfUid: () => null, wsExists, idOf });
    expect(g.create.map((c) => c.task.period)).toEqual(['2026-12', '2027-02']);
    expect(g.skipped).toEqual([{ templateId: 'r1', period: '2027-01', reason: 'exists' }]);
  });
});

describe('nothingToCreateText (review M7)', () => {
  it('states the actual reasons', () => {
    const r = { skipped: [
      { templateId: 'a', period: '2027-01', reason: 'exists' }, { templateId: 'a', period: '2027-02', reason: 'exists' },
      { templateId: 'b', period: null, reason: 'inactive' }, { templateId: 'c', period: null, reason: 'no-workstream' },
      { templateId: 'd', period: null, reason: 'invalid' },
    ] };
    expect(nothingToCreateText(r, 'Q1 2027')).toBe('Nothing to create for Q1 2027: 2 already exist, 1 inactive, 1 work stream missing, 1 invalid.');
    expect(nothingToCreateText({ skipped: [] }, 'Q1 2027')).toBe('Nothing to create for Q1 2027: no template has a period due in it.');
  });
});

describe('previewChecks (review I2, M5, M8)', () => {
  const tree = {
    programs: [{ id: 'p1', workstreams: [
      { id: 'w1', start: '2027-01-01', end: '2027-02-28', tasks: [{ id: 'x', name: 'vat return · jan 2027 ' }] },
      { id: 'w2', tasks: [] },
    ] }],
    __v2: { roles: { workstreams: { w2: { start: '2027-03-01', end: null } } } },
  };
  const templates = [tpl({ id: 'r1', picUid: 'u1' }), tpl({ id: 'r2', workstreamId: 'w2', picUid: 'u2' }), tpl({ id: 'r3', picUid: 'u3' })];
  const mk = (id, rid, ws, name, start, end, pic) => ({ workstreamId: ws, task: { id, recurringId: rid, name, start, end, pic } });
  it('non-members, same name in the work stream, outside work stream dates', () => {
    const create = [
      mk('a', 'r1', 'w1', 'VAT return · Jan 2027', '2027-02-15', '2027-02-22', 'Lybk'),
      mk('b', 'r1', 'w1', 'VAT return · Feb 2027', '2027-03-15', '2027-03-22', 'Lybk'),
      mk('c', 'r2', 'w2', 'PIT · Jan 2027', '2027-02-15', '2027-02-22', 'Bob'),
      mk('d', 'r3', 'w1', 'CIT · Q4 2026', '2027-01-20', '2027-01-27', null), // no PIC: not counted
    ];
    const r = previewChecks({ tree, templates, create, memberUids: ['u2'] });
    expect(r.nonMemberUids).toEqual(['u1']);
    expect([...r.sameName]).toEqual(['a']);
    expect([...r.outsideWs].sort()).toEqual(['b', 'c']);
  });
});

describe('rollForwardPatch', () => {
  const idMap = { programs: { p1: 'P1n' }, workstreams: { w1: 'W1n' } };
  const ids = (k) => `${k}_x`;
  it('operation with a valid year: next year, pool 0, templates remapped', () => {
    const src = { kind: 'operation', year: 2026, creditPoints: 500, recurring: [tpl(), tpl({ id: 'r2', workstreamId: 'w9' })] };
    const p = rollForwardPatch(src, { idMap, idOf: ids });
    expect(p).toMatchObject({ kind: 'operation', year: 2027, creditPoints: 0 });
    expect(p.recurring).toHaveLength(1);
    expect(p.recurring[0]).toMatchObject({ id: 'rt_x', programId: 'P1n', workstreamId: 'W1n', name: 'VAT return' });
  });
  it('operation without templates: no recurring field', () => {
    expect(rollForwardPatch({ kind: 'operation', year: '2026' }, { idMap, idOf: ids })).toEqual({ kind: 'operation', year: 2027, creditPoints: 0 });
  });
  it('change / missing kind: empty patch', () => {
    expect(rollForwardPatch({ kind: 'change', year: 2026 }, { idMap, idOf: ids })).toEqual({});
    expect(rollForwardPatch({ year: 2026 }, { idMap, idOf: ids })).toEqual({});
    expect(rollForwardPatch(null, { idMap, idOf: ids })).toEqual({});
  });
  it('operation without a valid year: kind only', () => {
    expect(rollForwardPatch({ kind: 'operation', recurring: [tpl()] }, { idMap, idOf: ids })).toEqual({ kind: 'operation' });
    expect(rollForwardPatch({ kind: 'operation', year: 'abc' }, { idMap, idOf: ids })).toEqual({ kind: 'operation' });
  });
});

describe('droppedTemplateCount (review M4)', () => {
  const idMap = { programs: { p1: 'P1n' }, workstreams: { w1: 'W1n' } };
  it('counts templates whose work stream was not copied', () => {
    const src = { kind: 'operation', year: 2026, recurring: [tpl(), tpl({ id: 'r2', workstreamId: 'w9' }), tpl({ id: 'r3', workstreamId: 'w8' })] };
    expect(droppedTemplateCount(src, idMap)).toBe(2);
    expect(droppedTemplateCount({ ...src, recurring: [tpl()] }, idMap)).toBe(0);
    expect(droppedTemplateCount({ kind: 'operation', year: 2026 }, idMap)).toBe(0);
  });
  it('0 when no templates are rolled forward at all', () => {
    expect(droppedTemplateCount({ kind: 'change', year: 2026, recurring: [tpl({ workstreamId: 'w9' })] }, idMap)).toBe(0);
    expect(droppedTemplateCount({ kind: 'operation', recurring: [tpl({ workstreamId: 'w9' })] }, idMap)).toBe(0);
    expect(droppedTemplateCount(null, idMap)).toBe(0);
  });
});
