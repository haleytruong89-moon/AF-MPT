// Lists editable by the Owner (HOD 02/12; ops wave 1 E2): departments (one list for the whole
// workspace: Add-hoc requesting department, contributor defaults, People directory), Add-hoc request
// types, request sources and root causes. Stored in workspaces/main.config.adhocLists =
// { departments, requestTypes, sources, causes, updatedAt, updatedBy };
// each item { code, label, active }. A case keeps only the code: rename = new label everywhere;
// "remove" = hide (active false), so old cases and Add-hoc review keep their label. Pure, except the
// module's current lists, which the app sets from the workspace doc (setCurrentAdhocLists).

const item = (code, label) => ({ code, label, active: true });

export const DEFAULT_ADHOC_LISTS = Object.freeze({
  departments: [
    item('HR', 'HR'), item('QA', 'QA'), item('GA', 'GA'), item('LEGAL', 'Legal'), item('IT', 'IT'), item('FIN', 'FIN'),
    item('AF', 'AF'), item('BOD', 'BOD'), item('SALES', 'Sales'), item('DELIVERY', 'Delivery'), item('OTHER', 'Other'),
  ],
  requestTypes: [
    item('data_report', 'Data / report request'),
    item('reconciliation', 'Reconciliation / investigation'),
    item('tax_inquiry', 'Tax question / tax authority request'),
    item('audit_support', 'Audit / inspection support'),
    item('contract_payment', 'Contract or payment issue'),
    item('system_setup', 'System / master data setup'),
    item('policy_advice', 'Policy / procedure advice'),
    item('other', 'Other'),
  ],
  sources: [item('department', 'Department'), item('bod', 'BOD'), item('external', 'External party'), item('internal', 'Internal (AF)')],
  causes: [
    item('unforeseen', 'Unforeseen'), item('process_gap', 'Process gap'), item('planning_gap', 'Planning gap'),
    item('regulatory_change', 'Regulatory change'), item('other', 'Other'),
  ],
});

export const LIST_KEYS = ['departments', 'requestTypes', 'sources', 'causes'];

export const LIST_MAX_ITEMS = 60;
export const LABEL_MAX = 60;

const clean = (raw) => {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  for (const x of raw) {
    if (!x || typeof x.code !== 'string' || !x.code || typeof x.label !== 'string' || !x.label.trim() || seen.has(x.code)) continue;
    seen.add(x.code);
    out.push({ code: x.code, label: x.label.trim(), active: x.active !== false });
  }
  return out;
};

/** The lists from workspace `config`; a missing or empty list falls back to the default. */
export function adhocListsFrom(config) {
  const s = config && config.adhocLists;
  const out = {};
  for (const key of LIST_KEYS) {
    const list = clean(s && s[key]);
    out[key] = list.length ? list : DEFAULT_ADHOC_LISTS[key];
  }
  return out;
}

/** Names of the shown departments (contributor defaults, People directory picker). */
export function activeDepartmentNames(lists = currentAdhocLists()) {
  return lists.departments.filter((x) => x.active).map((x) => x.label);
}

/**
 * People directory department picker: shown departments; a stored value that is not one of them
 * (free text from before, or a hidden department) stays as its own choice, marked.
 * -> [{ value, label }]
 */
export function departmentChoices(current, lists = currentAdhocLists()) {
  const names = activeDepartmentNames(lists);
  const cur = String(current || '').trim();
  const out = names.map((n) => ({ value: n, label: n }));
  if (cur && !names.includes(cur)) out.push({ value: cur, label: `${cur} (not in list)` });
  return out;
}

const norm = (s) => String(s || '').trim().toLowerCase();
const slug = (label) => String(label).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd')
  .toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 30) || 'item';

function labelError(list, label, exceptCode = null) {
  const t = String(label || '').trim();
  if (!t) return 'Enter a name';
  if (t.length > LABEL_MAX) return `Name is longer than ${LABEL_MAX} characters`;
  if (list.some((x) => x.code !== exceptCode && norm(x.label) === norm(t))) return `"${t}" is already in the list`;
  return null;
}

/** Add an item; its code is made from the label once and never changes. */
export function addItem(list, label) {
  const error = labelError(list, label);
  if (error) return { error };
  if (list.length >= LIST_MAX_ITEMS) return { error: `A list holds at most ${LIST_MAX_ITEMS} items` };
  const t = String(label).trim();
  const codes = new Set(list.map((x) => x.code.toLowerCase()));
  const base = slug(t);
  let code = base;
  for (let n = 2; codes.has(code.toLowerCase()); n++) code = `${base}_${n}`;
  return { list: [...list, { code, label: t, active: true }] };
}

export function renameItem(list, code, label) {
  const error = labelError(list, label, code);
  if (error) return { error };
  return { list: list.map((x) => (x.code === code ? { ...x, label: String(label).trim() } : x)) };
}

export function setItemActive(list, code, active) {
  return list.map((x) => (x.code === code ? { ...x, active: !!active } : x));
}

/** null when the list can be saved. */
export function listError(list) {
  if (!Array.isArray(list) || !list.some((x) => x.active)) return 'Keep at least one item shown';
  if (list.length > LIST_MAX_ITEMS) return `A list holds at most ${LIST_MAX_ITEMS} items`;
  for (const x of list) {
    const t = String(x.label || '').trim();
    if (!t) return 'Every item needs a name';
    if (t.length > LABEL_MAX) return `Name is longer than ${LABEL_MAX} characters`;
  }
  const names = list.map((x) => norm(x.label));
  if (new Set(names).size !== names.length) return 'Two items have the same name';
  return null;
}

/** Choices in the case editor: shown items, plus the case's current value when it is hidden. */
export function optionsFor(list, current) {
  const out = list.filter((x) => x.active);
  const cur = list.find((x) => x.code === current && !x.active);
  return cur ? [...out, { ...cur, label: `${cur.label} (hidden)` }] : out;
}

let current = DEFAULT_ADHOC_LISTS;
/** Set by the app whenever the workspace doc is read or the Owner saves the lists. */
// A list left out keeps its default.
export function setCurrentAdhocLists(lists) { current = { ...DEFAULT_ADHOC_LISTS, ...(lists || {}) }; }
export function currentAdhocLists() { return current; }
