# Work structure — Parts 3–5 (Add-hoc cases, Key Results, load by hours) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Large Add-hoc cases carry case details and get a year review; yearly Key Results with check-ins, a credit pool, a suggested split that HOD edits and locks, and KR credit in every credit report; workload measured in estimated hours against capacity.

**Architecture:** Pure modules hold the rules: `src/adhoc.js` (lists, case validation, review aggregation), `src/keyResults.js` (progress, suggested split, share validation, KR credit per person), `src/loadHours.js` (hours spread per month, load level). Firestore: Add-hoc details are a work-stream field `adhoc`; Key Results are a new workspace collection `keyResults/{krId}` with the split in an Owner-only sub-document; capacity is an optional `capacityHours` on `members/{uid}`. `App.jsx` gets anchored hooks only.

**Tech Stack:** React 18 + Vite, Firestore client SDK v11, vitest, Firebase emulator rules tests (CI only).

**Spec:** `docs/superpowers/specs/2026-11-30-work-structure-design.md` (Parts 3, 4, 5; S7, S8, S9, S11).

## Global Constraints

- No production data writes by scripts. Rules changes (PR F, PR G) are published only after CI is green, with the previous ruleset recorded (CLAUDE.md rule).
- Credit for change projects is untouched (spec non-goal); KR credit is a separate column.
- Anchored, minimal `App.jsx` edits (CRLF kept). UI English. Commits conventional with trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Gates: `npx vitest run`, `npm run typecheck`, `npm run lint:gate` (≤ 2 errors / 32 warnings), build (`npx vite build` from PowerShell locally); rules tests on CI.
- One PR at a time against `main`; the next PR's branch starts from `main` after the previous merge.

## Rulings made while planning (spec deviations / builder calls, recorded)

- **R-j Lists are code constants** (as R-a): `REQUEST_SOURCES`, `REQUESTER_DEPTS`, `REQUEST_TYPES`, `CAUSES` in `src/adhoc.js`. The client never writes workspace `config`; per-workspace lists come with multi-workspace (part 6). Codes are stable; labels can change. **Provisional values, HOD to confirm in review:**
  - `REQUESTER_DEPTS`: `HR, QA, GA, LEGAL, IT, FIN, AF, BOD, SALES, DELIVERY, OTHER`.
  - `REQUEST_TYPES`: `data_report` "Data / report request", `reconciliation` "Reconciliation / investigation", `tax_inquiry` "Tax question / tax authority request", `audit_support` "Audit / inspection support", `contract_payment` "Contract or payment issue", `system_setup` "System / master data setup", `policy_advice` "Policy / procedure advice", `other` "Other".
  - `REQUEST_SOURCES` and `CAUSES` exactly as the spec.
- **R-k The case's Sub-PM may edit `adhoc`** (spec). Rules change: in `wsUpdateOk`, add a branch "Sub-PM of this work stream and the changed keys are only `adhoc` + stamps". The Owner / PM keep their current rights.
- **R-l Key Results visibility:** KR documents (name, target, check-ins, status, linked functions, pool, outcome) are readable by **every active member** (OKR practice: goals are public inside the team). **Shares** live in `keyResults/{krId}/private/split`, readable and writable by the Owner only. A member sees their own KR credit only through the year-close snapshot (own person doc, existing rule) and, before close, nowhere. Deviation from spec ("reads: Owner, KR owner, PMs of linked functions"): a rule on PMs of linked functions would need cross-project `get()`s per read; the split, which is the sensitive part, stays Owner-only.
- **R-m KR owner writes** only `checkIns` (append one entry with `byUid` = caller) and `status`, plus stamps. Everything else Owner.
- **R-n KR credit per person** = `creditPool × pct / 100`, rounded to 1 decimal, counted in the year of the KR. Year close (G3) refuses to close a year that has a KR with `outcome = 'met'` whose split is not locked ("Lock the split of KR … first").
- **R-o Load by hours:** capacity default `DEFAULT_CAPACITY_HOURS = 140` per month (≈ 21 working days × 8 h × 0.83), code constant; per-person override `members/{uid}.capacityHours` (Owner, People directory). An open task's `estHours` is spread evenly over the working days (Mon–Fri) between start and end (no start → end only; no end → not counted, listed as "no dates"). Level for the current month: > 100 % overloaded, ≥ 80 % stretched, else balanced. A person with no hours on any open task keeps the count-based level.
- **R-p Add-hoc review** is a modal from the project ⋯ menu "Add-hoc review…" in Operation projects, Owner and the PM / Deputy of the program with `functionKey = 'ADHOC'`. Year = the project's year. Roll-forward's Q1 prompt also lists cases with `planNextYear` (closes R-h).

