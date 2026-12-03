# AF-MPT audit — slice 3: data scope of every view and report

Read-only audit of the working tree on branch `docs/status-after-104` (HEAD `b585913`), 03/12/2026.
All line numbers are `src/App.jsx` unless another file is named. Nothing in the repo was changed.

Method: every claim below was checked by reading the cited code. Items I did not read far enough to be sure of are listed in section 8 ("Not verified").

---

## 1. Summary

1. There is **no Owner-adjustable scope setting anywhere**. What each view covers (which projects, closed or not, which year, which statuses, which people) is decided in code, view by view. The only Owner-editable workspace configuration that exists is the Add-hoc lists (`workspaces/main.config.adhocLists`, `src/adhocLists.js:2`, App.jsx:13380, 15751). That is the natural precedent for a "view scope" config.
2. `src/scope.js` is **not** a general scope abstraction. It is only the *program / work stream* filter inside one project. Project set, closed / active, kind, year, statuses and people are not in it.
3. "Closed projects in or out" is decided by **which variable App() passes to the view**: `activeProjects` (loaded, not closed), `projects` (whatever is loaded), or `projects` after a forced full load. Three groups of views result, and the middle group gives **different numbers depending on what was opened this session**.
4. Year handling is different on almost every report: Credits has a year selector, Dashboard is fixed to the current year, Coaching uses rolling weeks, Team and Coaching show lifetime credit, Key Results offers a fixed 4-year window.
5. Kind (`change` / `operation`) is used only for sidebar grouping and for hiding credit controls inside a project. No report filters or splits by kind, and the Credits report still computes credit for Operation projects.
6. Almost no user filter persists. Persisted: My Work view mode, Plan sub-view, program scope per project, sidebar hidden, landing view. Everything else resets on reload or on leaving the page.

---

## 2. How the project set is built (the mechanism behind "closed included?")

| Variable | Definition | Evidence |
|---|---|---|
| `meta.projectIds` | Projects the user can list, **soft-deleted removed** by the shim | `src/storage-shim.ts:145`, `:599-603`, `:638` |
| `meta.closedIds` | Ids with `lifecycle === 'closed'` | `src/storage-shim.ts:598-602` |
| `projects` | Projects **loaded in memory**. At start = all minus closed, plus the current one and a deep-linked one | 13478-13487, `src/workStructure.js:94-97` (`bootIds`) |
| `activeProjects` | `projects` filtered to not closed | 13587 |
| `activeIds` / `closedIds` | From `meta.projectIds`; a loaded project's own state wins | 13590-13592 |
| `ensureAllLoaded()` | Loads every id still missing | 13637-13647 |

Soft-deleted projects (`deletedAt`) never reach any view: the shim drops them from the list and `loadProject` returns null. Verified in the shim only; no view filters on `deletedAt` itself (one defensive check in `src/keyResults.js:177`).

**Who forces a full load (closed projects included):**

| Trigger | Who | Evidence |
|---|---|---|
| Opening Credits, Coaching (`activity`), Team (`team-overview`) | Owner only | 13651-13653, `NEEDS_ALL_VIEWS` `src/workStructure.js:89-90` |
| Activity log modal | Owner | 13655 |
| Opening the "My record" section in My Work | Anyone | 13656, 12605 |
| New project… (copy source list) | Owner | 15644 |
| Key Results "Suggest split" | Owner | `src/components/KeyResultsView.jsx:207` |
| Backup JSON, Restore JSON, Close credit year | Owner | 15177, 15195, 12681 |
| Clicking a closed project in the sidebar | Anyone (that one project) | 14878 |

Portfolio is deliberately **not** in the list (`src/workStructure.js:87`).

The background load uses `skipFailed: true` (13652): a closed project whose load fails is silently left out of Credits / Coaching / Team totals. This is the known debt "M4" in `docs/PROJECT_LOG.md`.

---

## 3. Per-view findings

Legend for "Projects": **A** = `activeProjects` (loaded, not closed) · **L** = `projects` as loaded (closed ones only if opened this session — unstable) · **ALL** = every project after forced load · **1** = the selected project only.

### 3.1 My Work (`MyWorkView`, 11859; data `computeMyWork` 355, `computeMyRaid` 574)

