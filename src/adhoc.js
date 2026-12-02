// Add-hoc cases (plan docs/superpowers/plans/2026-12-02-work-structure-part3-5.md, R-j / R-k).
// Each work stream of an ADHOC program is one case; its details live in `ws.adhoc`.
// Lists are code constants (codes stable, labels can change). Pure.
import { FUNCTIONS, projectKind } from './workStructure.js';
import { taskHandInDate } from './coaching.js';

export const REQUEST_SOURCES = [
  { code: 'department', label: 'Department' },
  { code: 'bod', label: 'BOD' },
  { code: 'external', label: 'External party' },
  { code: 'internal', label: 'Internal (AF)' },
];

export const REQUESTER_DEPTS = ['HR', 'QA', 'GA', 'LEGAL', 'IT', 'FIN', 'AF', 'BOD', 'SALES', 'DELIVERY', 'OTHER']
  .map((code) => ({ code, label: code }));

export const REQUEST_TYPES = [
  { code: 'data_report', label: 'Data / report request' },
  { code: 'reconciliation', label: 'Reconciliation / investigation' },
  { code: 'tax_inquiry', label: 'Tax question / tax authority request' },
  { code: 'audit_support', label: 'Audit / inspection support' },
  { code: 'contract_payment', label: 'Contract or payment issue' },
  { code: 'system_setup', label: 'System / master data setup' },
  { code: 'policy_advice', label: 'Policy / procedure advice' },
  { code: 'other', label: 'Other' },
];

export const CAUSES = [
  { code: 'unforeseen', label: 'Unforeseen' },
  { code: 'process_gap', label: 'Process gap' },
  { code: 'planning_gap', label: 'Planning gap' },
  { code: 'regulatory_change', label: 'Regulatory change' },
  { code: 'other', label: 'Other' },
];

export const NOTE_MAX = 2000;
export const UNSPECIFIED = 'unspecified';

const has = (list, code) => list.some((x) => x.code === code);
const arr = (v) => (Array.isArray(v) ? v : []);

/**
 * @typedef {{source:string,requesterDept:string,requestType:string,processKey:string|null,
 *   cause:string,planNextYear:boolean,note:string}} AdhocCase
 */

/** @returns {string|null} an error message, or null when the case is valid. */
export function validateCase(c) {
  if (!c || typeof c !== 'object') return 'Case details are missing';
  if (!has(REQUEST_SOURCES, c.source)) return 'Unknown request source';
  if (!has(REQUESTER_DEPTS, c.requesterDept)) return 'Unknown requesting department';
  if (!has(REQUEST_TYPES, c.requestType)) return 'Unknown request type';
  if (!has(CAUSES, c.cause)) return 'Unknown cause';
  if (c.processKey != null && (c.processKey === 'ADHOC' || !FUNCTIONS.some((f) => f.key === c.processKey))) {
    return 'Unknown process';
  }
  if (typeof c.planNextYear !== 'boolean') return 'Plan next year must be yes or no';
  if (c.note != null && (typeof c.note !== 'string' || c.note.length > NOTE_MAX)) return `Note is longer than ${NOTE_MAX} characters`;
  return null;
}

export const isAdhocProgram = (pg) => pg?.functionKey === 'ADHOC';

// Same date handling as coaching.js (local calendar day; 'YYYY-MM-DD' or timestamp).
const dayOf = (v) => {
  if (!v) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v));
  const d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(v);
  return Number.isNaN(d.getTime()) ? null : new Date(d.getFullYear(), d.getMonth(), d.getDate());
};

/**
 * Review of the add-hoc cases of a project. On time / late use the Coaching rule (CO-1):
 * a Completed task is on time when handed in (taskHandInDate) by its end date; no hand-in
 * date = not rated (counted in neither). Like Coaching, a Submitted task is not rated until it
 * is decided: it counts as `pending` (awaiting approval). `open` = Planned / InProgress;
 * `overdue` = the open ones whose end date is before today (`now`, local day).
 * @param {{programs?: any[]}} project
 * @param {{now?: Date}} [opts]
 */
