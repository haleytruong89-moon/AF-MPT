# Ops config wave 1 — Implementation Plan

> **For agentic workers:** Implement this plan task-by-task.
> Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove what would force a code change, a script or the Console in the first weeks after department rollout: one "on time" / lifetime / today definition, fewer reads, in-app linking of new people, a complete backup, Workspace settings, visibility, Archive.

**Architecture:** Seven small PRs against `main`, one at a time. Defaults stay in code; `workspaces/main.config` overrides (pattern of `src/adhocLists.js`). New logic goes into small pure modules with unit tests; `App.jsx` changes are minimal call-site edits.

**Tech Stack:** React 18 + Vite 5, Firestore client SDK v11, vitest, Firebase Emulator rules tests on CI.

**Spec:** `docs/superpowers/specs/2026-12-03-ops-config-wave1-design.md` (review: `docs/reviews/2026-12-03-config-and-operations-audit.md`).

## Global Constraints

- One PR per spec item, opened against `main` only after the previous one merged; branch from fresh `main`. No stacked PRs.
- No mass refactor of `src/App.jsx` (CRLF line endings; edit with the Edit tool or a node script that normalises `\r\n`).
- Gates before every PR: `npm test`, `npm run typecheck`, `npm run lint:gate` (≤ 2 errors / 31 warnings), `npm run build` (run from PowerShell).
- Rules changes (PR B only): emulator tests in `tests/rules/`, CI green, previous ruleset id recorded before publish.
- UI labels English; dates and "today" in Vietnam time (UTC+7).
- Never stage `src/MyWorkViews.jsx` or `Specs/`; stage by explicit path.
- Commit trailer: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. PR body ends with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
- Each PR adds a `docs/PROJECT_LOG.md` Nhật ký line and rows in `docs/testing/2026-12-03-ops-config-wave1-checklist.md`.

## Plan structure

PR A is planned in full below. PR B–G are planned in outline (files, interfaces, tests); each gets its detailed task list in this file right before it starts, against the `main` that exists then (call sites in `App.jsx` move as earlier PRs land).

---

## PR A — one "on time", one lifetime, one "today" (branch `feat/ops-a-one-definition`)

Spec §3.1. No rules, no data change. Figures that change: tasks handed in on time but approved late now count on time on Dashboard by person, My record and Effort.

### Task A1: `src/vnDate.js` — the only Vietnam date helpers

**Files:**
- Create: `src/vnDate.js`
- Modify: `src/creditYears.js:8-18` (`vnYear` re-exported), `src/excelColumns.js:5-12` (`vnDate` re-exported), `src/loadHours.js:60-64` (`currentMonthVN` re-exported), `src/workStructure.js:44-45` (`currentYearVN` re-exported)
- Test: `tests/unit/vnDate.test.js`

**Interfaces:**
- Produces: `vnDate(x: string|Date|number|null) -> 'YYYY-MM-DD' | ''`, `vnYear(x) -> number|null`, `todayVN(now = new Date()) -> 'YYYY-MM-DD'`, `currentMonthVN(now = new Date()) -> 'YYYY-MM'`, `currentYearVN(now = new Date()) -> number`. The four old modules keep exporting the same names (re-export), so no other import changes.

- [ ] **Step 1: Write the failing test**

