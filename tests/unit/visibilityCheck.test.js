import { describe, it, expect } from 'vitest';
import { visibilityOf, restrictLockout, outsideMembers, lockoutByPerson, rollForwardAccess } from '../../src/visibilityCheck.js';

// Ops wave 1 F (spec 2026-12-03 §3.6).
const t = (id, status, picUid, contributorUids = [], name = id) => ({ id, data: { status, picUid, contributorUids, name } });
const a = (id, status, picUid, title = id) => ({ id, data: { status, picUid, title } });

describe('visibility checks', () => {
  it('VC-1 visibility defaults to restricted', () => {
    expect(visibilityOf({})).toBe('restricted');
    expect(visibilityOf({ visibility: 'department' })).toBe('department');
    expect(visibilityOf(null)).toBe('restricted');
  });

  it('VC-2 lockout: open work of people outside the project; closed work and members ignored', () => {
    const rows = restrictLockout({
      memberUids: ['m1'],
      tasks: [t('T1', 'InProgress', 'x1', ['m1', 'x2'], 'Close books'), t('T2', 'Completed', 'x3'), t('T3', 'Submitted', 'm1'), t('T4', 'Dropped', 'x4')],
      actions: [a('A1', 'Pending', 'x5', 'Call bank'), a('A2', 'Done', 'x6'), a('A3', 'Cancelled', 'x7')],
    });
    expect(rows.map((r) => [r.uid, r.where])).toEqual([['x1', 'task T1 PIC'], ['x2', 'task T1 contributor'], ['x5', 'action A1 PIC']]);
    expect(rows[2].name).toBe('Call bank');
  });

  it('VC-3 outside members: active people not in the project, unique, sorted', () => {
    expect(outsideMembers({ memberUids: ['b'], activeUids: ['c', 'a', 'b', 'a', null] })).toEqual(['a', 'c']);
  });

  it('VC-4 lockout grouped per person for the dialog', () => {
    const g = lockoutByPerson(restrictLockout({ memberUids: [], tasks: [t('T1', 'Planned', 'x', ['x'], 'Close'), t('T2', 'Planned', 'x', [], 'VAT')], actions: [] }));
    expect(g).toEqual([{ uid: 'x', items: ['Task "Close" (PIC)', 'Task "Close" (contributor)', 'Task "VAT" (PIC)'] }]);
  });

  it('VC-5 roll-forward access: active people only, Owner left out, webhook trimmed', () => {
    const r = rollForwardAccess({
      memberUids: ['o', 'a', 'gone', 'a'], coordinatorUids: ['gone', 'c'], visibility: 'department', webhook: ' https://chat.googleapis.com/x ',
      isActive: (u) => u !== 'gone', ownerUids: ['o'],
    });
    expect(r).toEqual({ memberUids: ['a'], coordinatorUids: ['c'], visibility: 'department', webhook: 'https://chat.googleapis.com/x' });
    expect(rollForwardAccess({ isActive: () => true })).toEqual({ memberUids: [], coordinatorUids: [], visibility: 'restricted', webhook: null });
  });
});
