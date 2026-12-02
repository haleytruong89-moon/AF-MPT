// Key Results (plan docs/superpowers/plans/2026-12-02-work-structure-part3-5.md, Task 3, R-l / R-m / R-n).
// Model checks, progress and split validation. Pure; no Firestore.
import { isValidYear, projectKind } from './workStructure.js';
import { creditSharesOf } from './creditCalc.js';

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

/** KR credit of one person: creditPool x pct / 100, rounded to 1 decimal (R-n). */
export function krCp(pool, pct) {
  const v = ((Number(pool) || 0) * (Number(pct) || 0)) / 100;
  return Math.round(v * 10) / 10;
}

/**
 * Round weights to percentages with 1 decimal that add up to exactly 100 (largest remainder,
 * in tenths; ties by key order). {} when the total weight is not > 0.
 */
export function roundShares(weights) {
  const entries = Object.entries(weights || {}).filter(([, w]) => isNum(w) && w > 0);
  const total = entries.reduce((a, [, w]) => a + w, 0);
  if (!(total > 0)) return {};
  const rows = entries.map(([k, w], i) => {
    const raw = (w / total) * 1000; // tenths of a percent
    const fl = Math.floor(raw + 1e-9);
    return { k, i, fl, rem: raw - fl };
  });
  let left = 1000 - rows.reduce((a, r) => a + r.fl, 0);
  const order = [...rows].sort((a, b) => (b.rem - a.rem) || (a.i - b.i));
  for (let j = 0; left > 0 && j < order.length; j++, left--) order[j].fl += 1;
  const out = {};
  for (const r of rows) out[r.k] = r.fl / 10;
  return out;
}

const projectList = (projects) => (Array.isArray(projects) ? projects : Object.values(projects || {}));

/**
 * Suggested KR split (plan Task 5). Qualifying tasks: status Completed, in Operation projects
 * (not deleted) with Number(year) === kr.year, under programs whose functionKey is in
 * kr.functionKeys or work streams whose id is in kr.workstreamIds. The close date is not checked.
 * Task weight = estHours when > 0, else 1; people per task by creditSharesOf (person strings),
 * mapped to uids by uidOf (two strings with the same uid = one person). People with no uid are
 * listed in `unmapped` ({ name, weight }) and left out of the shares.
 * reason: 'no-tasks' (no qualifying task), 'unmapped' (tasks, but nobody with a uid), else null.
 */
export function suggestSplit(kr, projects, { uidOf = () => null } = {}) {
  const fnKeys = new Set(Array.isArray(kr?.functionKeys) ? kr.functionKeys : []);
  const wsIds = new Set(Array.isArray(kr?.workstreamIds) ? kr.workstreamIds : []);
  const basis = [];
  const weightByUid = {};
  const unmappedMap = new Map();
  for (const p of projectList(projects)) {
    if (!p || p.deletedAt || projectKind(p) !== 'operation' || Number(p.year) !== kr?.year) continue;
    for (const pg of Array.isArray(p.programs) ? p.programs : []) {
      const fnHit = !!pg?.functionKey && fnKeys.has(pg.functionKey);
      for (const ws of Array.isArray(pg?.workstreams) ? pg.workstreams : []) {
        if (!ws || (!fnHit && !wsIds.has(ws.id))) continue;
        for (const t of Array.isArray(ws.tasks) ? ws.tasks : []) {
          if (!t || t.status !== 'Completed') continue;
          const h = Number(t.estHours);
          const weight = Number.isFinite(h) && h > 0 ? h : 1;
          const people = {};
          const unmapped = {};
          for (const [person, pct] of Object.entries(creditSharesOf(t))) {
            const uid = uidOf(person) || null;
            if (uid) {
              people[uid] = (people[uid] || 0) + pct;
              weightByUid[uid] = (weightByUid[uid] || 0) + (weight * pct) / 100;
            } else {
              unmapped[person] = (unmapped[person] || 0) + pct;
              unmappedMap.set(person, (unmappedMap.get(person) || 0) + (weight * pct) / 100);
            }
          }
          basis.push({ projectId: p.id, projectName: p.name || '', taskId: t.id, name: t.name || '', weight, people, unmapped });
        }
      }
    }
  }
  const unmapped = [...unmappedMap].map(([name, weight]) => ({ name, weight: Math.round(weight * 100) / 100 }));
  if (basis.length === 0) return { shares: {}, basis, unmapped, reason: 'no-tasks' };
  const shares = roundShares(weightByUid);
  return { shares, basis, unmapped, reason: Object.keys(shares).length ? null : 'unmapped' };
}