```js
// tests/unit/vnDate.test.js
import { describe, it, expect } from 'vitest';
import { vnDate, vnYear, todayVN, currentMonthVN, currentYearVN } from '../../src/vnDate.js';
import { vnYear as vnYearCY } from '../../src/creditYears.js';
import { vnDate as vnDateXL } from '../../src/excelColumns.js';
import { currentMonthVN as cmLH } from '../../src/loadHours.js';
import { currentYearVN as cyWS } from '../../src/workStructure.js';

describe('vnDate', () => {
  it('VD-1 converts UTC instants to the Vietnam calendar date', () => {
    expect(vnDate('2026-12-02T17:30:00Z')).toBe('2026-12-03'); // 00:30 in Vietnam
    expect(vnDate('2026-12-02T16:59:59Z')).toBe('2026-12-02');
    expect(vnDate(new Date('2026-12-31T18:00:00Z'))).toBe('2027-01-01');
    expect(vnDate('2026-12-03')).toBe('2026-12-03'); // date-only strings keep their day
    expect(vnDate(null)).toBe('');
    expect(vnDate('nonsense')).toBe('');
  });
  it('VD-2 year, month and today in Vietnam', () => {
    const now = new Date('2026-12-31T18:00:00Z');
    expect(vnYear('2026-12-31T18:00:00Z')).toBe(2027);
    expect(vnYear('')).toBeNull();
    expect(todayVN(now)).toBe('2027-01-01');
    expect(currentMonthVN(now)).toBe('2027-01');
    expect(currentYearVN(now)).toBe(2027);
  });
  it('VD-3 old module exports are the same functions', () => {
    expect(vnYearCY).toBe(vnYear);
    expect(vnDateXL).toBe(vnDate);
    expect(cmLH).toBe(currentMonthVN);
    expect(cyWS).toBe(currentYearVN);
  });
});
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `npx vitest run tests/unit/vnDate.test.js`
Expected: FAIL, cannot resolve `../../src/vnDate.js`.

- [ ] **Step 3: Implement**

```js
// src/vnDate.js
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
```

Then in each old module delete the local definition and add the re-export, keeping other code untouched:
- `src/creditYears.js`: remove the `vnYear` function (and `VN_OFFSET_MS` if no longer used in the file); add `export { vnYear } from './vnDate.js';` and `import { vnYear } from './vnDate.js';` if the file still calls it.
- `src/excelColumns.js`: same for `vnDate`.
- `src/loadHours.js`: same for `currentMonthVN` (check that `pad` is still used elsewhere before removing it).
- `src/workStructure.js`: same for `currentYearVN`.

- [ ] **Step 4: Run the tests**

Run: `npx vitest run`
Expected: all pass (existing tests of the four modules unchanged).

- [ ] **Step 5: Commit**

```bash
git add src/vnDate.js src/creditYears.js src/excelColumns.js src/loadHours.js src/workStructure.js tests/unit/vnDate.test.js
git commit -m "refactor(date): one Vietnam date module"
```

### Task A2: "today" in `App.jsx` is the Vietnam date

**Files:**
- Modify: `src/App.jsx:241` (`toISODate`), `src/App.jsx:288-290` (`todayISODate`), import line near `src/App.jsx:28`

**Interfaces:**
- Consumes: `vnDate`, `todayVN` from `src/vnDate.js` (Task A1).

- [ ] **Step 1: Change the two helpers**

```js
const toISODate = (s) => { const d = parseDate(s); return d ? vnDate(d) : ''; };
```
```js
function todayISODate() {
  return todayVN();
}
```
Add `import { vnDate, todayVN } from './vnDate.js';` next to the other module imports.

Why this is enough: `parseDate('2026-12-03')` is UTC midnight, which `vnDate` maps to the same day; `new Date()` before 07:00 in Vietnam now gives today instead of yesterday (file names, decision dates, briefing dismissal, Excel serial dates at line 1195 unchanged in value).

- [ ] **Step 2: Run the gates**

Run: `npx vitest run; npm run typecheck; npm run lint:gate`
Expected: all pass, lint counts not higher than before.

- [ ] **Step 3: Commit**

```bash
git add src/App.jsx
git commit -m "fix(date): today and date stamps use the Vietnam date"
```

### Task A3: one "on time" rule (hand-in date)

**Files:**
- Modify: `src/coaching.js:81-87` (add `handInDateOf`), `src/delivery.js:14-28` (`closeTiming`)
- Test: `tests/unit/delivery.test.js`, `tests/unit/coaching.test.js`

**Interfaces:**
- Produces: `handInDateOf(task) -> string|null` (status-free; `taskHandInDate` = `status === 'Completed' ? handInDateOf(task) : null`). `closeTiming(task)` returns `{ kind, lateDays, closedOn, handedInOn }`; `closedOn` stays `approvedAt` (credit year rule unchanged), `kind` / `lateDays` now compare `handedInOn` with `end`.

- [ ] **Step 1: Write the failing tests**

Append to `tests/unit/delivery.test.js`:

```js
describe('closeTiming hand-in (review 03/12 S1, HOD Q3 27/11)', () => {
  const approved = (submittedAt, approvedAt) => ({
    end: '2026-11-20', approvedAt, approvedAtSource: 'activity',
    closeRequestHistory: [{ status: 'Approved', submittedAt, decidedAt: approvedAt }],
  });
  it('CT-2 handed in on time, approved late = on time', () => {
    expect(closeTiming(approved('2026-11-20T09:00:00Z', '2026-11-25T09:00:00Z')))
      .toMatchObject({ kind: 'on-time', lateDays: 0, handedInOn: '2026-11-20T09:00:00Z', closedOn: new Date('2026-11-25T09:00:00Z') });
  });
  it('CT-3 handed in late counts days from the hand-in', () => {
    expect(closeTiming(approved('2026-11-22T09:00:00Z', '2026-11-25T09:00:00Z'))).toMatchObject({ kind: 'late', lateDays: 2 });
  });
  it('CT-4 hand-in after 17:00 UTC is the next Vietnam day', () => {
    expect(closeTiming(approved('2026-11-20T17:30:00Z', '2026-11-21T02:00:00Z'))).toMatchObject({ kind: 'late', lateDays: 1 });
  });
  it('CT-5 a reopened task (history decided at another time) uses approvedAt', () => {
    const t = { end: '2026-11-20', approvedAt: '2026-11-23T09:00:00Z', closeRequestHistory: [{ status: 'Approved', submittedAt: '2026-11-10T09:00:00Z', decidedAt: '2026-11-11T09:00:00Z' }] };
    expect(closeTiming(t)).toMatchObject({ kind: 'late', lateDays: 3, handedInOn: '2026-11-23T09:00:00Z' });
  });
});
```

Append to `tests/unit/coaching.test.js` (inside an existing or new `describe`):

```js
it('CO-HI handInDateOf ignores status; taskHandInDate needs Completed', () => {
  const t = { approvedAt: 'A', closeRequestHistory: [{ status: 'Approved', decidedAt: 'A', submittedAt: 'S' }] };
  expect(handInDateOf(t)).toBe('S');
  expect(taskHandInDate(t)).toBeNull();
  expect(taskHandInDate({ ...t, status: 'Completed' })).toBe('S');
});
```
and add `handInDateOf` to that file's import from `../../src/coaching.js`.

- [ ] **Step 2: Run them to make sure they fail**

Run: `npx vitest run tests/unit/delivery.test.js tests/unit/coaching.test.js`
Expected: FAIL (CT-2 kind 'late'; `handInDateOf` not exported).

- [ ] **Step 3: Implement**

`src/coaching.js`:

```js
/** Review 03/12 S1: the date a closed task counts as handed in — the submit time of the approval that closed it, else approvedAt. Status-free. */
export function handInDateOf(task) {
  if (!task) return null;
  const h = arr(task.closeRequestHistory)[0];
  if (h && h.status === 'Approved' && h.submittedAt && (!task.approvedAt || h.decidedAt === task.approvedAt)) return h.submittedAt;
  return task.approvedAt || null;
}

