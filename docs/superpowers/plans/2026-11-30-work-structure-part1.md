# Work structure — Part 1 (kind, year, function, sidebar groups, closed projects on demand) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Projects carry a kind (Change / Operation) and, for Operation, a year; Operation programs carry a function key; the sidebar groups projects by kind and year; Operation hides credit UI; closed projects are not loaded at app start.

**Architecture:** One new pure module `src/workStructure.js` holds every rule (kind defaults, credit on/off, current year, sidebar grouping, settings patch, which views need closed projects). `App.jsx`, `navModel.js`, `AppSidebar.jsx`, `storage-shim.ts` only call it. Program `functionKey` rides the existing generic `programMeta` save path; project `kind` / `year` are plain project-doc fields made Owner-only in rules.

**Tech Stack:** React 18 + Vite, Firestore client SDK v11, vitest (node env), Firebase emulator rules tests (CI only).

**Spec:** `docs/superpowers/specs/2026-11-30-work-structure-design.md` (Part 1, decisions S1–S5, S12, S13).

## Global Constraints

- No data writes to production; 2026 tagging is done by HOD in the app after merge (spec Part 1, last bullet).
- 2026 Operation projects: credit hidden in the UI only; `creditPoints` untouched (S12). Pool 0 only when kind = operation **and** year ≥ 2027.
- Missing `kind` = `'change'`; missing fields keep today's behaviour everywhere.
- No mass refactor of `App.jsx`; anchored edits only (CRLF-preserving node scripts or Edit).
- UI text English. Commits: conventional, trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- CI gate: `npx vitest run`, `npm run typecheck`, `npm run lint:gate` (max 2 errors / 32 warnings), `npm run build`; rules tests run on CI.
- One PR per task group as listed in "PRs" below, against `main`, never stacked.

## Rulings made while planning (spec deviations, recorded)

- **R-a Function list is a code constant**, not `config.functions`: the client never writes workspace `config` (`ADMIN_ONLY_FIELDS` in `src/ownership.js`), and per-workspace config belongs with multi-workspace (spec part 6). Values = the 18 Operating Book processes + `ADHOC` (spec S14, table in Part 1).
- **R-b Single-program auto-expand is dropped**: Outline already expands every program (`OutlineView` initial `expanded`), Gantt starts with nothing collapsed, Mind map shows programs and collapses only work streams. Nothing to build.
- **R-c Closed projects load on demand** through one App function `ensureAllLoaded()`, called by the views in `NEEDS_ALL_VIEWS` and by the flows listed in Task 6; everything else sees only loaded projects. Closed projects have no open task (G4 `closePatch` refuses), so My Work's open lists are unaffected.

## Review Focus

1. A closed project is the stored current project at start → it must load (Task 6 test `boot ids include the current closed project`).
2. Year close / Credits / Effort run before closed projects finished loading → numbers would silently miss closed projects; views wait on `ensureAllLoaded()` and show "Loading closed projects…" (Task 6 test on `needsAllProjects`).
3. Operation project with `year` missing → grouped under Operation as current year, never dropped from the sidebar (Task 1 test `operation without year is current`).
4. A non-Owner tab with a stale tree must not clear or change `kind` / `year` / `functionKey` (rules test Task 2; `programMeta` is already Owner-only).
5. Changing kind back from Operation to Change restores credit UI and does not touch `creditPoints` (Task 1 test `settingsKindPatch change keeps pool`).

## PRs

| PR | Tasks | Rules change |
|---|---|---|
| A | 1, 2 | yes (publish after merge, per CLAUDE.md) |
| B | 3, 4, 5 | no |
| C | 6, 7 | no |

---

### Task 1: `src/workStructure.js` (pure rules)

**Files:**
- Create: `src/workStructure.js`
- Test: `tests/unit/workStructure.test.js`

