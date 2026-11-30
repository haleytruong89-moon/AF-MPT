# Work structure: Change / Operation, recurring work, Add-hoc, Key Results (design)

- Source: brainstorm with HOD 28–30/11/2026 (this conversation), market check (Asana goals / portfolios / ongoing processes, monday / ClickUp / Wrike spaces and folders, BlackLine / FloQast period roll-forward, PMI run vs change).
- Status: **approved by HOD 30/11/2026** (with S12, S13). Master spec: fixes the model and the decisions for six parts; each part gets its own plan and PRs. Part 1 is detailed enough to plan now; later parts are fixed in shape, details settled in their plan.

## 1. Intent

The AF department runs two kinds of work in one app and the app treats them the same:

- **Change** — projects with an end: very large (CRP, MA, UBO: a portfolio in themselves, 4 levels) and small-to-medium (AF Lean Structure). Often span years. **Earn credit.**
- **Operation (run / BAU)** — the department's yearly work per function (Treasury, AR, AP, GL, Tax, …): planned recurring work (monthly tax reports, monthly close…) plus large unplanned **Add-hoc** cases that need the team. **No credit of its own**; used to see how people are loaded and how the year's work was delivered (on time / late).

On top sit the year's **Key Results** (goals, e.g. "IRR +15% vs last year", "reduce unbilled"), mostly fed by Operation. A KR that is **met** at year end releases a credit pool shared among the people who did the feeding work; a KR not met releases nothing.

The app exists, for HOD, to see each person's contribution (change-project credit + met-KR credit) to share the bonus fund fairly, to balance load across people, and to learn from each year's Add-hoc to plan the next year.

## 2. Decisions (HOD, 28–30/11/2026)

| # | Decision | Why |
|---|---|---|
| S1 | Keep the tree Project → Program → Work stream → Task. Add fields, no new folder / portfolio entity, no configurable levels | Permissions, rules, credit and data already sit on this tree; market advice: keep grouping shallow |
| S2 | Project has a **kind**: `change` or `operation` | The two differ in duration, credit and purpose (§1) |
| S3 | **One Operation project per year** (AF Operation 2027, 2028…), created by roll-forward; previous years closed and collapsed | Bounded size per project (read cost on the Firebase Spark plan, see R1), a clean frozen record per performance year, KRs are yearly too. Stays right after moving to company infrastructure: a cross-year Operation view will join years by function key, no data merge |
| S4 | Operation programs are **functions** with a stable `functionKey`; Treasury and Add-hoc are programs inside Operation (no separate Treasury / Add-Hoc projects from 2027) | Cross-year reports and KR links join on the key, not on typed names |
| S5 | **No "Simple" mode.** A small change project uses **one program** (named like the project) whose **work streams are the groups** (e.g. AF Lean: Framework, Operating model, Training) | Same roles / credit / rules; the only cost is one extra row, softened by auto-expanding a lone program (§4 part 1) |
| S6 | Recurring work is tracked **one task per period** (12 monthly tax-report tasks, each with its own due date) | On time / late per period is what HOD reviews |
| S7 | Large Add-hoc (team effort) lives in AF-MPT, **one work stream per case**, with source / requester / type / cause / "plan next year". Small Add-hoc from email stays in PMO Tracker | Year-end review counts cases, not tasks; keeps the email boundary of the app |
| S8 | KR credit: pool set by HOD per KR; **met → shared, not met → 0**. Split: **app suggests, HOD edits and locks** | Data-backed and explainable, HOD keeps the final say |
| S9 | Effort: optional **estimated hours** on every task from part 2; load balancing by hours later (part 5) | Count of open tasks mislabels people (2 open tasks shown "overloaded"); BAU already has hour estimates |
| S10 | Service-portal requests (SLA) and BOD cross-workspace view: **later** (part 6), design space reserved | Need a server (company infra); portal stays the SLA source of truth |
| S12 | 2026 Operation projects (AF 2026 Operation, Add-Hoc, Treasury 2026, Key Results): credit **hidden in the UI only**; pools and 2026 credit numbers unchanged | No rule change one month before the 2026 year close; the new principle starts clean in 2027 |
| S13 | **Stay on the Spark plan for now**; Blaze decided together with the move to company infrastructure. Therefore: recurring tasks generated **per quarter**, and **closed projects are not loaded at app start** (loaded on click) | Measured 22–28/11: 2–8k reads / day with a few users, ~700 docs per full load; 15 users ≈ 30k / day today, ≈ 50k (the quota) once a full year of Operation tasks exists. Rewriting the read layer for Firebase is not worth it before the infrastructure move |
| S14 | **Function = process of the AF Operating Book** (18 processes P-01…P-18, one owner each, groups A–F) + `ADHOC`. One program per process that has tracked work; PM = process owner (or L2), work stream Sub-PM = L1 reviewer (e.g. AP – VN: Vân, AP – OS: Hằng), task PIC = preparer. Operation 2027 creates programs only for processes with recurring deadlines (HOD picks from Compliance Calendar tab 7A when setting up) | The app's "direct manager approves the close" becomes the L1 sign-off of the Operating Book; one source of truth with change control; KRs, hours and Add-hoc all join on the process code (30/11) |
| S11 | Workspaces stay isolated; only a future BOD role reads across them, read-only, aggregates | Rollout to other departments "the same", BOD sees performance |

