# Operations config, wave 1 (before department rollout) — design

Status: draft 03/12/2026, from the review `docs/reviews/2026-12-03-config-and-operations-audit.md` (sections 2, 4, 9) and the HOD decisions of 03/12 (Q1–Q4 as recommended, plus Archive). Detailed evidence with file:line: `docs/reviews/2026-12-03-config-audit/1-4`.

## 1. Intent

Once the whole department works in AF-MPT, routine operation over several years must not need a code change, a script or the Firebase Console. Wave 1 removes what would hurt in the first weeks after rollout or at the first year turn: the read quota cliff, an incomplete backup, new people unable to update their own tasks, two definitions of "on time", hard-coded lists and thresholds, no visibility control, and a project list that only grows.

**Goals**
- The app keeps loading for everyone when the department uses it daily (Spark plan).
- One Backup JSON holds everything needed to rebuild the workspace data, not only project trees.
- A person who signs in for the first time can work on what was assigned to them the same day, with one Owner click and no script.
- "On time / late" and "lifetime credit" give the same figure on every page.
- The Owner edits, in a Workspace settings page: holidays, default capacity, operational reminder thresholds, and the master lists (Add-hoc sources and causes, Operation functions, one shared department list).
- The Owner sets project visibility in Project settings; roll-forward carries access over.
- The Owner archives old projects so the tracking views stay short, without losing them from yearly reports.

**Non-goals (wave 2 or later)**
- The full shared report scope bar (Year · Kind · Project set · People) on every report page, and remembering every filter. Wave 1 only adds the archive rule to the existing scopes.
- Google Chat event switches and Chat link fixes beyond what is listed here.
- Second Owner, multi-workspace, P2.5 v1 clean-up, renaming labels stored as display strings.
- In-app restore of the new backup sections (restore stays script-based; see §3.4).

**Anti-goals** (would make this a failure even if it works)
- A setting that silently changes past performance figures. Thresholds tied to scoring stay in code (Q4).
- Hiding an assigned person's open work: archiving a project must never remove an open task from its assignee's My Work.
- Losing figures from yearly reports because a project was archived or closed.
- A rules change shipped without emulator tests and a saved previous ruleset.

## 2. Constraints

- No backend, Spark plan, Firestore client SDK v11. Production rules published only after green CI and with the previous ruleset id recorded.
- No mass refactor of `App.jsx`; each change minimal and revertible by one commit / one PR.
- One PR per item below, opened against `main` one at a time (no stacked PRs); the HOD merges.
- Defaults stay in code; `workspaces/main.config` overrides (pattern of `src/adhocLists.js`). An empty or malformed config value falls back to the default, never breaks a page.
- Hide instead of delete for every list entry; stored records keep codes, labels can change.
- UI labels in English; dates and "today" in Vietnam time.

## 3. Items

Order is the PR order. Items marked **rules** change `firestore.rules`.

### 3.1 One "on time" and one "lifetime" (S1, S2, S4) — PR A

- **On time** everywhere = the hand-in date compared with the due date (HOD Q3, 27/11): the submit date of the approved close request, else `approvedAt` for a direct close. `src/coaching.js` `taskHandInDate` becomes the single helper; `src/delivery.js` `closeTiming` uses it, so Dashboard, My record, Effort and PM delivery agree with Coaching. The backfill exception (`approvedAtSource` not from activity → "approx", not rated) stays.
- **Lifetime credit** everywhere = closed years from the frozen snapshot + open years live (the rule Credits already uses). Coaching, Team and the My Work line call the same function.
- **Today** = Vietnam date. One helper module (`src/vnDate.js`) with `todayVN()`, `toVNDate(iso)`, `addDaysVN`; replaces the UTC-based `toISODate` / `todayISODate` / `addDays` uses for due / overdue logic and the four hard-coded `+7` copies. Display formatting unchanged.
- No year is closed yet, so no snapshot changes. Figures that change: tasks submitted on time but approved late now count on time on Dashboard / My record / Effort. Note this in the PR and in the release message.

### 3.2 Fewer reads + usage warning (R1) — PR B, **rules**

Today every app open and every return to the tab after 60 s re-reads all documents of all open projects.

