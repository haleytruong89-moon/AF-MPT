# Work structure — Part 2 (recurring templates, Generate quarter, estimated hours, roll-forward) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In an Operation project the Owner keeps a list of recurring task templates, creates one task per period for a chosen quarter, every task can carry estimated hours, and next year's Operation project is created from this year's with its function keys and templates.

**Architecture:** One new pure module `src/recurring.js` holds every rule (periods, due-date rules, which periods fall in a quarter, task building, idempotency, template remap). Templates are a project-doc field `recurring: Template[]` saved by the existing generic `metaPatch` path (v2 project doc is Owner-only), so no new sub-collection, loader or rule. Generated tasks are ordinary tasks written by the existing Owner save (one transaction). `App.jsx` only adds a modal, a TaskDetail field and wiring.

**Tech Stack:** React 18 + Vite, Firestore client SDK v11, vitest (node env), Firebase emulator rules tests (CI only).

**Spec:** `docs/superpowers/specs/2026-11-30-work-structure-design.md` (Part 2; S6, S9, S13, S14; R1).

## Global Constraints

- No production data writes by scripts; HOD creates templates and tasks in the app.
- No rules change in this part (see R-e). Rules tests are added to prove the existing rules already behave.
- No automatic scheduler: generation is an Owner action (spec non-goal).
- Tasks are never deleted; generated tasks are normal tasks (Drop to undo).
- Anchored, minimal edits to `App.jsx` (CRLF preserved). UI text English. Commits: conventional, trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Dates are ISO `YYYY-MM-DD` strings computed in UTC on the date only (no local-time `Date` arithmetic: `addDays` in App.jsx skews a day in UTC+7).
- CI gate: `npx vitest run`, `npm run typecheck`, `npm run lint:gate` (max 2 errors / 32 warnings), build (`npx vite build` from PowerShell locally); rules tests on CI.

## Rulings made while planning (spec deviations, recorded)

