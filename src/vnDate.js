// Vietnam calendar (UTC+7, no daylight saving). The only place the offset lives (review 03/12 S4).
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

const msOf = (x) => {
  if (x == null || x === '') return NaN;
  if (x instanceof Date) return x.getTime();
  if (typeof x === 'number') return x;
  return Date.parse(x);
};

/** 'YYYY-MM-DD' of an instant in Vietnam; a date-only string is returned as is; '' when unparseable. */
export function vnDate(x) {
  if (typeof x === 'string' && DATE_ONLY.test(x)) return x;
  const t = msOf(x);
  return Number.isNaN(t) ? '' : new Date(t + VN_OFFSET_MS).toISOString().slice(0, 10);
}

/** Calendar year in Vietnam, or null. */
export function vnYear(x) {
  const d = vnDate(x);
  return d ? Number(d.slice(0, 4)) : null;
}

export const todayVN = (now = new Date()) => vnDate(now);
export const currentMonthVN = (now = new Date()) => vnDate(now).slice(0, 7);
export const currentYearVN = (now = new Date()) => vnYear(now);
