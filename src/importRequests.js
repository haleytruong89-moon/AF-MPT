// Import requests (spec docs/superpowers/specs/2026-12-09-import-programs-design.md §4). Pure.
import { workingDaysSince } from './approvalsInbox.js';

export const IMPORT_KEEP_DAYS = 7;
export const IMPORT_MAX_ROWS = 500;

/**
 * May uid send an import request for this project, and as what? roles = v2 roles
 * ({ programs: { [pid]: { pmUid, deputyUid } }, coordinatorUids }). PM / Deputy first (their
 * program id, in program order), else Coordinator (asProgramId null). -> { ok, asProgramId }
 */
export function submitterRole(uid, roles) {
  if (!uid || !roles) return { ok: false, asProgramId: null };
  for (const [pid, m] of Object.entries(roles.programs || {})) {
    if (m && (m.pmUid === uid || m.deputyUid === uid)) return { ok: true, asProgramId: pid };
  }
  if ((roles.coordinatorUids || []).includes(uid)) return { ok: true, asProgramId: null };
  return { ok: false, asProgramId: null };
}

const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

/** "plan.xlsx · 2 new programs, 48 tasks". */
export function importRequestLabel(req) {
  const s = req?.summary || {};
  const parts = [];
  if (s.programs) parts.push(plural(s.programs, 'new program'));
  if (s.workstreams) parts.push(plural(s.workstreams, 'new work stream'));
  parts.push(plural(s.tasks || 0, 'task'));
  return `${req?.fileName || 'file'} · ${parts.join(', ')}`;
}

/** Owner: pending requests -> queue items { kind: 'import', project, request, waitingDays }, oldest first. */
export function ownerImportItems(requests, projectsById, now = new Date()) {
  return (requests || [])
    .filter((r) => r && r.status === 'Pending' && projectsById?.[r.projectId])
    .map((r) => ({ kind: 'import', project: projectsById[r.projectId], request: r, waitingDays: r.submittedAt ? workingDaysSince(r.submittedAt, now) : 0 }))
    .sort((a, b) => b.waitingDays - a.waitingDays);
}

/** Submitter: own pending requests + decided ones for IMPORT_KEEP_DAYS days, newest first. */
export function submitterImportItems(requests, uid, now = new Date()) {
  const cutoff = now.getTime() - IMPORT_KEEP_DAYS * 86400000;
  return (requests || [])
    .filter((r) => r && r.submittedByUid === uid
      && (r.status === 'Pending' || ((r.status === 'Approved' || r.status === 'Rejected') && r.decidedAt && Date.parse(r.decidedAt) >= cutoff)))
    .sort((a, b) => String(b.submittedAt || '').localeCompare(String(a.submittedAt || '')));
}
