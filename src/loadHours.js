// Load by hours (plan docs/superpowers/plans/2026-12-02-work-structure-part3-5.md, R-o). Pure.
// An open task's estHours is spread evenly over the working days (Mon-Fri) between start and end;
// no start -> all on the end month; weekend-only range -> all on the end month; no end -> not
// counted ("no dates"). Dates are 'YYYY-MM-DD' computed with Date.UTC only (as in recurring.js).
// Working days = Mon-Fri minus the Settings holidays (workdays.js). Default 150 h (HOD 02/12, Settings → Capacity):
// 22 days x 8 h = 176 h, minus training, learning and communication; per-person override in People directory.
// Controller ruling (review PR I): in personHours, an open task whose end is before the month asked
// for is overdue and still to do, so all its hours count in that month (hoursByMonth is unchanged).

import { currentMonthVN } from './vnDate.js';
import { holidaySet, isWorkdayIso } from './workdays.js';
import { currentConfig } from './workspaceConfig.js';

export const DEFAULT_CAPACITY_HOURS = 150; // code default; the Owner may change it in Settings
export const defaultCapacityHours = () => currentConfig().capacity.defaultHours;

const arr = (v) => (Array.isArray(v) ? v : []);
const OPEN = new Set(['Planned', 'InProgress']);
const DAY = 86400000;
const pad = (n) => String(n).padStart(2, '0');
const isoOf = (s) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || ''));
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
};
const toMs = (s) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const fromMs = (ms) => { const t = new Date(ms); return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`; };
const round2 = (n) => Math.round(n * 100) / 100;

/** Working days from startIso to endIso inclusive; [] when reversed or invalid. */
export function workingDaysBetween(startIso, endIso) {
  const s = isoOf(startIso);
  const e = isoOf(endIso);
  if (!s || !e) return [];
  const out = [];
  const holidays = holidaySet();
  const last = toMs(e);
  for (let ms = toMs(s); ms <= last; ms += DAY) {
    const iso = fromMs(ms);
    if (isWorkdayIso(iso, holidays)) out.push(iso);
  }
  return out;
}

const hoursOf = (task) => {
  const h = Number(task && task.estHours);
  return Number.isFinite(h) && h > 0 ? h : 0;
};

/** -> { 'YYYY-MM': hours } for one task (status not checked here). */
export function hoursByMonth(task) {
  const h = hoursOf(task);
  const end = isoOf(task && task.end);
  if (!h || !end) return {};
  const start = isoOf(task.start);
  const days = start ? workingDaysBetween(start, end) : [];
  if (!days.length) return { [end.slice(0, 7)]: h };
  const per = h / days.length;
  const out = {};
  for (const d of days) {
    const k = d.slice(0, 7);
    out[k] = (out[k] || 0) + per;
  }
  for (const k of Object.keys(out)) out[k] = round2(out[k]);
  return out;
}

export { currentMonthVN };

/**
 * Hours per person for `month` over open tasks (Planned / InProgress) with estHours > 0.
 * -> Map<key, { hours, tasksWithHours, noDates }>; tasksWithHours = open tasks with hours and an
 * end date (any month); noDates = open tasks with hours but no end date. An open task that ended
 * before `month` (overdue) counts all its hours in `month`.
 */
export function personHours(projects, { keyOf = (raw) => raw, month } = {}) {
  const out = new Map();
  const list = Array.isArray(projects) ? projects : Object.values(projects || {});
  for (const project of list) {
    if (!project) continue;
    for (const pg of arr(project.programs)) {
      for (const ws of arr(pg.workstreams)) {
        for (const t of arr(ws.tasks)) {
          if (!t?.pic || !OPEN.has(t.status || 'Planned') || !hoursOf(t)) continue;
          const key = keyOf(t.pic);
          if (!out.has(key)) out.set(key, { hours: 0, tasksWithHours: 0, noDates: 0 });
          const e = out.get(key);
          if (!isoOf(t.end)) { e.noDates++; continue; }
          e.tasksWithHours++;
          const overdue = month && isoOf(t.end).slice(0, 7) < month;
          e.hours = round2(e.hours + (overdue ? hoursOf(t) : (hoursByMonth(t)[month] || 0)));
        }
      }
    }
  }
  return out;
}

/** Above the red % of capacity overloaded, from the amber % stretched (Settings → Workload; 100 / 80), else balanced; no hours -> fallback. */
export function loadLevel({ hours, capacity, fallback = 'balanced' } = {}) {
  const h = Number(hours) || 0;
  if (h <= 0) return fallback || 'balanced';
  const cap = Number(capacity) > 0 ? Number(capacity) : defaultCapacityHours();
  const w = currentConfig().workload;
  if (h > (w.hoursRedPct / 100) * cap) return 'overloaded';
  if (h >= (w.hoursAmberPct / 100) * cap) return 'stretched';
  return 'balanced';
}

const LEVEL_RANK = { balanced: 0, stretched: 1, overloaded: 2 };

/** The worse of two levels (overloaded > stretched > balanced); unknown counts as balanced. */
export function worseLevel(a, b) {
  return (LEVEL_RANK[b] || 0) > (LEVEL_RANK[a] || 0) ? b : (LEVEL_RANK[a] != null ? a : 'balanced');
}

/** Count-based level (W3-D2), Settings → Workload: >= N open or >= M overdue overloaded (6 / 2), >= K open stretched (3). */
export function countLevel({ openTasks = 0, overdueTasks = 0 } = {}) {
  const w = currentConfig().workload;
  if (openTasks >= w.overloadOpen || overdueTasks >= w.overloadOverdue) return 'overloaded';
  if (openTasks >= w.stretchedOpen) return 'stretched';
  return 'balanced';
}

/** Badge level = worse of the hours level and the count level (estimates roll out gradually). */
export function personLevel({ openTasks, overdueTasks, hours, capacity }) {
  const byCount = countLevel({ openTasks, overdueTasks });
  return worseLevel(loadLevel({ hours, capacity, fallback: byCount }), byCount);
}

/** A stored capacity override: integer 1..300, else null (use the default). */
export function normCapacity(v) {
  return typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 300 ? v : null;
}

/** People directory input -> { value: number|null, error: string|null }; '' = default. */
export function parseCapacityInput(text) {
  const s = String(text ?? '').trim();
  if (!s) return { value: null, error: null };
  const n = Number(s);
  if (!Number.isInteger(n) || n < 1 || n > 300) return { value: null, error: 'Capacity must be a whole number of hours between 1 and 300 (empty = workspace default).' };
  return { value: n, error: null };
}

/** Capacity for a person key (directory id = email) from buildDirectoryIndex; default when unset. */
export function capacityFor(index, key) {
  const p = index && Array.isArray(index.people) ? index.people.find((x) => x.id === key) : null;
  return normCapacity(p && p.capacityHours) ?? defaultCapacityHours();
}

/** '34 / 150 h this month' */
export function hoursLabel(hours, capacity) {
  return `${Math.round((Number(hours) || 0) * 10) / 10} / ${capacity} h this month`;
}
