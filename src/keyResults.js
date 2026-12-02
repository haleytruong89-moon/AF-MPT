// Key Results (plan docs/superpowers/plans/2026-12-02-work-structure-part3-5.md, Task 3, R-l / R-m / R-n).
// Model checks, progress and split validation. Pure; no Firestore.
import { isValidYear } from './workStructure.js';

/**
 * @typedef {{id:string,date:string,value:number,note:string,byUid:string,voided?:boolean}} CheckIn
 * @typedef {{id:string,year:number,name:string,ownerUid:string,unit:string,baseline:number,target:number,
 *   direction:'up'|'down',checkIns:CheckIn[],status:'on_track'|'at_risk'|'off_track'|null,
 *   functionKeys:string[],workstreamIds:string[],creditPool:number,outcome:null|'met'|'not_met',archived:boolean}} KR
 * @typedef {{shares:Record<string,number>,sharesLocked:boolean,lockedAt:string|null,lockedBy:string|null}} KRSplit
 */

export const KR_STATUSES = ['on_track', 'at_risk', 'off_track'];
export const KR_OUTCOMES = ['met', 'not_met'];
export const KR_DIRECTIONS = ['up', 'down'];
// Bounds shared with firestore.rules (krDocOk / krCheckInWith).
export const MAX_CHECKINS = 400;
export const CHECKIN_NOTE_MAX = 1000;
export const CHECKIN_ID_MAX = 64;

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isStrList = (v) => Array.isArray(v) && v.every((s) => typeof s === 'string');

/** New stable KR id: 'kr_' + time (base 36) + random. */
export function newKrId(now = Date.now(), rnd = Math.random) {
  return `kr_${now.toString(36)}${Math.floor(rnd() * 36 ** 4).toString(36).padStart(4, '0')}`;
}

/** First problem with a KR as an English message, or null when valid. */
export function validateKR(kr) {
  if (!kr || typeof kr !== 'object') return 'Key result is missing.';
  if (typeof kr.id !== 'string' || !kr.id) return 'Key result id is missing.';
  if (!isValidYear(kr.year) || typeof kr.year !== 'number') return 'Choose a valid year.';
  if (typeof kr.name !== 'string' || !kr.name.trim()) return 'Enter a name.';
  if (typeof kr.ownerUid !== 'string' || !kr.ownerUid) return 'Choose the KR owner.';
  if (!isNum(kr.baseline)) return 'Baseline must be a number.';
  if (!isNum(kr.target)) return 'Target must be a number.';
  if (!KR_DIRECTIONS.includes(kr.direction)) return 'Direction must be up or down.';
  if (kr.direction === 'up' && kr.target < kr.baseline) return 'Target must be at or above the baseline when the direction is up.';
  if (kr.direction === 'down' && kr.target > kr.baseline) return 'Target must be at or below the baseline when the direction is down.';
  if (!isNum(kr.creditPool) || kr.creditPool < 0) return 'Credit pool must be 0 or more.';
  if (kr.status != null && !KR_STATUSES.includes(kr.status)) return 'Unknown status.';
  if (kr.outcome != null && !KR_OUTCOMES.includes(kr.outcome)) return 'Unknown outcome.';
  if (!Array.isArray(kr.checkIns)) return 'Check-ins must be a list.';
  for (const c of kr.checkIns) {
    if (!c || typeof c.date !== 'string' || !isNum(c.value) || typeof c.byUid !== 'string') return 'A check-in needs a date, a number and its author.';
  }
  if (kr.functionKeys != null && !isStrList(kr.functionKeys)) return 'Functions must be a list.';
  if (kr.workstreamIds != null && !isStrList(kr.workstreamIds)) return 'Work streams must be a list.';
  return null;
}

/** Latest check-in by date (ties: the one added last), voided entries ignored, or null. */
export function latestCheckIn(kr) {
  const list = Array.isArray(kr?.checkIns) ? kr.checkIns : [];
  let best = null;
  for (const c of list) {
    if (!c || c.voided === true || typeof c.date !== 'string' || !isNum(c.value)) continue;
    if (!best || c.date >= best.date) best = c;
  }
  return best;
}

/**
 * Progress 0..100 (1 decimal) from baseline to target using the latest check-in; null without
 * a check-in. target = baseline: 100 when the value is at or beyond the target in the KR's
 * direction, else 0.
 */
export function krProgress(kr) {
  const last = latestCheckIn(kr);
  if (!last || !isNum(kr.baseline) || !isNum(kr.target)) return null;
  const v = last.value;
  if (kr.target === kr.baseline) {
    const reached = kr.direction === 'down' ? v <= kr.target : v >= kr.target;
    return reached ? 100 : 0;
  }
  const pct = ((v - kr.baseline) / (kr.target - kr.baseline)) * 100;
  return Math.round(Math.min(100, Math.max(0, pct)) * 10) / 10;
}

/** Shares by uid: every value a number ≥ 0, at least one, sum 100 ± 0.01. */
export function sharesValid(shares) {
  if (!shares || typeof shares !== 'object' || Array.isArray(shares)) return false;
  const vals = Object.values(shares);
  if (vals.length === 0) return false;
  if (!vals.every((v) => isNum(v) && v >= 0)) return false;
  const sum = vals.reduce((a, b) => a + b, 0);
  return Math.abs(sum - 100) <= 0.01;
}

/**
 * Status an Owner save writes. The form's status wins only when the form changed it
 * (formStatus !== baseStatus, the status the form was loaded with); otherwise the server's
 * status is kept, so a KR owner's newer status is not overwritten. baseStatus undefined =
 * no base known: the form's status is written. Statuses compare with null for missing.
 */
export function mergeKrStatus(serverStatus, formStatus, baseStatus) {
  const norm = (s) => (s == null ? null : s);
  if (baseStatus === undefined) return norm(formStatus);
  return norm(formStatus) !== norm(baseStatus) ? norm(formStatus) : norm(serverStatus);
}

/**
 * Problem with a check-in date for a KR of `year`, or null. The date must be 'YYYY-MM-DD',
 * inside the KR's year and not after `today` ('YYYY-MM-DD', VN). Rules check format + year only.
 */
export function checkInDateError(date, year, today) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return 'Choose a date.';
  if (!date.startsWith(`${year}-`)) return `The date must be in ${year}.`;
  if (typeof today === 'string' && date > today) return 'The date cannot be in the future.';
  return null;
}

/** Latest date allowed for a check-in on a KR of `year`: today, or 31 Dec of the year if earlier. */
export function checkInMaxDate(year, today) {
  const end = `${year}-12-31`;
  return today < end ? today : end;
}

/**
 * Owner correction: the check-in list with entry `id` marked voided (kept, shown struck through,
 * not counted). null when the entry is missing or already voided.
 */
export function voidCheckInList(list, id) {
  const arr = Array.isArray(list) ? list : [];
  const i = arr.findIndex((c) => c && c.id === id);
  if (i < 0 || arr[i].voided === true) return null;
  return arr.map((c, j) => (j === i ? { ...c, voided: true } : c));
}