**Interfaces:**
- Produces:
  - `FUNCTIONS: Array<{ key: string, label: string, group: string | null }>` = exactly the spec S14 table (keys `P-01`…`P-18`, `ADHOC`; group `A`…`F`, `null` for ADHOC), in that order.
  - `FUNCTION_GROUPS: Record<string, string>` = `{ A: 'Recording & reporting', B: 'Purchase, pay & banking', C: 'Sell & collect', D: 'Tax', E: 'Assets, contracts & control', F: 'Data, people & strategy' }`.
  - `functionLabel(key) -> string` = `"P-10 Tax compliance & tax accounting"` (key + label; `ADHOC` → `"Add-hoc"`; unknown key → the key itself).
  - `projectKind(p) -> 'change' | 'operation'` (anything but `'operation'` → `'change'`).
  - `creditEnabled(p) -> boolean` = `projectKind(p) !== 'operation'`.
  - `currentYearVN(now: Date) -> number` (calendar year at UTC+7).
  - `groupProjects({ projects, activeIds, now }) -> { change: string[], operationCurrent: string[], operationPrevious: string[] }` — keeps `activeIds` order; current year = `currentYearVN(now)`, and if no active Operation project has it, the highest year present; Operation with no `year` → current.
  - `settingsKindPatch({ kind, year, creditPoints }) -> { kind, year, creditPoints }` — `year` kept only for operation (else `null`); `creditPoints` = 0 when operation and year ≥ 2027, otherwise unchanged.
  - `NEEDS_ALL_VIEWS = ['credit-report', 'activity', 'team-overview', 'portfolio']`; `needsAllProjects(view) -> boolean`.

- [ ] **Step 1: Write the failing tests** (names and assertions)

```js
it('kind defaults to change', () => { expect(projectKind({})).toBe('change'); expect(projectKind({ kind: 'x' })).toBe('change'); expect(projectKind({ kind: 'operation' })).toBe('operation'); });
it('credit off only for operation', () => { expect(creditEnabled({ kind: 'operation' })).toBe(false); expect(creditEnabled({})).toBe(true); });
it('current year is VN time', () => { expect(currentYearVN(new Date('2026-12-31T17:30:00Z'))).toBe(2027); expect(currentYearVN(new Date('2026-12-31T16:59:00Z'))).toBe(2026); });
it('groups change / operation current / previous', () => {
  const projects = { c: {}, o26: { kind: 'operation', year: 2026 }, o27: { kind: 'operation', year: 2027 } };
  expect(groupProjects({ projects, activeIds: ['c', 'o26', 'o27'], now: new Date('2027-01-10T00:00:00Z') }))
    .toEqual({ change: ['c'], operationCurrent: ['o27'], operationPrevious: ['o26'] });
});
it('in December with next year created early, current = calendar year', () => {
  const projects = { o26: { kind: 'operation', year: 2026 }, o27: { kind: 'operation', year: 2027 } };
  expect(groupProjects({ projects, activeIds: ['o26', 'o27'], now: new Date('2026-12-15T00:00:00Z') }).operationCurrent).toEqual(['o26']);
});
it('no operation project in the calendar year → highest year is current', () => {
  const projects = { o25: { kind: 'operation', year: 2025 }, o26: { kind: 'operation', year: 2026 } };
  expect(groupProjects({ projects, activeIds: ['o25', 'o26'], now: new Date('2027-02-01T00:00:00Z') }).operationCurrent).toEqual(['o26']);
});
it('operation without year is current', () => {
  expect(groupProjects({ projects: { o: { kind: 'operation' } }, activeIds: ['o'], now: new Date() }).operationCurrent).toEqual(['o']);
});
it('settingsKindPatch: operation 2027 → pool 0; operation 2026 keeps pool; change drops year, keeps pool', () => {
  expect(settingsKindPatch({ kind: 'operation', year: 2027, creditPoints: 100 })).toEqual({ kind: 'operation', year: 2027, creditPoints: 0 });
  expect(settingsKindPatch({ kind: 'operation', year: 2026, creditPoints: 100 })).toEqual({ kind: 'operation', year: 2026, creditPoints: 100 });
  expect(settingsKindPatch({ kind: 'change', year: 2027, creditPoints: 100 })).toEqual({ kind: 'change', year: null, creditPoints: 100 });
});
it('needsAllProjects', () => { expect(needsAllProjects('credit-report')).toBe(true); expect(needsAllProjects('outline')).toBe(false); });
it('function list = 18 processes + ADHOC, unique keys, groups A–F', () => {
  expect(FUNCTIONS.length).toBe(19);
  expect(new Set(FUNCTIONS.map((f) => f.key)).size).toBe(19);
  expect(FUNCTIONS[0]).toEqual({ key: 'P-01', label: 'General ledger, journals & reconciliations', group: 'A' });
  expect(FUNCTIONS.find((f) => f.key === 'P-07')).toEqual({ key: 'P-07', label: 'Treasury', group: 'B' });
  expect(FUNCTIONS.at(-1)).toEqual({ key: 'ADHOC', label: 'Add-hoc', group: null });
  expect(FUNCTIONS.filter((f) => f.group).every((f) => FUNCTION_GROUPS[f.group])).toBe(true);
});
it('functionLabel', () => { expect(functionLabel('P-10')).toBe('P-10 Tax compliance & tax accounting'); expect(functionLabel('ADHOC')).toBe('Add-hoc'); expect(functionLabel('X')).toBe('X'); });
```