| Aspect | Finding | Evidence |
|---|---|---|
| Projects | **A**. Closed projects leave My Work | 15428, comment 13586 |
| Kind | Not looked at | — |
| Time | Buckets today / next 7 days / later by task `end`, action `dueDate`, mitigation `due`. No period selector | 356-358, 410-420 |
| Statuses | Tasks: Dropped, Completed, Submitted skipped. Actions: Done / Cancelled / Dropped skipped. Sub-tasks and mitigations: Done skipped. Decisions: follow-up Done skipped | 405, 479, 462, 506, 534 |
| Overdue | Shared `isOverdueTask` for tasks; own date compare for actions / mitigations | 242, 409, 485 |
| People | Only me (directory-aware `isMe`); View as = the impersonated name, read-only | 378-380 |
| Manager sections | `managerInbox`, `approvalBuckets`, `recentlyApprovedSent`, `pendingDeadlineSent`, `coordinatorFollowUps` — all over **A**, v2 projects only | 11877-11888 |
| User filters | Today / week / later tabs (not persisted); "By project" vs "By urgency" mode | 11901-11902, 11907 |
| Persisted | View mode: `localStorage['myWorkViewMode']`, per browser, **not** per user | 11907-11915 |
| Fixed windows | Approved items stay 7 days; rejections 14 days; escalation 3 working days; stale 7 days | `src/sentItems.js:4-5`, `src/approvalsInbox.js:6`, `src/managerInbox.js:9` |

Credit line in My Work (`myWork.credit`, 542-550, shown 12205): lifetime, live, over **A** only, no year, no kind check.

### 3.2 My record (inside My Work; `MyRecordSection` 11685; `src/myRecord.js`)

| Aspect | Finding | Evidence |
|---|---|---|
| Projects | `allProjects || projects` = **L** until the section is opened, then **ALL** | 12605, 13656 |
| Closed work period | Select: This month / Last month / This quarter / This year / Last year. Driven by `approvedAt` (local time); no date → project `creditYear`, shown only for whole-year periods | `src/myRecord.js:10-25`, `:56-63` |
| Statuses | Completed and Dropped, where I am PIC or contributor | `src/myRecord.js:49-52` |
| On time / late | `closeTiming`: **approval date** vs planned end | `src/delivery.js:19-29` |
| Credit year | Select from data years + closed years; closed year reads the frozen snapshot | 11700-11712 |
| Persisted | No (period resets to This month, year to current) | 11687, 11701 |
| Columns | Fixed; copy as TSV | `src/myRecord.js:107` |

The count badge on the collapsed section header is computed before closed projects are loaded, so it can change after the section is opened (12605 + 11758 `count={closed.rows.length}`).

### 3.3 Portfolio (`PortfolioView` 8631; `computePortfolioMetrics` 8228) — Owner only

| Aspect | Finding | Evidence |
|---|---|---|
| Projects | **A**; no forced load | 15527 |
| Kind | Change and Operation mixed, including previous-year Operation projects that are not closed | no kind test in 8228-8442 |
| Health card | Red if **any** overdue task or any red health; amber if any amber or progress < 25 %. Health counts skip Dropped and Completed (Submitted counted) | 8234-8255 |
| Sparkline | 8 weeks, % Completed of tasks due by each week, by `end` | 8256-8270 |
| Workload | Shared `personWorkload` (open = Planned + In Progress; Submitted apart); people with only actions left out | 8289-8299, `src/workload.js` |
| Hours | Current month (VN), shared `personHours`; capacity per person from People directory, default 150 | 8302-8309, `src/loadHours.js:10` |
| Peak calendar | Next 12 weeks; open tasks by `end`; actions not Done / Cancelled (**Dropped actions still counted**) | 8311-8356, 8339 |
| Signals | Overload ≥ 6 open or ≥ 2 overdue; project > 30 % overdue; peak week ≥ 15 | 8361-8421 |
| Waiting for you | `ownerQueue` over **A**: close requests, deadline changes, RAID activation | 8603, `src/ownerQueue.js` |
| User filters | None. Nothing persisted | — |

### 3.4 Dashboard (`DashboardView` 7436) — project tab

