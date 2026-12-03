# Audit slice 2 — hard-coded operating parameters

Repo `afmpt-tracker`, branch `docs/status-after-104` (HEAD `b585913`), read-only. Date 2026-12-03.
Scope: numbers, thresholds, time rules and policy switches in `src/` (live files only) and `firestore.rules`.

Judgment: **A** = operational, the Owner should be able to change it in the app. **B** = keep fixed in code (reason given). **C** = unsure / low value / needs a HOD decision.

Counts: **A 14 · B 24 · C 19** (57 items).

## 0. What already exists to build on

- `workspaces/main.config` is an Owner-only map (rules `ownerFields()`, `firestore.rules:73`; client `ADMIN_ONLY_FIELDS`, `src/ownership.js:14`). Today it holds only `config.adhocLists` (`src/adhocLists.js:2`, written by `src/data.ts:246`, read at `src/App.jsx:13380`). This is the natural home for every workspace-level "A" item below: no rules change is needed to add keys under `config`.
- Per person: `workspaces/main/members/{uid}.capacityHours` (`src/data.ts:252-260`), edited in People directory (`src/components/DirectoryModal.tsx:96-131`). Rules: Owner-only write, no field validation (`firestore.rules:168-172`).
- Per project (Owner, Project settings): credit pool, credit year, Project Lead + share, Kind / Year, Chat webhook, contributor registry, recurring templates.
- Per user: workspace `userPreferences` (default view), and `localStorage` (`src/uiPrefs.js`, `src/chatNotify.js:20-40`).
- **No rule in `firestore.rules` contains any day count, hour count or working-day logic** (grep for `escalat|days|working` = 0 hits). All time thresholds are client-only, so a client-side setting is enough for them.

## 1. Approvals and time windows

