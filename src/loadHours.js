// Load by hours (plan docs/superpowers/plans/2026-12-02-work-structure-part3-5.md, R-o). Pure.
// An open task's estHours is spread evenly over the working days (Mon-Fri) between start and end;
// no start -> all on the end month; weekend-only range -> all on the end month; no end -> not
// counted ("no dates"). Dates are 'YYYY-MM-DD' computed with Date.UTC only (as in recurring.js).
// No public holidays (Tet etc.) are taken out: working days are Mon-Fri only. Default 150 h (HOD 02/12):
// 22 days x 8 h = 176 h, minus training, learning and communication; per-person override in People directory.
// Controller ruling (review PR I): in personHours, an open task whose end is before the month asked
// for is overdue and still to do, so all its hours count in that month (hoursByMonth is unchanged).

export const DEFAULT_CAPACITY_HOURS = 150;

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

/** Working days (Mon-Fri) from startIso to endIso inclusive; [] when reversed or invalid. */
export function workingDaysBetween(startIso, endIso) {
  const s = isoOf(startIso);
  const e = isoOf(endIso);
  if (!s || !e) return [];
  const out = [];
  const last = toMs(e);
  for (let ms = toMs(s); ms <= last; ms += DAY) {
    const d = new Date(ms).getUTCDay();
    if (d !== 0 && d !== 6) out.push(fromMs(ms));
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

/** 'YYYY-MM' of `now` in Vietnam time (UTC+7). */
export function currentMonthVN(now = new Date()) {
  const t = new Date(now.getTime() + 7 * 3600000);
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}`;
}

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

/** > 100 % of capacity overloaded, >= 80 % stretched, else balanced; no hours -> fallback. */
export function loadLevel({ hours, capacity, fallback = 'balanced' } = {}) {
  const h = Number(hours) || 0;
  if (h <= 0) return fallback || 'balanced';
  const cap = Number(capacity) > 0 ? Number(capacity) : DEFAULT_CAPACITY_HOURS;
  if (h > cap) return 'overloaded';
  if (h >= 0.8 * cap) return 'stretched';
  return 'balanced';
}

const LEVEL_RANK = { balanced: 0, stretched: 1, overloaded: 2 };

/** The worse of two levels (overloaded > stretched > balanced); unknown counts as balanced. */
export function worseLevel(a, b) {
  return (LEVEL_RANK[b] || 0) > (LEVEL_RANK[a] || 0) ? b : (LEVEL_RANK[a] != null ? a : 'balanced');
}

/** Count-based level (W3-D2): >= 6 open or >= 2 overdue overloaded, >= 3 open stretched. */
export function countLevel({ openTasks = 0, overdueTasks = 0 } = {}) {
  if (openTasks >= 6 || overdueTasks >= 2) return 'overloaded';
  if (openTasks >= 3) return 'stretched';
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
  if (!Number.isInteger(n) || n < 1 || n > 300) return { value: null, error: 'Capacity must be a whole number of hours between 1 and 300 (empty = 140).' };
  return { value: n, error: null };
}

/** Capacity for a person key (directory id = email) from buildDirectoryIndex; default when unset. */
export function capacityFor(index, key) {
  const p = index && Array.isArray(index.people) ? index.people.find((x) => x.id === key) : null;
  return normCapacity(p && p.capacityHours) ?? DEFAULT_CAPACITY_HOURS;
}

/** '34 / 150 h this month' */
export function hoursLabel(hours, capacity) {
  return `${Math.round((Number(hours) || 0) * 10) / 10} / ${capacity} h this month`;
}