/** CO-1 / Q3: the date a Completed task counts as handed in, or null (not rated). */
export function taskHandInDate(task) {
  return task && task.status === 'Completed' ? handInDateOf(task) : null;
}
```

`src/delivery.js` (replace the header comment and `closeTiming`; remove `startOfDay` if unused):

```js
import { handInDateOf } from './coaching.js';
import { vnDate } from './vnDate.js';
```
```js
/**
 * Review 03/12 S1 (HOD Q3 27/11): on time = handed in (handInDateOf) on or before the due date,
 * by Vietnam calendar day. closedOn stays approvedAt (the credit year).
 * -> { kind: 'on-time' | 'late' | 'no-due' | 'unknown' | 'approx', lateDays, closedOn, handedInOn }
 */
export function closeTiming(task) {
  const closed = task?.approvedAt ? new Date(task.approvedAt) : null;
  if (!closed || Number.isNaN(closed.getTime())) return { kind: 'unknown', lateDays: 0, closedOn: null, handedInOn: null };
  const handedInOn = handInDateOf(task);
  // G1: a date filled by the backfill from a shared task name or the planned end is right for
  // the year but not for the day: never counted as on time / late.
  if (task.approvedAtSource && task.approvedAtSource !== 'activity') return { kind: 'approx', lateDays: 0, closedOn: closed, handedInOn };
  const end = dayOf(task.end);
  if (!end) return { kind: 'no-due', lateDays: 0, closedOn: closed, handedInOn };
  const hand = dayOf(vnDate(handedInOn));
  const late = Math.round((hand - end) / DAY);
  return late > 0 ? { kind: 'late', lateDays: late, closedOn: closed, handedInOn } : { kind: 'on-time', lateDays: 0, closedOn: closed, handedInOn };
}
```

Check there is no import cycle: `coaching.js` must not import `delivery.js` (`grep -n "delivery" src/coaching.js` → nothing).

- [ ] **Step 4: Run the tests**

Run: `npx vitest run`
Expected: all pass. CT-1 still passes (no history → hand-in = approvedAt). If `myRecord` / `effortReport` tests expected "late" for an on-time hand-in, update those expectations and say so in the commit body.

- [ ] **Step 5: Commit**

```bash
git add src/coaching.js src/delivery.js tests/unit/delivery.test.js tests/unit/coaching.test.js
git commit -m "fix(delivery): on time by hand-in date on every page (HOD Q3 27/11)"
```

### Task A4: one lifetime credit figure

**Files:**
- Modify: `src/creditYearClose.js` (add `lifetimeReport` next to `mergeReports`, line ~229)
- Create: `src/useLifetimeCredits.js`
- Modify: `src/App.jsx` — `CreditReportView` lifetime branch (~12667-12676), Coaching `picCredits` (~8061), Team rows `credit` (~9635), My Work headline (~12205)
- Test: `tests/unit/creditYearClose.test.js`

**Interfaces:**
- Produces: `lifetimeReport({ years: number[], closedYears: number[], snapOf: (y) => report|null, liveOf: (y) => report, liveLifetime: () => report }) -> report` (same shape as `mergeReports`). `useLifetimeCredits({ projects, dirIndex, isOwner }) -> { perPic: Map<key, {earned, projected, name}>, loading: boolean }`.
- Consumes: `mergeReports`, `reportFromSnapshot` (`src/creditYearClose.js`), `loadCreditYearDocs`, `loadYearSnapshot` (`src/creditYearsStore.ts`), `computeWorkspaceCredits`, `creditPeriodYears`, `LIFETIME` (`src/creditYears.js`), `currentYearVN` (Task A1).

- [ ] **Step 1: Write the failing test**

```js
// append to tests/unit/creditYearClose.test.js
import { lifetimeReport } from '../../src/creditYearClose.js';