| # | Parameter | Defined at | Value | Takes effect | In rules? | UI today | Natural home | Judg. |
|---|---|---|---|---|---|---|---|---|
| 1 | Close-request escalation | `src/approvalsInbox.js:6` `ESCALATION_DAYS` | 3 working days | `approvalsInbox.js:65-66`, `src/ownerQueue.js:24` (Portfolio "Waiting for you" turns red) | No. Rules let any eligible manager / Owner decide at any time; the 3 days only control who *sees* it | None | `config` | **A** |
| 2 | Working-day calendar | three separate implementations: `src/approvalsInbox.js:8-21` (local time), `src/loadHours.js:25-36` (UTC), `src/recurring.js:47-56` (UTC) | Mon–Fri only. **No public-holiday calendar** (stated in comments `approvalsInbox.js:2`, `loadHours.js:5`) | Escalation count (#1), hours spread per month, recurring "n-th working day" due dates | No | None | `config.holidays` (list of dates per year) | **A** |
| 3 | Rejected close request stays in Needs attention | `src/myWorkItems.js:3` `REJECTED_ITEM_DAYS` | 14 days | `myWorkItems.js:20` | No | None | `config` | **A** (low) |
| 4 | Rejected deadline request stays in Needs attention | `src/sentItems.js:5` `REJECTED_DEADLINE_DAYS` | 14 days | `sentItems.js:80` | No | None | `config` | **A** (low). Same policy as #3 in a second constant |
| 5 | Approved request stays in "Sent for approval" | `src/sentItems.js:4` `APPROVED_SENT_DAYS` | 7 days | `sentItems.js:33` | No | None | `config` | **A** (low) |
| 6 | Task "no update" (stale) | `src/managerInbox.js:9` `STALE_DAYS` | 7 days | `managerInbox.js:64`, `src/App.jsx:7493, 7618, 8870` | No | None | `config` | **A** |
| 7 | RAID "needs review" | `src/App.jsx:185` `RAID_REVIEW_STALE_DAYS` | > 7 days | `App.jsx:608, 10124, 10452, 10776, 10839`; label text hard-codes ">7 days" at `App.jsx:11091` | No | None | `config` | **A** |
| 8 | Decision review default | `src/App.jsx:124` `DECISION_REVIEW_DAYS` | 30 days after the decision date | `App.jsx:314, 3885, 3890, 3945` | No | Each decision's review date is editable; the default is not | `config` | **A** (low) |
| 9 | "Due soon / this week" window | literal `7` in 5 places: `src/App.jsx:358` (My Work), `:586` (RAID actions), `:7446` (Dashboard), `src/meetingLists.js:21`, `src/briefing.js:29` | rolling 7 days from today | lists "This week", "Due in the next 7 days" (`App.jsx:5707, 7568`) | No | None | one constant first, then `config` | **C** — duplicate ×5 is the finding |
| 10 | Weekly briefing | `src/App.jsx:125` (default 7 days), `:13300-13302` (options 3 / 7 / 14), `:284` + `:15378` (banner only on **Monday**), `src/briefing.js:125, 139` (table caps 15 / 10) | see left | Briefing modal and Monday banner | No | Look-back is a per-session select | `config` (briefing day) | **C** |
| 11 | Overdue definition | `src/taskStatus.js:11-20` | end date (local) before today and status Planned / In Progress; Submitted never overdue (comment: "P3-Q6, provisional") | everywhere (`isOverdueTask`) | No | None | code | **B** — feeds on-time / late scoring; one definition must hold for everyone |
| 12 | Deadline-change reason minimum | `src/App.jsx:2730` | 5 characters | Request deadline change form | No (rules only require a non-empty reject reason, `firestore.rules:780`) | None | code | **C** (trivial) |

## 2. Time zone, year and calendar

| # | Parameter | Defined at | Value | Takes effect | In rules? | UI | Home | Judg. |
|---|---|---|---|---|---|---|---|---|
| 13 | Vietnam offset | **4 copies**: `src/creditYears.js:8`, `src/excelColumns.js:5`, `src/loadHours.js:63`, `src/workStructure.js:45`; plus label `CREDIT_TZ = 'Asia/Ho_Chi_Minh'` `src/creditYearClose.js:9` (only stored as text at `:171`, never used to compute) | UTC+7 fixed | Credit year of a closed task (`vnYear`), Excel dates, current month for load, current year for sidebar | No | None | one shared constant; `config.timezone` only when a second workspace in another zone appears | **B** — closed credit years are frozen on this boundary; changing it rewrites history |
| 14 | Mixed "today" conventions | local browser time: `taskStatus.js:17`, `approvalsInbox.js:14-15`, `src/myRecord.js:16-20`, `App.jsx:236`; **UTC**: `App.jsx:241` (`toISODate`), `:276-282` (`addDays`), `:288-290` (`todayISODate`), `:8355`; VN fixed: #13; local year for a new project's `creditYear`: `App.jsx:1219, 7201` | three conventions | Before 07:00 Vietnam time `todayISODate()` returns yesterday (Monday-briefing dismissal key `App.jsx:15378`; default decision dates `:3885`) | No | — | code | **B** — a defect to fix in code, not a setting |
| 15 | Credit year attribution | `src/creditYears.js:15-25` | year of `approvedAt` in VN; no `approvedAt` → project `creditYear` | Credits, Effort, My record, year close | Year close docs are Owner-only (rules `creditYears/{year}` `firestore.rules:1525`) | Owner closes / reopens a year | code | **B** — HOD decision 25/11, scoring integrity |
| 16 | Fiscal year and quarters | `src/recurring.js:24-35, 116-119`, `src/myRecord.js:20` | calendar year; Q1 = Jan–Mar | Recurring generation, "This quarter" | No | None | `config.fiscalYearStartMonth` if ever needed | **C** — only matters if the company year stops being the calendar year |
| 17 | Valid year range | `src/workStructure.js:75` (2000–2100), `src/App.jsx:16558`; but `src/components/KeyResultsView.jsx:384` uses **min 2020** | inconsistent lower bound | Project Year, KR year inputs | Rules check `year` type only (not re-verified line by line) | — | code | **B** (validation; align the two) |
| 18 | "Operation has no credit from 2027" | `src/workStructure.js:84` (`>= 2027`); texts `src/App.jsx:16502, 16563, 16569` | year literal 2027 | Saving Kind = Operation with year ≥ 2027 sets pool to 0 | No | None | code | **B** — credit policy decided 30/11; text "coming in 2027" at `:16569` will go stale |

## 3. Capacity and workload

| # | Parameter | Defined at | Value | Takes effect | In rules? | UI | Home | Judg. |
|---|---|---|---|---|---|---|---|---|
| 19 | Default monthly capacity | `src/loadHours.js:10` `DEFAULT_CAPACITY_HOURS` | 150 h | `loadHours.js:100, 143`; `src/App.jsx:8307, 9647`; `DirectoryModal.tsx:232` | No | **Per-person override only** (People directory → `members/{uid}.capacityHours`). The default itself cannot be changed. Stale text: error message still says "(empty = 140)" at `loadHours.js:136` | `config.capacityHours` | **A** |
| 20 | Capacity override range | `src/loadHours.js:128`, `:136`, `src/data.ts:124` (3 copies) | integer 1–300 | People directory input, read normalisation | No (rules do not validate the field) | — | code | **B** (input validation) |
| 21 | Load bands by hours | `src/loadHours.js:101-102` | > 100 % overloaded, ≥ 80 % stretched | Team / Portfolio badge | No | None | `config` | **A** |
| 22 | Load bands by count | `src/loadHours.js:115-116`; **duplicated** as literals in `src/App.jsx:8361` (≥ 6) and `:8369` (≥ 2) | ≥ 6 open or ≥ 2 overdue = overloaded; ≥ 3 open = stretched | Badge (`personLevel`) and Team "signals" | No | None | `config` | **A** — change one and the badge and the signal disagree |
| 23 | Team signals | `src/App.jsx:8379` (project: > 30 % tasks overdue), `:8395` (work stream: ≥ 2 red or ≥ 3 amber + red) | see left | Team overview signals | No | None | `config` | **A** (low) |
| 24 | Portfolio health auto-rule | `src/App.jsx:8253-8254` | red if any overdue task or any red task; amber if any amber task or progress < 25 % | Portfolio card colour | No | None | `config` | **C** — "one overdue task = red" is strict for a 187-task project; ask HOD |
| 25 | Deadline heat-map / sparkline | `src/App.jsx:8313` (12 weeks), `:8349-8351` (3 / 8 / 15 items = medium / high / peak), `:8256` (8 weeks) | see left | Team overview | No | None | code | **C** |
| 26 | Progress weights and colours | `src/App.jsx:103` `STATUS_WEIGHT` **and** `src/taskStatus.js:4` `WEIGHT` (duplicate); colour bands 25 / 75 % at `App.jsx:5688, 6813` | In Progress = 0.5, Submitted = 0.5, Completed = 1 | % roll-up everywhere | No | None | code | **C** — duplicate definition |
| 27 | Hours spreading rule | `src/loadHours.js:44-59, 87-88` | even over Mon–Fri between start and end; an overdue open task counts all hours in the current month | Load this month | No | None | code | **C** — listed in `PROJECT_LOG.md` as a provisional choice waiting for HOD |

## 4. Roles and approval policy

| # | Parameter | Defined at | Value | Takes effect | In rules? | UI | Home | Judg. |
|---|---|---|---|---|---|---|---|---|
| 28 | Max Coordinators per project | `src/execRoleChange.js:105` `MAX_COORDINATORS`; **duplicated** as literal `< 2` at `src/App.jsx:16013` and in the toast text `:14358` | 2 | `execRoleChange.js:125`; Roles… dialog | **No** — rules only make `coordinatorUids` Owner-only (`firestore.rules:191, 488-494`); no size check | None | `config` | **C** — Owner-only action, client cap only; cheap to make a setting, but it was a deliberate HOD decision (25/11) |
| 29 | 1 PM + 1 Deputy per program, 1 Sub-PM per work stream | single fields `pmUid` / `deputyUid` / `leadUid`: `src/roleAssign.js:8`, `src/execRoleChange.js:17` | structural | Roles, approvals, rules | **Yes** — rules read these exact fields | Roles… | data model | **B** — tied to permissions |
| 30 | Approval policy | `src/closeFlow.js:57-106` (approver order Sub-PM → PM → Deputy → Owners; requester and PIC excluded; Owner may self-close) | see left | Submit / Approve / Reject | **Yes** (comments name the mirrored rule functions `eligibleApprover`, `closeFromOpen`, `canDecide`) | None | code + rules | **B** — tied to rules and to performance scoring |

## 5. Save path and size limits

| # | Parameter | Defined at | Value | In rules? | Judg. |
|---|---|---|---|---|---|
| 31 | Work streams per save transaction | `src/saveChunks.js:11` `MAX_WS_PER_CHUNK` | 8 | Derived from Firestore's 20 access calls per transaction | **B** — technical limit |
| 32 | Activity log cap | `src/storage-shim.ts:60` **and** `src/data.ts:46` (duplicate) | 500 | Yes, `firestore.rules:281, 289` (≤ 500) | **B** — must match rules |
| 33 | Text and list limits | project name ≤ 200 (`firestore.rules:232`); task name / title ≤ 500 (`:1052-1053`); activity description 2000 (`src/activityDoc.js:11`, rules `:1480`); Add-hoc note 2000 (`src/adhoc.js:28`, rules `:552`); KR check-ins 400, note 1000, id 64 (`src/keyResults.js:18-20`, rules `:1561, 1574, 1578, 1587`); Add-hoc list 60 items × 60 chars (`src/adhocLists.js:26-27`, client only); recurring template: name 200, start offset 0–60, est. hours 0–1000, working day 1–23, months after 1–12 (`src/recurring.js:63-66, 89-93`, client only); weight change log 200 (`src/App.jsx:6988`); year-close batch 450 (`src/creditYearsStore.ts:8`) | see left | Partly (listed) | **B** — document-size and rules guards |
| 34 | Reload / cache timers | `src/persistence.js:177` (reload on tab focus after 60 s); `src/components/SearchModal.tsx:18-19` (30 results, 60 s cache) | see left | No | **B** — performance tuning (Spark quota) |

## 6. Coaching and delivery

| # | Parameter | Defined at | Value | Takes effect | In rules? | UI | Home | Judg. |
|---|---|---|---|---|---|---|---|---|
| 35 | Coaching colour bands and minimum sample | `src/coaching.js:18-26` `ACTIVITY_THRESHOLDS` | delivery 85 / 70 %; cadence 7 / 14 days; blocker 3 / 7 days; risk 85 / 70 %; engagement 5 / 2; composite 80 / 65; min samples 3 | `coaching.js:60, 227-229, 244, 331-336`; `src/App.jsx:7800-7804, 7855, 7863, 7920-7924, 8079, 8159` | No | None | `config.coaching` | **A** — Owner-only coaching view; bands are a management judgment that will be tuned after onboarding |
| 36 | Composite formula | `src/coaching.js:27` (weights 40 / 30 / 20 / 10), `:267` (delivery = 0.6 actions + 0.4 tasks), `:77` (cadence curve), `:287` (engagement curve), `:92` (trend "flat" under max(2, 5 %)), `:292` (needs ≥ 2 dimensions), `:295` (5 flags), `:326` (top 3), `:65` (chart top 8) | see left | Coaching tab | No | None | code | **C** — formula; changing weights changes every past comparison. Keep in code unless HOD wants to tune |
| 37 | Coaching windows | `src/coaching.js:28` (actions 4 weeks, tasks 12 weeks); options `src/App.jsx:8110-8112` (2 / 4 / 8), `:8119-8121` (4 / 12 / 26) | see left | Coaching tab | No | Per-session select, not saved | user pref | **C** |
| 38 | Default deadline type | `src/coaching.js:17` | `hard` | `App.jsx:3394, 3447, 8331`; `coaching.js:177` | No | Per task editable | code | **C** |
| 39 | Work-stream difficulty multipliers | `src/App.jsx:110-115` `DIFFICULTY_PRESETS` | standard 1.0, complex 1.3, exploration 1.5, execution 1.0 | Coaching weighted delivery (`coaching.js:158`); picker `App.jsx:7893-7907` | No | Owner picks a preset per work stream; the multiplier values are fixed | `config` | **C** |
| 40 | On-time definition — **two different rules** | Coaching: `src/coaching.js:82-87` (date **submitted** for approval vs due date). Delivery / My record: `src/delivery.js:18-28` (date **approved**, `approvedAt`, vs due date), used by `src/myRecord.js:48` and the per-person delivery table | see left | Coaching vs My record / PM delivery table can disagree on the same task: a task submitted on time and approved late is "on time" in Coaching and "late" in My record | No | None | code | **B** — scoring integrity; align `delivery.js` with HOD ruling 27/11 Q3 ("compare the submit date with the due date") |

## 7. Credit

| # | Parameter | Defined at | Value | Takes effect | In rules? | UI | Home | Judg. |
|---|---|---|---|---|---|---|---|---|
| 41 | Default credit pool | `src/creditCalc.js:14` `DEFAULT_CREDIT_POINTS` | 100 cp | `creditCalc.js:95`; `src/App.jsx:1218, 3471, 7201, 15035, 16075, 16247, 16494, 16629` | Pool is an Owner-only project field (not re-verified line by line) | Per project in Project settings; default not editable | `config` | **C** — the Owner sets each pool anyway |
| 42 | Default Project Lead share | literal `10` in **7 places**: `src/creditCalc.js:109`; `src/App.jsx:1220, 15037, 16085, 16617, 16628, 16629` | 10 % | New project, import, settings, calculation fallback | No | Per project editable | one constant, then `config` | **C** — duplicate ×7 is the finding |
| 43 | Default contributor split | `src/creditCalc.js:76-83`; help text `src/App.jsx:2642` | PIC 100; 70 / 30; 70 / 15 / 15; 3+ contributors = manual | Task credit shares in auto mode | Rules: manual split Owner-only (`firestore.rules:970-978, 1051`); the 70 / 30 numbers are client-only | Owner can override per task (manual) | code | **B** — performance scoring; a change would silently re-split every open auto-mode task |
| 44 | Weight and lead rules | `src/creditCalc.js:26-46` (`effectiveWeights`), `:105-130` (lead earns pool × done / not-dropped) | HOD rulings 27/11 Q1–Q2 | Credits | Weights Owner-only (`firestore.rules:525-531, 689-691`) | Weights per node | code | **B** — scoring integrity |
| 45 | KR split rules | `src/keyResults.js:89` (shares total 100 ± 0.01), `:132-135, 142-153` (0.1 rounding, largest remainder), `:165-185` (suggestion weight = est. hours, else 1); default KR pool 0 `src/components/KeyResultsView.jsx:43` | see left | KR credit | `keyResults` + `private/split` Owner-controlled (`firestore.rules:1555-1588, 1623-1633`) | Owner edits and locks each split | code | **B** — scoring integrity; the suggestion is already editable before locking |

## 8. Recurring tasks

| # | Parameter | Defined at | Value | UI | Judg. |
|---|---|---|---|---|---|
| 46 | Due-date behaviour not covered by the template | `src/recurring.js:80-82` (a due date on Sat / Sun moves to Monday); `:120` and `src/components/RecurringModal.jsx:28, 38` (default start = 7 days before due); `:99-110` (looks at last year + this year) | see left | Frequency, due rule, start offset, est. hours **are** editable per template (Operation project → Recurring). Weekend roll and Mon–Fri are not; holidays (Tet) are ignored (see #2) | **C** — covered by #2 once a holiday list exists |

## 9. Auth, tenancy, URLs

| # | Parameter | Defined at | Value | In rules? | UI | Judg. |
|---|---|---|---|---|---|---|
| 47 | Allowed email domain | `src/firebase.ts:26` (env `VITE_ALLOWED_DOMAIN`, default `smartosc.com`), used `src/auth.tsx:32`; **hard-coded again** in `src/directory.js:120` (regex ignores the env var) and placeholders `src/App.jsx:16738, 16824`, `DirectoryModal.tsx:138` | `smartosc.com` | **Yes**, `firestore.rules:33, 93` (regex) + Google sign-in only | None | **B** — tied to rules; 4 copies |
| 48 | Workspace id | `src/storage-shim.ts:53`, `src/data.ts:33`, `src/creditYearsStore.ts:7`, `src/keyResultsStore.ts:9` (4 copies) | `'main'` | **Yes** — `workspace == 'main'` and literal `workspaces/main/...` paths (`firestore.rules:112-124, 168, 174, 206, 274, 1643`); only v2 sub-collections use `{wid}` | None | **B** — tenancy; note the "multi-workspace ready" decision is only half done |
| 49 | Production URL in Chat cards | `src/chatNotify.js:58, 127` default `appBaseUrl = 'https://af-mpt.vercel.app'`; **no caller passes `appBaseUrl`** (grep in `App.jsx` = 0), so action cards always link to this literal, while task cards use `window.location.origin` (`src/App.jsx:3188, 14180, 14523`) | see left | No | None | **B** — fix in code (use the origin everywhere); otherwise links break on the planned move to company hosting |
| 50 | Firebase project | `src/firebase.ts:6-13` (env vars), `.env.example` | deployment config | — | — | **B** |
| 51 | Chat webhook | prefix `src/chatNotify.js:7`; URL per project in Project settings (`src/App.jsx:16095-16117, 16521, 17080`, with "Send test") | per project | Project field (Owner-only settings in the UI) | **Yes, exists** | **B** (prefix is a safety check) |
| 52 | Gmail compose link | `src/App.jsx:1310-1318` | `https://mail.google.com/mail/?view=cm…` | — | — | **B** |
| 53 | Owner identity | no email or uid in code (`hattt4` appears only in comments `src/App.jsx:806, 812, 16268`). Owner = `workspaces/main.ownerUids` / `workspaceOwner` | data | **Yes** (`firestore.rules:73-99`) | Transfer is locked in the app; adding a second Owner needs a script / Console (CLAUDE.md) | **C** — permission-critical, but it is an operational change that today cannot be done in the UI |

## 10. Notifications

| # | Parameter | Defined at | Value | UI | Judg. |
|---|---|---|---|---|---|
| 54 | Which events post a Chat card | Always, when the project has a webhook: close request submitted / reassigned / rejected (`src/App.jsx:14176-14212`), new blocker (`:14517-14525`). Opt-in per post: new action (`:3144, 4838, 14783`; checkbox `:4307, 4477`), action comment (`:9200, 9340`). **Not sent**: approval, escalation after 3 days (no backend, so nothing fires on a timer), deadline requests, RAID | fixed in code | The only switch is to remove the webhook (all or nothing) | **A** — per-project event toggles in Project settings (project field, Owner-only) |
| 55 | "Notify chat" checkbox memory | `src/chatNotify.js:20-40` (`localStorage`, default off) | per user, per project, per browser | checkbox | **B** — already a user preference |

## 11. Locale and lists

| # | Parameter | Defined at | Value | Judg. |
|---|---|---|---|---|
| 56 | Date formats, week start, language | `en-US`: `src/App.jsx:238-240, 11992`, `src/components/GanttView.tsx:464, 484, 730`; `en-GB`: `src/chatNotify.js:140, 345, 352`, `src/App.jsx:1605`. Week starts Monday: `App.jsx:8315`, `GanttView.tsx:481`. UI language English only (`index.html` `lang="en"`). No currency anywhere | mixed US ("Dec 3, 2026") in app and UK ("3 Dec 2026") in Chat cards | **C** — pick one format in code; not a setting for a single-country team |
| 57 | Hard-coded lists next to this slice | Department functions P-01…P-18 `src/workStructure.js:4-33`; contributor departments `src/App.jsx:131` (8 names) vs Add-hoc departments `src/adhocLists.js:9-13` (11 names, Owner-editable) — two department lists that differ | see left | **C** — belongs to the lists slice; noted because only one of the two department lists is editable |

## 12. Duplicates (same value defined more than once)

| Value | Copies |
|---|---|
| Working-day (Mon–Fri) logic | `approvalsInbox.js:8`, `loadHours.js:25`, `recurring.js:47` — two use UTC, one local time |
| UTC+7 | `creditYears.js:8`, `excelColumns.js:5`, `loadHours.js:63`, `workStructure.js:45` |
| 7-day "due soon" | `App.jsx:358, 586, 7446`, `meetingLists.js:21`, `briefing.js:29` |
| 14-day rejected item | `myWorkItems.js:3`, `sentItems.js:5` |
| Overload 6 / 2 | `loadHours.js:115`, `App.jsx:8361, 8369` |
| Max Coordinators 2 | `execRoleChange.js:105`, `App.jsx:16013`, text `:14358` |
| Lead share 10 % | `creditCalc.js:109`, `App.jsx:1220, 15037, 16085, 16617, 16628, 16629` |
| Status weights | `App.jsx:103`, `taskStatus.js:4` |
| Activity cap 500 | `storage-shim.ts:60`, `data.ts:46`, rules `:281, 289` |
| Capacity range 1–300 | `loadHours.js:128, 136`, `data.ts:124` |
| Domain `smartosc.com` | `firebase.ts:26`, `directory.js:120`, rules `:33, 93` |
| Workspace `'main'` | `storage-shim.ts:53`, `data.ts:33`, `creditYearsStore.ts:7`, `keyResultsStore.ts:9`, rules |
| `DAY_MS` | redefined in 9 modules (`briefing`, `coaching`, `delivery`, `followUps`, `loadHours`, `managerInbox`, `meetingLists`, `myWorkItems`, `sentItems`) — harmless, listed for completeness |

## 13. Not verified

- Exact rule lines that make project `creditPoints`, `creditYear`, `projectLeadShare`, `googleChatWebhook` Owner-only on v2 projects (the project `update` rule at `firestore.rules:244-262` was not read line by line).
- Rules validation of `year` beyond type (item 17).
- That the rules functions named in `closeFlow.js` comments match the client mirror exactly (items 1, 30) — taken from the code comments and the absence of any day logic in rules.
- `src/components/Walkthrough/` and `src/glossary.js` were only grepped for the numeric values (no hits for "3 working days", "14 days", "150"); wording was not read in full.
- `scripts/` were not opened (out of scope by instruction).

## 14. Suggested order if the "A" items are implemented

1. One `config.operating` map on `workspaces/main` (Owner-only already, no rules change), read once at boot like `adhocLists`, with the code constants as fallbacks.
2. First settings: holiday list (#2), default capacity (#19), escalation days (#1), stale days (#6, #7), load bands (#21, #22).
3. Then: Chat event toggles per project (#54), coaching bands (#35), the three "keep N days" values (#3–#5), decision review default (#8), team signals (#23).
4. Before any of this: collapse the duplicates in section 12 to one definition each, and fix the stale "140" message (#19) and the two on-time rules (#40).
