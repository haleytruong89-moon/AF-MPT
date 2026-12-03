# Audit slice 1 — Master data / reference lists hard-coded in code

Repo: `c:\Users\hattt4\projects\afmpt-tracker\afmpt-tracker`, branch `docs/status-after-104` (HEAD `b585913`), read-only.
Scope: `src/App.jsx`, `src/*.js|ts|tsx`, `src/components/**`, `firestore.rules`. Dead files ignored as instructed.
Method: grep for constant tables, `<option`, inline string arrays; each row below was read in the code. Anything not read is marked **unverified**.

Judgment key: **A** operational — Owner should edit in app · **B** structural — stays in code · **C** unsure.
"Stored" = what documents hold (code/key vs label). "Rules" = whether `firestore.rules` checks the same values.

---

## 0. Summary

| Judgment | Count | Items |
|---|---|---|
| A | 9 | 1, 2, 4, 5, 20, 26, 28, 33, 38 |
| B | 22 | 3, 6, 7, 8, 9, 10, 12, 13, 14, 15, 16, 18, 21, 22, 23, 24, 27, 29, 31, 34, 36, 39 |
| C | 11 | 11, 17, 19, 25, 30, 32, 35, 37, 40, 41, 42 |

Total 42 items. Not found (searched, none exist): tags, categories, phase / milestone lists, colours tied to named people or teams, hard-coded project IDs used in logic (other than the seed, item 30).

### Label stored in data (rename would orphan old records)

| # | What | Why it matters |
|---|---|---|
| 26 | Contributor registry names / `DEFAULT_DEPARTMENTS` | `task.contributors[]` and `contributorRegistry[].name` hold the **name itself** ('AF', 'Legal'). No code. Renaming a registry entry leaves old tasks on the old name (the app has a "Merge into…" clean-up for PIC names, `App.jsx:16886`, `17035`). |
| 12 | Action status `'Pushed to OP'` | The stored value is the display string, including the tool name. Renaming it needs a data migration + 6 code sites. |
| 12–17 | Action / decision / mitigation statuses, priorities, RAID type / likelihood / impact / severity | Value = label (`'High'`, `'Risk'`, `'Done'`). Acceptable while they stay in code (B); any future "make editable" must first introduce codes. |
| 8 | Task status | Stored as code (`InProgress`), label separate (`STATUS_LABEL`) — safe to relabel. Listed for contrast. |
| — | People directory `department` | Free text on `members/{uid}` (`DirectoryModal.tsx:142`) — not linked to the Add-hoc department list (item 3) or the contributor registry (item 26). Three unrelated "department" lists exist. |

---

## 1. Add-hoc cases

| # | Name | Definition | Values | Used at | Stored | Rules | UI to edit | Judgment |
|---|---|---|---|---|---|---|---|---|
| 1 | `REQUEST_SOURCES` | `src/adhoc.js:9` | department "Department", bod "BOD", external "External party", internal "Internal (AF)" | validate `adhoc.js:42`; case editor `components/AdhocCaseModal.jsx:49`; export rows `adhoc.js:171` | code (`ws.adhoc.source`) | No value check. `adhocValueOk` (`firestore.rules:547-553`) checks only the key set and `note` length | None | **A** — same shape as the two lists already editable; label "Internal (AF)" names the department. Move into `config.adhocLists.sources`. |
| 2 | `CAUSES` | `src/adhoc.js:20` | unforeseen, process_gap, planning_gap, regulatory_change, other | validate `adhoc.js:45`; editor `AdhocCaseModal.jsx:50`; review breakdown `AdhocReviewModal.jsx:84`, `adhoc.js:107`, `172` | code (`ws.adhoc.cause`) | No value check (same as 1) | None | **A** — root-cause taxonomy is exactly what a department refines after the first year of reviews. Same pattern. |
| 3 | `DEFAULT_ADHOC_LISTS` (departments, request types) | `src/adhocLists.js:9` | 11 departments (HR … Other), 8 request types | fallback when `config.adhocLists` is missing / empty `adhocLists.js:42-51` | code | none | **Yes** — menu "Add-hoc lists…" `App.jsx:15667` → `components/AdhocListsModal.jsx` (add, rename, hide/show). Saved by `data.ts:236` to `workspaces/main.config.adhocLists` | **B** (defaults only). Still fixed: `LIST_MAX_ITEMS = 60`, `LABEL_MAX = 60` (`adhocLists.js:26-27`); **no reorder** (modal has add / rename / hide only, verified by grep); no delete (by design). |
| 4 | Add-hoc "Process" choices | `AdhocCaseModal.jsx:53-57` (reads `FUNCTIONS` minus `ADHOC`) | = item 5 | validate `adhoc.js:46`; `byProcess` `adhoc.js:108` | key (`ws.adhoc.processKey`) | none | None | **A** — follows item 5. |