describe('lifetimeReport (review 03/12 S2)', () => {
  const rep = (k, earned) => ({ totalCp: earned, perProject: new Map(), perPic: new Map([[k, { earned, projected: earned, name: k }]]) });
  it('LR-1 no closed year = the live lifetime report', () => {
    const live = rep('lan', 9);
    expect(lifetimeReport({ years: [2026], closedYears: [], snapOf: () => null, liveOf: () => rep('lan', 1), liveLifetime: () => live })).toBe(live);
  });
  it('LR-2 closed years from the snapshot, open years live', () => {
    const r = lifetimeReport({
      years: [2027, 2026], closedYears: [2026],
      snapOf: (y) => (y === 2026 ? rep('lan', 5) : null),
      liveOf: (y) => (y === 2027 ? rep('lan', 2) : rep('lan', 100)),
      liveLifetime: () => rep('lan', 999),
    });
    expect(r.perPic.get('lan').earned).toBe(7);
  });
  it('LR-3 a closed year whose snapshot is not loaded yet counts nothing (caller shows loading)', () => {
    const r = lifetimeReport({ years: [2026], closedYears: [2026], snapOf: () => null, liveOf: () => rep('lan', 3), liveLifetime: () => rep('lan', 3) });
    expect(r.perPic.size).toBe(0);
  });
});
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `npx vitest run tests/unit/creditYearClose.test.js`
Expected: FAIL, `lifetimeReport` is not a function.

- [ ] **Step 3: Implement `lifetimeReport`**

```js
/** Review 03/12 S2: the one Lifetime rule — closed years frozen, open years live. */
export function lifetimeReport({ years, closedYears, snapOf, liveOf, liveLifetime }) {
  if (!closedYears.length) return liveLifetime();
  return mergeReports(years.map((y) => (closedYears.includes(y) ? snapOf(y) : liveOf(y))));
}
```

In `CreditReportView`, replace the two Lifetime lines of `report` with:

```js
    return lifetimeReport({
      years: allYears, closedYears, snapOf: (y) => snapCache[y] || null, liveOf: live,
      liveLifetime: () => ({ ...computeWorkspaceCredits(projects, LIFETIME, dirIndex), krPerPic: mergeKrPerPic(allYears.map(liveKr)) }),
    });
```

- [ ] **Step 4: Implement the hook**