export function adhocReview(project, opts = {}) {
  const today = dayOf(opts.now || new Date());
  const out = { cases: [], byType: {}, byRequester: {}, byCause: {}, byProcess: {}, planNextYear: [] };
  const bump = (bucket, code, hours) => {
    const b = bucket[code] || (bucket[code] = { cases: 0, hours: 0 });
    b.cases += 1;
    b.hours += hours;
  };
  for (const pg of arr(project?.programs)) {
    if (!isAdhocProgram(pg)) continue;
    for (const ws of arr(pg.workstreams)) {
      const tasks = arr(ws.tasks).filter((t) => t.status !== 'Dropped');
      const hours = tasks.reduce((s, t) => s + (Number(t.estHours) > 0 ? Number(t.estHours) : 0), 0);
      let onTime = 0;
      let late = 0;
      let open = 0;
      let overdue = 0;
      let pending = 0;
      for (const t of tasks) {
        if (t.status === 'Completed') {
          const handIn = dayOf(taskHandInDate(t));
          const end = dayOf(t.end);
          if (handIn && end) { if (handIn <= end) onTime++; else late++; }
        } else if (t.status === 'Submitted') pending++;
        else {
          open++;
          const end = dayOf(t.end);
          if (end && today && end < today) overdue++;
        }
      }
      const a = ws.adhoc || null;
      out.cases.push({ wsId: ws.id, name: ws.name, adhoc: a, tasks: tasks.length, hours, onTime, late, open, overdue, pending });
      bump(out.byType, a?.requestType || UNSPECIFIED, hours);
      bump(out.byRequester, a?.requesterDept || UNSPECIFIED, hours);
      bump(out.byCause, a?.cause || UNSPECIFIED, hours);
      bump(out.byProcess, a?.processKey || UNSPECIFIED, hours);
      if (a?.planNextYear) out.planNextYear.push({ wsId: ws.id, name: ws.name });
    }
  }
  return out;
}

// ── UI helpers (Task 2) ──

/** Label of a code in one of the lists; missing -> 'Unspecified'; unknown (retired) code -> the code itself. */
export function labelOf(list, code) {
  if (code == null || code === '' || code === UNSPECIFIED) return 'Unspecified';
  return list.find((x) => x.code === code)?.label || String(code);
}

/** The work streams of this program are add-hoc cases: an ADHOC program of an Operation project. */
export function isAdhocCaseProgram(project, programId) {
  if (projectKind(project) !== 'operation' || programId == null) return false;
  return isAdhocProgram(arr(project?.programs).find((p) => p.id === programId));
}

/** Header chip text of a case. */
export function caseChip(adhoc) {
  return adhoc && adhoc.requestType ? labelOf(REQUEST_TYPES, adhoc.requestType) : 'Case details missing';
}

/** Activity line of a case save. */
export function caseActivityText(wsName, adhoc) {
  return `Case "${wsName}": ${labelOf(REQUEST_TYPES, adhoc?.requestType)} from ${labelOf(REQUESTER_DEPTS, adhoc?.requesterDept)}`;
}

/** An empty draft (the editor's starting values when the case has no details yet). */
export function blankCase() {
  return { source: '', requesterDept: '', requestType: '', processKey: null, cause: '', planNextYear: false, note: '' };
}

/**
 * The project with `ws.adhoc` set on work stream wsId of program pgId, or null when that work
 * stream is gone (the caller passes the latest tree). Only `adhoc` changes.
 */
export function setCase(project, pgId, wsId, adhoc) {
  const pg = arr(project?.programs).find((p) => p.id === pgId);
  if (!pg || !arr(pg.workstreams).some((w) => w.id === wsId)) return null;
  return {
    ...project,
    programs: project.programs.map((p) => (p.id !== pgId ? p : {
      ...p, workstreams: p.workstreams.map((w) => (w.id === wsId ? { ...w, adhoc } : w)),
    })),
  };
}

export const processLabel = (key) => {
  if (key == null || key === UNSPECIFIED) return 'Unspecified';
  const fn = FUNCTIONS.find((x) => x.key === key);
  return fn ? `${fn.key} ${fn.label}` : key;
};

/** Case list rows for the Excel export (header first). */
export function caseListRows(review) {
  const head = ['Case', 'Request type', 'Requesting dept', 'Source', 'Cause', 'Process', 'Plan next year', 'Tasks', 'Est. hours', 'On time', 'Late', 'Open', 'Overdue', 'Awaiting approval', 'Note'];
  const rows = arr(review?.cases).map((c) => {
    const a = c.adhoc || {};
    return [
      c.name || '', labelOf(REQUEST_TYPES, a.requestType), labelOf(REQUESTER_DEPTS, a.requesterDept), labelOf(REQUEST_SOURCES, a.source),
      labelOf(CAUSES, a.cause), processLabel(a.processKey), a.planNextYear ? 'Yes' : 'No',
      c.tasks, c.hours, c.onTime, c.late, c.open, c.overdue || 0, c.pending || 0, a.note || '',
    ];
  });
  return [head, ...rows];
}

/**
 * R-p: "Add-hoc review…" in the project menu: an Operation project with an ADHOC program, for the
 * Owner or the PM / Deputy of such a program (v2 roles). The caller excludes View as.
 */
export function canSeeAdhocReview(project, { isOwner = false, uid = null } = {}) {
  if (!project || projectKind(project) !== 'operation') return false;
  const adhoc = arr(project.programs).filter(isAdhocProgram);
  if (!adhoc.length) return false;
  if (isOwner) return true;
  if (!uid) return false;
  const progs = project.__v2?.roles?.programs || {};
  return adhoc.some((pg) => progs[pg.id]?.pmUid === uid || progs[pg.id]?.deputyUid === uid);
}