Reference pattern (to copy for 1, 2, 5): item `{ code, label, active }`; code generated once from the label and never changed (`adhocLists.js:66-76`); rename = label only; "remove" = `active: false` so old records keep their label (`optionsFor`, `adhocLists.js:101`); module-level current lists set from the workspace doc (`App.jsx:13380`); write is a single field path `config.adhocLists` (`data.ts:246`); rules: `config` is an Owner-only field (`firestore.rules:74`) with **no shape validation**.

## 2. Work structure

| # | Name | Definition | Values | Used at | Stored | Rules | UI to edit | Judgment |
|---|---|---|---|---|---|---|---|---|
| 5 | `FUNCTIONS` + `FUNCTION_GROUPS` | `src/workStructure.js:4`, `:26` | P-01 … P-18 (18 AF processes, e.g. "P-07 Treasury", "P-10 Tax compliance & tax accounting") in groups A–F, plus `ADHOC` | program Function select `App.jsx:7267-7276`; KR function ticks `components/KeyResultsView.jsx:35`, `:426`; KR task matching `keyResults.js:171-179`; add-hoc process (item 4); recurring label `RecurringModal.jsx:63`; roll-forward `projectLifecycle.js:52-62` | key (`program.functionKey`, `programMeta.<id>.functionKey`, `kr.functionKeys[]`, `ws.adhoc.processKey`) — labels not stored | Only the literal `'ADHOC'` (`firestore.rules:543`, decides who may edit `adhoc`). P-xx keys not validated; `kr.functionKeys` only "is list" (`:1562`) | None | **A** for the P-xx list (labels, add, hide, group) — this is the department's own process map and will change with reorganisations; keys are stored, so rename is safe. **`ADHOC` must stay a fixed key (B)**: rules + `adhoc.js:54` + `projectLifecycle.js:52` depend on it. |
| 6 | Project kind | `workStructure.js:43`; select `App.jsx:16551-16552` | `change`, `operation` | credit on/off `workStructure.js:44`; sidebar grouping `:54`; recurring / roll-forward gates | code (`project.kind`) | Field is Owner-only (`firestore.rules:191`); values not checked | Per project: Project settings → Kind | **B** — drives credit, sidebar, recurring. |
| 7 | Year rules | `workStructure.js:75` (2000–2100), `:84` (`>= 2027` → Operation pool 0) | — | Project settings `App.jsx:16502`, `16563`, `16569` (text "coming in 2027") | number | none | Year per project | **B** — but the texts "Operation from 2027 has no credit" / "coming in 2027" will read as stale from 2027 on (copy fix, not a setting). |

## 3. Tasks