// ─── Task 6: KR credit (R-n) ───
const splitOf = (splits, krId) => (splits instanceof Map ? splits.get(krId) : splits?.[krId]) || null;
const r1 = (n) => Math.round(n * 10) / 10;
const sameYear = (kr, year) => kr && Number(kr.year) === Number(year);

/**
 * KR credit by person for `year`: Map<uid, Array<{ krId, name, cp }>>. Counts only KRs of that
 * year, not archived, outcome 'met', whose split is locked (sharesLocked true); cp by krCpShares
 * (pool x pct / 100, 1 decimal, largest remainder: the KR's cp add up to its pool).
 * splits: Map or object krId -> split (null / missing = no split). People with cp 0 are left out.
 */
export function krCreditFor(krs, splits, year) {
  const out = new Map();
  for (const kr of Array.isArray(krs) ? krs : []) {
    if (!sameYear(kr, year) || kr.archived === true || kr.outcome !== 'met') continue;
    const s = splitOf(splits, kr.id);
    if (!s || s.sharesLocked !== true || !s.shares || typeof s.shares !== 'object') continue;
    for (const [uid, cp] of Object.entries(krCpShares(kr.creditPool, s.shares))) {
      if (!uid || !(cp > 0)) continue;
      if (!out.has(uid)) out.set(uid, []);
      out.get(uid).push({ krId: kr.id, name: kr.name || '', cp });
    }
  }
  return out;
}

/** KRs of `year` (not archived) met but without a locked split: [{ krId, name }] (year close refuses). */
export function krUnlockedMet(krs, splits, year) {
  return (Array.isArray(krs) ? krs : [])
    .filter((kr) => sameYear(kr, year) && kr.archived !== true && kr.outcome === 'met' && splitOf(splits, kr.id)?.sharesLocked !== true)
    .map((kr) => ({ krId: kr.id, name: kr.name || '' }));
}

/**
 * KR credit of every person of one split (review M-1): pool x pct / 100 in tenths, largest
 * remainder so the people add up to round1(pool x sum of pct / 100) exactly (pool when the
 * shares add up to 100). Ties by key order. -> { uid: cp } (people with 0 kept as 0).
 */
export function krCpShares(pool, shares) {
  const entries = Object.entries(shares || {}).map(([k, v]) => [k, Number(v)]).filter(([, v]) => isNum(v) && v >= 0);
  const p = Number(pool) || 0;
  const sumPct = entries.reduce((a, [, v]) => a + v, 0);
  const target = Math.round((p * sumPct) / 100 * 10 + 1e-9);
  const rows = entries.map(([k, v], i) => {
    const raw = (p * v) / 100 * 10; // tenths
    const fl = Math.floor(raw + 1e-9);
    return { k, i, fl, rem: raw - fl };
  });
  let left = target - rows.reduce((a, r) => a + r.fl, 0);
  const order = [...rows].sort((a, b) => (b.rem - a.rem) || (a.i - b.i));
  for (let j = 0; left > 0 && j < order.length; j++, left--) order[j].fl += 1;
  const out = {};
  for (const r of rows) out[r.k] = r.fl / 10;
  return out;
}

/**
 * Stale-write check for a split save (review M-7). server = the split doc data now (null when
 * none); expectVersion = the version the editor loaded (null = no split was loaded; a loaded
 * split without version counts as 0). -> { ok, next } where next = the version to write.
 */
export function splitVersionCheck(server, expectVersion) {
  const cur = server ? (isNum(server.version) ? server.version : 0) : null;
  if (cur !== expectVersion) return { ok: false, next: null };
  return { ok: true, next: (cur ?? 0) + 1 };
}

/** Sum of a KR credit list ({ cp }[]), 1 decimal. */
export function krTotal(list) {
  return r1((Array.isArray(list) ? list : []).reduce((s, x) => s + (Number(x?.cp) || 0), 0));
}