- **Change stamp.** Every v2 save transaction also sets `changedAt: serverTimestamp()` on the project doc (`src/execV2Save.js`, each batch). Rules: a project member who may write any v2 sub-document of that project may update the v2 project doc when the only affected key is `changedAt` and it equals `request.time`. Owner-only keys stay Owner-only.
- **Focus reload** reads the project docs (one list query, already done) and re-reads the sub-collections only of projects whose `changedAt` differs from what was loaded. App open stays a full load.
- **Activity log window** reads the newest 500 events only for the projects in its current filter (default: the open project, or the first 5 by recent change in All projects) and loads more on request, instead of 500 × every loaded project.
- **Usage counter.** Each client counts documents it reads (shim wrapper around `getDocs` / `getDoc` results) and adds them with `increment()` to `workspaces/main/usage/{YYYY-MM-DD VN}` at most every 5 minutes and on page hide. Rules: any active member may only `increment` the `reads` field and set `updatedAt`; Owner reads. Workspace settings shows today and the last 14 days, amber at 30,000, red at 40,000, with the Spark limit (50,000) and the note that the counter is approximate (Console is the truth). A banner for the Owner when today passes 40,000.
- Tests: emulator tests for the two rules; unit tests for the "changed projects" selection and the counter batching.

### 3.3 First sign-in can work the same day (R3, S3) — PR C

- **Link assignments (Owner).** After load, the Owner's client lists tasks, actions and contributor entries whose name resolves through the directory to an active `uid` but whose stored uid is missing (logic of `scripts/p2-backfill-uids.mjs`, moved to a pure module shared by the script and the app). People directory shows "N assignments not linked yet" with **Link now** → preview (person, project, item) → confirm → normal v2 save. Owner can write every item, so no rules change. The same banner appears on My Work for the Owner when N > 0.
- **Rename keeps history.** Editing a person's display name in People directory adds the old name to their aliases automatically (unless it is already an alias), so credit, Coaching and RAID history stay joined.
- Onboarding note: after people sign in for the first time, the Owner opens People directory and clicks Link now once.

### 3.4 Complete backup (R2) — PR D

Backup JSON (Owner) adds, with `format: 2`:
- `directory`: `members/*`, `invites/*`.
- `workspace`: the workspace doc without secrets (`config`, `ownerUids`, names; no webhook).
- `projectsAccess`: per project `memberUids`, `visibility`, `coordinatorUids`, `programMeta`, `kind`, `year`, `lifecycle`, `archivedAt`.
- `keyResults`: KR docs and their `private/split` docs.
- `creditYears`: each year doc with its `people/*` and `projects/*` snapshots.
- `activity`: all events per project (paged reads, not capped at 500), with a progress line; the Owner is told the read cost before it starts (count of events from the usage estimate).

In-app Restore keeps its current behaviour and ignores the new sections. `docs/` gets a short runbook: which script restores which section today (project: `p2:restore`; directory and the rest: manual from the file, by the maintainer), and that a full restore script is wave 2. Backup Excel unchanged.

### 3.5 Workspace settings page — PR E

A Management page **Workspace settings**, Owner only (others do not see it). Saves to `workspaces/main.config.<section>` with `updatedAt` / `updatedBy` per section, one section saved at a time (the `saveAdhocLists` pattern). Each value shows its default and a "Reset to default".