## Review Focus

1. Sub-PM can change `adhoc` of their own case only, never dates / weight / program / name of the work stream (rules tests F).
2. A non-Owner can never read or write a KR split (`private/split`) and a KR owner cannot change target / pool / outcome (rules tests G).
3. Suggested split with no qualifying Completed task (or all `estHours` missing) → still a valid split (weights 1) or an explicit empty result with the reason; never NaN or a sum ≠ 100 (unit tests H).
4. Year close with a met-but-unlocked KR is refused; a not-met KR adds nothing (unit tests H).
5. Hours spread: a task spanning two months splits hours by working days; weekend-only ranges, missing dates and `estHours = 0` behave as stated in R-o (unit tests I).

## PRs

| PR | Tasks | Rules change |
|---|---|---|
| F | 1, 2 | yes (Sub-PM `adhoc`) |
| G | 3, 4 | yes (`keyResults`) |
| H | 5, 6 | no |
| I | 7, 8 | no |

---

### Task 1: `src/adhoc.js` + rules for Sub-PM `adhoc`

**Files:** Create `src/adhoc.js`, `tests/unit/adhoc.test.js`; Modify `firestore.rules` (`wsUpdateOk`); Create `tests/rules/w8-adhoc.test.js`.

**Interfaces (Produces):**
- Constants `REQUEST_SOURCES` (`department`, `bod`, `external`, `internal`), `REQUESTER_DEPTS`, `REQUEST_TYPES` (`[{ code, label }]`), `CAUSES` (`unforeseen`, `process_gap`, `planning_gap`, `regulatory_change`, `other`) with labels.
- `type AdhocCase = { source, requesterDept, requestType, processKey: string|null, cause, planNextYear: boolean, note: string }`
- `validateCase(c) -> string | null` (codes from the lists; `processKey` null or a `FUNCTIONS` key other than `ADHOC`; note ≤ 2000).
- `isAdhocProgram(pg) -> boolean` (`pg.functionKey === 'ADHOC'`).
- `adhocReview(project, { now }) -> { cases: Array<{ wsId, name, adhoc, tasks, hours, onTime, late, open }>, byType, byRequester, byCause, byProcess: Record<code, { cases, hours }>, planNextYear: Array<{ wsId, name }> }` — hours = sum of `estHours` of non-Dropped tasks; on-time / late = Completed tasks compared by the existing on-time rule used by Coaching (find and reuse it, do not re-derive); work streams without `adhoc` are counted under code `'unspecified'`.

- [ ] **Step 1:** Unit tests: validateCase accepts a full case, rejects unknown codes / ADHOC as processKey / long note; adhocReview on a fixture with 3 cases (one without `adhoc`, one with a Dropped task, one late) gives the expected counts, hours, planNextYear list.
- [ ] **Step 2:** Rules: `wsUpdateOk` gains `|| (isLead(wid, pid, wsId) && ch.hasOnly(['adhoc', 'version', 'updatedBy', 'updatedAt']))` (pass `wsId` from the match). Tests W8-1 Sub-PM of the WS updates `adhoc` → allowed; W8-2 Sub-PM changes `name` with `adhoc` → denied; W8-3 Sub-PM of another WS → denied; W8-4 PM updates `adhoc` → allowed; W8-5 Assignee → denied.
- [ ] **Step 3:** Gates green. Commit `feat(adhoc): case lists, review aggregation, Sub-PM may edit case details`.

### Task 2: Case details editor + Add-hoc review modal

**Files:** Create `src/components/AdhocCaseModal.jsx`, `src/components/AdhocReviewModal.jsx`; Modify `src/App.jsx` (Outline WS header next to Rename ~7307; Mind map node menu ~6634; project ⋯ menu; roll-forward Q1 prompt from part 2 Task 5; `src/roleUi.js` caps).

**Interfaces:** Consumes Task 1. Produces cap `caseEdit` in `uiCaps` (Owner, PM / Deputy of the program, Sub-PM of the WS) for work streams under an ADHOC program of an Operation project.