```js
// src/useLifetimeCredits.js
// Review 03/12 S2: lifetime credit per person for pages other than Credits (Coaching, Team).
// Owner: closed years from the frozen snapshots; others (no access to year docs): live, as before.
import { useEffect, useMemo, useState } from 'react';
import { computeWorkspaceCredits, creditPeriodYears, LIFETIME } from './creditYears.js';
import { lifetimeReport, reportFromSnapshot } from './creditYearClose.js';
import { loadCreditYearDocs, loadYearSnapshot } from './creditYearsStore';
import { currentYearVN } from './vnDate.js';

export function useLifetimeCredits({ projects, dirIndex, isOwner }) {
  const [closedYears, setClosedYears] = useState([]);
  const [snaps, setSnaps] = useState({});
  useEffect(() => {
    if (!isOwner) { setClosedYears([]); return; }
    let live = true;
    loadCreditYearDocs()
      .then((docs) => { if (live) setClosedYears(Object.keys(docs).map(Number).filter((y) => docs[y]?.status === 'closed')); })
      .catch((e) => console.warn('[lifetime credits] year docs failed', e));
    return () => { live = false; };
  }, [isOwner]);
  useEffect(() => {
    for (const y of closedYears) {
      if (snaps[y]) continue;
      loadYearSnapshot(y)
        .then((sn) => setSnaps((c) => ({ ...c, [y]: reportFromSnapshot({ year: y, people: sn.people, projects: sn.projects }) })))
        .catch((e) => console.warn('[lifetime credits] snapshot failed', y, e));
    }
  }, [closedYears, snaps]);
  return useMemo(() => {
    const years = [...new Set([...creditPeriodYears(projects, currentYearVN()), ...closedYears])];
    const r = lifetimeReport({
      years, closedYears, snapOf: (y) => snaps[y] || null,
      liveOf: (y) => computeWorkspaceCredits(projects, y, dirIndex),
      liveLifetime: () => computeWorkspaceCredits(projects, LIFETIME, dirIndex),
    });
    return { perPic: r.perPic, loading: closedYears.some((y) => !snaps[y]) };
  }, [projects, dirIndex, closedYears, snaps]);
}
```

Check before writing: `loadCreditYearDocs` / `loadYearSnapshot` export names and the import path style used by `App.jsx` for `creditYearsStore` (with or without `.ts`); `creditPeriodYears` signature `(projects, thisYear)`.

- [ ] **Step 5: Use it in Coaching, Team and My Work**

- Coaching (`~8061`): `const { perPic: picCredits } = useLifetimeCredits({ projects, dirIndex, isOwner });` replacing the `computeWorkspaceCredits(projects, LIFETIME, dirIndex).perPic` memo. Pass `isOwner` into the component if it is not already a prop (check the call site).
- Team (`~9635`): call the hook once in the Team component; per row `credit: creditRow(perPic.get(key))` where `key` is the same `personKey(dirIndex, m.name)` used for `wl`, and

```js
const creditRow = (c) => {
  const earned = c?.earned || 0;
  const projected = c?.projected || 0;
  return { earned, projected, pct: projected > 0 ? (earned / projected) * 100 : 0, perProject: [] };
};
```
  Keep `myWork.credit` untouched for other uses.
- My Work headline (`~12205`): show the current year, which is never frozen: `{yearEarned > 0 && <span>📊 {Math.round(yearEarned * 10) / 10} cp earned in {currentYearVN()}</span>}` with `yearEarned` = sum over `myCreditKeys` of `computeWorkspaceCredits(projects, currentYearVN(), dirIndex).perPic.get(k)?.earned` (memoised). Ruling: a member cannot read other years' frozen docs cheaply, and "this year" is the figure a member acts on; My record already shows each year.

- [ ] **Step 6: Run the gates**

Run: `npx vitest run; npm run typecheck; npm run lint:gate`
Expected: all pass. Then `npm run build` from PowerShell: passes.

- [ ] **Step 7: Commit**

```bash
git add src/creditYearClose.js src/useLifetimeCredits.js src/App.jsx tests/unit/creditYearClose.test.js
git commit -m "fix(credit): one lifetime figure on Credits, Coaching and Team"
```

### Task A5: checklist, log, PR

**Files:**
- Create: `docs/testing/2026-12-03-ops-config-wave1-checklist.md`
- Modify: `docs/PROJECT_LOG.md`

- [ ] **Step 1: Write the checklist (PR A rows)**

```markdown
# Ops config wave 1 — checklist (HOD)

| # | PR | Do | Expect |
|---|---|---|---|
| A1 | A | Open My record for a person with a task submitted on its due date but approved later | Counted **on time** (was late) |
| A2 | A | Dashboard → by person, same task | On time, same as Coaching |
| A3 | A | Credits → Lifetime, Coaching credit column, Team credit column | Same cp per person on all three |
| A4 | A | My Work header | "cp earned in 2026" |
| A5 | A | Before 07:00, add a decision | Date = today, not yesterday |
```