| Aspect | Finding | Evidence |
|---|---|---|
| Projects | **1**, narrowed by the header scope (program / my work stream) | 7437-7442 |
| Stats | `rollup`: Dropped out of the total; "In progress" **includes Submitted**, and Submitted is shown again as "Awaiting approval" | 723-736, 7443, 7457, 7495-7497 |
| By person | Owner, or the manager of the scope shown. `personDelivery`; closed on time / late **for the current calendar year only**, no selector | 7451-7456, 7515, `src/delivery.js:48` |
| Due this week / overdue / stale | Planned + In Progress only; stale = 7 days | 7460-7465, 7485-7491 |
| User filters | Only the header scope. Persisted per project per browser (`afmpt.scope.<pid>`) | 15338-15342, `src/uiPrefs.js:78-92` |
| All projects mode | Shows a "Choose a project" list (active ids) instead | 15571-15573 |

### 3.5 Plan — Mind map / Outline / Gantt

| Aspect | Finding | Evidence |
|---|---|---|
| Projects | **1** + header scope. All-projects Gantt: `activeIds` | 15487-15489, 15569 |
| Statuses | Every status is always shown; Dropped is faded / struck through. No "hide done / hide dropped" switch | 6762-6806, `src/components/GanttView.tsx:371`, `:632` |
| Group progress | Same formula as `rollup` (Dropped out) | `src/ganttRows.js:35-37`, `src/navModel.js:25-31` |
| User filters | Outline: text search. Gantt: zoom. Collapse state. None persisted | 6878, `GanttView.tsx:175`, `:76` |
| Persisted | Only which sub-view (Mind map / Outline / Gantt), per browser | `src/uiPrefs.js:54-66` |
| Credit controls | Hidden when the project is Operation | 7187-7192, 7281, 7340 |

### 3.6 Actions (`ActionItemsView` 4756) and Decisions (`DecisionsView` 4143)

| Aspect | Finding | Evidence |
|---|---|---|
| Projects | **1** + header scope (`actionInScope`, `decisionInScope`) | 4792, 4173 |
| Statuses | All shown by default; status filter optional | 4794, 4174 |
| Out of scope | Actions without a related task show only under "All programs" | `src/scope.js:62-69` |
| User filters | Actions: PIC, status, priority, text, grouped / flat. Decisions: status, related task, text. None persisted | 4761-4765, 4153-4155 |
| Tab counts | Open items in scope (`scopedCounts`) | `src/scope.js:82-91` |
| Export | Actions has its own Excel and OpenProject export | 4923, 5219 |

**All projects mode** (sidebar "All projects", `AppSidebar.jsx:72`): Actions and Decisions use `AggregationView` over `Object.values(projects)` = **L** (5272-5277, 15493-15494). Filters there: project, PIC, status, date from / to, text (5265-5270); not persisted.

### 3.7 RAID (`RaidRegisterView` 10683)

| Aspect | Finding | Evidence |
|---|---|---|
| Projects | Current project, or **L** in All-projects mode | 15498-15499, 10692 |
| Scope | Header program scope; then one program picked at a time | 10694, 10685 |
| Statuses | Default filter **Active** (hides Closed / Resolved / Accepted); Draft only to its creator; PendingApproval to creator, Owner, program managers | 10687, 10733-10751 |
| User filters | Program, type, status (Active / Closed / All). Not persisted | 10685-10687 |
| Sort | Fixed: pending first, then risk level, then newest | 10752-10757 |

### 3.8 Team (`TeamOverviewView` 9694; `computeTeamOverview` 9618) — Owner only

| Aspect | Finding | Evidence |
|---|---|---|
| Projects | **ALL** (forced load) | 15555-15557, 13652 |
| People | Roster = **active** directory people + names that match nobody. A deactivated person is dropped from the list | 955-966, `src/directory.js:19`, `:99-101` |
| Owned / overdue | `personWorkload`; "overdue" = overdue tasks **plus** overdue actions | 9627-9632 |
| Actions open | From `computeMyWork` over ALL (actions, sub-tasks, mitigations) | 9625-9628 |
| Hours | Current month only, VN time | 9620 |
| Credit | Lifetime, live, every project, labelled "(all years)" | 9635, 9676 |
| User filters | Sort only (overdue, name, tasks, credit, activity). Not persisted | 9696 |
| Export | Excel, fixed columns | 9741-9757 |

### 3.9 Coaching (`ActivityDashboardView` 8047; `src/coaching.js`) — Owner only