| # | Name | Definition | Values | Used at | Stored | Rules | UI | Judgment |
|---|---|---|---|---|---|---|---|---|
| 8 | Task statuses | `App.jsx:100-103` (`STATUSES`, `STATUS_LABEL`, `STATUS_WEIGHT`); duplicated `taskStatus.js:2-4`, `components/CloseControl.jsx:21`; "open" sets re-declared in `briefing.js:11`, `creditYears.js:10`, `holdings.js:3`, `loadHours.js:13`, `managerInbox.js:7`, `meetingLists.js:5`, `minutesDefaults.js:6`, `projectLifecycle.js:4`, `workload.js:7`, `ownerQueue.js:8`, `closeFlow.js:13` | Planned, InProgress, Submitted, Completed, Dropped | everywhere; Excel import synonyms `normStatus` `App.jsx:1184` | code | **Yes** — `firestore.rules:695`, `699`, `787`, `804-906` (close flow) | None | **B** — approval flow, credit and rules. |
| 9 | Health (RAG) | `App.jsx:104-105`; label copy `excelColumns.js:6` | green "On track", amber "At risk", red "Off track" | task panel `App.jsx:3267-3297`; export | code | none on values | None | **B** — colours and Coaching "risk honesty" read it. |
| 10 | Deadline type | `App.jsx:108-109`; default `coaching.js:17` | hard, soft | task panel `App.jsx:3393` (Owner only); Coaching `:8331` | code | none | Per task (Owner) | **B**. |
| 11 | Difficulty presets | `App.jsx:110-121` | standard 1.0, complex "Complex (Legal/Finance)" 1.3, exploration "Exploration (R&D/Strategy)" 1.5, execution "Execution (Sales/Ops)" 1.0 | Coaching, per work stream select `App.jsx:7890-7907` | key **and** a copy of the multiplier (`ws.difficultyPreset`, `ws.difficultyMultiplier`, `App.jsx:7898-7899`) | none | Per work stream: pick a preset. The preset list / multipliers: none | **C** — the multipliers feed performance scoring (policy → code), yet labels are generic-company wording, not AF. Note: changing a multiplier in code would not update work streams already set (number is copied). |

## 4. Actions, decisions, RAID

| # | Name | Definition | Values | Used at | Stored | Rules | UI | Judgment |
|---|---|---|---|---|---|---|---|---|
| 12 | Action statuses | `App.jsx:4273`; sort orders `:2921`, `:4803`, `:5335`; colours `:4285`, `:8769`; closed set `holdings.js:4`, `workload.js:8` (these also list `'Dropped'`, which is not in `ACTION_STATUSES`) | Pending, Pushed to OP, InProgress, Done, Cancelled | form `App.jsx:4324`, `4398`; filters `:5038`, `:5456` | **label = value** | `'Cancelled'` only (`firestore.rules:1121-1122`) | None | **B** for the set; see the flag table: `'Pushed to OP'` (OpenProject) is a tool-specific value baked into data — **C** whether it is still wanted. |
| 13 | Priorities | `App.jsx:4275`; again inline `:9820`, `:10383` | High, Medium, Low | action form `:4382`, `:9291`; filter `:5043`; OpenProject map `:5221`, `:5350` | label = value | none | None | **B**. |
| 14 | Decision follow-up statuses | `App.jsx:3697-3698` | Open, InProgress, Done | `:3936`, `:4227`, `:5456` | code | none | None | **B**. |
| 15 | Mitigation / RAID action statuses | `App.jsx:4274`; second inline list in a different order `:10058` (`['Open','Done','Blocked']`) | Open, Blocked, Done | `:9484`, `:10058` | label = value | `mitigation_done` approvals (`firestore.rules:1362`, `1405`) | None | **B**. Duplicate list is a tidy-up item. |
| 16 | RAID types / statuses / trend | `App.jsx:151`, `:161`, `:164`; filters `:10899`, `:10924` | Risk, Assumption, Issue, Dependency · Draft → PendingApproval → Active → Mitigating / Resolved / Accepted → Closed · improving, stable, escalating | form `:10275`; lists `:10447`, `:10916` | label = value | RAID docs are gated by role / program; status values not enumerated in rules (grep: none) | None | **B** — the name is the method. `RAID_STATUSES` itself is declared and never referenced (statuses are inline strings, 37 lines). |
| 17 | Risk matrix + scales | `App.jsx:172-182` (`RAID_RISK_MATRIX`), levels `:9820`, severity `:10383` | 3×3 likelihood × impact → Critical / High / Medium / Low | `raidRiskLevel` `:246`; selector `:9819` | likelihood / impact stored; level computed, never stored | none | None | **C** — a risk-appetite table is something a head of finance may want to tune, but it is 9 cells and rarely changes. Low priority. |
| 18 | Reference link types | `App.jsx:189-197` | sheet, doc, slides, drive, figma, notion, link | auto-detected from URL `:200` | code | none | None | **B** — technical. |
| 19 | "Escalate to BoD" | `App.jsx:10347` (label), field `escalateToBoD` | — | RAID form, briefing | boolean | none | None | **C** — organisation term in a label; only matters for another workspace. |