- [ ] **Step 2: Log line** — `docs/PROJECT_LOG.md` Nhật ký: `- DD/12/2026: PR A (một định nghĩa đúng hạn theo ngày gửi duyệt, credit lifetime một con số, "hôm nay" theo giờ VN) mở. Không đổi rules / dữ liệu.`

- [ ] **Step 3: Gates, push, PR**

```bash
npm test && npm run typecheck && npm run lint:gate
git add docs/testing/2026-12-03-ops-config-wave1-checklist.md docs/PROJECT_LOG.md
git commit -m "docs: wave 1 checklist and log for PR A"
git -c url."https://github.com/".insteadOf="git@github.com:" push -u origin feat/ops-a-one-definition
gh pr create --base main --title "fix: one on-time, lifetime and today definition (ops wave 1 A)" --body "<summary; figures that change; checklist rows A1-A5; no rules / data change>"
```
Expected: CI green.

---

## PR B — fewer reads + usage counter (**rules**) — done as below

As built (branch `feat/ops-b-reads`): `src/changeStamp.js` (`stampOf`, `changedSince`, `keepStamps`; tests CS-1..4); `src/usageCounter.js` (`createUsageCounter`, `usageLevel`, `activityLoadIds`; tests UC-1..5, AW-1); `execV2Save` / `execRoleChange` stamp `changedAt` in every transaction (tests B-1 + updated expectations); shim counts `getDoc` / `getDocs` results, flushes `usage/{day}`, adds `stamps` to meta (never written back); App focus reload re-reads only `changedSince` projects; Owner banner from `loadUsageDays`; Activity log window loads 5 projects at a time. Rules + `tests/rules/w11-change-stamp.test.js` (W11-1..7). Ruling: reads in `data.ts` / KR / credit-year stores are not counted (rare, Owner pages); the banner text says the figure is approximate.

Original outline:

Spec §3.2. Branch `feat/ops-b-reads`.
- `src/execV2Save.js`: every batch sets `changedAt: serverTimestamp()` on the project doc (batch 1 merges it into the existing meta update; later batches `tx.update(projectRef, { changedAt })`).
- `src/changeStamp.js` (pure): `changedProjects(loaded: Record<pid,{changedAt}>, listed: Record<pid,{changedAt}>) -> pid[]` (missing stamp on either side = changed). Unit tests.
- `src/storage-shim.ts` / `App.jsx` focus reload (`~13860-13910`): re-read only `changedProjects(...)`; keep the existing guards.
- Activity log window (`App.jsx ~7992`): read per filtered project only, "Load more".
- `src/usageCounter.js`: count docs returned by shim reads, flush with `increment()` to `workspaces/main/usage/{todayVN()}` every 5 min and on `visibilitychange` hidden. Owner view in Workspace settings later (PR E); a banner for the Owner when today > 40,000 now.
- `firestore.rules`: (1) v2 project doc: non-Owner project writer may update when `affectedKeys().hasOnly(['changedAt'])` and `request.resource.data.changedAt == request.time`; (2) `usage/{day}`: active member create/update with keys only `reads`, `updatedAt`, `reads` increasing; Owner read. Tests `tests/rules/w11-change-stamp.test.js`.
- Rollout: publish rules first (PR CI green, previous ruleset recorded), then merge.

## PR C — Link assignments + rename keeps alias (outline)

Spec §3.3. Branch `feat/ops-c-link`.
- `src/linkAssignments.js` (pure, moved from `scripts/p2-backfill-uids.mjs`): `unlinkedAssignments(projects, dirIndex) -> [{ pid, kind: 'task'|'action'|'contributor', id, name, uid }]`; the script imports it. Unit tests incl. alias match, deactivated person skipped, ambiguous name skipped.
- People directory: "N assignments not linked yet" + Link now (preview list → confirm → normal v2 save per project). My Work banner for the Owner when N > 0.
- `DirectoryModal.tsx submitEdit`: old display name appended to aliases when it changes. Unit test on the pure helper `aliasesAfterRename(entry, newName)`.
- As built: `src/linkAssignments.js` exports `linkChanges` (the planner loop moved out of `scripts/lib/backfill-plan.mjs`, which now calls it), `linkGrants`, `linkRows`, `linkOps`, `linkPreviewText`, `unlinkedCount`. Shim `linkAssignmentsPreview()` scans the loaded v2 projects (closed projects not opened yet are not scanned); `linkAssignmentsApply(pid)` adds the people as members (restricted projects), then rewrites the docs through `executeV2Save` (version-checked). `aliasesAfterRename(oldName, newName, aliases)`. Link now from People directory closes the directory first (the confirm dialog sits under it). Tests LA-1..8, AR-1.

