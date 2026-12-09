import { describe, it, expect } from 'vitest';
import { submitterRole, importRequestLabel, ownerImportItems, submitterImportItems } from '../../src/importRequests.js';
import { ownerQueue } from '../../src/ownerQueue.js';

// Spec 2026-12-09 §4.
const roles = { programs: { p1: { pmUid: 'a', deputyUid: 'b' }, p2: { pmUid: 'c', deputyUid: null } }, coordinatorUids: ['d', 'c'] };

describe('import requests', () => {
  it('IR-1 role: PM / Deputy as their program, else Coordinator, else none', () => {
    expect(submitterRole('a', roles)).toEqual({ ok: true, asProgramId: 'p1' });
    expect(submitterRole('b', roles)).toEqual({ ok: true, asProgramId: 'p1' });
    expect(submitterRole('c', roles)).toEqual({ ok: true, asProgramId: 'p2' });
    expect(submitterRole('d', roles)).toEqual({ ok: true, asProgramId: null });
    expect(submitterRole('e', roles).ok).toBe(false);
    expect(submitterRole('a', null).ok).toBe(false);
  });

  it('IR-2 label', () => {
    expect(importRequestLabel({ fileName: 'plan.xlsx', summary: { programs: 2, workstreams: 0, tasks: 48 } })).toBe('plan.xlsx · 2 new programs, 48 tasks');
    expect(importRequestLabel({ fileName: 'x.xlsx', summary: { programs: 0, workstreams: 1, tasks: 1 } })).toBe('x.xlsx · 1 new work stream, 1 task');
  });

  const now = new Date('2026-12-14T03:00:00Z'); // Monday
  const reqs = [
    { id: 'r1', projectId: 'pa', status: 'Pending', submittedByUid: 'a', submittedAt: '2026-12-09T03:00:00Z' },
    { id: 'r2', projectId: 'pa', status: 'Pending', submittedByUid: 'a', submittedAt: '2026-12-13T03:00:00Z' },
    { id: 'r3', projectId: 'pa', status: 'Rejected', submittedByUid: 'a', submittedAt: '2026-12-01T03:00:00Z', decidedAt: '2026-12-10T03:00:00Z' },
    { id: 'r4', projectId: 'pa', status: 'Approved', submittedByUid: 'a', submittedAt: '2026-11-20T03:00:00Z', decidedAt: '2026-12-01T03:00:00Z' },
    { id: 'r5', projectId: 'pa', status: 'Withdrawn', submittedByUid: 'a', submittedAt: '2026-12-12T03:00:00Z' },
    { id: 'r6', projectId: 'gone', status: 'Pending', submittedByUid: 'a', submittedAt: '2026-12-12T03:00:00Z' },
  ];
  const projects = { pa: { id: 'pa', name: 'PA', programs: [] } };

  it('IR-3 owner items: pending of loaded projects, longest wait first', () => {
    const items = ownerImportItems(reqs, projects, now);
    expect(items.map((i) => i.request.id)).toEqual(['r1', 'r2']);
    expect(items[0]).toMatchObject({ kind: 'import', project: projects.pa });
    expect(items[0].waitingDays).toBeGreaterThan(items[1].waitingDays);
  });

  it('IR-4 submitter items: pending + decided within 7 days, newest first; not withdrawn', () => {
    expect(submitterImportItems(reqs, 'a', now).map((r) => r.id)).toEqual(['r2', 'r6', 'r1', 'r3']);
    expect(submitterImportItems(reqs, 'z', now)).toEqual([]);
  });

  it('IR-5 ownerQueue merges import items', () => {
    const q = ownerQueue(projects, now, { importRequests: reqs });
    expect(q.filter((i) => i.kind === 'import').map((i) => i.request.id)).toEqual(['r1', 'r2']);
  });
});
