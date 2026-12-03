// Recurring task templates (plan docs/superpowers/plans/2026-12-01-work-structure-part2.md, R-f / R-g / R-i).
// Periods, due-date rules and quarter generation. Pure; dates are 'YYYY-MM-DD' computed with Date.UTC only.
import { projectKind, isValidYear } from './workStructure.js';
import { holidaySet, isWorkdayIso } from './workdays.js';

/**
 * @typedef {{type:'monthDay',monthsAfter:number,day:number|'last'}|{type:'workday',n:number}} DueRule
 * @typedef {{id:string,name:string,programId:string,workstreamId:string,picUid:string|null,
 *   frequency:'monthly'|'quarterly'|'yearly',due:DueRule,startOffsetDays:number,estHours:number|null,active:boolean}} Template
 */

export const FREQUENCIES = ['monthly', 'quarterly', 'yearly'];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n) => String(n).padStart(2, '0');
const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`; // m is 1-based
const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m 1-based
const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return { y, m, d }; };
const fromMs = (ms) => { const t = new Date(ms); return iso(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()); };
const toMs = (s) => { const { y, m, d } = parse(s); return Date.UTC(y, m - 1, d); };
const addDays = (s, n) => fromMs(toMs(s) + n * 86400000);

/** Last day (ISO) of a period. Keys: '2027-01', '2027-Q1', '2027'. */
export function periodEnd(frequency, period) {
  if (frequency === 'monthly') {
    const [y, m] = period.split('-').map(Number);
    return iso(y, m, daysInMonth(y, m));
  }
  if (frequency === 'quarterly') {
    const y = Number(period.slice(0, 4));
    const q = Number(period.slice(-1));
    return iso(y, q * 3, daysInMonth(y, q * 3));
  }
  return iso(Number(period), 12, 31);
}

export function periodLabel(frequency, period) {
  if (frequency === 'monthly') {
    const [y, m] = period.split('-').map(Number);
    return `${MONTHS[m - 1]} ${y}`;
  }
  if (frequency === 'quarterly') return `Q${period.slice(-1)} ${period.slice(0, 4)}`;
  return `FY ${period}`;
}

/** n-th working day (Mon-Fri, not a Settings holiday) strictly after iso. */
export function addWorkingDays(date, n) {
  const holidays = holidaySet();
  let cur = date;
  let left = n;
  while (left > 0) {
    cur = addDays(cur, 1);
    if (isWorkdayIso(cur, holidays)) left -= 1;
  }
  return cur;
}

const isInt = (v) => typeof v === 'number' && Number.isInteger(v);

function validRule(rule) {
  if (!rule || typeof rule !== 'object') return false;
  if (rule.type === 'monthDay') {
    return isInt(rule.monthsAfter) && rule.monthsAfter >= 1 && rule.monthsAfter <= 12
      && (rule.day === 'last' || (isInt(rule.day) && rule.day >= 1 && rule.day <= 31));
  }
  if (rule.type === 'workday') return isInt(rule.n) && rule.n >= 1 && rule.n <= 23;
  return false;
}

/** Due date for a rule given the period's last day; null for an invalid rule. */
export function dueDate(rule, periodEndIso) {
  if (!validRule(rule)) return null;
  if (rule.type === 'workday') return addWorkingDays(periodEndIso, rule.n);
  const { y, m } = parse(periodEndIso);
  const idx = (y * 12 + (m - 1)) + rule.monthsAfter;
  const ty = Math.floor(idx / 12);
  const tm = (idx % 12) + 1;
  const dim = daysInMonth(ty, tm);
  let out = iso(ty, tm, rule.day === 'last' ? dim : Math.min(rule.day, dim));
  // A due date on a weekend or holiday moves to the next working day.
  const holidays = holidaySet();
  while (!isWorkdayIso(out, holidays)) out = addDays(out, 1);
  return out;
}

/** @returns {string|null} error text or null */
export function validateTemplate(t) {
  if (!t || typeof t !== 'object') return 'Template is missing.';
  if (typeof t.name !== 'string' || !t.name.trim() || t.name.length > 200) return 'Name is required (max 200 characters).';
  if (!FREQUENCIES.includes(t.frequency)) return 'Frequency must be monthly, quarterly or yearly.';
  if (!validRule(t.due)) return 'Due rule is invalid.';
  if (!isInt(t.startOffsetDays) || t.startOffsetDays < 0 || t.startOffsetDays > 60) return 'Start offset must be a whole number of days from 0 to 60.';
  if (t.estHours != null && (typeof t.estHours !== 'number' || !Number.isFinite(t.estHours) || t.estHours < 0 || t.estHours > 1000)) return 'Estimated hours must be between 0 and 1000.';
  if (!t.programId || typeof t.programId !== 'string') return 'Program is required.';
  if (!t.workstreamId || typeof t.workstreamId !== 'string') return 'Work stream is required.';
  return null;
}

function candidatePeriods(frequency, year) {
  const out = [];
  if (frequency === 'monthly') {
    // monthsAfter can be up to 12, so a period of last year can still fall due this year.
    for (const y of [year - 1, year]) for (let m = 1; m <= 12; m++) out.push(`${y}-${pad(m)}`);
  } else if (frequency === 'quarterly') {
    for (const y of [year - 1, year]) for (let q = 1; q <= 4; q++) out.push(`${y}-Q${q}`);
  } else {
    out.push(String(year - 1), String(year));
  }
  return out;
}

/**
 * Periods whose due date falls in the given quarter of `year` (R-f).
 * @returns {Array<{period:string,start:string,end:string}>} `end` is the due date.
 */
export function periodsDueInQuarter(template, year, quarter) {
  const q = Number(String(quarter).replace(/\D/g, ''));
  const lo = iso(year, (q - 1) * 3 + 1, 1);
  const hi = iso(year, q * 3, daysInMonth(year, q * 3));
  const offset = template.startOffsetDays == null ? 7 : template.startOffsetDays;
  const out = [];
  for (const period of candidatePeriods(template.frequency, year)) {
    const end = dueDate(template.due, periodEnd(template.frequency, period));
    if (!end || end < lo || end > hi) continue;
    out.push({ period, start: addDays(end, -offset), end });
  }
  return out;
}

const safeId = (s) => String(s).replace(/[^A-Za-z0-9_-]/g, '_');
/**
 * Stable id of the task a template creates for a period (review I1): a second tab / device whose
 * tree is stale creates the same doc id, and the v2 executor refuses a create of an existing doc.
 */
export const recurringTaskId = (templateId, period) => `t_rc_${safeId(templateId)}_${safeId(period)}`;

/**
 * Build the tasks to create for a quarter. Idempotent against `existing` (any status) and against
 * `existingIds` (every task id of the project). `isAmbiguous(uid)`: the PIC's directory name is not
 * unique, so the tasks are created without PIC and the template is listed in `ambiguousPic`.
 */
export function generateQuarter({ templates, existing, existingIds = [], year, quarter, nameOfUid, wsExists, isAmbiguous = () => false }) {
  const create = [];
  const skipped = [];
  const noPic = [];
  const ambiguousPic = [];
  const seen = new Set((existing || []).map((e) => `${e.recurringId}|${e.period}`));
  const ids = new Set(existingIds);
  for (const t of templates || []) {
    if (!t.active) { skipped.push({ templateId: t.id, period: null, reason: 'inactive' }); continue; }
    if (validateTemplate(t)) { skipped.push({ templateId: t.id, period: null, reason: 'invalid' }); continue; }
    if (!wsExists(t.workstreamId)) { skipped.push({ templateId: t.id, period: null, reason: 'no-workstream' }); continue; }
    const ambiguous = !!t.picUid && isAmbiguous(t.picUid);
    const pic = t.picUid && !ambiguous ? (nameOfUid(t.picUid) || null) : null;
    if (ambiguous) ambiguousPic.push(t.id);
    else if (t.picUid && !pic) noPic.push(t.id);
    for (const p of periodsDueInQuarter(t, year, quarter)) {
      const key = `${t.id}|${p.period}`;
      const id = recurringTaskId(t.id, p.period);
      if (seen.has(key) || ids.has(id)) { skipped.push({ templateId: t.id, period: p.period, reason: 'exists' }); continue; }
      seen.add(key);
      ids.add(id);
      create.push({
        workstreamId: t.workstreamId,
        task: {
          id,
          name: `${t.name} · ${periodLabel(t.frequency, p.period)}`,
          status: 'Planned',
          pic,
          contributors: [],
          creditSharesMode: 'auto',
          start: p.start,
          end: p.end,
          duration: null,
          deliverables: null,
          dependencies: null,
          checkIns: [],
          updates: [],
          health: 'green',
          recurringId: t.id,
          period: p.period,
          ...(t.estHours != null ? { estHours: t.estHours } : {}),
        },
      });
    }
  }
  return { create, skipped, noPic, ambiguousPic };
}

/** New ids for a roll-forward copy; drops templates whose work stream has no mapping. */
export function remapTemplates(templates, idMap, idOf) {
  const out = [];
  for (const t of templates || []) {
    const ws = idMap && idMap.workstreams && idMap.workstreams[t.workstreamId];
    if (!ws) continue;
    out.push({ ...t, id: idOf('r'), programId: (idMap.programs && idMap.programs[t.programId]) || t.programId, workstreamId: ws });
  }
  return out;
}

/**
 * Project fields of a roll-forward copy (Task 5): an Operation source with a valid year Y gives
 * year Y+1, a credit pool of 0 and its templates remapped to the new ids (`recurring` omitted when
 * none). An Operation source without a valid year gives the kind only (the Owner sets the year in
 * Project settings). A change project (or no kind) gives {}.
 */
export function rollForwardPatch(source, { idMap, idOf }) {
  if (!source || projectKind(source) !== 'operation') return {};
  if (!isValidYear(source.year)) return { kind: 'operation' };
  const recurring = remapTemplates(Array.isArray(source.recurring) ? source.recurring : [], idMap, () => idOf('rt'));
  return { kind: 'operation', year: Number(source.year) + 1, creditPoints: 0, ...(recurring.length ? { recurring } : {}) };
}

/**
 * Review M4: templates a roll-forward does not carry over because their work stream was not copied
 * (e.g. a work stream of the Add-hoc program). 0 when rollForwardPatch copies no templates at all
 * (change project, or no valid year).
 */
export function droppedTemplateCount(source, idMap) {
  if (!source || projectKind(source) !== 'operation' || !isValidYear(source.year)) return 0;
  const ws = (idMap && idMap.workstreams) || {};
  return (Array.isArray(source.recurring) ? source.recurring : []).filter((t) => !ws[t.workstreamId]).length;
}

/** English ordinal: 1st, 2nd, 3rd, 4th, 11th, 12th, 13th, 21st, 22nd, 23rd. */
export function ordinal(n) {
  const v = n % 100;
  if (v >= 11 && v <= 13) return `${n}th`;
  return `${n}${({ 1: 'st', 2: 'nd', 3: 'rd' })[n % 10] || 'th'}`;
}

/** Due rule in words, e.g. "20th of next month", "Last day, 1 month after", "5th working day after". */
export function describeRule(rule) {
  if (!validRule(rule)) return 'Invalid rule';
  if (rule.type === 'workday') return `${ordinal(rule.n)} working day after`;
  const months = `${rule.monthsAfter} month${rule.monthsAfter === 1 ? '' : 's'} after`;
  if (rule.day === 'last') return `Last day, ${months}`;
  if (rule.monthsAfter === 1) return `${ordinal(rule.day)} of next month`;
  return `${ordinal(rule.day)}, ${months}`;
}

/** Counts for the 'recurring_changed' activity line (templates matched by id). */
export function diffTemplates(before, after) {
  const old = new Map((before || []).map((t) => [t.id, JSON.stringify(t)]));
  const ids = new Set((after || []).map((t) => t.id));
  let added = 0;
  let changed = 0;
  for (const t of after || []) {
    if (!old.has(t.id)) added += 1;
    else if (old.get(t.id) !== JSON.stringify(t)) changed += 1;
  }
  const removed = [...old.keys()].filter((id) => !ids.has(id)).length;
  return { added, changed, removed };
}

/** Inputs of generateQuarter taken from a project tree: every task's (recurringId, period), any status. */
export function generationInputs(tree) {
  const existing = [];
  const existingIds = [];
  const wsIds = new Set();
  for (const pg of tree?.programs || []) {
    for (const ws of pg.workstreams || []) {
      wsIds.add(ws.id);
      for (const t of ws.tasks || []) {
        if (!t) continue;
        if (t.id) existingIds.push(t.id);
        if (t.recurringId) existing.push({ recurringId: t.recurringId, period: t.period });
      }
    }
  }
  return { existing, existingIds, wsExists: (id) => wsIds.has(id) };
}

/**
 * New tree with each created task appended at the end of its work stream. Work streams and
 * programs without new tasks keep their identity; an unknown work stream id is ignored.
 */
export function appendGenerated(tree, create) {
  const byWs = new Map();
  for (const c of create || []) {
    if (!byWs.has(c.workstreamId)) byWs.set(c.workstreamId, []);
    byWs.get(c.workstreamId).push(c.task);
  }
  if (!byWs.size) return tree;
  let changed = false;
  const programs = (tree.programs || []).map((pg) => {
    let pgChanged = false;
    const workstreams = (pg.workstreams || []).map((ws) => {
      const add = byWs.get(ws.id);
      if (!add) return ws;
      pgChanged = true;
      return { ...ws, tasks: [...(ws.tasks || []), ...add] };
    });
    if (!pgChanged) return pg;
    changed = true;
    return { ...pg, workstreams };
  });
  return changed ? { ...tree, programs } : tree;
}

const REASON_TEXT = { exists: 'already exist', inactive: 'inactive', 'no-workstream': 'work stream missing', invalid: 'invalid' };
/** Toast when a run creates nothing, with the actual reasons (review M7). */
export function nothingToCreateText(result, label) {
  const counts = new Map();
  for (const x of result?.skipped || []) counts.set(x.reason, (counts.get(x.reason) || 0) + 1);
  const parts = Object.keys(REASON_TEXT).filter((k) => counts.has(k)).map((k) => `${counts.get(k)} ${REASON_TEXT[k]}`);
  return parts.length ? `Nothing to create for ${label}: ${parts.join(', ')}.` : `Nothing to create for ${label}: no template has a period due in it.`;
}

const fold = (s) => String(s || '').trim().toLowerCase();
/**
 * Preview warnings for a generate run (review I2, M5, M8):
 * - nonMemberUids: PIC uids of created tasks who are not project members (added as members on Create);
 * - sameName: ids of created tasks whose name already exists on a task of the same work stream;
 * - outsideWs: ids of created tasks whose start / end fall outside the work stream's dates
 *   (`tree.__v2.roles.workstreams[id]` when present, else the tree work stream).
 */
export function previewChecks({ tree, templates, create, memberUids = [] }) {
  const members = new Set(memberUids);
  const tplById = new Map((templates || []).map((t) => [t.id, t]));
  const wsById = new Map();
  for (const pg of tree?.programs || []) for (const ws of pg.workstreams || []) wsById.set(ws.id, ws);
  const nonMemberUids = [];
  const sameName = new Set();
  const outsideWs = new Set();
  for (const c of create || []) {
    const t = tplById.get(c.task.recurringId);
    if (c.task.pic && t?.picUid && !members.has(t.picUid) && !nonMemberUids.includes(t.picUid)) nonMemberUids.push(t.picUid);
    const ws = wsById.get(c.workstreamId);
    if (!ws) continue;
    if ((ws.tasks || []).some((x) => x && fold(x.name) === fold(c.task.name))) sameName.add(c.task.id);
    const w = tree?.__v2?.roles?.workstreams?.[ws.id] || ws;
    const startOk = c.task.start == null || w.start == null || c.task.start >= w.start;
    const endOk = c.task.end == null || w.end == null || c.task.end <= w.end;
    if (!startOk || !endOk) outsideWs.add(c.task.id);
  }
  return { nonMemberUids, sameName, outsideWs };
}