## 3. Non-goals

- No change to how change-project credit is computed (creditCalc, weights, year of closing, year close).
- No two-way sync with any tool; portal integration (later) is one-way into the app.
- No automatic recurring scheduler (no server); tasks are generated by an Owner action.
- No restructuring of 2026 data. 2026 projects only get a kind (and year) and close as planned; 2026 KRs stay outside the app.
- No rewrite of `App.jsx`; each part is small PRs, revertible.

## 4. Parts

### Part 1 — Kind, year, function key, sidebar groups (foundation)

Fields (all optional; missing = today's behaviour):

| Where | Field | Values | Who writes |
|---|---|---|---|
| project | `kind` | `'change'` (default when missing) \| `'operation'` | Owner (Project settings) |
| project | `year` | number, required when `kind = 'operation'` | Owner |
| program (v2 `programMeta` / program doc) | `functionKey` | key from `config.functions` | Owner |
| code constant | `FUNCTIONS` | the list below (S14); changed by a small PR when an Operating Book Change Request adds / removes a process | — |

Function list (S14):

| Key | Label (UI, English) | Group |
|---|---|---|
| P-01 | General ledger, journals & reconciliations | A |
| P-02 | Entity close & statutory FS | A |
| P-03 | Consolidation, intercompany & BOM | A |
| P-04 | Accounting policy & COA | A |
| P-05 | Procure-to-pay (AP) | B |
| P-06 | Banking & cash flow | B |
| P-07 | Treasury | B |
| P-08 | AR & revenue recognition | C |
| P-09 | Revenue quality & income audit | C |
| P-10 | Tax compliance & tax accounting | D |
| P-11 | Transfer pricing & intercompany tax | D |
| P-12 | Tax planning, advisory, disputes & SOP | D |
| P-13 | Assets, costs & budget | E |
| P-14 | Contract review | E |
| P-15 | Audit & internal control | E |
| P-16 | Data, automation & digital | F |
| P-17 | Team management & FP&A | F |
| P-18 | Strategy & BOD | F |
| ADHOC | Add-hoc | — |

Groups: A Recording & reporting · B Purchase, pay & banking · C Sell & collect · D Tax · E Assets, contracts & control · F Data, people & strategy.

Behaviour:
- Project settings: "Kind" select and, for Operation, "Year". Program row (Owner): function select, only in Operation projects.
- Operation project: credit UI hidden (pool banner, weights, credit columns, credit drill-down); Operation projects created from 2027 get pool 0, so credit reports ignore them; 2026 ones keep their pool (S12).
- Sidebar PROJECTS split into **Change** (active change projects) and **Operation** (Operation projects of the current year at top; other years under a collapsed "Previous years"). Closed projects keep the existing "Closed projects" group.
- **Closed projects are not loaded at start** (S13): the project list still shows them (from the project documents already listed), their tasks / sub-collections load when the project is opened. Portfolio, Credits, Effort and year close load what they need on demand (year close: all projects with closed tasks in that year).
- A project with exactly one program opens with that program expanded (Outline, Mind map, Gantt) — the S5 convenience.
- `kind`, `year` join `ownerOnlyProjectKeys` in rules; `functionKey` follows the existing Owner-only program-meta rule. Emulator tests for both.
- Rules: `kind`, `year` are the only additions (two keys in `ownerOnlyProjectKeys`); `functionKey` is covered by the existing Owner-only `programMeta`; `config.functions` by the existing Owner-only `config` on the workspace doc. Function keys are never deleted once used (UI hides retired ones). *(builder call, 30/11)*
- `year` is only read for Operation; change projects ignore it and keep `creditYear`. "Current year" in the sidebar = calendar year, Vietnam time; if no Operation project has it, the highest year. *(builder call)*
- 2026 tagging (HOD in app, no script): CRP, MA, UBO, AF Lean Structure → change; AF 2026 Operation, AF 2026 Add-Hoc, Treasury 2026, AF 2026 Key Results → operation, year 2026. Hiding credit is display-only: pools are not changed and the 2026 credit report / year close still count them (S12). Pool 0 applies to Operation projects created from 2027.

### Part 2 — Recurring templates, generation, estimated hours, roll-forward

- `projects/{pid}/recurring/{rid}` (Operation only, Owner writes): `name`, `programId`, `workstreamId`, `picUid`, `frequency` (`monthly` \| `quarterly` \| `yearly`), `due` (rule: day N of the month after the period, or N working days after period end — builder picks the minimal rule set that covers HOD's tax / close calendar, listed in the plan), `startOffsetDays`, `estHours`, `active`.
- **Generate quarter** (Owner; S13): creates one task per template per period falling in the chosen quarter of the project's `year`, with `recurringId`, `period` (`2027-01`, `2027-Q1`, `2027`), start / end from the rule, PIC, `estHours`. Idempotent: skips (recurringId, period) that exist. Preview count before writing. Writes go through the v2 write path in batches.
- **AF Operation 2027 is set up once by hand:** Copy structure from AF 2026 Operation, Owner adds the Treasury and Add-hoc programs (Treasury work streams and Sub-PM, e.g. Lybk, re-entered from Treasury 2026) and sets function keys. Roll-forward never merges several projects. *(builder call)*
- Task field `estHours` (number ≥ 0, optional) on every task, editable by whoever may edit the task plan. Task writes are field-whitelisted per role in rules, so part 2 adds `estHours` (and `recurringId`, `period`) to the right key lists, with emulator tests.
- **Roll-forward** (extends Copy structure, G4): new Operation project for `year + 1`, copies programs with `functionKey`, work streams, PM / Sub-PM (copyStructure already maps roles), recurring templates; then offers Generate quarter (Q1). Add-hoc cases flagged "plan next year" are listed for HOD to turn into templates or tasks.

### Part 3 — Add-hoc cases

- Program with `functionKey = 'adhoc'` in each Operation project; **one work stream per case**.
- Work stream field `adhoc`: `source` (`department` \| `bod` \| `external` \| `internal`), `requesterDept` (from `config.departments`), `requestType` (from `config.requestTypes`), `processKey` (process that absorbed the case, optional, from `FUNCTIONS`), `cause` (`unforeseen` \| `process_gap` \| `planning_gap` \| `regulatory_change` \| `other`), `planNextYear` (bool), `note`. Written by Owner and the program's PM / the case's Sub-PM.
- **Add-hoc review** (year, Owner + PM of adhoc): cases and hours by type, requester, cause, process; task on-time / late; list of "plan next year".
- `config.requestTypes` / `config.departments` use the same codes the service portal will use (part 6).

### Part 4 — Key Results

- `workspaces/{wid}/keyResults/{krId}`: `year`, `name`, `ownerUid`, `unit`, `baseline`, `target`, `direction` (`up` \| `down`), `checkIns[]` (`date`, `value`, `note`, `byUid`), `status` (self-assessed `on_track` \| `at_risk` \| `off_track`), `functionKeys[]` (what feeds it; optional extra `workstreamIds[]`), `creditPool` (cp), `outcome` (`null` \| `met` \| `not_met`, Owner sets at year end), `shares` (`{ uid: pct }`), `sharesLocked`, `lockedAt`, `lockedBy`.
- Writes: Owner everything; KR owner adds check-ins and status. Reads: Owner, KR owner, PMs of the linked functions (members see their own KR share only, like credit).
- **Suggested split** (when `outcome = met`): Completed tasks in the year's Operation project under the linked functions / work streams; each task's weight = `estHours` if set, else 1; inside a task, people split by the existing `defaultCreditShares` (PIC / contributors). HOD edits, the shares must sum to 100, then locks. `not_met` → no shares, nothing counted.
- Credit reports (Credits, Effort, My record, year close snapshot) add a **KR credit** column next to change-project credit; the year-close snapshot includes locked KR shares of that year.

### Part 5 — Load by hours

- Per person per month: sum of `estHours` of open tasks (spread over start–end, builder's call on spreading) across Change and Operation vs capacity (`config.capacityHours`, per-person override). Replaces the count-based "overloaded" label (today: ≥ 6 open or ≥ 2 overdue) where hours exist; falls back to counts otherwise.

### Part 6 — Later (needs company infrastructure)

- Service-portal queue: separate collection, one-way API in, keyed by portal request id (no duplicates), SLA due and status read from the portal, shown in My Work and in load, counted in the year-end review, "convert to Add-hoc case".
- BOD role across workspaces: read-only aggregates per workspace; workspace switcher; new workspace setup.

## 5. Order

1 → 2 before AF Operation 2027 is created (≈ end Dec 2026); 3 and 4 (KR list) early 2027, KR split before 2027 year close; 5 when hours data exists; 6 with the infrastructure move.

## 6. Risks

| # | Risk | Handling |
|---|---|---|
| R1 | **Read quota (Spark, 50k reads / day).** A v2 project is read one document per task / work stream, all projects at load and on return to the tab. Operation 2027 with a full year of generated tasks adds ~300–400 docs per load; with the whole department onboarded this can pass the daily quota | Measured 30/11 (see S13). Spark kept; per-quarter generation + closed projects loaded on demand. Re-measure after onboarding; if daily reads pass ~35k, HOD reconsiders Blaze (≈ USD 0.5 / month at 70k / day) |
| R2 | Wrong `functionKey` breaks cross-year joins | Owner-only, chosen from a list, never typed |
| R3 | KR split is used for money | Suggestion is explainable (task list per person), edits are logged, lock is Owner-only, year close snapshots it |
| R4 | Rules change in parts 1–4 | Emulator tests green, previous ruleset recorded, per the CLAUDE.md rule |

## 7. Rollback

Every new field is optional and ignored by the previous build: Vercel Promote + `git revert -m 1 <merge>`; rules: previous ruleset. Generated tasks are normal tasks (Drop, never delete). KR documents are new; reverting the UI leaves them unread.

## 8. Left to the builder

Exact due-rule vocabulary (part 2), UI placement of the KR list and Add-hoc review, how hours spread across months (part 5), labels and copy (English UI).