## PR D — complete backup (outline)

Spec §3.4. Branch `feat/ops-d-backup`.
- `src/backupFull.ts`: `collectWorkspaceBackup({ fs, wid, projectIds, onProgress })` returning `{ format: 2, workspace, directory, projectsAccess, keyResults, creditYears, activity }`; secrets stripped (`stripSecretsFromProjects` + workspace webhook fields). Paged activity reads.
- `App.jsx backupJson` (`~15176`): use it; confirm dialog with estimated reads first.
- `docs/runbooks/backup-format-2.md`: sections and how each is restored today.
- Tests: pure shaping function unit-tested with fake snapshots; emulator test that the Owner can read every collection the backup reads.
- As built: pure `src/backupFull.js` (`buildBackup`, `withoutSecrets`, `projectAccessOf`, `backupReadEstimate`); Firestore reads in the shim (`countActivityV2`, `loadActivityAllV2` paged by 500, `collectBackupExtras`); format 1 keys kept first so in-app Restore and p2-restore read the file unchanged. Tests BK-1..4, rules W12-1..3. Runbook `docs/runbooks/backup-format-2.md`.

## PR E — Workspace settings (outline)

Spec §3.5. Branch `feat/ops-e-settings`.
- `src/workspaceConfig.js` (pure): `DEFAULT_CONFIG`, `configFrom(rawConfig) -> resolved` (per-field validation and fallback), `setCurrentConfig` / `currentConfig` (module-level, like `adhocLists`).
- `src/workdays.js`: `isWorkday(date, holidays)`, `addWorkdays`, `workdaysBetween`, `workdaysInMonth`; replaces the three copies in `approvalsInbox.js`, `loadHours.js`, `recurring.js` (recurring due date on a holiday → previous working day).
- Thresholds read from `currentConfig()` in `loadHours.js`, `approvalsInbox.js`, `managerInbox.js`, `myWorkItems.js`, `sentItems.js`, App RAID review, Team / Portfolio overload (one definition).
- Lists: Add-hoc sources / causes, functions (+ groups, `ADHOC` fixed), departments (= `config.adhocLists.departments`) via `adhocLists` model; contributor registry default and People directory department picker use it.
- `src/components/WorkspaceSettingsView.jsx` (Management, Owner): sections Calendar, Capacity, Workload, Reminders, Lists, Usage (from PR B); "Add-hoc lists…" opens Lists.
- `src/data.ts saveConfigSection(section, value, ownerEmail)` (`updateDoc` on `config.<section>`).
- Tests: `configFrom` fallbacks, workdays with holidays (Tet 2027), each threshold consumer with a custom config.
- As built — split in two PRs. **E1**: `src/workspaceConfig.js` (`DEFAULT_CONFIG`, `FIELD_RANGES`, `configFrom`, `sectionError`, `fieldError`, `setCurrentConfig` / `currentConfig`), `src/workdays.js` (`holidaySet`, `isWorkdayIso`, `localIso`) used by `approvalsInbox.workingDaysSince`, `loadHours.workingDaysBetween`, `recurring.addWorkingDays` / `dueDate`; getters `escalationDays()`, `staleDays()`, `defaultCapacityHours()`, App `raidReviewDays()`; `countLevel` / `loadLevel` read Workload; `data.ts saveConfigSection`; page `WorkspaceSettingsView.jsx` (sidebar Settings, Owner tier). Ruling: a due date on a holiday moves to the **next** working day, as weekends do in the code today (spec text said "previous" but also "as weekends today"; the code moves weekends forward). Workload "stretched at 3 open tasks" moved to Settings in E1b (HOD 04/12). **E2**: Lists section (Add-hoc sources / causes, functions, departments) + "Add-hoc lists…" opens it + department picker.
- E2 as built: `adhocLists` gains `sources` and `causes` (`LIST_KEYS`; a list missing in config keeps its default; `activeDepartmentNames`, `departmentChoices`); `adhoc.js` validates / labels from the current lists. Functions: `workStructure.js` `functionItemsFrom` (`config.functions.items` = `{ key, label, group, active }`, ADHOC not stored, all hidden or missing → `FUNCTIONS`), `functionListError`, `addFunction` (next free `P-NN`), `setCurrentFunctionItems` / `currentFunctions` / `functionChoices(keep)` / `functionOptionLabel`; `functionLabel` reads the current list (hidden keep their label). Pickers (Operation program, Case details Process, Key Results) offer shown functions plus the current value. `DEFAULT_DEPARTMENTS` → shown departments; People directory department = picker, old free text kept as "(not in list)". Settings sections **Lists** (saved to `config.adhocLists`) and **Operation functions** (`config.functions`), both through `saveConfigSection`; `saveAdhocLists` and `AdhocListsModal` removed, the menu item opens Settings at Lists (`components/ListEditor.jsx`). No rules change (`config` is Owner-only; rules do not check list values).