| Aspect | Finding | Evidence |
|---|---|---|
| Projects | **ALL**, change and operation mixed | 15520, `src/coaching.js:118` |
| Time | Rolling windows ending today: actions 2 / 4 / 8 weeks, tasks 4 / 12 / 26 weeks. Driven by action `dueDate` or `completedAt`, task `end` | 8056-8057, 8110-8125, `src/coaching.js:122-124`, `:158` |
| On time | Task: **hand-in date** (submitted for approval) vs `end`; Submitted not rated; open and past due = late. Dropped excluded | `src/coaching.js:74-79`, `:159-172` |
| People | Anyone who appears as PIC, update author, resolver or decider — deactivated people included | `src/coaching.js:99-115` |
| Credit column | Lifetime, **live** (frozen year snapshots not used) | 8064 |
| User filters | Two windows + sort. Not persisted (comment says so) | 8052-8058 |
| Thresholds | Constants in code | `src/coaching.js:17-27` |

### 3.10 Activity log (`ActivityLogModal` 7984) — Owner only

| Aspect | Finding | Evidence |
|---|---|---|
| Projects | **ALL** (`meta.projectIds`) | 13655, 15624 |
| Time | All time, but **only the 500 newest events per project** | 8024, `src/storage-shim.ts:60`, `:657` |
| User filters | Project, person (text), type, from / to, text. Not persisted | 7986, `src/activityFilter.js` |

### 3.11 Credits (`CreditReportView` 12614) and Effort (`EffortReportSection` 13111) — Owner only

| Aspect | Finding | Evidence |
|---|---|---|
| Projects | **ALL**; closed projects stay in | 15543, 13652, banner text 15483 |
| Kind | **No kind filter**: `computeWorkspaceCredits` runs `computeProjectCredits` on every project; a project with no `creditPoints` gets the default 100 | 692-712, `src/creditCalc.js:14`, `:95` |
| Time | Year selector (years found in data + closed years) and "Lifetime". Year of a task = `approvedAt` in VN time, else project `creditYear` | 12628-12630, `src/creditYears.js:21-25` |
| Statuses | Completed = earned; Planned / In Progress / Submitted = projected, **only in the current year and Lifetime**; Dropped out | `src/creditYears.js:10`, `:40-72` |
| Frozen years | A closed credit year reads its snapshot; Lifetime = frozen years + live open years | 12667-12675 |
| "Unallocated" box | Only projects that are not closed | 12677-12680 |
| Effort | Same rows as Credits; by person / by project; "show remaining" toggle | 13112-13115, `src/effortReport.js` |
| User filters | Year, sort, selected person, Effort axis and remaining. Not persisted | 12630-12632, 13112-13113 |
| Export | Excel, 3 sheets, fixed columns | 12828-12876 |

### 3.12 Key Results (`src/components/KeyResultsView.jsx`)

| Aspect | Finding | Evidence |
|---|---|---|
| Data | `keyResults` collection, not project trees | `KeyResultsView.jsx:12` |
| Year | Selector with a **fixed list: this year − 2 … this year + 1** | `KeyResultsView.jsx:145`, `:581-583` |
| Archived | Hidden; Owner has a "Show archived" checkbox (not persisted) | `KeyResultsView.jsx:77`, `:144` |
| Suggest split | **ALL** projects, then only Operation projects whose `year` equals the KR year, Completed tasks only, **close date not checked** | `src/keyResults.js:162-183` |

### 3.13 Add-hoc review (`src/components/AdhocReviewModal.jsx`, `adhocReview` in `src/adhoc.js:73`)

| Aspect | Finding | Evidence |
|---|---|---|
| Projects | **1**, Operation only, Add-hoc programs only; closed project allowed | `src/adhoc.js:183-190`, 15663-15665 |
| Time | The whole project (= its year); no period filter | `src/adhoc.js:81-111` |
| Statuses | Dropped out; on time by **hand-in date** (same rule as Coaching) | `src/adhoc.js:84`, `:92-95` |
| Who | Owner, or PM / Deputy of the Add-hoc program | `src/adhoc.js:187-190` |

### 3.14 Weekly Briefing (`BriefingDialog` 13242; `src/briefing.js`)

| Aspect | Finding | Evidence |
|---|---|---|
| Projects | **A**; selector: All projects or one project, then program scope | 15867, 13244-13245, 13296-13305 |
| Time | Look-back 3 / 7 / 14 days. Completed tasks by `approvedAt`, **else planned `end`** | 13306-13310, `src/briefing.js:63-66` |
| Statuses | Overdue = Planned + In Progress; every unresolved blocker regardless of age | `src/briefing.js:12`, `:50-55` |
| Persisted | No. Opens on the current project and scope | 13243-13245 |