## 5. Key Results and recurring tasks

| # | Name | Definition | Values | Used at | Stored | Rules | UI | Judgment |
|---|---|---|---|---|---|---|---|---|
| 20 | Working calendar | `recurring.js:47-56` (`addWorkingDays`), `loadHours.js:5`, `:24`, `approvalsInbox.js:2`, `:8` | Mon–Fri; **no public holidays** ("No public holidays (Tet etc.) are taken out") | recurring due dates, load by hours, 3-working-day escalation | — | none | None | **A** — a holiday list is yearly master data (Tet dates move). Today due dates of generated tasks and escalation counts ignore it; adding it later is a code + config change. |
| 21 | KR status / outcome / direction | `keyResults.js:14-16`; labels `components/KeyResultsView.jsx:15`, `:21`, `:404-405` | on_track / at_risk / off_track · met / not_met · up / down | KR editor `:411`, `:457`, `:517` | code | **Yes** — `firestore.rules:1560`, `1564`, `1565`, `1601` | None (KR itself is fully editable by Owner; `unit` is free text) | **B** — outcome drives the credit split. |
| 22 | Recurring frequencies / due-rule types | `recurring.js:11`; labels `components/RecurringModal.jsx:10`, `:53`, `:237-238` | monthly, quarterly, yearly · monthDay / workday | period maths `recurring.js:24-45`, `:60-68` | code (in template) | none found for templates (grep `recurring|frequency`: no hit) | Templates themselves: Owner, "Recurring tasks…" `App.jsx:15660` | **B** — each value has its own date logic. |

## 6. People, organisation, identity