- [ ] **Step 2:** `npx vitest run tests/unit/workStructure.test.js` → FAIL (module missing).
- [ ] **Step 3:** Implement the exports above in `src/workStructure.js` (header comment: spec path + "Pure").
- [ ] **Step 4:** Same command → PASS.
- [ ] **Step 5:** Commit `feat(structure): work-structure rules module (kind, year, groups)`.

### Task 2: Rules — `kind`, `year` Owner-only

**Files:**
- Modify: `firestore.rules` (`ownerOnlyProjectKeys()`, ~line 189)
- Test: `tests/rules/w6-work-structure.test.js` (pattern: `tests/rules/w5-coordinator.test.js`, helpers in `tests/rules/helpers.js`)

- [ ] **Step 1: Tests** — `W6-1` PM of a program (non-Owner member) cannot update `kind` or `year` on a v1 project doc and cannot set `programMeta.<pg>.functionKey` on a v2 project doc; `W6-2` Owner can set all three; `W6-3` a non-Owner update that echoes unchanged `kind` / `year` passes on a v1 doc (same pattern as the existing `ownerOnlyProjectKeys` echo test).
- [ ] **Step 2:** Add `'kind', 'year'` to the list returned by `ownerOnlyProjectKeys()`.
- [ ] **Step 3:** Local: `npm run typecheck`; rules tests run on CI (`checks` job) — must be green before merge.
- [ ] **Step 4:** Commit `feat(rules): project kind and year are Owner-only`. PR A description: rules change, publish after merge with the previous ruleset id recorded (CLAUDE.md "Rules mới chặn sai").

### Task 3: Project settings — Kind and Year

**Files:**
- Modify: `src/App.jsx` — `ProjectSettingsModal` (~15602): state, `buildModalSnapshot` (~15782), the credit section
- Test: covered by Task 1 (`settingsKindPatch`); UI checked in Task 7 checklist

**Interfaces:** Consumes `projectKind`, `settingsKindPatch`, `creditEnabled` (Task 1).

- [ ] **Step 1:** State `kind` (init `projectKind(project)`) and `opYear` (init `project.year ?? new Date().getFullYear() + (new Date().getMonth() === 11 ? 1 : 0)`). Owner sees a "Kind" select (`Change project` / `Operation (yearly)`) and, for operation, a "Year" number input; non-Owner sees them read-only like the other settings.
- [ ] **Step 2:** `buildModalSnapshot` spreads `settingsKindPatch({ kind, year: Number(opYear), creditPoints: finalCp })` after `creditPoints`.
- [ ] **Step 3:** When `kind === 'operation'` the credit block (pool, credit year, weights lock, project lead share) is replaced by one line: "Operation projects have no credit pool. Credit comes from Key Results (coming in 2027)."
- [ ] **Step 4:** `npx vitest run && npm run lint:gate && npm run build` green. Commit `feat(structure): kind and year in Project settings`.

### Task 4: Program function (Operation only)

**Files:**
- Modify: `src/App.jsx` — `OutlineView` program header row (where the program PM picker / `WeightBadge` at ~7199 sits)
- Test: `tests/unit/planV2Save.test.js` (add one case)

**Interfaces:** Consumes `FUNCTIONS`, `projectKind`. Program field name: `functionKey` (string, one of `FUNCTIONS[].key`, or absent).

- [ ] **Step 1: Test** `programMetaPatch writes functionKey as a dotted field`: stored `{ pg1: { name: 'Treasury', order: 0 } }`, next `{ pg1: { name: 'Treasury', order: 0, functionKey: 'P-07' } }` → `{ 'programMeta.pg1.functionKey': 'P-07' }`; and removing it → `DELETE_FIELD`.
- [ ] **Step 2:** Run → it should already PASS (generic path). If it fails, stop: the save path drops unknown program fields and the plan needs revisiting.
- [ ] **Step 3:** In the program header, when `projectKind(project) === 'operation'`: Owner sees a small select "Function" (`—` + `FUNCTIONS` shown with `functionLabel`, in `<optgroup>` by `FUNCTION_GROUPS`) writing `program.functionKey` through the same `onProjectUpdate` path the program name uses; non-Owner sees the label as a chip. Change projects show nothing.
- [ ] **Step 4:** Gates green. Commit `feat(structure): function key on Operation programs`.

### Task 5: Hide credit UI in Operation projects

**Files:**
- Modify: `src/App.jsx` — `OutlineView` (credit pool banner ~7120–7155, the three `<WeightBadge` call sites ~7199 / 7253 / 7302), `TaskDetail` credit rows (~3426–3455: "Credit" row, `CreditSharesEditor`)