### 3.15 Meeting mode (`MeetingMode` 5556) and Minutes (`MeetingExportDialog` 6212)

| Aspect | Finding | Evidence |
|---|---|---|
| Meeting mode projects | **A**; toggle This project / All projects; "This project" follows the header scope | 15782, 5566-5574 |
| Meeting mode content | Overdue and due in 7 days (`meetingTaskLists`), open blockers, open actions (first 8), decisions (first 5; the date range props are never passed, so all decisions qualify) | 5627, 5647-5655, 15781-15789 |
| Meeting mode health | Counts every task that is not Dropped, **Completed included** | 5640-5646 |
| Minutes projects | **A**; project checkboxes; default = current project | 15771-15772, 6216 |
| Minutes time | From / to dates, default last 7 days. Updates by timestamp, decisions by `date`, actions by creation time | 6214-6215, 5837-5852 |
| Minutes scope | The header scope only pre-fills the project and attendees. **The content is the whole project**, not the program | `src/minutesDefaults.js:16-21`, 5820-5852 |
| Persisted | No | — |

### 3.16 Search (`src/components/SearchModal.tsx`)

| Aspect | Finding | Evidence |
|---|---|---|
| Projects | **L** (`Object.values(projects)`), cached for a while | 15689, `SearchModal.tsx:36-40`, `:71-90` |
| Content | Project names, task name / PIC / deliverables / dependencies, legacy check-ins. **Not** updates, actions, decisions, RAID | `SearchModal.tsx:98-150` |
| Statuses | All | — |
| Filters | None | — |

### 3.17 Export Excel, Backup JSON

| Export | Scope | Evidence |
|---|---|---|
| Export Excel (⋯ menu) | **1** + header scope; every status; one sheet, fixed columns (14 template columns + 6 extra) | 15166-15175, 1258-1286, `src/excelColumns.js:18-32` |
| Backup JSON | **ALL** projects + activity (500 newest per project); Owner only | 15176-15191 |
| Team Excel, Credits Excel, Actions Excel | Fixed columns | 9741, 12828, 4923 |

### 3.18 Sidebar project list (`src/navModel.js`, `AppSidebar.jsx`)

| Aspect | Finding | Evidence |
|---|---|---|
| Groups | CHANGE; OPERATION (current year and later); "Previous years (n)"; "Closed projects (n)" | `src/workStructure.js:54-74`, `AppSidebar.jsx:76-99` |
| Dot | Red if a red-health open task, or **≥ 20 %** of open tasks overdue; amber if any overdue or amber | `src/navModel.js:37-49` |
| % | Same as `rollup` | `src/navModel.js:25-31` |
| Persisted | Sidebar hidden (per browser). The open / closed state of "Previous years" and "Closed projects" is not | `src/uiPrefs.js:68-75`, `AppSidebar.jsx:27-28` |
| Order | Fixed (the order of `meta.projectIds`) | `src/workStructure.js:56-62` |

### 3.19 Google Chat cards

Triggers are fixed in code: new action, action update from My Work, close submitted / rejected / reassigned, new blocker (3146, 4840, 9347, 14209, 14520, 14785). One webhook per project (Project settings). The "notify" tick is remembered per project per browser (`src/chatNotify.js:20-31`). No Owner switch for which events post.

---

## 4. Matrix

