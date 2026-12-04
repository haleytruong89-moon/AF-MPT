// Ops wave 1 E (review 03/12 C1): one working-day rule for the whole app. Working day =
// Mon-Fri and not a holiday of the Settings calendar. Dates are 'YYYY-MM-DD'.
import { currentConfig } from './workspaceConfig.js';

/** Holiday dates of a resolved config (default: the current one). */
export function holidaySet(cfg = currentConfig()) {
  return new Set((cfg?.calendar?.holidays || []).map((h) => h.date));
}

export function isWorkdayIso(iso, holidays = holidaySet()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  if (!m) return false;
  const dow = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay();
  return dow !== 0 && dow !== 6 && !holidays.has(`${m[1]}-${m[2]}-${m[3]}`);
}

/** The local calendar date of a Date as 'YYYY-MM-DD'. */
export function localIso(d) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
