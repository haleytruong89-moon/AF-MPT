// Ops wave 1 E (review 03/12 S1, C1-C4): operating settings the Owner changes in the app
// (Settings page) instead of in code. Stored in workspaces/main.config.<section> with
// updatedAt / updatedBy; defaults = the values the code used before. A value read from
// Firestore that fails validation falls back to its default (console warning).
// Pure, except the module's current config, which the app sets from the workspace doc.

export const DEFAULT_CONFIG = Object.freeze({
  calendar: Object.freeze({ holidays: Object.freeze([]) }), // [{ date: 'YYYY-MM-DD', label }]
  capacity: Object.freeze({ defaultHours: 150 }),
  workload: Object.freeze({ stretchedOpen: 3, overloadOpen: 6, overloadOverdue: 2, hoursAmberPct: 80, hoursRedPct: 100 }),
  reminders: Object.freeze({ escalationDays: 3, staleDays: 7, raidReviewDays: 7, rejectedKeepDays: 14, sentKeepDays: 7 }),
});

// [min, max] for every whole-number field.
export const FIELD_RANGES = Object.freeze({
  capacity: { defaultHours: [1, 300] },
  workload: { stretchedOpen: [1, 50], overloadOpen: [1, 50], overloadOverdue: [1, 50], hoursAmberPct: [10, 200], hoursRedPct: [10, 300] },
  reminders: { escalationDays: [1, 30], staleDays: [1, 90], raidReviewDays: [1, 90], rejectedKeepDays: [1, 90], sentKeepDays: [1, 90] },
});

export const SETTINGS_SECTIONS = ['calendar', 'capacity', 'workload', 'reminders'];
export const HOLIDAY_MAX = 120;
export const HOLIDAY_LABEL_MAX = 60;
const ISO = /^\d{4}-\d{2}-\d{2}$/;

const isValidIso = (s) => {
  if (typeof s !== 'string' || !ISO.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
};

/** null when `n` is a whole number in the field's range, else the error text. */
export function fieldError(section, key, n) {
  const r = FIELD_RANGES[section]?.[key];
  if (!r) return 'Unknown setting';
  if (typeof n !== 'number' || !Number.isInteger(n) || n < r[0] || n > r[1]) return `Enter a whole number from ${r[0]} to ${r[1]}`;
  return null;
}

/** null when a section value can be saved; else the first error. */
export function sectionError(section, value) {
  if (section === 'calendar') {
    const list = value?.holidays;
    if (!Array.isArray(list)) return 'Holidays are missing';
    if (list.length > HOLIDAY_MAX) return `At most ${HOLIDAY_MAX} holidays`;
    const seen = new Set();
    for (const h of list) {
      if (!isValidIso(h?.date)) return `"${h?.date ?? ''}" is not a date (YYYY-MM-DD)`;
      if (seen.has(h.date)) return `${h.date} is listed twice`;
      seen.add(h.date);
      if (typeof h.label !== 'string' || h.label.length > HOLIDAY_LABEL_MAX) return `Label of ${h.date} is longer than ${HOLIDAY_LABEL_MAX} characters`;
    }
    return null;
  }
  const ranges = FIELD_RANGES[section];
  if (!ranges) return 'Unknown section';
  for (const key of Object.keys(ranges)) {
    const e = fieldError(section, key, value?.[key]);
    if (e) return `${key}: ${e}`;
  }
  if (section === 'workload' && value.hoursAmberPct >= value.hoursRedPct) return 'The amber level must be below the red level';
  if (section === 'workload' && value.stretchedOpen >= value.overloadOpen) return 'Stretched must start below overloaded (open tasks)';
  return null;
}

const warn = (msg) => { if (typeof console !== 'undefined') console.warn(`[config] ${msg}; using the default`); };

/** Resolved settings from workspace `config` (missing / invalid values -> defaults). */
export function configFrom(raw) {
  const out = {};
  const cal = raw?.calendar;
  let holidays = [];
  if (cal && Array.isArray(cal.holidays)) {
    holidays = cal.holidays.filter((h) => isValidIso(h?.date)).map((h) => ({ date: h.date, label: typeof h.label === 'string' ? h.label : '' }));
    if (holidays.length !== cal.holidays.length) warn('some holidays are not valid dates');
    holidays = [...new Map(holidays.map((h) => [h.date, h])).values()].sort((a, b) => a.date.localeCompare(b.date));
  }
  out.calendar = { holidays };
  for (const section of ['capacity', 'workload', 'reminders']) {
    const src = raw?.[section] || {};
    const sec = {};
    for (const key of Object.keys(FIELD_RANGES[section])) {
      const v = src[key];
      if (v === undefined) sec[key] = DEFAULT_CONFIG[section][key];
      else if (fieldError(section, key, v)) { warn(`${section}.${key} = ${JSON.stringify(v)}`); sec[key] = DEFAULT_CONFIG[section][key]; } else sec[key] = v;
    }
    out[section] = sec;
  }
  if (out.workload.hoursAmberPct >= out.workload.hoursRedPct) {
    warn('workload amber >= red');
    out.workload = { ...out.workload, hoursAmberPct: DEFAULT_CONFIG.workload.hoursAmberPct, hoursRedPct: DEFAULT_CONFIG.workload.hoursRedPct };
  }
  if (out.workload.stretchedOpen >= out.workload.overloadOpen) {
    warn('workload stretched >= overloaded open tasks');
    out.workload = { ...out.workload, stretchedOpen: DEFAULT_CONFIG.workload.stretchedOpen, overloadOpen: DEFAULT_CONFIG.workload.overloadOpen };
  }
  return out;
}

let current = configFrom(null);
/** Set by the app whenever the workspace doc is read or the Owner saves a section. */
export function setCurrentConfig(cfg) { current = cfg || configFrom(null); }
export function currentConfig() { return current; }