| View | Projects | Closed projects | Kind | Period | Statuses counted | User filters | Persisted |
|---|---|---|---|---|---|---|---|
| My Work | A | No | mixed | today / 7 d / later | open only (no Submitted) | bucket tabs, mode | mode only (browser) |
| My record | L → ALL on open | Yes after open | mixed | 5 presets; credit year select | Completed + Dropped | period, year | no |
| Portfolio | A | No | mixed | now; 8 wk back; 12 wk ahead | open; Submitted apart | none | — |
| Waiting for you | A | No | mixed | now | Submitted, pending requests | show all | no |
| Dashboard | 1 + scope | if selected | n/a | now; closed = current year | Dropped out; Submitted in "In progress" | scope | scope (browser) |
| Mind map / Outline / Gantt | 1 + scope | if selected | n/a | all | all, Dropped faded | text, zoom, collapse | sub-view only |
| All-projects Gantt | active ids | No | mixed | all | all | collapse, zoom | no |
| Actions / Decisions | 1 + scope | if selected | n/a | all | all | PIC, status, priority, text | no |
| Actions / Decisions (All projects) | **L** | **only if loaded** | mixed | date from / to | all | project, PIC, status, dates, text | no |
| RAID | 1 or **L** | **only if loaded** (All mode) | mixed | all | default Active | program, type, status | no |
| Team | ALL | Yes | mixed | now; hours this month; credit lifetime | open; Submitted apart | sort | no |
| Coaching | ALL | Yes | mixed | rolling weeks | Dropped out; Submitted unrated | 2 windows, sort | no |
| Activity log | ALL | Yes | mixed | newest 500 / project | — | project, person, type, dates, text | no |
| Credits | ALL | Yes | **mixed, no filter** | year select + Lifetime | Completed earned; open projected (current year) | year, sort | no |
| Effort | ALL | Yes | mixed | same as Credits | same | axis, remaining | no |
| Key Results | KR docs | — | Operation only for split | year select (−2 … +1) | archived hidden | year, archived | no |
| Add-hoc review | 1 (Operation) | if selected | operation | whole project | Dropped out | none | — |
| Weekly Briefing | A | No | mixed | 3 / 7 / 14 days | open; Completed in window | project, scope, window | no |
| Meeting mode | A | No | mixed | now + 7 days | open | this / all projects | no |
| Minutes | A | No | mixed | from / to | all in range | projects, dates, attendees | no |
| Search | **L** | **only if loaded** | mixed | all | all | text | no |
| Export Excel | 1 + scope | if selected | n/a | all | all | scope | — |
| Backup JSON | ALL | Yes | all | all | all | none | — |
| Sidebar | ids from meta | listed, collapsed | **split** | Operation by year | — | collapse | hidden flag only |

---

## 5. Inconsistencies (same question, different answer)