## PR F — visibility + roll-forward access (outline)

Spec §3.6. Branch `feat/ops-f-visibility`.
- `src/visibilityCheck.js` (pure, shared with `scripts/p2-visibility.mjs`): `restrictBlockers(project, memberUids, dirIndex) -> [{ name, items }]`.
- Project settings: Visibility select (Owner), blockers listed, activity `visibility_changed`.
- Roll-forward (`App.jsx ~15021-15084`, `projectLifecycle.js copyStructure`): copy `memberUids`/`memberIds`, `coordinatorUids`, `visibility`, webhook — each a checkbox in the preview, default on.
- As built: `src/visibilityCheck.js` (`visibilityOf`, `restrictLockout({ memberUids, tasks, actions })`, `outsideMembers`, `lockoutByPerson`, `rollForwardAccess`); `scripts/p2-visibility.mjs` imports it (same output). Shim: `visibilityStateNow(pid)` (from the loaded v2 cache), `setVisibilityV2(pid, to, expectMemberUids)` (transaction; `changed` when members moved since the check), `addMembersV2(pid, uids)` (one arrayUnion write). Project settings → box **Visibility** (Owner, saved at once, not with Save); Restricted refused while a non-member holds open work (listed per person). New project → "Also copy" (members, Coordinators, Department visibility, Chat webhook; active people only, Owner left out). Activity `visibility_changed` (before / after), `members_added`, `role_changed` for Coordinators. Rules test `tests/rules/w12-visibility-app.test.js` (no rules change).

## PR G — Archive (outline)

Spec §3.7. Branch `feat/ops-g-archive`.
- `src/projectLifecycle.js`: `isArchivedProject`, `archivePatch(project, { by, now })`, `unarchivePatch(project)`; `openItemsCount(project)`.
- `src/storage-shim.ts`: meta gains `archivedIds`; archived **and** closed not loaded at start.
- `src/navModel.js` / `src/workStructure.js groupProjects`: archived excluded from every sidebar group.
- Views hiding archived: Portfolio, Briefing, Meeting, Minutes, All-projects Plan / Gantt / Actions / Decisions / RAID, Search (switch "Include archived"), Activity log filter (switch).
- My Work: open items of archived projects kept, label "Archived project".
- `src/components/ArchiveView.jsx` (Management): grouped by year; Open, Unarchive; "Archive projects of year Y…" bulk with preview.
- Project settings: Archive / Unarchive with open-item warning; activity `project_archived` / `project_unarchived`.
- Tests: patches, sidebar grouping excludes archived, My Work keeps archived open items, evaluation reports still include them.
- As built: `projectLifecycle.js` `isArchivedProject`, `archivePatch`, `unarchivePatch`, `openItemsCount`, `projectYear`; `src/archive.js` `splitProjectIds` (App active / closed / archived lists), `archiveGroups`, `bulkYears`, `bulkCandidates` (closed or no open work ticked), `bulkSummary`. Shim meta gains `archivedIds` (loading unchanged: closed not loaded, archived-open loaded). App: `trackedProjects` (Portfolio, Briefing, Meeting, Minutes), `visibleProjects` (All-projects Actions / Decisions / RAID, new action; the open project always kept), `myWorkProjects` (archived name marked; My Work saves restore the real name); Team and reports unchanged (all projects). `components/ArchiveView.jsx` (Owner; managers read-only), Project settings box Archive, banner on an archived project, "Include archived" in Search and the Activity log. Rules test `tests/rules/w13-archive.test.js` (no rules change).
