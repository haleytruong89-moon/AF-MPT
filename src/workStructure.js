// Work structure rules (spec docs/superpowers/specs/2026-11-30-work-structure-design.md): project kind
// (change / operation), operation year, sidebar grouping, department function list. Pure.
import { currentYearVN } from './vnDate.js';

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

// Ops wave 1 E2: the Owner edits the function list in Settings (rename, hide, add in a group).
// Stored in workspaces/main.config.functions = { items: [{ key, label, group, active }], updatedAt,
// updatedBy }. ADHOC is fixed (not stored, always last). Keys never change; hidden functions keep
// their label on old programs, cases and Key Results. A missing or invalid list falls back to FUNCTIONS.
export const ADHOC_FUNCTION = Object.freeze({ key: 'ADHOC', label: 'Add-hoc', group: null, active: true });
export const FUNCTION_LABEL_MAX = 60;
export const FUNCTION_MAX = 60;
const FN_KEY = /^P-\d{2,3}$/;
const DEFAULT_FUNCTION_ITEMS = FUNCTIONS.filter((f) => f.key !== 'ADHOC').map((f) => ({ ...f, active: true }));

/** Editable functions (no ADHOC) from workspace `config`. */
export function functionItemsFrom(config) {
  const raw = config?.functions?.items;
  if (!Array.isArray(raw)) return DEFAULT_FUNCTION_ITEMS;
  const seen = new Set();
  const out = [];
  for (const x of raw) {
    if (!x || !FN_KEY.test(x.key) || seen.has(x.key) || !FUNCTION_GROUPS[x.group] || typeof x.label !== 'string' || !x.label.trim()) continue;
    seen.add(x.key);
    out.push({ key: x.key, label: x.label.trim(), group: x.group, active: x.active !== false });
  }
  return out.some((x) => x.active) ? out : DEFAULT_FUNCTION_ITEMS;
}

/** null when the editable list can be saved. */
export function functionListError(items) {
  if (!Array.isArray(items) || !items.some((x) => x.active)) return 'Keep at least one function shown';
  if (items.length > FUNCTION_MAX) return `At most ${FUNCTION_MAX} functions`;
  const names = new Set();
  for (const x of items) {
    const t = String(x.label || '').trim();
    if (!t) return `${x.key} needs a name`;
    if (t.length > FUNCTION_LABEL_MAX) return `Name of ${x.key} is longer than ${FUNCTION_LABEL_MAX} characters`;
    if (!FUNCTION_GROUPS[x.group]) return `${x.key} needs a group`;
    if (names.has(t.toLowerCase())) return `"${t}" is listed twice`;
    names.add(t.toLowerCase());
  }
  return null;
}

/** Add a function to a group; its key is the next free P-NN and never changes. */
export function addFunction(items, label, group) {
  const t = String(label || '').trim();
  if (!t) return { error: 'Enter a name' };
  if (!FUNCTION_GROUPS[group]) return { error: 'Choose a group' };
  if (items.length >= FUNCTION_MAX) return { error: `At most ${FUNCTION_MAX} functions` };
  if (items.some((x) => x.label.trim().toLowerCase() === t.toLowerCase())) return { error: `"${t}" is already in the list` };
  const n = Math.max(0, ...items.map((x) => Number(x.key.slice(2)))) + 1;
  return { items: [...items, { key: `P-${String(n).padStart(2, '0')}`, label: t, group, active: true }] };
}

let currentItems = DEFAULT_FUNCTION_ITEMS;
/** Set by the app whenever the workspace doc is read or the Owner saves the list. */
export function setCurrentFunctionItems(items) { currentItems = items || DEFAULT_FUNCTION_ITEMS; }
/** Every function, hidden ones included, ADHOC last. */
export function currentFunctions() { return [...currentItems, ADHOC_FUNCTION]; }

/** Picker groups: shown functions, plus `keep` keys (current values) even when hidden. */
export function functionChoices(keep = []) {
  const keepSet = new Set(keep.filter(Boolean));
  const show = (f) => f.active || keepSet.has(f.key);
  const groups = Object.entries(FUNCTION_GROUPS)
    .map(([g, label]) => ({ group: g, label, items: currentItems.filter((f) => f.group === g && show(f)) }))
    .filter((g) => g.items.length);
  return { groups, other: [ADHOC_FUNCTION] };
}

export function functionLabel(key) {
  const f = currentFunctions().find((x) => x.key === key);
  if (!f) return key;
  return f.key === 'ADHOC' ? f.label : `${f.key} ${f.label}`;
}

/** Text of a picker option: the label, marked when the function is hidden. */
export const functionOptionLabel = (f) => (f.active ? functionLabel(f.key) : `${functionLabel(f.key)} (hidden)`);

export const projectKind = (p) => (p?.kind === 'operation' ? 'operation' : 'change');
export const creditEnabled = (p) => projectKind(p) !== 'operation';

export { currentYearVN };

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
// key-results is not here either: Suggest split loads every project itself, on demand (review M-3).
export const NEEDS_ALL_VIEWS = ['credit-report', 'activity', 'team-overview'];
export const needsAllProjects = (view) => NEEDS_ALL_VIEWS.includes(view);

/** S13: ids to load at start = all minus closed, plus the current project even if closed. Keeps order. */
export function bootIds({ projectIds, closedIds, currentId }) {
  const closed = new Set(closedIds || []);
  return (projectIds || []).filter((id) => !closed.has(id) || id === currentId);
}