| # | Question | View A | View B | Effect |
|---|---|---|---|---|
| I1 | Is a task "on time"? | Dashboard by person, My record, Effort: **approval date** vs end (`src/delivery.js:19-29`) | Coaching, Add-hoc review: **hand-in date** vs end (`src/coaching.js:74-79`, `src/adhoc.js:92-95`) | A task handed in on time but approved late is "late" on Dashboard / My record and "on time" on Coaching. HOD decision Q3 (27/11) says not to penalise slow approval; only Coaching and Add-hoc follow it |
| I2 | Is a project red? | Sidebar dot: red only at ≥ 20 % overdue (`src/navModel.js:44-45`) | Portfolio card: red at **any** overdue (8253); Minutes emoji: red at any overdue (5881, 6100) | The same project can be amber in the sidebar and red on Portfolio |
| I3 | Health counts | Portfolio skips Completed and Dropped (8236) | Meeting mode skips only Dropped (5641-5645); Portfolio work-stream signal skips only Dropped (8389-8393) | Green count is inflated by finished tasks in Meeting mode |
| I4 | Which projects in a cross-project list? | All-projects Gantt, Portfolio, My Work: active only (15569, 15527, 15428) | All-projects Actions / Decisions / RAID, Search: whatever is loaded (15493-15499, 15689) | Closed-project items appear in All-projects Actions / RAID / Search **only after** that project, or Credits / Coaching / Team, was opened in the session |
| I5 | A person's open actions | My Work (and View as): active projects (15428) | Team: all projects incl. closed (15557, 9625-9628) | Closing a project only requires no open *task* (`src/projectLifecycle.js:20-24`); its open actions and mitigations keep counting on Team but vanish from the person's My Work |
| I6 | "Overdue" per person | Portfolio workload: overdue tasks (8296) | Team: overdue tasks **+ overdue actions** under one label (9631) | Different number for the same person |
| I7 | Who is on the people list? | Team: active directory people only (955-966) | Portfolio workload, Coaching, Credits, Effort: anyone named on a task | A deactivated person with open tasks is invisible on Team (and in its "Overdue across team" total) but present on Portfolio |
| I8 | Lifetime credit of a person | Credits "Lifetime": frozen snapshots for closed years + live (12673-12675) | Coaching column and Team "(all years)": fully live (8064, 9635); My Work line: live, **active projects only** (542, 15428) | After a year is closed, three different lifetime figures are possible |
| I9 | Does Operation work carry credit? | Task panel / Outline hide credit for Operation (3424, 3452, 7187-7192, 7281) | Credits / Effort / My record / Team / Coaching compute it for every project (692-712), default pool 100 when unset (`src/creditCalc.js:95`) | Operation projects of 2026 can add credit rows to reports. From 2027 the pool is forced to 0 only when Kind / Year is saved in settings (`src/workStructure.js:79-86`) |
| I10 | Which year does a closed task belong to? | Credits: `approvedAt` year (VN) (`src/creditYears.js:21-25`) | KR split suggestion: the Operation project's `year`, close date ignored (`src/keyResults.js:162-164`, `:177`); Dashboard: local-time year (`src/delivery.js:48`, 7515) | A 2026 Operation task approved in January 2027 counts for KR 2026 and for credit 2027 |
| I11 | Completed task with no close date | Credits: project `creditYear` (`src/creditYears.js:24`) | Briefing: planned end date (`src/briefing.js:64-65`); Dashboard / Coaching: not rated | Only matters for tasks closed before P3.1 |
| I12 | Is an action "open"? | Most places: not Done / Cancelled / Dropped (`src/scope.js:79`, `src/workload.js:8`, 479, 5650) | Portfolio peak calendar: not Done / Cancelled (8339) | A Dropped action with a due date still counts as a deadline |
| I13 | Is Submitted "open"? | Workload, My Work, overdue: no (`src/taskStatus.js:2`) | Credits projected, close-project check, Minutes attendee defaults: yes (`src/creditYears.js:10`, `src/projectLifecycle.js:4`, `src/minutesDefaults.js:6`); Dashboard "In progress" includes it (729) | Mostly intended, but the Dashboard shows the same Submitted tasks in two cards |
| I14 | Does the program scope apply? | Meeting mode, Briefing, Export Excel: yes (5568-5573, `src/briefing.js:112-120`, 15168-15172) | Minutes: no, whole project (5820-5852) | A PM scoped to one program gets minutes for the whole project |
| I15 | Year list offered | Credits / My record: years found in data (12628, 11700) | Key Results: fixed this year − 2 … + 1 (`KeyResultsView.jsx:145`) | In 2029 the 2026 key results cannot be selected |
| I16 | Capacity default text | Code default 150 (`src/loadHours.js:10`) | Validation message says "empty = 140" (`src/loadHours.js:136`) | Wrong hint in People directory |

"Overdue" for tasks is consistent: one shared helper (`isOverdueTask`, `src/taskStatus.js:12-20`) or an identical re-implementation in `src/meetingLists.js:28-36`, `src/managerInbox.js:58-59`, `src/briefing.js:50-55`, `src/coaching.js:168`, `src/adhoc.js:97-100`. Six copies of one rule: consistent today, but a change must be made six times.

---

## 6. Hard-coded scope decisions the Owner is likely to want as a switch

Ranked by how soon normal yearly operation will raise them.