| # | Name | Definition | Values | Used at | Stored | Rules | UI | Judgment |
|---|---|---|---|---|---|---|---|---|
| 23 | Allowed e-mail domain | `firebase.ts:26` (env `VITE_ALLOWED_DOMAIN`, default `smartosc.com`); **hard-coded again** in `directory.js:120`, `ownership.js:7`; placeholders `DirectoryModal.tsx:138`, `App.jsx:16824` | `smartosc.com` | sign-in `auth.tsx`; directory validation | — | **Yes** — `firestore.rules:33`, `:93` | None | **B** — security boundary. (Three client copies + rules must change together.) |
| 24 | Workspace id | `storage-shim.ts:53`, `data.ts:33`, `creditYearsStore.ts:7`, `keyResultsStore.ts:9` | `'main'` | every Firestore path | — | **Yes** — `firestore.rules:112-121` (`workspace == 'main'`) | None | **B**. |
| 25 | App / department name in text | sidebar "AF" + "Project Tracker" `components/AppSidebar.jsx:57-58`; sign-in "AF · MASTER PROJECT TRACKER" `auth.tsx:117`; footers "AF Master Project Tracker" `App.jsx:5989`, `:6205`, `briefing.js:164`; `index.html:7`; tour "Welcome to AF-MPT" `Walkthrough/steps.ts:31`; `App.jsx:14435`, `:15254` | — | — | `workspaceName: 'Project Tracker'` is written once at first boot (`App.jsx:13469`) and **never read** (grep: single hit) | none | None | **C** — irrelevant for AF alone; needed for the multi-workspace decision (14/10 round 2: "bỏ domain/URL gắn cứng"). Not done yet. |
| 26 | `DEFAULT_DEPARTMENTS` (contributor registry seed) | `App.jsx:131` | HR, QA, GA, Legal, IT, FIN, AF, BOD | seeded into new / imported / copied projects `:1221`, `:15039`, `:16236`; "Seed defaults" button `:16960` | **names** (`contributorRegistry[].name`, `task.contributors[]`) | none | Registry is editable per project (Owner): Project settings → Contributor registry `App.jsx:16941`. The default seed list is not, and it differs from the Add-hoc department list (item 3: 11 entries incl. Sales, Delivery, Other) | **A** — one workspace-level department list should feed both; today a new department must be added in Add-hoc lists **and** in every project's registry. Rename-unsafe (see flag table). |
| 27 | Roles | v1 `data.ts:49` (owner / operator / member; shown as Owner / Operator / **Viewer** `components/MembersModal.tsx:306-308`); v2 labels `roleAssign.js:9` (PM / Deputy / Sub-PM); `MAX_COORDINATORS = 2` `execRoleChange.js:105`, UI `App.jsx:16013` | — | — | code / uid fields | **Yes** — throughout (`firestore.rules:52-61`, role helpers) | Assignment in app (Roles…, Members) | **B**. |
| 28 | Project visibility | default `persistence.js:128`; read `storage-shim.ts:446` | `restricted`, `department` | project listing | code | **Yes** — `firestore.rules:221`, `:481`; Owner-only field `:191` | **None in the app** (grep `visibility` in `App.jsx` / components: only browser tab visibility). Changed only by `npm run p2:visibility` (Admin SDK script) | **A** — the 14/10 decision says "Owner đổi sang `department` trong Project Settings, có ghi log"; the control was never built. This is a recurring operational change that today needs a script and a service-account key. |
| 29 | Hard-coded people / e-mails | comments only `App.jsx:806`, `:812`, `:16268`; placeholder `App.jsx:16738` ("@trag → trangvk@smartosc.com") | — | — | — | — | — | **B** (no logic depends on a named person). The placeholder shows what looks like a real staff address — replace with a neutral example. |
| 30 | `SEED_CRP` | `App.jsx:97` (one very long line; a second copy in `src/seed.js:5` is not imported by `src/`) | Full CRP project: entity names (New VNCo, New SingCo, SDigital, FIB Co, Smart AX…), PICs as departments (AF 108×, Legal 32×, HR 26×…) | first boot only, when the workspace doc is `missing`: `App.jsx:13464-13470` | — | — | — | **C** — not a list to make editable; it is real project content shipped in the public bundle and would be written into any brand-new workspace. Candidate for removal, not configuration. |
| 31 | Tabs / tiers / landing views | `tabsByRole.js:31-50`, `navModel.js:8-9`, `:70`; `DEFAULT_VIEW_OPTIONS` `App.jsx:138` | owner / manager / member layouts | navigation | view id | none | Personal landing view (see baseline) | **B**. |

## 7. Excel and outside tools

| # | Name | Definition | Values | Used at | Stored | Rules | UI | Judgment |
|---|---|---|---|---|---|---|---|---|
| 32 | Import column aliases | `App.jsx:1144-1158` (`COL`); status synonyms `normStatus` `:1184` | e.g. project: 'Mail Project' / 'Project'; program: 'Program Stream (PS)'; task: 'Main Task'; pic: 'PIC' / 'Owner' / 'Assignee' | Import Excel `:1212-1250` | — | — | None | **C** — fixed aliases are fine while the department uses one template; a new template header = code change. Low frequency. |
| 33 | OpenProject export template | `App.jsx:5219-5258` and a second copy `:5349-5385` | 13 headers, sheet 'Template Task', types Epic / User Story / Task / Milestone, priority map High→High, Medium→Normal, Low→Low; the two copies differ ('User Story' vs 'Task'; "Assignee (email)" vs "Assignee (Role placeholder)") | action export / Gmail hand-off `:4929`, `:4973`, `:5341` | — | — | Only `openProjectCode` per project (`App.jsx:16539`) | **A** (or retire) — it mirrors another tool's upload format, which the department does not control; together with the `'Pushed to OP'` status it is the one place tied to an outside tool. Decide: keep and make the type / priority map a setting, or remove. |
| 34 | Export column sets | MasterPlan `App.jsx:1262-1277` + `excelColumns.js:22-29`; Team Overview `:9755`; Credits `:12839-12874` | fixed headers | Export Excel | — | — | Scope only | **B** — export must stay re-importable. |

## 8. Numbers and policies (adjacent to lists; reported because the Owner may ask to change them)

