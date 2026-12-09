import { describe, it, expect } from 'vitest';
import { importStatus, importPreview, importSummary, applyImport } from '../../src/importPrograms.js';

// Spec 2026-12-09 §3.
const dir = { lan: { id: 'lan@x', name: 'Lan' }, an: { id: 'an@x', name: 'An' } };
const resolvePerson = (raw) => { const p = dir[String(raw).trim().toLowerCase()]; return p ? { ...p, known: true } : { known: false, name: raw }; };
const opts = { resolvePerson, groups: ['AF', 'HR'] };
const tree = {
  id: 'pa', name: 'P',
  programs: [{ id: 'p1', name: 'Close', raid: [], workstreams: [{ id: 'w1', name: 'Monthly', start: '2027-01-01', end: '2027-03-31', tasks: [{ id: 't0', name: 'Old task', status: 'InProgress' }] }] }],
};
const row = (n, over = {}) => ({ row: n, program: 'Close', workstream: 'Monthly', task: `Task ${n}`, status: '', pic: 'Lan', contributors: [], start: '2027-01-05', end: '2027-01-20', startRaw: 'x', endRaw: 'x', ...over });
let seq = 0;
const newId = (p) => `${p}${++seq}`;

describe('importStatus', () => {
  it('IP-1 planned / in progress pass; closed and unknown are errors', () => {
    expect(importStatus('')).toBe('Planned');
    expect(importStatus('In Progress')).toBe('InProgress');
    expect(importStatus('Completed').error).toMatch(/not imported/);
    expect(importStatus('Dropped').error).toMatch(/not imported/);
    expect(importStatus('Later').error).toMatch(/not Planned/);
  });
});

describe('importPreview', () => {
  it('IP-2 matches existing program / work stream by name (case, spaces); new ones get task date range', () => {
    const pv = importPreview(tree, [
      row(2, { program: ' close ', workstream: 'MONTHLY' }),
      row(3, { program: 'Reporting', workstream: 'Pack', start: '2027-02-01', end: '2027-02-10' }),
      row(4, { program: 'Reporting', workstream: 'Pack', start: '2027-01-15', end: '2027-03-01' }),
    ], opts);
    expect(pv.errors).toEqual([]);
    expect(pv.programs[0]).toMatchObject({ name: 'Close', id: 'p1', isNew: false });
    expect(pv.programs[0].workstreams[0]).toMatchObject({ id: 'w1', isNew: false });
    expect(pv.programs[1].workstreams[0]).toMatchObject({ name: 'Pack', isNew: true, start: '2027-01-15', end: '2027-03-01' });
    expect(pv.counts).toEqual({ programs: 1, workstreams: 1, tasks: 3, skipped: 0 });
    expect(importSummary(pv.counts)).toBe('1 new program, 1 new work stream, 3 tasks');
  });

  it('IP-3 same task name in the work stream (existing or earlier row) is skipped and listed', () => {
    const pv = importPreview(tree, [row(2, { task: 'old TASK' }), row(3, { task: 'New' }), row(4, { task: 'new' })], opts);
    expect(pv.programs[0].workstreams[0].skipped).toEqual(['old TASK', 'new']);
    expect(pv.counts.tasks).toBe(1);
    expect(importSummary(pv.counts)).toContain('2 skipped');
  });

  it('IP-4 blocking errors: unknown person, bad date, end before start, outside an existing work stream, closed status', () => {
    const pv = importPreview(tree, [
      row(2, { pic: 'Nobody' }),
      row(3, { start: null, startRaw: '32/13/2027' }),
      row(4, { start: '2027-02-01', end: '2027-01-01' }),
      row(5, { end: '2027-05-01' }),
      row(6, { status: 'Completed' }),
      row(7, { contributors: ['HR', 'Ghost'] }),
    ], opts);
    expect(pv.errors.map((e) => e.row)).toEqual([2, 3, 4, 5, 6, 7]);
    expect(pv.unknown).toEqual(['Nobody', 'Ghost']);
  });

  it('IP-5 people: PIC and person contributors (not departments) are collected', () => {
    const pv = importPreview(tree, [row(2, { contributors: ['an', 'AF'] })], opts);
    expect(pv.people.sort()).toEqual(['an@x', 'lan@x']);
    expect(pv.programs[0].workstreams[0].add[0]).toMatchObject({ pic: 'Lan', contributors: ['An', 'AF'] });
  });

  it('IP-6 a file with nothing new is an error; empty task rows are ignored', () => {
    expect(importPreview(tree, [row(2, { task: 'Old task' })], opts).errors[0].message).toBe('No new task to import');
    expect(importPreview(tree, [{ row: 2 }, row(3)], opts).errors).toEqual([]);
  });
});

describe('applyImport', () => {
  it('IP-7 adds tasks; existing tasks untouched; new program / work stream created', () => {
    const pv = importPreview(tree, [row(2), row(3, { program: 'Reporting', workstream: 'Pack', status: 'In progress', estHours: 8 })], opts);
    const next = applyImport(tree, pv, { newId });
    expect(next.programs[0].workstreams[0].tasks.map((t) => t.name)).toEqual(['Old task', 'Task 2']);
    expect(next.programs[0].workstreams[0].tasks[0]).toBe(tree.programs[0].workstreams[0].tasks[0]);
    expect(next.programs[1]).toMatchObject({ name: 'Reporting', raid: [] });
    expect(next.programs[1].workstreams[0]).toMatchObject({ name: 'Pack', start: '2027-01-05', end: '2027-01-20' });
    expect(next.programs[1].workstreams[0].tasks[0]).toMatchObject({ status: 'InProgress', pic: 'Lan', estHours: 8, health: 'green' });
    expect(tree.programs[0].workstreams[0].tasks.length).toBe(1);
  });

  it('IP-8 refuses a preview with errors', () => {
    const pv = importPreview(tree, [row(2, { pic: 'Nobody' })], opts);
    expect(() => applyImport(tree, pv, { newId })).toThrow();
  });
});