| Section | Fields | Default (today's code) | Used by |
|---|---|---|---|
| Calendar | Holidays: list of dates with a label, grouped by year; weekends fixed Sat–Sun | none | one working-day helper replacing the three copies (`approvalsInbox.js`, `loadHours.js`, `recurring.js`): escalation days, load by hours, recurring due dates (a due date on a holiday moves to the previous working day, as weekends do today) |
| Capacity | Default hours / person / month | 150 | `loadHours.js`; per-person override unchanged; fix the "(empty = 140)" text |
| Workload | Overloaded at ≥ N open tasks; ≥ N overdue; hours amber % / red % | 6; 2; 80 / 100 | one definition used by Team and Portfolio (today defined twice) |
| Reminders | Escalate close request after N working days; stale item after N days; RAID review every N days; keep "Rejected" N days; keep approved in "Sent" N days | 3; 7; 7; 14; 7 | `approvalsInbox.js`, `managerInbox.js`, `App.jsx` RAID review, `myWorkItems.js`, `sentItems.js` |
| Lists | Add-hoc request sources; Add-hoc root causes; Operation functions (code, label, group; `ADHOC` fixed and not editable); Departments (one list) | today's constants | Add-hoc case form / review, Function picker, contributor registry defaults, People directory department (becomes a picker; free text kept for old values) |

- Lists use the `adhocLists` model (code + label + active; add, rename, hide; at least one active; labels unique). The existing **Add-hoc lists…** menu opens the Lists section instead of its own modal; `config.adhocLists.departments` becomes the shared department list (no data move).
- Validation per field (whole numbers, sensible ranges); invalid config read from Firestore falls back to the default and logs a console warning.
- Not in settings (Q4, stays in code): credit formulas, Project Lead 10 % (gathered into one constant), progress weights, on-time rule, Coaching minimum sample and colour bands, roles and role limits, statuses.
- No rules change: `config` is already Owner-write, member-read.

### 3.6 Visibility and roll-forward access — PR F

- Project settings (Owner): **Visibility**: `Restricted — project members only` / `Department — every active member can view`. Switching to Restricted runs the check of `scripts/p2-visibility.mjs` (moved to a shared pure module): PIC or contributors of open work who are not members are listed and must be added first. Activity `visibility_changed` (old → new).
- Roll-forward (Copy structure to next year) also copies: members, coordinators, visibility, and the Chat webhook (Owner confirms each in the preview). Today it creates a restricted project with only the Owner.
- No rules change (Owner-only keys).

### 3.7 Archive — PR G

As decided 03/12 (review §9.2):
- Fields on the project doc: `archivedAt`, `archivedBy` (Owner only; v2 project doc is Owner-write, no rules change). Activity `project_archived` / `project_unarchived`.
- **Archive** from Project settings (any project; if open tasks / actions remain, the dialog shows the count and asks again) and in bulk from the Archive page ("Archive projects of year Y…": checklist, preview, confirm).
- **Hidden** from: sidebar (all groups, including Closed), Portfolio, Briefing, Meeting mode, Minutes, All-projects Plan / Gantt / Actions / Decisions / RAID, Search.
- **Still shown**: the assignee's own open tasks and actions in My Work, labelled "Archived project"; workload / load by hours (real work); all evaluation reports (Credits, Effort, Coaching, Team, Dashboard by person, My record, Export) for the project's year — they already load every project including closed ones.
- **Loading**: archived and closed → not loaded at start (as closed today). Archived but not closed → loaded (it can still hold open work).
- **Archive page** (Management, Owner; read-only list for managers who are members): projects grouped by year, kind, closed / open, open-item count; Open (read view as today for closed projects) and Unarchive.
- Search and the Activity log filter can include archived projects with an explicit "Include archived" switch.

## 4. Order, rules and rollout

| PR | Content | Rules | Data |
|---|---|---|---|
| 0 | this spec + plan | – | – |
| A | on time, lifetime, VN date | – | – |
| B | change stamp, focus reload, Activity window, usage counter | **yes** (`changedAt`; `usage/{day}`) | new `usage` docs; `changedAt` field |
| C | Link assignments, rename keeps alias | – | Owner-confirmed writes of uids |
| D | complete backup | – | – |
| E | Workspace settings | – | `config.*` written by the Owner |
| F | visibility, roll-forward access | – | – |
| G | Archive | – | `archivedAt` |

- PR B, reversed order: the new rules only add two narrow permissions and old clients never use them, so **publish the rules first** (PR CI green, previous ruleset id recorded), then merge → Vercel Ready → hard-refresh. A client that sees a project without `changedAt` (never saved since) treats it as changed and re-reads it, as today.
- Before PR C and E reach production: HOD exports JSON + Excel (rule of each data phase).
- Checklist file `docs/testing/2026-12-xx-ops-config-wave1-checklist.md` per PR rows, run by the HOD.

## 5. Calls made by the maintainer (check while reading)

1. Read stamp on the project doc with a narrow rules exception, rather than a per-project side document: one fewer read per project per focus, and the project list query already returns it.
2. Usage counter is approximate and client-side; Firebase Console remains the source of truth.
3. Link assignments is an Owner action in the app, not an automatic write on sign-in: no rules change, and the Owner sees what gets linked.
4. A due date that falls on a holiday moves to the previous working day (same as weekends today).
5. Departments: the Add-hoc department list becomes the single list; the contributor registry default list (8 entries) is replaced by it.
6. Search excludes archived projects unless "Include archived" is on.
7. Full-activity backup is paged and shows its read cost first.

## 6. Open points (not blocking wave 1)

- `service-account.json` on the dev machine: keep (needed for `p2:restore` and rules publishing) or revoke after each phase.
- CLAUDE.md "before a second Owner" note is partly outdated (app already uses `ownerUids`); update when Owner 2 is planned.
- Credit pool of multi-year projects after a closed year, and whether production Operation projects produce credit rows: test before closing 2026.