| # | Name | Definition | Values | Stored | UI | Judgment |
|---|---|---|---|---|---|---|
| 35 | Coaching thresholds / weights | `coaching.js:18-28` | delivery 85/70, cadence 7/14 days, blocker 3/7, risk 85/70, engagement 5/2, composite 80/65, min 3 samples; weights 40/30/20/10; windows 4 / 12 weeks | not stored | Window selects only (`App.jsx:8110-8121`) | **C** — calibration the Owner will want to revisit after a quarter of real data; but it is scoring logic. Recommend: keep in code until the first review, then decide. |
| 36 | Load levels | `loadHours.js:96-104` (>100 % overloaded, ≥80 % stretched), `:109-113` (≥6 open or ≥2 overdue; ≥3 open) | — | — | none | **B**. |
| 37 | Reminder / ageing periods | `approvalsInbox.js:6` (3 working days), `managerInbox.js:9` (7), `App.jsx:185` (RAID review 7), `:124` (decision review 30), `:125` (briefing 7), `myWorkItems.js:3` (14), `sentItems.js:4-5` (7 / 14) | — | — | none | **C** — the 3-day escalation is an HOD decision (11/11); others are UX defaults. |
| 38 | Default monthly capacity | `loadHours.js:10` | 150 h | per-person override on `members/{uid}.capacityHours` | Per person: People directory (`DirectoryModal.tsx:149`). The default: none | **A** — already changed once by a code PR (#103, 140 → 150). A workspace-level default in `config` removes that. |
| 39 | Credit defaults | `creditCalc.js:14` (pool 100), `App.jsx:1220` / `:16085` (lead share 10 %), split `creditCalc.js:76-82` (100 / 70-30 / 70-15-15) | — | pool and lead share stored per project | Pool, lead share, weights, manual split: per project / task (Owner) | **B** for the split rule (policy "decided by BoD/HR", text at `App.jsx:16579`); defaults are only starting values. |
| — | Time zone | `creditYearClose.js:9` (`Asia/Ho_Chi_Minh`), `workStructure.js:47`, `creditYears.js:8`, `excelColumns.js:5` (UTC+7) | — | `timezone` copied into `creditYears/{Y}` | none | B (not counted). |

## 9. Help text embedded in code

| # | Name | Definition | Content | UI to edit | Judgment |
|---|---|---|---|---|---|
| 40 | Glossary | `src/glossary.js:2` (11 terms, EN + VI); shown by `components/Glossary.jsx`, opened at `App.jsx:15618-15626` | PIC, Assignee, PM, Deputy, Sub-PM, RAID, Credit points, Weight, Hard / Soft deadline, Submitted. **No entry** for Coordinator, Key Result, Add-hoc case, Operation / Change, Est. hours, capacity | None | **C** — the HOD proofread is still open and every wording fix is a PR; an Owner-editable glossary (`config.glossary`) is cheap. Counter-argument: terms must match the code's behaviour. Recommend: finish proofread in code first, then decide. |
| 41 | Walkthrough | `components/Walkthrough/steps.ts:27` (9 steps) | Copy states rules ("3+ working days") and points at `data-tour` targets | None | **C** — leans B: steps are bound to screen elements. |
| 42 | Generated-text templates | Gmail subjects `App.jsx:4968`, `:6269`, `:13283`; footers `:5989`, `:6205`, `briefing.js:164`; Chat cards `chatNotify.js` | "[Project] Action items — date", "Meeting Minutes — …", "📋 Weekly Briefing — …" | Briefing / minutes body is editable before sending; subject and footer are not | **C** — cosmetic. One real defect inside: Chat **action** cards link to a hard-coded `https://af-mpt.vercel.app` (`chatNotify.js:58`, `:127`; no caller passes `appBaseUrl` — grep), while task cards use `window.location.origin` (`App.jsx:14180`, `:14523`). A domain change breaks action links only. |

---

## 10. Baseline — what the Owner can already change in the app

| Area | What | Where (UI) | Code |
|---|---|---|---|
| Add-hoc lists | Requesting departments, request types: add, rename, hide / show (Owner) | ⋯ menu → "Add-hoc lists…" | `App.jsx:15667`, `15747-15755`; `components/AdhocListsModal.jsx`; `adhocLists.js`; `data.ts:236-246` → `workspaces/main.config.adhocLists` |
| Workspace `config` | Holds **only** `adhocLists` today | — | `firestore.rules:74` (Owner-only field, no shape check); read `App.jsx:13380` |
| People directory | Add person / invite, display name, department (free text), aliases, monthly capacity, deactivate / reactivate (Owner) | ⋯ menu / user menu → "People directory…" | `App.jsx:15654`, `:15819`; `components/DirectoryModal.tsx:62-150`, `:227-240`; `data.ts:250`, `:266` |
| Project settings | Name, OpenProject code, Kind, Year, credit pool, credit year, lock / unlock weights, project lead + lead share, team members & e-mails (external contacts), PIC-name clean-up / merge, contributor registry, Google Chat webhook, project status (Close / Reopen) | ⋯ menu → "Project settings…" | `App.jsx:15657`; fields `:16535` (name), `:16539`, `:16548-16557`, `:16574-16604`, `:16691`, `:16836`, `:16941`, `:17061`, `:17103` |
| Members / roles | Project members (v2: Member / Owner), PM / Deputy / Sub-PM, Coordinators (max 2), Replace person | "Members & related parties…", "Roles…" | `App.jsx:15651-15652`, `:15926-15932`, `:16013-16017`; `components/MembersModal.tsx`, `components/RolePicker.jsx` |
| Program function | Function key per program of an Operation project (Owner) | Outline | `App.jsx:7267-7276` |
| Recurring templates | Templates (program, work stream, PIC, frequency, due rule, est. hours), generate a quarter (Owner, Operation projects) | "Recurring tasks…" | `App.jsx:15660`, `:15737`; `components/RecurringModal.jsx` |
| Key Results | KR definition, unit (free text), functions, pool, check-ins, outcome, split, lock | Key Results tab | `components/KeyResultsView.jsx` |
| Credit year | Close / reopen a year | Credits tab | `App.jsx:12896` (select); `creditYearClose.js` |
| Work-stream difficulty | Choose a preset per work stream | Coaching tab | `App.jsx:7890-7907` |
| New project | Empty, or copy structure from a project | New project dialog | `App.jsx:17138-17143` |
| Per-user (Firestore, in workspace meta `userPreferences[author]`) | Personal landing view | User menu → "My personal override" | `App.jsx:13730-13745`, `:15840-15844` |
| Per-browser (`localStorage`) | Panel width, briefing dismissed, My Work seen, last Plan sub-view, sidebar hidden, scope per project | — | `uiPrefs.js:2-4`, `:20`, `:40`, `:54-55`, `:71`, `:81`; Chat "notify" tick per project `getNotifyPref` (`App.jsx:9200`; storage location **unverified**) |
| Not in the app | Project visibility (item 28); Owner list `ownerUids` (Console / script); allowed domain (env + rules) | — | — |

## 11. Recommended order (for the overall audit)

1. **Project visibility control** (item 28) — decided in October, still script-only.
2. **One workspace department list** feeding Add-hoc and the contributor-registry seed (items 3, 26), then **sources + causes** into `config.adhocLists` (items 1, 2) — same modal, same pattern, no rules change (rules do not validate these values).
3. **Function list P-01…P-18** into `config` (item 5), keeping `ADHOC` fixed. No rules change needed (only `'ADHOC'` is in rules).
4. **Default capacity** in `config` (item 38) and a **holiday list** (item 20).
5. Decide keep / retire: OpenProject template + `'Pushed to OP'` (items 12, 33); `SEED_CRP` (item 30).
6. Leave in code: all workflow statuses, RAID method, KR enums, roles, kinds, time zone (B items). If any is ever made editable, values that are stored as labels (flag table) need codes first.

## 12. Limits of this audit

- `firestore.rules` was searched by pattern (`in [`, `== '…'`, key names), not read end to end; "none" in the Rules column means "no match for these values".
- `scripts/` and `tests/` were not read (out of scope); a list moved to `config` may have test fixtures that reference the constants.
- Storage location of the per-project Chat "notify" preference: unverified.
- Line numbers are for HEAD `b585913`; `App.jsx` is CRLF, 17,198 lines.