| Rank | Decision fixed in code | Where | When it will be asked |
|---|---|---|---|
| 1 | **Closed projects in or out**, per view. Fixed table: out of My Work, Portfolio, Briefing, Meeting, Minutes, All-projects Gantt; in for Credits, Effort, Coaching, Team, Activity log; undefined for All-projects Actions / RAID and Search | 13587, 15428-15569, `src/workStructure.js:89` | First project closed mid-year; year-end close of the 2026 Operation project |
| 2 | **Which year a report covers.** Dashboard closed counts = current year only; Coaching = rolling weeks, max 26; Team / Coaching credit = lifetime only; Portfolio has no period; hours = current month only | 7515, `src/delivery.js:48`, 8110-8125, 9620, 9635 | January: "show me last year's on-time figures per person"; year-end review |
| 3 | **Include Operation or not** (or split). No report can filter by kind; previous-year Operation projects that are not closed keep feeding Portfolio, My Work, workload | 8228, 692, `src/coaching.js:118` | New-year roll-forward, when 2026 and 2027 Operation projects are both active |
| 4 | **Credit for Operation projects** in Credits / Effort (see I9) | 692-712, `src/creditCalc.js:95` | Year-end credit close for 2026 |
| 5 | **People shown**: deactivated people dropped from Team but kept elsewhere; no "include former members" switch; Coaching lists everyone ever named | 955-966, `src/coaching.js:99` | A person leaves (Vannh case already exists) |
| 6 | **On-time definition** (approval date vs hand-in date), see I1 | `src/delivery.js:19`, `src/coaching.js:74` | First performance review using Dashboard figures |
| 7 | **Dropped / Submitted counting**: progress weights (Submitted = 0.5), Dropped always out of totals, always visible in Plan | 103, 723-736, `src/taskStatus.js:4` | Occasional |
| 8 | **Thresholds**: overload ≥ 6 open / ≥ 2 overdue; project red rules; peak week ≥ 15; escalation 3 days; stale 7 days; Coaching green / amber bands; default capacity 150 h | `src/loadHours.js:10`, `:115-119`, 8361-8375, `src/approvalsInbox.js:6`, `src/managerInbox.js:9`, `src/coaching.js:17-27` | After 1–2 quarters of real data ("calibrate after 4–8 weeks" is in the Coaching text itself, 8100) |
| 9 | **Columns** of Export Excel, Team Excel, Credits Excel; sort order of the sidebar | 1258-1286, 9741-9757, 12828 | When a report goes to BOD or HR |
| 10 | **Activity log depth**: 500 newest events per project | `src/storage-shim.ts:60` | Year-end audit on a busy project (CRP already had 142 at migration) |
| 11 | **Key Results year window** (I15) | `KeyResultsView.jsx:145` | 2029 |
| 12 | **Chat events** that post a card | 3146-14785 | When the room gets noisy |

Related gap: user choices that do exist are not remembered. Coaching windows, Credits year, RAID status filter, Actions filters, Briefing window all reset each visit (the Coaching code comments this at 8052-8055).

---

## 7. Is there a shared "scope" abstraction?

`src/scope.js` exists but covers one dimension only: **program / work stream inside the selected project**.

| Goes through `scope.js` | Does not |
|---|---|
| Top bar numbers (15285-15289) | My Work, My record |
| Dashboard, Mind map, Outline, Gantt (via `scopeParts`) | Portfolio, Waiting for you |
| Actions, Decisions (`actionInScope`, `decisionInScope`) | Team, Coaching, Activity log |
| RAID (program only) | Credits, Effort, Key Results |
| Meeting mode, Briefing, Export Excel | Minutes content (only its defaults) |
| Tab counts (`scopedCounts`) | Search, Backup JSON, sidebar |

`isCrossProjectView` (`src/scope.js:17-20`) only hides the scope selector on cross-project pages; it does not define what those pages cover.

The project-set dimension is spread over three places with no single definition: `activeProjects` (13587), `NEEDS_ALL_VIEWS` (`src/workStructure.js:89`), and the prop each view happens to receive (15428-15867). Year, kind, status and people rules live inside each helper (`workload.js`, `delivery.js`, `coaching.js`, `creditYears.js`, `briefing.js`, `meetingLists.js`, `loadHours.js`, `adhoc.js`), each with its own `OPEN` constant.

Consequence for the goal: an Owner switch such as "reports include closed projects: yes / no" has no single place to plug into today. It would need (a) one function that returns the project set for a view from a stored setting, used at the ~12 call sites in 15428-15867, and (b) a stored setting, for which `workspaces/main.config` (already used by `adhocLists`, Owner-only write) is the existing pattern.

---

## 8. Not verified

- Whether any production Operation project actually has `creditPoints` > 0 or unset (I9 is a code-path finding; data not read).
- Whether Credits / Coaching / Team show a visible warning when a closed project failed to load (`loadFailed` state exists at 13402; its banner was not traced on those pages).
- Internals of `ByProjectView` (My Work "By project" mode), `EffortReportSection` rendering, `RecurringModal`, Walkthrough and Glossary.
- Content of the Actions Excel / OpenProject export (4923, 5219) and of each Chat card (`src/chatNotify.js`); only triggers were checked.
- What members (non-Owner) see on Key Results beyond "archived hidden"; only the Owner paths were read in detail.
- `personHoldings` on Deactivate (15717) reads `projects` as loaded; roles held in unloaded closed projects would be missed — inferred from the prop, the helper itself was not read.
- Firestore rules: this slice is UI scope only; whether a member can read data the UI hides was not checked.