- [ ] **Step 1:** In an ADHOC program, each WS header shows a chip (request type label or "Case details missing") and, with `caseEdit`, a "Case details…" button opening `AdhocCaseModal` (selects from the lists, function select for `processKey` grouped like the Function select, "Plan next year" checkbox, note). Save writes `ws.adhoc` via `onProjectUpdate` on the latest tree + activity `{ type: 'adhoc_case', description: 'Case "<ws>": <type> from <dept>' }`. Save disabled while `validateCase` returns an error. Program header of an ADHOC program: "Add case" = existing add-work-stream flow followed by opening the case modal.
- [ ] **Step 2:** "Add-hoc review…" in the project ⋯ menu (Operation project with an ADHOC program; Owner or PM / Deputy of it; not View-as). Modal shows: totals (cases, hours, on-time %, late), four small tables (by type / requester / cause / process: cases, hours), case list (name, type, requester, hours, on-time / late / open), and "Plan next year" list. Excel export of the case list via the existing xlsx helper pattern.
- [ ] **Step 3:** Roll-forward Q1 prompt (part 2): when the source has cases with `planNextYear`, add the list to the dialog message ("Cases flagged 'plan next year': …").
- [ ] **Step 4:** Unit test the cap helper in `tests/unit/roleUi.test.js` (Owner / PM / Sub-PM of the WS / Sub-PM of another WS / member). Gates green. Commit `feat(adhoc): case details and Add-hoc review`. Open PR F; after merge, publish rules (record previous ruleset).

### Task 3: `src/keyResults.js` + `keyResults` rules + store

**Files:** Create `src/keyResults.js`, `tests/unit/keyResults.test.js`, `src/keyResultsStore.ts` (pattern `src/creditYearsStore.ts`), `tests/rules/w9-key-results.test.js`; Modify `firestore.rules`.

**Interfaces (Produces):**
- `type KR = { id, year, name, ownerUid, unit, baseline, target, direction: 'up'|'down', checkIns: Array<{ id, date, value, note, byUid }>, status: 'on_track'|'at_risk'|'off_track'|null, functionKeys: string[], workstreamIds: string[], creditPool: number, outcome: null|'met'|'not_met' }`; split doc `{ shares: Record<uid, number>, sharesLocked: boolean, lockedAt, lockedBy }`.
- `validateKR(kr) -> string|null`; `krProgress(kr) -> number|null` (0..100 from baseline → target with direction, latest check-in by date); `sharesValid(shares) -> boolean` (numbers ≥ 0, sum 100 ± 0.01).
- Store: `loadKeyResults(year) -> Promise<KR[]>`, `saveKeyResult(kr)` (Owner create/update), `addCheckIn(krId, entry, status)` (KR owner or Owner; transaction appending one entry), `loadSplit(krId)`, `saveSplit(krId, split)` (Owner).
- Rules: `match /workspaces/{wid}/keyResults/{krId}`: read = Owner or active member; create / update = Owner (shape: keys within the KR list + stamps); update by KR owner = changed keys only `checkIns`, `status`, stamps, `checkIns` grows by exactly one entry whose `byUid == request.auth.uid` (reuse `newEntryOk` if it fits); delete = false (Owner sets `outcome` / archives instead: add `archived: boolean` to KR). `match .../keyResults/{krId}/private/{doc}`: read / write Owner only.

- [ ] **Step 1:** Unit tests: progress up / down / no check-in / target = baseline; validateKR; sharesValid.
- [ ] **Step 2:** Rules tests W9-1..8: member reads KR ✓; non-member (inactive) ✗; member writes ✗; KR owner adds one check-in ✓ / changes target ✗ / adds check-in with other byUid ✗; member reads split ✗; Owner writes split ✓.
- [ ] **Step 3:** Gates green. Commit `feat(kr): key results model, store and rules`.

### Task 4: Key Results page

**Files:** Create `src/components/KeyResultsView.jsx`; Modify `src/tabsByRole.js`, `src/navModel.js`, `src/components/AppSidebar.jsx` (icon `Target`), `src/scope.js` (CROSS), `src/App.jsx` (view switch + exclusion list), tests for tabs / navModel.

**Interfaces:** Consumes Task 3 store and helpers; `FUNCTIONS`, `functionLabel`.

- [ ] **Step 1:** New view id `key-results`, label "Key Results", in the management group for every tier (members read-only).
- [ ] **Step 2:** Page: year select (default current VN year); KR cards: name, owner, linked functions, progress bar (`krProgress`), latest value vs target, status chip, pool (Owner only), outcome (Owner only). Owner: New / Edit KR (form with all fields, function multi-select), set outcome. KR owner and Owner: "Add check-in" (date, value, note, status). Check-in history list.
- [ ] **Step 3:** Tests for tabs / navModel visibility. Gates green. Commit `feat(kr): Key Results page`. Open PR G; after merge, publish rules.

### Task 5: Suggested split, edit and lock

**Files:** Modify `src/keyResults.js` (+ tests), `src/components/KeyResultsView.jsx`, `src/App.jsx` (pass loaded projects; `ensureAllLoaded` before computing), `src/workStructure.js` (`NEEDS_ALL_VIEWS` adds `key-results`).

