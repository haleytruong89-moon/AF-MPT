// HOD 11/12/2026 (option B): the Owner may hard-delete things created by mistake.
// A task may be deleted only when it was never used: nothing in it is history that
// counts for performance or credit. Anything else stays Drop-only (CLAUDE.md).
// Pure helpers: the App uses them for the preview, the v2 save planner re-checks the
// stored task with taskUsage before it writes a delete.

const nonEmpty = (v) => (Array.isArray(v) ? v.length > 0 : !!(v && typeof v === 'object' && Object.keys(v).length));

/** Why a task counts as used (empty list = unused, may be deleted). Short English reasons. */
export function taskUsage(task) {
  const t = task || {};
  const out = [];
  if (t.status === 'Submitted' || t.status === 'Completed') out.push(t.status === 'Completed' ? 'completed' : 'sent for approval');
  // A direct Drop also stamps approvedByUid / closedByUid, so stamps alone are not use;
  // a close request (sent, approved, rejected or withdrawn) is.
  else if (t.closeRequest || nonEmpty(t.closeRequestHistory)) out.push('close request history');
  if (nonEmpty(t.updates)) out.push('updates');
  if (nonEmpty(t.checkIns)) out.push('check-ins');
  // The first date set on a new task is logged too (from: null); only a moved date counts.
  const moved = Array.isArray(t.deadlineHistory) && t.deadlineHistory.some((h) => h && h.from != null);
  if (moved || t.deadlineRequest || nonEmpty(t.deadlineRequestHistory)) out.push('deadline changes');
  // Auto shares are stored on ordinary PIC edits; only a manual split is a decision.
  if (t.creditSharesMode === 'manual') out.push('manual credit split');
  if (nonEmpty(t.blockerResolutions)) out.push('blockers');
  return out;
}

/** Actions / decisions of the project that point at one of these task ids. */
function linksTo(project, ids) {
  const set = new Set(ids);
  const hit = new Map();
  for (const a of project?.actionItems || []) {
    if (a && set.has(a.relatedTaskId)) hit.set(a.relatedTaskId, [...(hit.get(a.relatedTaskId) || []), 'linked action']);
  }
  for (const d of project?.decisions || []) {
    for (const id of d?.relatedTaskIds || []) if (set.has(id)) hit.set(id, [...(hit.get(id) || []), 'linked decision']);
  }
  return hit;
}

function tasksOf(node) {
  if (!node) return [];
  if (Array.isArray(node.workstreams)) return node.workstreams.flatMap((w) => w.tasks || []);
  if (Array.isArray(node.tasks)) return node.tasks;
  return [node];
}

/**
 * What deleting a program / work stream / task would remove.
 * node: a program (has workstreams), a work stream (has tasks) or a task.
 * -> { taskIds, blocked: [{ id, name, reasons }] }; ok to delete when blocked is empty.
 */
export function purgePreview(project, node) {
  const tasks = tasksOf(node).filter(Boolean);
  const links = linksTo(project, tasks.map((t) => t.id));
  const blocked = [];
  for (const t of tasks) {
    const reasons = [...new Set([...taskUsage(t), ...(links.get(t.id) || [])])];
    if (reasons.length) blocked.push({ id: t.id, name: t.name || '(no name)', reasons });
  }
  return { taskIds: tasks.map((t) => t.id), blocked };
}

/** Dialog text listing the tasks that keep a program / work stream (at most `max` lines). */
export function purgeBlockedMessage(what, blocked, max = 6) {
  const lines = blocked.slice(0, max).map((b) => `• ${b.name}: ${b.reasons.join(', ')}`);
  if (blocked.length > max) lines.push(`• …and ${blocked.length - max} more`);
  const n = blocked.length;
  return `This ${what} can't be deleted: ${n} task${n === 1 ? ' has' : 's have'} history that is kept for performance and credit.\n\n${lines.join('\n')}\n\nDrop ${n === 1 ? 'it' : 'them'} instead, or move ${n === 1 ? 'it' : 'them'} to another work stream first.`;
}