**Interfaces:** Consumes `creditEnabled` (Task 1).

- [ ] **Step 1:** In each place wrap the credit element in `creditEnabled(project) && …`. Credits page, Effort, year close and My record are **not** changed (S12: 2026 Operation pools still count; 2027 ones are 0).
- [ ] **Step 2:** `grep -n "creditEnabled" src/App.jsx` shows the banner, three weight badges and the task-panel credit block (5+ sites). Gates green.
- [ ] **Step 3:** Commit `feat(structure): no credit UI in Operation projects`. Open PR B (Tasks 3–5).

### Task 6: Closed projects load on demand

**Files:**
- Modify: `src/storage-shim.ts` — `workspace:meta` read (~585): add `closedIds: string[]` (project docs with `lifecycle === 'closed'`) next to `names`
- Modify: `src/App.jsx` — boot load (~13233), focus reload (~13553), `activeIds` / `closedIds` (~13338), `switchProject` (~14538), view effects
- Modify: `src/workStructure.js` + test — `bootIds({ projectIds, closedIds, currentId }) -> string[]`

**Interfaces:**
- Produces: `bootIds` (pure): `projectIds` minus `closedIds`, plus `currentId` if it is closed. App function `ensureAllLoaded(): Promise<void>` — loads every id in `meta.projectIds` not yet in `projects`, once at a time (a ref guards re-entry), merges into state.
- Consumes: `needsAllProjects` (Task 1).

- [ ] **Step 1: Tests** in `tests/unit/workStructure.test.js`: `bootIds skips closed` (`['a','b','c']`, closed `['b']`, current `'a'` → `['a','c']`); `boot ids include the current closed project` (current `'b'` → `['a','b','c']` order kept).
- [ ] **Step 2:** Run → FAIL; implement `bootIds`; PASS.
- [ ] **Step 3:** Shim: collect `closedIds` in the same loop that fills `names`; return it in the meta value.
- [ ] **Step 4:** App boot loads `bootIds(...)` only; focus reload peeks only ids already in `projects`; `closedIds` for the sidebar = `meta.closedIds` (names from `meta.names` when not loaded); `activeIds` excludes `meta.closedIds` as well as loaded closed projects.
- [ ] **Step 5:** Call `ensureAllLoaded()`: in an effect when `needsAllProjects(view)`; when opening a closed project (`switchProject`); before Close credit year, the Effort report, My record expand, Activity log modal open, and Export Excel / Backup of "all projects". While loading, those screens show "Loading closed projects…" instead of numbers.
- [ ] **Step 6:** Gates green. Commit `perf(load): closed projects load on demand`.

### Task 7: Sidebar groups + checklist + status

**Files:**
- Modify: `src/navModel.js` (`navModel` returns `change`, `operationCurrent`, `operationPrevious` item lists instead of `projects`), `tests/unit/navModel.test.js`
- Modify: `src/components/AppSidebar.jsx` (overlines `CHANGE` and `OPERATION`; "Previous years (n)" collapsible like "Closed projects"; "All projects" stays above both)
- Create: `docs/testing/2026-11-30-work-structure-part1-checklist.md`
- Modify: `CLAUDE.md` (Current Status line)

**Interfaces:** Consumes `groupProjects` (Task 1). Item shape unchanged: `{ id, name, pct, dot }`.

- [ ] **Step 1: Test** `navModel groups by kind`: projects `{ c: {name:'CRP'}, o: { name:'AF Operation 2027', kind:'operation', year: 2027 } }`, now 2027-03-01 → `change[0].id === 'c'`, `operationCurrent[0].id === 'o'`, `operationPrevious` empty; impersonating → all three empty.
- [ ] **Step 2:** Update existing navModel tests that read `.projects` to read `.change`. Run → PASS after implementation.
- [ ] **Step 3:** Sidebar renders the groups; an empty group renders no overline.
- [ ] **Step 4:** Checklist (Owner, ~10 rows): set kind/year on the 8 projects as in spec Part 1; sidebar shows CHANGE (CRP, MA, UBO, AF Lean) and OPERATION (4 × 2026); credit banner gone in AF 2026 Operation, still in CRP; Credits page 2026 numbers unchanged vs a screenshot taken before; function select appears only in Operation; a PM cannot see the Kind select as editable; reload → closed projects (if any) not listed as loaded until opened.
- [ ] **Step 5:** Gates green. Commit `feat(nav): Change / Operation groups in the sidebar`. Open PR C (Tasks 6–7).