**Interfaces:** `suggestSplit(kr, projects, { uidOf }) -> { shares: Record<uid, number>, basis: Array<{ projectId, taskId, name, weight, people: Record<uid, pct> }>, reason: null|'no-tasks' }` — tasks: Completed, in Operation projects with `year === kr.year`, under programs whose `functionKey` is in `kr.functionKeys` or work streams in `kr.workstreamIds`; weight = `estHours` if > 0 else 1; people per task by `creditSharesOf(task)` (existing, `src/creditCalc.js`); shares rounded to 0.1 and adjusted so they sum to exactly 100 (largest remainder).

- [ ] **Step 1:** Unit tests: two tasks with hours 6 and 2 → 75 / 25; a task with contributors uses `creditSharesOf`; no qualifying task → `{ shares: {}, reason: 'no-tasks' }`; rounding sums to 100.
- [ ] **Step 2:** UI (Owner, outcome `met`): "Suggest split" shows the table (person, %, cp) with the basis (task list per person); Owner edits %, Save disabled unless `sharesValid`; Lock / Unlock (Unlock asks to confirm); activity is not used (workspace level) — store `lockedAt` / `lockedBy`. Outcome `not_met` hides the split and shows "No KR credit".
- [ ] **Step 3:** Gates green. Commit `feat(kr): suggested split, edit and lock`.

### Task 6: KR credit in reports and year close

**Files:** Modify `src/keyResults.js` (`krCreditFor(krs, splits, year) -> Map<uid, Array<{ krId, name, cp }>>`), `src/effortReport.js`, `src/myRecord.js`, `src/creditYearClose.js` (+ tests), Credits page / Effort / My record in `src/App.jsx`.

- [ ] **Step 1:** Unit tests: `krCreditFor` counts only `outcome = 'met'` and locked splits of that year; `buildYearSnapshot` person data gains `krCp` and `kr: [{ krId, name, cp }]`; year precheck refuses when a met KR of the year is unlocked (message per R-n).
- [ ] **Step 2:** Credits page and Effort report: column "KR credit" and total = project credit + KR credit (Owner). My record: KR credit row for open years from the live data only for the Owner; for members, closed years from the snapshot (`krCp`), open years show "KR credit is shown after the year is closed".
- [ ] **Step 3:** Gates green. Commit `feat(kr): KR credit in reports and year close`. Open PR H.

### Task 7: `src/loadHours.js` (pure)

**Files:** Create `src/loadHours.js`, `tests/unit/loadHours.test.js`.

**Interfaces:** `DEFAULT_CAPACITY_HOURS = 140`; `workingDaysBetween(startIso, endIso) -> string[]`; `hoursByMonth(task) -> Record<'YYYY-MM', number>` (R-o); `personHours(projects, { keyOf, month }) -> Map<key, { hours, tasksWithHours, noDates }>` (open = Planned + InProgress); `loadLevel({ hours, capacity, fallback }) -> 'overloaded'|'stretched'|'balanced'` (fallback = the count-based level when hours is 0 / no task has hours).

- [ ] **Step 1:** Tests: 10 h over 2027-01-25 (Mon) … 2027-02-05 (Fri) = 10 working days → Jan 5 h, Feb 5 h; weekend-only range → all hours on the end date's month; no start → end month; no end → `noDates`; `estHours` 0 → nothing; levels at 141 / 112 / 111 of 140.
- [ ] **Step 2:** Implement (UTC date math as in `src/recurring.js`). Commit `feat(load): hours per person per month (pure)`.

### Task 8: Hours in Team / Portfolio + capacity in People directory + checklist

**Files:** Modify `src/App.jsx` (workload builder ~8243, cards ~8459, Team ~9566), `src/data.ts` (`DirectoryEntry.capacityHours`, `toDirectoryEntry`, `updateDirectoryEntry`), People directory editor; Create `docs/testing/2026-12-02-work-structure-part3-5-checklist.md`; Modify `CLAUDE.md` status.

- [ ] **Step 1:** Workload: each person gets `hours` (current month) and `capacity` (directory override else default); `statusLevel = loadLevel(...)` with the count-based level as fallback. Cards show "34 / 140 h this month" when hours exist, plus "n tasks without dates" when > 0.
- [ ] **Step 2:** People directory (Owner): "Capacity (h / month)" number field, empty = default; saved on `members/{uid}` only (not invites).
- [ ] **Step 3:** Checklist (~14 rows covering F, G, H, I) and CLAUDE.md status line. Gates green. Commit `feat(load): hours vs capacity in Team and Portfolio`. Open PR I.
