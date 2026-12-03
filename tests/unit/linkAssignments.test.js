import { describe, it, expect } from 'vitest';
import { linkChanges, linkGrants, linkRows, linkOps, linkPreviewText, unlinkedCount } from '../../src/linkAssignments.js';
import { buildDirectoryIndex, aliasesAfterRename } from '../../src/directory.js';

// Ops wave 1 C (review 03/12 R3, S3).
const entries = [
  { email: 'lan@smartosc.com', displayName: 'Lan Pham', aliases: ['Lan P'], status: 'active' },
  { email: 'old@smartosc.com', displayName: 'Old Person', status: 'deactivated' },
  { email: 'carol@smartosc.com', displayName: 'Carol' }, // invite, never signed in
  { email: 'nam.a@smartosc.com', displayName: 'Nam A', aliases: ['Nam'], status: 'active' },
  { email: 'nam.b@smartosc.com', displayName: 'Nam B', aliases: ['Nam'], status: 'active' },
];
const dirIndex = buildDirectoryIndex(entries);
const uidByEmail = new Map([['lan@smartosc.com', 'u_lan'], ['old@smartosc.com', 'u_old'], ['nam.a@smartosc.com', 'u_na'], ['nam.b@smartosc.com', 'u_nb']]);
const statusOf = new Map([['u_lan', 'active'], ['u_old', 'deactivated'], ['u_na', 'active'], ['u_nb', 'active']]);
const task = (id, over = {}) => ({ id, data: { name: id, status: 'InProgress', pic: null, picUid: null, contributors: [], contributorUids: [], version: 2, ...over } });
const run = (tasks, actions = [], doc = {}) => linkChanges({ state: { doc: { contributorRegistry: ['Tax team'], ...doc }, tasks, actions }, dirIndex, uidByEmail, statusOf });

describe('linkChanges', () => {
  it('LA-1 alias match links the PIC; deactivated and invite-only are listed, not linked', () => {
    const r = run([task('t1', { pic: 'Lan P' }), task('t2', { pic: 'Old Person' }), task('t3', { pic: 'Carol' }), task('t4', { pic: 'Tax team' })]);
    expect(r.changes.map((c) => [c.id, c.fields.map((f) => [f.key, f.after])])).toEqual([['t1', [['picUid', 'u_lan'], ['picEmail', 'lan@smartosc.com']]]]);
    expect(r.inactive.map((x) => x.where)).toEqual(['task t2 PIC']);
    expect(r.unresolved.map((x) => x.reason)).toEqual(['carol@smartosc.com has not signed in yet']);
  });

  it('LA-2 an ambiguous name is a conflict, not a change', () => {
    const r = run([task('t1', { pic: 'Nam' })]);
    expect(r.changes).toEqual([]);
    expect(r.conflicts).toHaveLength(1);
  });

  it('LA-3 contributors on tasks are appended; actions link the PIC only', () => {
    const r = run([task('t1', { contributors: ['Lan Pham'], contributorUids: ['u_x'] })], [{ id: 'a1', data: { title: 'A', pic: 'Lan Pham', version: 1 } }]);
    expect(r.changes[0].fields).toEqual([{ key: 'contributorUids', had: true, before: ['u_x'], after: ['u_x', 'u_lan'] }]);
    expect(r.changes[1]).toMatchObject({ kind: 'actions', id: 'a1', name: 'A' });
  });
});

describe('linkGrants / linkRows / linkOps', () => {
  const r = run([task('t1', { pic: 'Lan Pham' })]);

  it('LA-4 grants on a restricted project only, minus people already members', () => {
    expect(linkGrants({ memberUids: [], memberIds: [] }, r.changes)).toEqual(['u_lan']);
    expect(linkGrants({ memberUids: ['u_lan'], memberIds: ['u_lan'] }, r.changes)).toEqual([]);
    expect(linkGrants({ visibility: 'department' }, r.changes)).toEqual([]);
  });

  it('LA-5 one preview row per person linked', () => {
    expect(linkRows(r.changes)).toEqual([{ kind: 'tasks', id: 't1', name: 't1', field: 'PIC', uid: 'u_lan' }]);
  });

  it('LA-6 ops rewrite the stored doc with the new fields and expect its version', () => {
    const stored = { name: 't1', pic: 'Lan Pham', picUid: null, version: 2, updatedBy: 'x', updatedAt: 'y', updates: [{ text: 'hi' }] };
    const docs = { tasks: new Map([['t1', { version: 2, data: stored }]]), actions: new Map() };
    expect(linkOps(r.changes, docs)).toEqual([{
      kind: 'tasks', op: 'update', id: 't1', expectVersion: 2,
      data: { name: 't1', pic: 'Lan Pham', picUid: 'u_lan', picEmail: 'lan@smartosc.com', updates: [{ text: 'hi' }] },
    }]);
  });
});

describe('aliasesAfterRename', () => {
  it('AR-1 the old name becomes an alias once; unchanged or same-folded name adds nothing', () => {
    expect(aliasesAfterRename('Lan Pham', 'Phạm Thị Lan', ['Lan P'])).toEqual(['Lan P', 'Lan Pham']);
    expect(aliasesAfterRename('Lan Pham', 'lan pham', ['Lan P'])).toEqual(['Lan P']);
    expect(aliasesAfterRename('Lan Pham', 'Lan', ['lan pham'])).toEqual(['lan pham']);
    expect(aliasesAfterRename('', 'Lan', [])).toEqual([]);
  });
});

describe('linkPreviewText / unlinkedCount', () => {
  const previews = [
    { name: 'CRP', rows: [{ kind: 'tasks', name: 'Close Q4', field: 'PIC', person: 'Lan Pham' }, { kind: 'actions', name: 'Call bank', field: 'PIC', person: 'Lan Pham' }], grants: ['u_lan'], skipped: 0, conflicts: [] },
    { name: 'MA', rows: [{ kind: 'tasks', name: 'X', field: 'PIC', person: 'Minh' }], grants: [], skipped: 0, conflicts: ['task t: "Nam" matches more than one person'] },
  ];
  it('LA-7 lists people per project, caps the list, names projects with alias conflicts', () => {
    const text = linkPreviewText(previews, 2);
    expect(text).toContain('CRP (+1 member):');
    expect(text).toContain('  Lan Pham — PIC of task "Close Q4"');
    expect(text).toContain('…and 1 more.');
    expect(text).toContain('fix the aliases in People directory first): MA.');
  });
  it('LA-8 the count leaves out projects blocked by an alias conflict', () => {
    expect(unlinkedCount(previews)).toBe(2);
    expect(unlinkedCount(null)).toBe(0);
  });
});
