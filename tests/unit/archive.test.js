import { describe, it, expect } from 'vitest';
import { isArchivedProject, archivePatch, unarchivePatch, openItemsCount, projectYear } from '../../src/projectLifecycle.js';
import { splitProjectIds, archiveGroups, bulkYears, bulkCandidates, bulkSummary } from '../../src/archive.js';

// Ops wave 1 G (spec 2026-12-03 §3.7).
const tree = (tasks = [], actions = []) => ({ programs: [{ id: 'pg', name: 'PG', workstreams: [{ id: 'w', name: 'W', tasks }] }], actionItems: actions });
const proj = (id, over = {}) => ({ id, name: id.toUpperCase(), ...tree(), ...over });

describe('archive patches', () => {
  it('AR-1 archive / unarchive keep everything else; independent of Closed', () => {
    const p = proj('a', { lifecycle: 'closed', closedAt: 'x' });
    const a = archivePatch(p, { by: 'HOD', now: '2027-01-05T00:00:00Z' });
    expect(a).toMatchObject({ lifecycle: 'closed', closedAt: 'x', archivedAt: '2027-01-05T00:00:00Z', archivedBy: 'HOD' });
    expect(isArchivedProject(a)).toBe(true);
    const u = unarchivePatch(a);
    expect(isArchivedProject(u)).toBe(false);
    expect(u.lifecycle).toBe('closed');
  });

  it('AR-2 open items: open tasks + open actions', () => {
    const p = proj('a', tree(
      [{ id: 't1', status: 'InProgress' }, { id: 't2', status: 'Submitted' }, { id: 't3', status: 'Completed' }, { id: 't4' }],
      [{ id: 'a1', status: 'Pending' }, { id: 'a2', status: 'Done' }, { id: 'a3', status: 'Cancelled' }, { id: 'a4' }],
    ));
    expect(openItemsCount(p)).toEqual({ tasks: 3, actions: 2, total: 5 });
  });

  it('AR-3 year: Operation year, else credit year, else created year', () => {
    expect(projectYear({ year: 2026, creditYear: 2025 })).toBe(2026);
    expect(projectYear({ creditYear: 2025, createdAt: '2024-03-01' })).toBe(2025);
    expect(projectYear({ createdAt: '2024-03-01' })).toBe(2024);
    expect(projectYear({})).toBeNull();
  });
});

describe('sidebar lists', () => {
  it('AR-4 archived leaves the tracking and Closed lists; a loaded project wins over the list flags', () => {
    const projects = { a: proj('a'), b: proj('b', { archivedAt: 'x' }), c: proj('c', { lifecycle: 'closed' }), e: proj('e') };
    const r = splitProjectIds({ projectIds: ['a', 'b', 'c', 'd', 'e', 'f'], projects, metaClosedIds: ['d', 'f', 'e'], metaArchivedIds: ['d', 'e'] });
    expect(r.activeIds).toEqual(['a', 'e']); // e: loaded, not archived any more (unarchived in this session)
    expect(r.closedIds).toEqual(['c', 'f']); // d: closed and archived (not loaded)
    expect(r.archivedIds).toEqual(['b', 'd']);
  });
});

describe('Archive page', () => {
  const projects = {
    a: proj('a', { year: 2026, kind: 'operation', archivedAt: 'x', lifecycle: 'closed' }),
    b: proj('b', { creditYear: 2025, archivedAt: 'x', ...tree([{ id: 't', status: 'Planned' }]) }),
    c: proj('c', { creditYear: 2026 }),
    d: proj('d', { creditYear: 2026, lifecycle: 'closed' }),
    e: proj('e', { creditYear: 2026, ...tree([{ id: 't', status: 'Planned' }]) }),
  };
  const ctx = { projects, names: { z: 'Old one' }, isClosedId: (id) => id === 'z' };

  it('AR-5 groups by year, newest first, not loaded last', () => {
    const g = archiveGroups(['b', 'a', 'z'], ctx);
    expect(g.map((x) => x.year)).toEqual([2026, 2025, null]);
    expect(g[0].rows[0]).toMatchObject({ id: 'a', kind: 'operation', closed: true, open: { total: 0 } });
    expect(g[1].rows[0].open).toEqual({ tasks: 1, actions: 0, total: 1 });
    expect(g[2].rows[0]).toMatchObject({ id: 'z', name: 'Old one', loaded: false, closed: true, open: null });
  });

  it('AR-6 bulk: years of loaded projects; closed or empty ticked, open work unticked', () => {
    expect(bulkYears(['c', 'd', 'e', 'z'], ctx)).toEqual([2026]);
    const rows = bulkCandidates(2026, ['c', 'd', 'e', 'z'], ctx);
    expect(rows.map((r) => [r.id, r.tick])).toEqual([['c', true], ['d', true], ['e', false]]);
    expect(bulkSummary(rows)).toBe('3 projects: C, D, E. They still hold 1 open item; those stay in the assignees\' My Work.');
  });
});
