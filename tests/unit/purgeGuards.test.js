import { describe, it, expect } from 'vitest';
import { taskUsage, purgePreview, purgeBlockedMessage } from '../../src/purgeGuards.js';

const t = (id, over = {}) => ({ id, name: `Task ${id}`, status: 'Planned', updates: [], checkIns: [], ...over });

describe('PG-1 taskUsage', () => {
  it('a fresh, an in-progress or a directly dropped task is unused', () => {
    expect(taskUsage(t('a'))).toEqual([]);
    expect(taskUsage(t('a', { status: 'InProgress', creditSharesMode: 'auto', creditShares: { x: 100 } }))).toEqual([]);
    // A direct Drop stamps the close fields: still unused.
    expect(taskUsage(t('a', { status: 'Dropped', approvedByUid: 'u1', approvedAt: 'x', closedByUid: 'u1' }))).toEqual([]);
    // The first date set on a new task is logged with from: null.
    expect(taskUsage(t('a', { deadlineHistory: [{ from: null, to: '2026-12-31' }] }))).toEqual([]);
  });
  it('lists every kind of history', () => {
    expect(taskUsage(t('a', { status: 'Completed' }))).toEqual(['completed']);
    expect(taskUsage(t('a', { status: 'Submitted', closeRequest: { id: 'c' } }))).toEqual(['sent for approval']);
    expect(taskUsage(t('a', { status: 'Dropped', closeRequestHistory: [{ id: 'c' }] }))).toEqual(['close request history']);
    expect(taskUsage(t('a', {
      updates: [{ id: 'u' }], checkIns: [{ id: 'c' }], deadlineHistory: [{ from: '2026-12-01', to: '2026-12-31' }],
      creditSharesMode: 'manual', blockerResolutions: { b1: {} },
    }))).toEqual(['updates', 'check-ins', 'deadline changes', 'manual credit split', 'blockers']);
    expect(taskUsage(t('a', { deadlineRequest: { to: 'x' } }))).toEqual(['deadline changes']);
  });
});

describe('PG-2 purgePreview', () => {
  const ws1 = { id: 'w1', name: 'WS 1', tasks: [t('a'), t('b', { status: 'Dropped' })] };
  const ws2 = { id: 'w2', name: 'WS 2', tasks: [t('c', { updates: [{ id: 'u' }] })] };
  const pg = { id: 'p1', name: 'P', workstreams: [ws1, ws2] };
  const project = { programs: [pg], actionItems: [{ id: 'x', relatedTaskId: 'b' }], decisions: [{ id: 'd', relatedTaskIds: ['a'] }] };

  it('covers a program, a work stream and a single task', () => {
    expect(purgePreview({ programs: [pg] }, pg).taskIds).toEqual(['a', 'b', 'c']);
    expect(purgePreview({ programs: [pg] }, ws1)).toEqual({ taskIds: ['a', 'b'], blocked: [] });
    expect(purgePreview({ programs: [pg] }, ws1.tasks[0])).toEqual({ taskIds: ['a'], blocked: [] });
    expect(purgePreview({}, { id: 'w', tasks: [] })).toEqual({ taskIds: [], blocked: [] });
  });
  it('blocks used tasks and tasks linked from an action or a decision', () => {
    expect(purgePreview(project, pg).blocked).toEqual([
      { id: 'a', name: 'Task a', reasons: ['linked decision'] },
      { id: 'b', name: 'Task b', reasons: ['linked action'] },
      { id: 'c', name: 'Task c', reasons: ['updates'] },
    ]);
  });
});

describe('PG-3 purgeBlockedMessage', () => {
  it('names the tasks and caps the list', () => {
    const blocked = Array.from({ length: 8 }, (_, i) => ({ name: `T${i}`, reasons: ['updates'] }));
    const msg = purgeBlockedMessage('work stream', blocked, 6);
    expect(msg).toContain("This work stream can't be deleted: 8 tasks have history");
    expect(msg).toContain('• T5: updates');
    expect(msg).not.toContain('• T6');
    expect(msg).toContain('• …and 2 more');
    expect(purgeBlockedMessage('program', [{ name: 'X', reasons: ['completed'] }])).toContain('Drop it instead');
  });
});
