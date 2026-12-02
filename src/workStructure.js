// Work structure rules (spec docs/superpowers/specs/2026-11-30-work-structure-design.md): project kind
// (change / operation), operation year, sidebar grouping, department function list. Pure.

export const FUNCTIONS = [
  { key: 'P-01', label: 'General ledger, journals & reconciliations', group: 'A' },
  { key: 'P-02', label: 'Entity close & statutory FS', group: 'A' },
  { key: 'P-03', label: 'Consolidation, intercompany & BOM', group: 'A' },
  { key: 'P-04', label: 'Accounting policy & COA', group: 'A' },
  { key: 'P-05', label: 'Procure-to-pay (AP)', group: 'B' },
  { key: 'P-06', label: 'Banking & cash flow', group: 'B' },
  { key: 'P-07', label: 'Treasury', group: 'B' },
  { key: 'P-08', label: 'AR & revenue recognition', group: 'C' },
  { key: 'P-09', label: 'Revenue quality & income audit', group: 'C' },
  { key: 'P-10', label: 'Tax compliance & tax accounting', group: 'D' },
  { key: 'P-11', label: 'Transfer pricing & intercompany tax', group: 'D' },
  { key: 'P-12', label: 'Tax planning, advisory, disputes & SOP', group: 'D' },
  { key: 'P-13', label: 'Assets, costs & budget', group: 'E' },
  { key: 'P-14', label: 'Contract review', group: 'E' },
  { key: 'P-15', label: 'Audit & internal control', group: 'E' },
  { key: 'P-16', label: 'Data, automation & digital', group: 'F' },
  { key: 'P-17', label: 'Team management & FP&A', group: 'F' },
  { key: 'P-18', label: 'Strategy & BOD', group: 'F' },
  { key: 'ADHOC', label: 'Add-hoc', group: null },
];

export const FUNCTION_GROUPS = {
  A: 'Recording & reporting',
  B: 'Purchase, pay & banking',
  C: 'Sell & collect',
  D: 'Tax',
  E: 'Assets, contracts & control',
  F: 'Data, people & strategy',
};

export function functionLabel(key) {
  const f = FUNCTIONS.find((x) => x.key === key);
  if (!f) return key;
  return f.key === 'ADHOC' ? f.label : `${f.key} ${f.label}`;
}

export const projectKind = (p) => (p?.kind === 'operation' ? 'operation' : 'change');
export const creditEnabled = (p) => projectKind(p) !== 'operation';

/** Calendar year at UTC+7. */
export const currentYearVN = (now) => new Date(now.getTime() + 7 * 3600 * 1000).getUTCFullYear();

/**
 * Sidebar grouping, keeping activeIds order. Operation projects with year >= current go to
 * operationCurrent (current year first, then later years ascending); only earlier years go to
 * operationPrevious. Current = calendar year (VN) if an active Operation project has it, else the
 * highest year present. Operation without year counts as current.
 */
export function groupProjects({ projects, activeIds, now }) {
  const change = [];
  const ops = [];
  for (const id of activeIds) {
    if (!projects[id]) continue;
    if (projectKind(projects[id]) === 'operation') ops.push({ id, year: Number(projects[id]?.year) || null });
    else change.push(id);
  }
  const years = ops.map((o) => o.year).filter((y) => y != null);
  const cal = currentYearVN(now);
  const current = years.includes(cal) ? cal : years.length ? Math.max(...years) : cal;
  const operationCurrent = [];
  const operationPrevious = [];
  for (const o of ops) (o.year == null || o.year >= current ? operationCurrent : operationPrevious).push(o);
  const rank = (o) => (o.year == null ? current : o.year);
  operationCurrent.sort((a, b) => rank(a) - rank(b)); // stable: keeps activeIds order within a year
  operationPrevious.sort((a, b) => b.year - a.year); // newest first, stable within a year
  return { change, operationCurrent: operationCurrent.map((o) => o.id), operationPrevious: operationPrevious.map((o) => o.id) };
}

export const isValidYear = (y) => {
  const n = Number(y);
  return Number.isInteger(n) && n >= 2000 && n <= 2100;
};

export function settingsKindPatch({ kind, year, creditPoints }) {
  const valid = isValidYear(year);
  const op = kind === 'operation';
  return {
    kind,
    year: op && valid ? Number(year) : null,
    creditPoints: op && valid && Number(year) >= 2027 ? 0 : creditPoints,
  };
}

// Portfolio is not here: it shows active projects only, and the Owner lands on it (S13: no full load at start).
// key-results: the Owner's suggested KR split reads Completed tasks of closed Operation projects too.
export const NEEDS_ALL_VIEWS = ['credit-report', 'activity', 'team-overview', 'key-results'];
export const needsAllProjects = (view) => NEEDS_ALL_VIEWS.includes(view);

/** S13: ids to load at start = all minus closed, plus the current project even if closed. Keeps order. */
export function bootIds({ projectIds, closedIds, currentId }) {
  const closed = new Set(closedIds || []);
  return (projectIds || []).filter((id) => !closed.has(id) || id === currentId);
}