- **R-d Templates live on the project doc** (`recurring: Template[]`), not in `projects/{pid}/recurring/{rid}`. The v2 project doc is already Owner-only and the planner's `metaPatch` saves any non-skipped top-level field with a stale-tab check; a sub-collection would need rules, a loader, a writer and emulator tests for no gain. Size: ~60 templates × ~300 B ≈ 18 KB of the 1 MiB doc limit.
- **R-e No rules change.** Explored 01/12: Owner task create/update has no key whitelist; PM / Deputy / Sub-PM update (`taskManagerUpdate`) has no field whitelist beyond credit / date / move / close keys, so `estHours` is editable by exactly the people who edit dates; the Assignee / contributor key lists do not include it, so a PIC cannot. `recurringId` / `period` are set at create by the Owner.
- **R-f A period belongs to the quarter in which its due date falls** (within the project's `year`). "Generate Q1 2027" therefore creates Dec 2026 monthly returns (due Jan 2027) and the 2026 annual finalisation (due Mar 2027), and Dec 2027 returns (due Jan 2028) belong to Operation 2028. Why: the work is done when it is due; the Operation project of a year then holds the work done in that year (credit / on-time by year of closing, S3). HOD can reverse this in review.
- **R-g Due-rule vocabulary (minimal set for the Compliance Calendar):**
  - `{ type: 'monthDay', monthsAfter: 1..12, day: 1..31 | 'last' }` — day N of the M-th month after the period's last month (clamped to the month length). Covers: monthly VAT / PIT / FCT (1, 20), quarterly VAT / PIT / CIT provisional (1, 'last'), annual CIT / PIT finalisation and audited FS (3, 'last').
  - `{ type: 'workday', n: 1..23 }` — the n-th working day (Mon–Fri) after the period end. Covers month-end / quarter-end close (e.g. WD5).
  - A `monthDay` date on Saturday / Sunday moves to the next Monday (legal deadlines move to the next working day). Public holidays are not known to the app; the PIC / PM adjusts the date.
  - `startOffsetDays` (0..60, default 7): start = due − offset calendar days.
- **R-h Add-hoc "plan next year" listing is skipped** in roll-forward: Add-hoc cases are Part 3 and do not exist yet.
- **R-i PIC on a template is a uid**; at generation it is mapped to the directory name the tree uses (`pic`), because the planner derives `picUid` from `pic` and refuses unknown names. A uid not in the active directory → task without PIC, shown in the preview.

## Review Focus

1. Running Generate quarter twice (or two tabs) must not create duplicates: skip any task with the same (`recurringId`, `period`) in any status, Dropped included (Task 1 test `generate is idempotent incl. dropped`).
2. A template whose work stream was deleted / moved must not create orphan tasks: skipped with reason `no-workstream` (Task 1 test).
3. Weekend due dates and short months: 31st rule in February, 'last' in April, Saturday 20th → Monday (Task 1 hand-computed tests).
4. A non-Owner (PM) tab must not be able to change `recurring` or generate: UI hidden; v2 project doc write is Owner-only in rules (Task 2 rules test `PM cannot write recurring on project doc`).
5. Roll-forward from a project without templates / without function keys still creates a valid Operation project for year + 1 with pool 0 (Task 5 test).

## PRs

| PR | Tasks | Rules change |
|---|---|---|
| D | 1, 2, 3, 4 | none (tests only) |
| E | 5 | none |

---

### Task 1: `src/recurring.js` — periods, due rules, generation (pure)

**Files:**
- Create: `src/recurring.js`, `tests/unit/recurring.test.js`

**Interfaces (Produces):**
- `type Template = { id: string, name: string, programId: string, workstreamId: string, picUid: string|null, frequency: 'monthly'|'quarterly'|'yearly', due: DueRule, startOffsetDays: number, estHours: number|null, active: boolean }`
- `FREQUENCIES = ['monthly','quarterly','yearly']`
- `periodEnd(frequency, period) -> 'YYYY-MM-DD'` — period keys `'2027-01'`, `'2027-Q1'`, `'2027'`.
- `periodLabel(frequency, period) -> string` — `'Jan 2027'`, `'Q1 2027'`, `'FY 2027'`.
- `addWorkingDays(iso, n) -> iso` (Mon–Fri, n ≥ 1, counts days strictly after `iso`).
- `dueDate(rule, periodEndIso) -> iso | null` (null for an invalid rule).
- `validateTemplate(t) -> string | null` — error text or null (name non-empty ≤ 200; frequency in list; rule valid; startOffsetDays integer 0..60; estHours null or number 0..1000; programId / workstreamId non-empty).
- `periodsDueInQuarter(template, year, quarter) -> Array<{ period, start, end }>` — candidates: monthly Dec(year−1)…Dec(year), quarterly Q4(year−1)…Q4(year), yearly year−1…year; kept when `end` (due) is within the quarter of `year` (R-f).
- `generateQuarter({ templates, existing, year, quarter, nameOfUid, wsExists, idOf }) -> { create: Array<{ workstreamId, task }>, skipped: Array<{ templateId, period|null, reason: 'inactive'|'no-workstream'|'exists'|'invalid' }>, noPic: string[] }`
  - `existing`: `Array<{ recurringId, period }>` from every task in the project (any status).
  - task = `{ id: idOf('t'), name: template.name + ' · ' + periodLabel, status: 'Planned', pic: nameOfUid(picUid) || null, contributors: [], creditSharesMode: 'auto', start, end, duration: null, deliverables: null, dependencies: null, checkIns: [], updates: [], health: 'green', recurringId, period, ...(estHours != null ? { estHours } : {}) }`.
  - `noPic`: template ids whose `picUid` is set but `nameOfUid` returned nothing.
- `remapTemplates(templates, idMap: { programs: Record<string,string>, workstreams: Record<string,string> }, idOf) -> Template[]` — new ids, mapped program / WS; drops templates whose WS has no mapping.

- [ ] **Step 1: Tests** (hand-computed; 2027-01-01 is a Friday):
  - `dueDate monthDay 20, weekend moves to Monday`: `({type:'monthDay',monthsAfter:1,day:20}, '2027-01-31')` → `'2027-02-22'` (20 Feb 2027 is Saturday); `'2026-12-31'` → `'2027-01-20'`.
  - `dueDate last day`: `({type:'monthDay',monthsAfter:1,day:'last'}, '2027-03-31')` → `'2027-04-30'`; `(…monthsAfter:3, day:'last'}, '2026-12-31')` → `'2027-03-31'`; `({…monthsAfter:1, day:31}, '2027-01-31')` → `'2027-03-01'` (28 Feb 2027 is Sunday → Monday 1 Mar).
  - `dueDate workday`: `({type:'workday',n:5}, '2027-01-31')` → `'2027-02-05'`.
  - `dueDate invalid` → null for `{type:'monthDay',monthsAfter:0,day:20}`, `{type:'workday',n:0}`, `{type:'x'}`.
  - `periodsDueInQuarter monthly 20th, Q1 2027` → periods `['2026-12','2027-01','2027-02']`, ends `['2027-01-20','2027-02-22','2027-03-22']`, starts = end − 7 days (`'2027-01-13'`, …).
  - `quarterly last day, Q1 2027` → `['2026-Q4']` with end `'2027-02-01'` (31 Jan 2027 is Sunday).
  - `yearly 3/last, Q1 2027` → `['2026']` end `'2027-03-31'`; Q2 2027 → `[]`.
  - `generate is idempotent incl. dropped`: existing `[{recurringId:'r1',period:'2027-01'}]` → that period in `skipped` with `'exists'`, others created.
  - `generate skips inactive / missing work stream / invalid` with the reasons above.
  - `generate maps PIC and reports noPic`: nameOfUid `{u1:'Lybk'}`; template picUid `'u1'` → `pic:'Lybk'`; picUid `'u9'` → `pic:null` and `noPic` contains the template id.
  - `task shape`: name `'VAT return · Jan 2027'`, `recurringId`, `period`, `estHours` present only when set.
  - `validateTemplate` cases; `remapTemplates` maps ids and drops unmapped WS.
- [ ] **Step 2:** Run `npx vitest run tests/unit/recurring.test.js` → FAIL.
- [ ] **Step 3:** Implement. Date math on `Date.UTC` only.
- [ ] **Step 4:** PASS. Commit `feat(recurring): periods, due rules and quarter generation (pure)`.

### Task 2: Estimated hours on tasks + rules proof

**Files:**
- Modify: `src/App.jsx` — TaskDetail edit form beside "Duration (days)" (~3403), read-only row (~3430); `projectToExcelBlob` (~1245, column after `Durations`); import `COL` map (~1133).
- Create: `tests/rules/w7-recurring.test.js`

**Interfaces:** Consumes nothing from Task 1.

- [ ] **Step 1: Rules tests** (follow `tests/rules/w6-work-structure.test.js` setup for a v2 project): `W7-1` PM of the program updates a task's `estHours` → allowed; `W7-2` Assignee (PIC, no role) updates `estHours` → denied; `W7-3` Owner creates a task with `recurringId`, `period`, `estHours` → allowed; `W7-4` PM updates the project doc field `recurring` → denied; `W7-5` Owner updates `recurring` → allowed.
- [ ] **Step 2:** TaskDetail: number input "Est. hours" (min 0, step 0.5) gated by `canDates` exactly like the date inputs; empty → field removed (`null` not stored: delete the key); read-only row "Est. hours" shown when set. Excel export column `'Est. hours'` after `Durations`; import accepts `'Est. hours'`, `'Est hours'`, `'Estimated hours'` (number ≥ 0, else ignored).
- [ ] **Step 3:** Unit test for the Excel column if `projectToExcelBlob` is testable; otherwise add `'Est. hours'` through `extraTaskColumns` (`src/excelColumns.js`) with a test in `tests/unit/excelColumns.test.js`.
- [ ] **Step 4:** Gates green. Commit `feat(task): estimated hours`.

### Task 3: Recurring templates modal (Owner, Operation)

**Files:**
- Create: `src/components/RecurringModal.jsx`
- Modify: `src/App.jsx` — project ⋯ menu item "Recurring tasks…" (Owner, not View-as, `projectKind(project) === 'operation'`, v2 only); open state; save handler.

**Interfaces:**
- Consumes: `validateTemplate`, `FREQUENCIES`, `dueDate`, `periodLabel` (Task 1); `functionLabel` (`src/workStructure.js`).
- Produces: `<RecurringModal project people onSave(templates) onGenerate(quarter) onClose dialogs />`; App `saveRecurring(templates)` = `updateProject({ ...latest, recurring: templates })` + activity `{ type: 'recurring_changed', description: 'Recurring templates: N (added a, changed c, removed r)' }`.

- [ ] **Step 1:** Modal lists templates (Name, Program › Work stream, PIC, Frequency, Due rule in words e.g. "20th of next month", "Last day, 1 month after", "5th working day after", Start offset, Est. hours, Active). Add / Edit opens an inline form: program select (shows function label), WS select of that program, PIC select from active directory people (stores uid), frequency, rule type + values, start offset (default 7), est. hours, active. Save disabled while `validateTemplate` returns an error (shown under the form). Remove asks `dialogs.confirm` ("Tasks already created stay.").
- [ ] **Step 2:** Template ids `uid('rt')`. Save writes the whole array once on "Save" (not per keystroke).
- [ ] **Step 3:** Unit test a pure helper `describeRule(rule) -> string` added to `src/recurring.js` (Task 1 module) for the three examples above.
- [ ] **Step 4:** Gates green. Commit `feat(recurring): templates in Operation projects`.

### Task 4: Generate quarter (preview → confirm → write)

**Files:**
- Modify: `src/components/RecurringModal.jsx` (Generate section), `src/App.jsx` (`generateRecurring(quarter)`).

**Interfaces:** Consumes `generateQuarter` (Task 1). App builds `existing` from every task of the latest tree, `wsExists(id)`, `nameOfUid` from the active directory, `idOf = uid`.

- [ ] **Step 1:** Modal section "Create tasks for a quarter": quarter select Q1–Q4 of `project.year` (default: current quarter when `project.year` is the current VN year, else Q1), button "Preview".
- [ ] **Step 2:** Preview (inside the modal): "N tasks will be created" + per template lines `• VAT return: Dec 2026 (due 20 Jan), Jan 2027 (due 22 Feb)…`, then "Skipped": already exist / inactive / work stream missing, and "No PIC (not in People directory): …". Button "Create N tasks" disabled when N = 0.
- [ ] **Step 3:** On confirm: re-run `generateQuarter` on `getLatestProject(pid)` (not the preview copy), append tasks to their work streams, one `updateProject`, activity `{ type: 'recurring_generated', description: 'Created N recurring tasks for Q1 2027' }`, toast. Owner and not View-as only.
- [ ] **Step 4:** Unit test a pure `appendGenerated(tree, create) -> tree` in `src/recurring.js` (tasks appended at the end of each WS, other WS untouched, unknown WS ignored).
- [ ] **Step 5:** Gates green. Commit `feat(recurring): generate a quarter of tasks`. Open PR D (Tasks 1–4).

### Task 5: Roll-forward + checklist

**Files:**
- Modify: `src/projectLifecycle.js` (`copyStructure` returns `idMap` and copies `functionKey`), `tests/unit/projectLifecycle.test.js`
- Modify: `src/App.jsx` — `createNewProject` (~14761), `NewProjectModal` hint
- Create: `docs/testing/2026-12-01-work-structure-part2-checklist.md`; Modify: `CLAUDE.md` Current Status

**Interfaces:**
- `copyStructure(source, { idOf, roles }) -> { programs, roleMoves, idMap: { programs, workstreams } }`; each copied program keeps `functionKey` when the source has one.
- Consumes `remapTemplates` (Task 1), `projectKind`, `isValidYear` (`src/workStructure.js`).

- [ ] **Step 1: Tests:** `copyStructure keeps functionKey and returns idMap`; `rollForwardPatch(source) -> { kind, year, creditPoints, recurring }` (new pure fn in `src/recurring.js`): source operation year 2026 → `{ kind:'operation', year: 2027, creditPoints: 0, recurring: remapped }`; source change → `{}`; operation without valid year → `{ kind:'operation' }` only (Owner sets the year in settings).
- [ ] **Step 2:** `createNewProject`: when the source is an Operation project, merge `rollForwardPatch` into the new project (after `copyStructure`). NewProjectModal under the select: "Operation: creates year N+1 with the same programs, function keys, roles and recurring templates. No tasks are copied."
- [ ] **Step 3:** After the project is created and roles replayed, if it has templates: `dialogs.confirm` "Create Q1 YYYY tasks now?" → `generateRecurring('Q1')` on the new project.
- [ ] **Step 4:** Checklist (Owner, ~10 rows): add 3 templates in AF 2026 Operation (VAT monthly 1/20, quarterly 1/last, close WD5) with est. hours; preview Q4 2026 → expected periods and dates; create; run again → 0 created, all "already exist"; Drop one → run again → still 0; PM sees Est. hours editable, PIC does not; Excel export has Est. hours; New project → Copy structure from AF 2026 Operation → kind Operation, year 2027, function keys and templates present, no tasks; Q1 2027 offer creates Dec 2026 returns; Credits unchanged.
- [ ] **Step 5:** CLAUDE.md Current Status bullet for part 2. Gates green. Commit `feat(structure): roll-forward Operation to next year`. Open PR E.
