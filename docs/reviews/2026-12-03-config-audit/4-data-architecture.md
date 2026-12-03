# Audit 4 — Data model and architecture for multi-year operation

Date: 03/12/2026. Read-only audit of the working tree on branch `docs/status-after-104` (HEAD `b585913`, production code = `145f47a`).
Nothing in the repo or in Firestore was changed; no script in `scripts/` was run.

Evidence is `file:line`. "Unverified" marks anything I could not confirm by reading code (mostly live production data and Firebase billing behaviour).

## 0. Summary

The data model is sound for one department on one workspace: stable ids for projects, programs, work streams, tasks, uids for roles, yearly snapshots for credit. Running it for several years will not need a second data migration.

It will need code changes or a maintainer with a service-account key for a list of routine events. The main ones:

1. **Read volume.** Every app open and every return to the tab (after 60 s) re-reads every document of every non-closed project. On the Spark plan (50,000 reads / day) the whole department plus a full year of Operation tasks can exhaust the quota, and then the app stops loading for everybody until the daily reset. The spec knows this (work-structure spec R1) and leaves it as "re-measure after onboarding".
2. **Recovery is not self-service.** Every project is v2, and the in-app Restore refuses v2 projects. Restore, rollback, visibility change, uid backfill, owner change all need the CLI and a service-account key. The Backup JSON does not contain the People directory, credit-year snapshots, Key Results, project membership / visibility, or activity older than the newest 500 events per project.
3. **People are still stored as name strings in the work tree.** uid is stored beside the name for rules, but credit, Coaching, workload and My Work read the name and resolve it through directory aliases. Renaming a person without keeping the old name as an alias splits their history.
4. **One Owner, and a second one cannot be added from the app.** `ownerUids` is written only in the Firebase Console (the script is a no-op once it is set), and the project list query would hide most projects from Owner 2.
5. **Multi-workspace is a path convention, not a variable.** The client has four `const WORKSPACE = 'main'`, half of the rules name `workspaces/main` literally, and the domain is a literal in the rules.

Section 4 ranks 17 risks with a recommendation for each.

---

## 1. Firestore data model as implemented

"Owner" = workspace Owner: uid in `workspaces/main.ownerUids` **or** e-mail equal to `workspaces/main.workspaceOwner` (`firestore.rules:81-85`). "Active member" = `members/{uid}.status == 'active'` (`firestore.rules:340-344`). Every rule also requires a verified `@smartosc.com` Google sign-in (`firestore.rules:30-37`).

### 1.1 Collections

| Path | Key fields (as written by code) | Read | Write | Notes |
|---|---|---|---|---|
| `workspaces/main` | `workspaceOwner` (e-mail), `ownerUids[]`, `ownershipLog[]`, `defaultView`, `config.adhocLists{departments[],requestTypes[],updatedAt,updatedBy}`, `userPreferences{<display name>:{defaultViewOverride,…}}`, `workspaceName`, `seeded`, `createdAt`, `updatedAt` | any domain user (`rules:112`) | Owner: all, owner fields validated (`rules:105-109`). Active member: everything except `workspaceOwner, ownershipLog, defaultView, ownerUids, config` (`rules:73-75, 121-125`). Delete: nobody | Rule matches `{workspace}` but only allows `'main'`. Client never writes `ownerUids` / `config` through the meta path (`ownership.js:14, 28`); `config.adhocLists` is written by a field-path update (`data.ts:236-248`). `userPreferences` is keyed by **display name** (`App.jsx:13575, 13737-13739`) |
| `workspaces/main/members/{uid}` | `email`, `displayName`, `aliases[]`, `department`, `status` (`active`/`deactivated`), `capacityHours?`, `updatedAt`, `updatedBy` | any domain user (`rules:169`) | Owner; or self-claim = exact copy of own active invite (`rules:150-172`). | Path literal `main`. E-mail not editable in UI (`DirectoryModal.tsx:138`) |
| `workspaces/main/invites/{emailLower}` | same shape, no `capacityHours` | any domain user | Owner (`rules:174-177`) | Stays after the claim; deactivation stamps both (`data.ts:266-279`) |
| `workspaces/main/users/{uid}` | `uid`, `email`, `name` (Google display name), `photo`, `lastSeen` | any domain user | self only, on every sign-in (`rules:1643-1657`, `data.ts:65-78`, `auth.tsx:48`) | Legacy "who ever signed in" list; feeds mentions and MembersModal. The only realtime listener in the app (`data.ts:80-96`) |
| `users/{uid}` (root) | `currentProjectId`, `updatedAt` | self | self (`rules:1660-1662`) | **Dead**: helpers exist (`data.ts:567-601`), nothing imports them; current project is in localStorage (`storage-shim.ts:433-435, 943-948`) |
| `workspaces/main/projects/{pid}` | v1 ACL: `memberIds[]`, `roles{uid:'owner'|'operator'|'member'}`, `createdBy`, `createdAt`, `deletedAt`, `rev`, `writeId`. v2: `schemaVersion: 2`, `programMeta{<programId>:{name, weight, order, pmUid, deputyUid, start, end, functionKey, …}}`, `memberUids[]`, `visibility` (`restricted`/`department`), `coordinatorUids[]`, `kind` (`change`/`operation`), `year`. Business: `name`, `lifecycle`, `closedAt`, `closedBy`, `creditPoints`, `creditYear`, `projectLead`, `projectLeadShare`, `weightsLocked`, `weightsLockHistory[]`, `weightChangeLog[]`, `contributorRegistry[]`, `teamMembers[]`, `relatedParties[]`, **`googleChatWebhook`**, **`recurring[]`** (templates). Frozen v1 copies on the 8 migrated projects: `programs[]`, `actionItems[]`, `decisions[]`, `v1Absent` | member (`memberIds`), or v2 + Owner / active member in `memberUids` / `department` (`rules:217-223`) | Create: Owner only (`rules:228-235`). Update of a v2 doc: Owner only (`rules:200-204, 258`). Hard delete: Owner | Program data lives in the `programMeta` map (no program documents). Webhook sits on the project doc, readable by every project reader (spec wanted `private/settings`; not built). Recurring templates = project field, whole array per save (`App.jsx:14967-14975`) |
| `…/projects/{pid}/workstreams/{wsId}` | v1 ws fields (`id`, `name`, `weight`, …) + `workspaceId`, `projectId`, `programId`, `order`, `leadUid`, `start`, `end`, `adhoc{source, requesterDept, requestType, processKey, cause, planNextYear, note}`, `version`, `updatedBy`, `updatedAt` | project reader | Owner; PM/Deputy of the program (not dates / weight / program); Sub-PM: `adhoc` only (`rules:523-577`) | Rules use `{wid}` here |
| `…/tasks/{taskId}` | v1 task (`name`, `status`, **`pic` (name)**, **`contributors[]` (names)**, **`creditShares{<name>:pct}`**, `creditSharesMode`, `weight`, `start`, `end`, `estHours`, `health`, `updates[]`, `checkIns[]`, `references[]`, `deadlineRequest`, `recurringId`, `period`, …) + `programId`, `workstreamId`, `order`, `picUid`, `picEmail`, `contributorUids[]`, `closeRequest`, `closeRequestHistory[]`, `approvedByUid`, `approvedAt`, `closedByUid`, `blockerResolutions{}`, `version`, `updatedBy`, `updatedAt` | project reader | Owner; PM / Sub-PM; Assignee (progress keys); contributor / any reader (append one comment) (`rules:1034-1089`). Delete: Owner only | Comments and check-ins are arrays inside the task document |
| `…/actions/{actionId}` | v1 action (`title`, `pic` name, `status`, `due`, `subtasks[]`, `updates[]`, `relatedTaskId`, …) + `picUid`, `picEmail`, `workstreamId`, `order`, `version`, stamps | project reader | Owner; PM / Sub-PM of the ws; Coordinator; PIC (allow-list); any reader (comment) (`rules:1105-1159`) | |
| `…/raid/{programId}` | `items[]` (every RAID item of the program, with `history[]`, `mitigationActions[]`), `programId`, `viaProgramId?`, `viaWorkstreamId?`, `version`, stamps | project reader | Owner; PM / Sub-PM with a claim on that program; Coordinator (`rules:1199-1223`) | One document per program: grows for the life of the program |
| `…/decisions/{decisionId}` | v1 decision + `order`, claim fields, `version`, stamps | project reader | Owner; Coordinator; claim on the decision's program (`rules:1241-1263`) | |
| `…/approvals/{reqId}` | `type` (`plan_import`/`scope_deadline`/`mitigation_done`), `scope`, `payload`, `requestedByUid`, `approverUid`, `status`, `reassignLog[]`, … | project reader | per kind (`rules:1334-1474`). Never deleted | Read on every project load (`storage-shim.ts:90`). UI for these kinds is P3.2 (deferred) |
| `…/activity/{eventId}` | `id`, `type`, `description`, `before`, `after`, `programId`, `workstreamId`, `authorUid`, `createdAt` | project reader | create by any reader, own uid, server time; no update / delete (`rules:1498-1512`) | One document per event, never pruned |
| `workspaces/main/activity/{pid}` (v1) | `entries[]` capped at 500 | member | member (`rules:274-294`) | Left over for the 8 migrated projects; not read while the project is v2 |
| `workspaces/{wid}/creditYears/{year}` | `year`, `status` (`closed`/`open`), `closedAt`, `closedBy`, `closedByUid`, `timezone`, `precheck{}`, `log[]`, `updatedAt` | Owner, active member | Owner. No delete (`rules:1519-1528`) | |
| `…/creditYears/{year}/people/{uid or n_<key>}` | `personKey` (e-mail), `uid`, `name`, `cp`, `tasks`, `projects[]`, `rows[]` (per task: names, cp, share, closedOn, timing), `krCp`, `kr[]` | Owner; the person themself by uid (`rules:1530-1533`) | Owner | Built in `creditYearClose.js:98-177` |
| `…/creditYears/{year}/projects/{pid}` | `name`, `closed`, `weightsLocked`, `creditPoints`, `cp`, `tasks`, `people[]` | Owner | Owner (`rules:1534-1536`) | |
| `workspaces/{wid}/keyResults/{krId}` | `id`, `year`, `name`, `ownerUid`, `unit`, `baseline`, `target`, `direction`, `checkIns[]` (max 400), `status`, `functionKeys[]`, `workstreamIds[]`, `creditPool`, `outcome`, `archived`, `createdAt/By`, `version`, stamps | Owner, active member | Owner; KR owner: append one check-in + status (`rules:1549-1631`). No delete | Listed by `where('year','==',y)` (`keyResultsStore.ts:35-40`) |
| `…/keyResults/{krId}/private/split` | `shares{uid:pct}`, `sharesLocked`, `lockedAt`, `lockedBy`, `version`, stamps | Owner | Owner (`rules:1633-1637`) | |
| `workspaces/main/migrations/{pid}` | migration record with before-image | none (no rule) | Admin SDK only (`scripts/lib/migrate-plan.mjs:9`) | |
| `workspaces/main/restores/{pid}_{hash}` | restore record | none | Admin SDK only (`scripts/lib/restore-plan.mjs:25`) | |

### 1.2 Where configuration lives today

| Setting | Where | Changeable by Owner in the app? |
|---|---|---|
| Owner identity | `workspaces/main.ownerUids` + legacy `workspaceOwner` | **No.** Transfer is locked once `ownerUids` is set (`ownership.js:35-39`, `App.jsx:14915`); the client strips `ownerUids` from every write (`ownership.js:28`) |
| Allowed login domain | literal regex in rules (`firestore.rules:33, 93`), env default in client (`firebase.ts:26`), literals in `ownership.js:7`, `directory.js:120` | No (rules deploy + code) |
| Add-hoc departments / request types | `workspaces/main.config.adhocLists` | Yes (`data.ts:236-248`, `adhocLists.js`) |
| Function list P-01…P-18 + `ADHOC` | code: `workStructure.js:4-24`; `'ADHOC'` also literal in rules (`firestore.rules:543`) | **No** (spec said `config.functions`; not built) |
| Default capacity 150 h / month | code: `loadHours.js:10`; per-person override on `members/{uid}.capacityHours` | Per person yes; default no |
| Default departments for contributor registry | code: `App.jsx:131` | Per project yes |
| Google Chat webhook | per project: `projects/{pid}.googleChatWebhook` | Yes, per project (`App.jsx:16095-16111, 16521`) |
| App URL in Chat cards | code default `https://af-mpt.vercel.app` (`chatNotify.js:58, 127`); task links use `window.location.origin` (`App.jsx:14180, 14523`) | No |
| Project visibility | `projects/{pid}.visibility` | **No UI** (see 2.3) |
| Recurring templates | `projects/{pid}.recurring[]` | Yes (Owner) |
| Workspace default landing view | `workspaces/main.defaultView` | Yes |
| Personal prefs | localStorage (`afmpt:` keys, `uiPrefs.js`) + `userPreferences[name]` on the workspace doc | Per browser |

---

## 2. Lifecycle events

Legend: **UI** = fully in the app. **Script** = `scripts/*.mjs` with `service-account.json`. **Console** = Firebase Console by hand. **Code** = needs a code or rules change.

### 2.1 New year

| Step | How today | Verdict | Evidence |
|---|---|---|---|
| Roll Operation project forward | New project → "Copy structure from": copies programs, work streams, weights, `functionKey`, PM / Deputy / Sub-PM (active people only), templates remapped; sets `kind: operation`, `year + 1`, pool 0; Add-hoc work streams not copied | UI | `App.jsx:15021-15084`, `projectLifecycle.js:44-65`, `recurring.js:192-213` |
| What roll-forward does **not** carry | Members who hold no role, Coordinators, visibility, Chat webhook, `teamMembers`, `relatedParties`. New project is `restricted` with creator + role holders only | UI for members / coordinators / webhook (manual, each year). **Script** for visibility | new-project fields `App.jsx:15030-15041`; `persistence.js:122-129` |
| Generate recurring tasks | Owner, ⋯ → Recurring tasks → pick quarter → preview → Create. Four times a year per Operation project. Idempotent by `(recurringId, period)` and fixed task id | UI | `App.jsx:14977-15012`, `recurring.js:128-190` |
| New KR set | Key results page → year selector → New key result, one by one. No "copy last year" | UI | `KeyResultsView.jsx:145-146, 384, 592` |
| New credit year | Nothing to create: years are derived from task close dates; `creditYears/{Y}` appears on close | UI (automatic) | `creditYears.js:76-84` |
| Close last year's Operation project | Project settings → Close (needs every task Completed / Dropped). Until closed it is loaded at every app open for every member | UI | `projectLifecycle.js:19-24`, `workStructure.js:94-97` |

Literal years in live code (grep `20[2-3][0-9]`, comments and seed data excluded):

| Where | What | Effect in later years |
|---|---|---|
| `workStructure.js:84` | Operation with `year >= 2027` gets pool 0 | None (one-time cut-over, correct forever) |
| `App.jsx:16569` | Text "Credit comes from Key Results (coming in 2027)" | Stale wording from January 2027: one-line code change |
| `App.jsx:16502, 16563` | Text "(Operation from 2027 has no credit)" | Fine |
| `App.jsx:1219, 15036, 16078` | `creditYear: new Date().getFullYear()` (browser clock, not UTC+7; a roll-forward done in December gets `creditYear` = old year while `year` = new year) | Cosmetic: `creditYear` no longer decides the credit year (credit spec line 23) |
| `KeyResultsView.jsx:145` | Year selector = this year −2 … +1 | KRs older than 2 years cannot be opened in the UI (data stays). Code change around 2029 |
| `App.jsx:16597` | Credit-year select = stored value ±2 | Fine |
| `workStructure.js:73-76`, `KeyResultsView.jsx:384` | Valid year 2000–2100 / 2020–2100 | Fine |
| `App.jsx:97`, `seed.js:5` | Seed project CRP dated 2026 | Only used when `workspaces/main` does not exist (`App.jsx:13464-13472`) |

No yearly code change is forced, except the stale wording and, later, the KR year window.

### 2.2 Year-end

| Step | How | Verdict | Evidence |
|---|---|---|---|
| Close credit year | Credits page → Close year. Loads every project (closed too), reads KRs + splits, refuses when a met KR has no locked split, warns on Submitted tasks / no close date / unlocked weights, then writes `people/*`, `projects/*` in batches and the year doc last | UI | `App.jsx:12685-12729`, `creditYearsStore.ts:45-61` |
| Frozen figures | Reports for a closed year read the snapshot; Lifetime = closed years frozen + open years live | UI | `App.jsx:12667-12675`, `creditYearClose.js:189-251` |
| Reopen | Reason required; only the year doc changes to `open`; snapshot docs stay and are replaced at the next close | UI | `App.jsx:12730-12748`, `creditYearClose.js:180-182` |
| Member reads own frozen record | `people/{uid}` | UI | `rules:1531`, `App.jsx:11708` |

Gaps:
- Snapshot write is not one atomic write (batches, then year doc). A failure part-way leaves the year open, which is the safe side (`creditYearsStore.ts:40-44`).
- A person with credit but no uid (invite never claimed) is stored as `people/n_<key>` (`creditYearClose.js:83-86`); after they sign in they cannot read that record (rule compares the doc id to their uid).
- Nothing locks tasks or KRs of a closed year. Reopening a task closed in 2026, or editing a 2026 KR split, changes live data but not the snapshot; a later Reopen + Close of the year silently takes the new figures. Rules have no "year closed" check (`rules:1525-1537` only cover the snapshot docs).

### 2.3 A project finishing

| Question | Answer | Evidence |
|---|---|---|
| Close / Reopen | Owner, in the app. Close needs no open task. Sets `lifecycle`, `closedAt`, `closedBy` on the project doc | `App.jsx:14952-14966, 15013-15019` |
| What stays visible | Leaves My Work, Portfolio, All-projects Gantt; stays in Credits, Effort, Coaching, My record; sidebar "Closed projects (N)", collapsed | `App.jsx:13586-13592`, `AppSidebar.jsx:89-101` |
| How closed projects are listed | The start-up list query returns **every** project document the user is a member of: active, closed and soft-deleted (deleted ones are dropped after being read). `closedIds` is derived from that result. No limit, no filter on `lifecycle` | `storage-shim.ts:441-451, 599-603`, `persistence.js:189-199` |
| Does it grow without bound | Yes, linearly: one read per project ever created, at every app open **and every focus reload** (the reload re-reads meta, which re-runs the list). Realistic size after 5 years: 30–50 documents. Cost is small in reads; in bytes the 8 migrated projects still carry their frozen v1 tree (CRP measured 77 KB) | `App.jsx:13877-13879` |
| Lazy load | Closed projects are not loaded at start. They **are** all loaded when the Owner opens Credits, Coaching or Team overview, opens the Activity log, makes a backup, closes a year; and when a member opens My record | `workStructure.js:90-97`, `App.jsx:13651-13656, 15177, 12688` |
| Sidebar growth | CHANGE: every non-closed change project. OPERATION: current year(s) + collapsed "Previous years". Closed: one collapsed flat list, no grouping by year, no search | `workStructure.js:53-71`, `AppSidebar.jsx:76-101` |
| Visibility `department` | Rules and list query support it; **no control in the app** sets it. `visibility` is in the planner's skip list and no client code writes it. Only `npm run p2:visibility` (service account) | `planV2Save.js:61-66`; grep of `src/App.jsx`, `src/components`, `src/data.ts` for `visibility` returns only the list query `storage-shim.ts:446` |

### 2.4 People

| Event | How | Verdict | Evidence |
|---|---|---|---|
| Invite | Owner, People directory → Add person: `invites/{email}` (`@smartosc.com` only) | UI | `DirectoryModal.tsx:102-116`, `data.ts:215-229`, `directory.js:118-123` |
| First sign-in → uid | The app creates `members/{uid}` as an exact copy of the invite (rules check the copy) | UI (automatic) | `data.ts:164-189`, `rules:150-166` |
| Work assigned **before** first sign-in | The task stores the name and `picUid: null`. `picUid` is filled only when a manager / Owner next saves **that** task, or by `p2:backfill-uids`. Until then the new person cannot update their own task (Assignee rule needs `picUid == me`) | UI one task at a time, else **Script** | `planV2Save.js:429-445` ("called only for a doc this save already writes"), `rules:904` |
| Change role | Roles… (Owner: PM / Deputy / Coordinator; PM: Sub-PM), one transaction, Activity `role_changed` | UI | `storage-shim.ts:221-284` |
| Leave | People directory → Deactivate (lists what they still hold), then Roles… → Replace person per project | UI, per project | `DirectoryModal.tsx:183-197`, `replacePerson.js` |
| Effect of deactivation | Loses every project read and write at once (rules read `status` live); can still sign in and read the workspace doc, the directory and `users` | — | `rules:340-344, 112, 169` |
| Return | Reactivate in People directory. Same Google account = same uid, all history re-attaches | UI | `data.ts:266-279` |
| Return with a re-created Google account (new uid, same e-mail) | A second `members` doc with the same e-mail appears through the invite claim; e-mail → uid maps then keep whichever is read last | **Unverified** in production; no handling in code | `storage-shim.ts:368-372`, `App.jsx:12719` |
| Name change | Edit display name in People directory. The old name is **not** added to aliases automatically. Tasks, actions, credit shares, comments keep the old name string | UI, with a manual alias step that nothing enforces | `DirectoryModal.tsx:118-134`, `data.ts:250-264` |
| E-mail change | E-mail field is disabled in the editor. The e-mail is the person key in live reports and in snapshots, and the invite doc id | **Console**; reports may split the person (see 3.1) | `DirectoryModal.tsx:138`, `directory.js:16-24`, `creditYearClose.js:143` |
| History of deactivated people | Names still resolve: the directory index keeps deactivated entries (hidden from pickers only); activity resolves `authorUid` through all `members` docs; snapshots store the name | OK | `directory.js:19, 99-101`, `storage-shim.ts:368-373, 661-664` |

### 2.5 A second Owner

CLAUDE.md lists two blockers. One is already fixed, one is open, and there are three more.

| # | Item | State | Evidence |
|---|---|---|---|
| 1 | "App decides Owner by `workspaceOwner` e-mail, rules by `ownerUids`" | **Fixed.** App and shim use the same test as the rules (uid in `ownerUids` or the e-mail). The CLAUDE.md follow-up line is stale | `roleUi.js:75-80`, `storage-shim.ts:174-179`, `App.jsx:13553` |
| 2 | No way to add the uid | **Open.** `p2-set-owner-uids` returns "noop" when `ownerUids` is already set; the client never writes the field; Transfer is locked. Only a Console edit of the array | `scripts/p2-set-owner-uids.mjs:41-48`, `ownership.js:14, 28, 37-39` |
| 3 | Project list | **Open.** List = `memberIds array-contains uid` + department-visible projects. Owner 2 sees only projects where they are a member. Each new project gets creator + assigned people only, so Owner 1's new projects stay hidden from Owner 2, and the reverse | `storage-shim.ts:441-451`, `persistence.js:122-129`, `rules:233-234` |
| 4 | Owner self-close | **Open (policy).** HOD ruled that with two Owners, an Owner's own task is approved by the other. Rules let any Owner write any task; the client picks "the first Owner who is not the requester" only for requests | `rules:1037`, `closeFlow.js:364, 423` |
| 5 | Removing an Owner / transfer | **Open.** Console only; the rules also keep honouring the old `workspaceOwner` e-mail until that field is changed too | `rules:81-85` |

Until then the workspace has a single Owner. Only the Owner can create projects, add people, change members, approve deadline / plan requests, set weights, close projects and years (`rules:228-235, 171, 258, 1527`). Recovery if the Owner account is lost = Console edit (CLAUDE.md rollback row), which needs someone with Firebase project access.

### 2.6 A new team / department (multi-workspace)

`wid` is a variable only in the rules for v2 sub-collections, `creditYears` and `keyResults`, and in the pure functions that receive it as an argument. Everything else is fixed to `main`.

Hard-coded workspace id:

| File | Lines |
|---|---|
| `firestore.rules` | 40 (`projectData`), 112 / 114 / 121 (`workspace == 'main'`), 124 and 222 (`isActiveMember('main')`), 143 (`isDirectoryOwner`), 147 (`invitePath`), 168 (`members`), 174 (`invites`), 206 (`projects/{pid}`), 219 (`canReadProject('main', pid)`), 274 (v1 `activity`), 1643 (`users`) |
| `src/storage-shim.ts` | 53 (`WORKSPACE`), used at 54-57, 84, 90, 96, 231, 270, 362-363, 404, 408, 422, 477, 480 |
| `src/data.ts` | 33, used at 34-43, 152-153, 176, 213 |
| `src/creditYearsStore.ts` | 7, used at 12-14, 36 |
| `src/keyResultsStore.ts` | 9, used at 24-26 |
| `scripts/` | `p1-build-directory.mjs:19`, `p2-set-owner-uids.mjs:22`, `p2-visibility.mjs:21`, `p2-backfill-uids.mjs:27`, `p2-assign.mjs:39`, `p2-restore.mjs:35, 369`, `p2-backfill-closed-at.mjs:27`, `p2-migrate-dryrun.mjs:22`, `p2-migrate.mjs:48`, `p2-pilot-copy.mjs:45`, `p2-compare.mjs:15`, `lib/restore-target.mjs:171`, `lib/migrate-checks.mjs:105`, `lib/restore-plan.mjs:25, 280`, `lib/migrate-plan.mjs:9, 12` |

Hard-coded domain `smartosc.com`: `firestore.rules:33, 93`; `src/firebase.ts:26` (default of `VITE_ALLOWED_DOMAIN`); `src/ownership.js:7`; `src/directory.js:120`; `scripts/p1-build-directory.mjs:34`; placeholders `App.jsx:16738, 16824`, `DirectoryModal.tsx:138`.

Hard-coded production URL: `src/chatNotify.js:58, 127` (no caller passes `appBaseUrl`, so action cards always link to `af-mpt.vercel.app`).

Other AF-specific constants in code: function list `workStructure.js:4-33`; `'ADHOC'` in `firestore.rules:543` and `projectLifecycle.js:52`; departments `App.jsx:131`; sign-in title `auth.tsx:117`; localStorage keys are not workspace-scoped (`storage-shim.ts:59`, `uiPrefs.js`).

What a second department needs: a workspace picker and `wid` threaded through four modules, about fourteen rule locations generalised, the function list moved to `config`, per-workspace membership check at sign-in. No data migration for AF (paths already start with `workspaces/main`, sub-docs already carry `workspaceId`). The Key Decision "prepare multi-workspace in P2 … no hard-coded domain / URL" and DESIGN.md line 79 ("`wid` is a variable in every path, rule and adapter") describe the target, not the code.

### 2.7 Webhook and login domain

| Event | How | Verdict |
|---|---|---|
| Change the Chat webhook | Project settings → paste → Save, per project (`App.jsx:16095-16111, 16521`). No workspace-level default: a rotated webhook used by N projects is pasted N times, and each new yearly project needs it again. Backup never contains it and restore keeps the live value (`backupStrip.js`) | UI |
| Change the login domain | Rules regex (2 places) + deploy; client env var in Vercel + redeploy; two literals in `ownership.js:7` and `directory.js:120`. Existing `members.email`, invites doc ids and snapshot person keys hold the old addresses: a domain rename is a data migration for identity keys | Code + rules + Script |

### 2.8 Operations that need the CLI and a service-account key

| Operation | Command | When it is needed in normal life |
|---|---|---|
| Restore a project from Backup JSON | `npm run p2:restore -- <pid> --backup <file>` | **Every restore.** The in-app Restore skips any project that is live as v2 (`treeGuards.js:14-25`, `App.jsx:15199-15205`), and all projects are v2; new ones are created as v2 (`storage-shim.ts:467-503`) |
| Change project visibility | `npm run p2:visibility` | Whenever a project should be department-visible (no UI) |
| Link uids for work assigned before first sign-in | `npm run p2:backfill-uids` | Each time people are invited and assigned before they sign in |
| Bulk role assignment | `node scripts/p2-assign.mjs` | Optional (UI exists) |
| Roll a migrated project back to v1 | `npm run p2:migrate -- --rollback <pid>` | Emergency only; depends on the frozen v1 arrays |
| Set first `ownerUids` | `node scripts/p2-set-owner-uids.mjs` | Done once; does nothing afterwards |
| Close-date backfill | `npm run p2:backfill-closed-at` | Merged, deliberately not run |
| People directory bulk build | `npm run p1:directory` | Done once |
| Un-delete a project, add / remove an Owner, fix an e-mail | — | **Console** by hand (no script) |
| Publish rules | Not in the repo: no `.firebaserc`, no npm script, CI does not deploy (`firebase.json`, `.github/workflows/ci.yml`). CLAUDE.md says "Rules API" / Console | Every rules change |

`service-account.json` is present in the repo root today (ignored by git: `.gitignore:12`). CLAUDE.md says the earlier key file was deleted and the key should be revoked; a key file is back on disk.

### 2.9 Activity, comments, document size, quota

Growth and limits:

| Data | Storage | Pruning / paging | 1 MiB risk |
|---|---|---|---|
| v2 activity | one doc per event, forever | None. The app reads only the newest 500 per project (`storage-shim.ts:657`, `ACTIVITY_CAP` line 60). Older events exist but no screen and no backup reaches them | None |
| Task comments / check-ins | arrays inside the task doc; rules allow one new entry per write | None | Low (a task would need thousands of comments) |
| RAID | one doc per program with every item, its history and mitigation comments | None | Low–medium for multi-year programs (CRP has 8 RAID docs); grows for the life of the project |
| KR check-ins | array, max 400 (`rules:1561, 1587`) | Cap | None |
| Project doc | `programMeta` map, `recurring[]`, logs, plus frozen v1 arrays on 8 projects (CRP 77 KB measured 23/10) | None | Low |
| Workspace doc | `userPreferences`, `ownershipLog`, `config` | None | None |

Queries without a limit: project list (`storage-shim.ts:443, 446`); five sub-collections + approvals per project (`readV2.js:47-53, 122-125`); `members`, `invites` (twice: `data.ts:151-154` and `storage-shim.ts:361-364`); `users` listener (`data.ts:83-84`); `creditYears` (`creditYearsStore.ts:19`); snapshot people / projects (`creditYearsStore.ts:26`).

Reads at app start (Owner, 8 projects). Sub-document counts come from the local migration manifests of 4–13/11 (379 sub-docs then: CRP 240, MA 68, UBO 41, Treasury 14, others 16); the spec measured "~700 docs per full load" on 30/11 (work-structure spec S13), which includes growth since and rule look-ups.

| Source | Reads |
|---|---|
| `users` listener | ~10 (people who ever signed in) |
| `members` + `invites` (directory hook) | ~12; again on the first save or activity read |
| `workspaces/main` | 1 |
| Project list (member query + department query) | all projects incl. closed / deleted: 8–10 |
| Per non-closed project: 1 project doc + 5 sub-collection queries + approvals query | 8 + all sub-docs (≈ 400–600 today) + at least 1 per empty query |
| Rule look-ups (`get()` of workspace, own member doc, project doc per request) | Unverified how Firestore bills these per query; the spec's measured ~700 suggests 100–200 |
| **Total per full load** | **≈ 600–800 today** |

The same full load runs again each time the tab becomes visible after 60 s without unsaved work (`persistence.js:177-182`, `App.jsx:13860-13910`): workspace doc + project list + every loaded non-closed project through `peekProject` (`storage-shim.ts:138-159`). There is no cheap "has anything changed" check: a v2 save writes only the sub-documents, the project doc is untouched unless a project-level field changed (`execV2Save.js:109-119`).

Projection:

| Scenario | Docs per full load | Loads / user / day | Users | Reads / day |
|---|---|---|---|---|
| Pilot, measured 22–28/11 (spec S13) | ~700 | — | few | 2–8k |
| Department today (spec estimate) | ~700 for the Owner, less for members | — | 15 | ~30k |
| 2027 with Operation fully generated (+300–400 docs, spec R1; more if templates are many) | 1,000–1,200 | 5–10 | 10–15 | 50k–150k |
| 2028, if Operation 2027 is not closed, CRP / MA / UBO still open | 1,500+ | 5–10 | 10–15 | above quota most days |

Extra spikes, Owner only: opening Credits, Coaching or Team overview loads every closed project too (`App.jsx:13651-13653`); the Activity log window reads up to 500 events for every loaded project in one go (`App.jsx:7992`): with 20 projects that is up to 10,000 reads for one click. Backup JSON does both.

Spark limit is 50,000 reads per day (DESIGN.md line 117). When it is reached, reads fail for everyone; the app shows "Couldn't load" (`App.jsx:13455-13459`) until the quota resets (midnight US Pacific, mid-afternoon in Vietnam — from Firebase documentation, not verified here). The spec's answer is "re-measure after onboarding; above ~35k consider Blaze (≈ USD 0.5 / month)". Nothing in the app measures or warns.

Yearly growth that does not go away by itself: one Operation project per year stays loaded until the Owner closes it; multi-year change projects (CRP, MA, UBO) only grow; activity documents accumulate (storage only: 1 GiB on Spark is far away).

### 2.10 Schema versioning and dead weight

| Item | State | Evidence |
|---|---|---|
| `schemaVersion` | Only values: absent / 1 (v1) and 2. All 8 live projects are 2; new projects are created as 2 | `storage-shim.ts:644`, `persistence.js:128` |
| Frozen v1 arrays inside v2 project docs | Still there (`programs`, `actionItems`, `decisions`); never read by the app; downloaded with every project list and project read | `migrateV2.js:5-9, 224, 241` |
| v1 activity docs `workspaces/main/activity/{pid}` | Still there, unused while v2 | `storage-shim.ts:668-678` |
| v1 write path in the shim | Alive: whole-doc transaction with `rev` / `writeId` | `storage-shim.ts:746-802`, `persistence.js:89-113` |
| A way to create a v1 project today | In-app Restore of a backup that contains a project which is not live (for example deleted since): it goes down the v1 path and creates a v1-shaped document | `treeGuards.js:21-22`, `App.jsx:15212-15217`, `storage-shim.ts:785-787`. Edge case; not reproduced |
| First-run seed | Writes a v1 CRP project when `workspaces/main` is missing | `App.jsx:13464-13472` |
| v1 rules | Per-project `owner` / `operator` roles, v1 activity rule, legacy `workspaceOwner` e-mail branch | `rules:43-62, 244-257, 274-294, 81-85` |
| `data.ts` | v1 helpers nobody imports: `createProject`, `saveProject` (whole-doc `setDoc`, no merge), `hardDeleteProject`, `appendActivity`, `useMyProjects`, `useActivity`, `useUserPrefs`, `setCurrentProjectId`, `useDebouncedSaver`, `useWorkspaceBootstrap`. In use: directory helpers, `useProject`, member helpers, `fetchProjectOnce`, `upsertCurrentUser`, `saveAdhocLists` | `data.ts`; imports in `App.jsx:19`, `MembersModal.tsx:18-28`, `DirectoryModal.tsx:6-11`, `SearchModal.tsx:13`, `auth.tsx:9` |
| Three membership fields per project | `memberIds` (list query + v1 rule), `roles` map (v1), `memberUids` (v2 rule); kept in step by hand in three code paths | `storage-shim.ts:300-303, 318-320`, `data.ts:476-507`, `execRoleChange.js` |
| Two user lists | `workspaces/main/users` (self-registered) and `members` (Owner-managed) | `rules:168, 1643` |
| Tree adapter | Every load assembles the v1-shaped tree from sub-docs, every save splits the whole tree and diffs it against the cache | `readV2.js`, `planV2Save.js:404` |

P2.5 (remove v1 read path, frozen arrays, legacy owner e-mail) is not done and has no plan file beyond the roadmap line. It is a production data write (script + HOD approval) and is irreversible for `p2:migrate --rollback`.

### 2.11 Export for a move to company infrastructure / data warehouse

There is one export: **Backup JSON** (Owner, ⋯ menu) = `{ meta, projects, activity }` (`App.jsx:15176-15190`). There is no full-database export script in `scripts/`, Spark has no managed export, and no document describes an export format for a warehouse.

| Data | In Backup JSON? |
|---|---|
| Project trees: programs, work streams, tasks with comments / check-ins / close history, actions, decisions, RAID, templates, kind / year / lifecycle | Yes (assembled v1-shaped tree) |
| Roles (PM, Deputy, Sub-PM, PIC uids, coordinators) | Indirectly, under `__v2.roles` (`readV2.js:64-97`) |
| Approvals collection | Indirectly, under `__v2.approvals` |
| Workspace doc incl. `config`, `ownerUids`, `userPreferences` | Yes (`meta`) |
| Activity | Newest 500 events per project only (`storage-shim.ts:657`) |
| **People directory** (`members`, `invites`: names, aliases, departments, status, capacity) | **No** |
| **Credit-year snapshots** (`creditYears/*` and sub-docs) | **No** |
| **Key Results and splits** | **No** |
| Project membership, visibility (`memberIds`, `roles`, `memberUids`, `visibility`), `createdAt/By` | **No** (stripped at `readV2.js:31-40`) |
| Chat webhooks | No (by design) |
| Soft-deleted projects; projects the Owner is not a member of | No |
| `users` directory, migration / restore records, v1 activity docs | No |
| Sub-doc stamps (`version`, `updatedBy`, `updatedAt`), `picEmail` | No |

Consequences:
- A restore after a real loss brings back project trees only. The frozen year figures (the record used for performance) and KRs would be gone, and the aliases that tie old name strings to people would have to be rebuilt by hand.
- Without the directory, the backup's person strings cannot be mapped to people reliably.
- For a warehouse, the tree JSON is usable for tasks, but person fields are names and there is no stable export schema.

---

## 3. Structural findings

### 3.1 Display names stored where a stable id should be

| Field | Stored | Stable id beside it? | Read by |
|---|---|---|---|
| `task.pic`, `action.pic` | name | `picUid`, `picEmail` (rules only) | All UI, credit, Coaching, workload, My Work (`creditCalc.js:12, 120-147`, `coaching.js:114`) |
| `task.contributors[]` | names | `contributorUids[]` | same |
| `task.creditShares` | map keyed by **name** | none | credit (`creditCalc.js:59-62`); Replace person renames keys (`replacePerson.js:69-79`) |
| `updates[].author`, `checkIns[].author`, `resolvedBy` | name | `authorUid` on entries written since P2.3 | Coaching, mentions |
| RAID `owner`, `createdBy`, `approvedBy`, `validationOwner`, mitigation `pic`, history `author` | names | none (rules cannot check nested lists) | RAID views, My Work |
| `decision.author`, `decidedBy[]`, `action.decidedBy[]`, subtask `pic` | names | none | views |
| `project.projectLead` | name | none | lead credit (`creditCalc.js:120`) |
| `weightChangeLog[].by`, `closedBy`, year doc `closedBy`, log `by` | name | `closedByUid` on the year doc only | audit trail |
| `workspaces/main.userPreferences` | keyed by Google display name | none | landing view override (`App.jsx:13575`) |
| `workspaceOwner`, `ownershipLog` | e-mail | `ownerUids` | rules legacy branch |
| Snapshot `people/*`: `personKey` = e-mail, `name`; rows hold project / program / work stream / task **names** | frozen text + ids (`pid`, `taskId`, `uid`) | yes | closed-year reports |
| Add-hoc case `requesterDept`, `requestType` | **code** (label in `config`) | yes | good pattern (`adhocLists.js:2-5`) |
| Program `functionKey`, KR `functionKeys`, `ownerUid`, split `shares{uid}` | keys / uids | yes | good |
| KR `workstreamIds[]` | ids of one year's Operation project | yes, but roll-forward creates new ids | suggested split (`KeyResultsView.jsx:255`) |

All name strings resolve through one function, `canonicalPerson` (`directory.js:35-40`): e-mail, e-mail local part, display name, alias. It works while every historic spelling is an alias. It breaks, silently, when:
- the Owner renames a person and does not add the old name to aliases (nothing adds it: `DirectoryModal.tsx:118-134`): the person's old tasks become an unknown person `n:<name>` in live reports, their credit splits into two rows, My Work stops matching by name;
- two people end up with the same alias: the key is dropped for both (`directory.js:28-31`);
- an e-mail changes: person key changes; Lifetime shows two rows (old snapshot key, new live key).

A closed year is safe (frozen with name + uid). Open years and every non-credit report are not.

### 3.2 Numbers recomputed from live data with no snapshot

| Number | Frozen? | What can change it afterwards |
|---|---|---|
| Credit of a closed year (people, projects, KR credit) | Yes | Only Reopen + Close (re-reads live data, so later edits enter silently) |
| Credit of an open year, and "Lifetime" open part | No | Any weight, pool, PIC, share, task added / dropped. Weights are relative among siblings (`creditCalc.js:26-47`), so adding a task in year 2 of a multi-year project changes the points of every other open task |
| Lifetime pool of a multi-year project | Mixed | Year 1 frozen at year-1 weights, year 2 computed live on the current tree. The sum over years is not guaranteed to equal the pool once tasks are added after a close. Not tested numerically here — **unverified**, worth one worked example before the 2026 close (HOD still has to raise the CRP / MA / UBO pools) |
| On time / late, Coaching, Effort for past periods | Only the per-task `timing` of credited rows in the snapshot | Editing dates or reopening a task later |
| Workload / hours | No (current state by design) | — |
| KR progress and outcome | Stored on the KR doc; credit frozen at year close | Owner edits after the close (not blocked) |
| Project names in old reports | Snapshot keeps the name at close | — |
| Weight lock | `weightsLocked` is a client-side flag (`App.jsx:7006-7029`); rules only say weights are Owner-only (`rules:531, 691`) | The Owner can still change weights through any path; lock history is kept on the project doc |

### 3.3 Config in code that rules or data depend on

- `'ADHOC'` function key: rules `firestore.rules:543`, client `workStructure.js:23`, `projectLifecycle.js:52`.
- Domain regex in rules (`:33, :93`) vs env var in the client (`firebase.ts:26`): changing the env var alone changes nothing.
- Activity key allow-list duplicated: `activityDoc.js:5-8` and `firestore.rules:1478-1479`. Same for KR fields (`keyResultsStore.ts:21-22` / `rules:1550-1552`), year doc fields (`creditYearClose.js:170-175` / `rules:1520`), add-hoc case keys (`rules:550`), assignee / PIC / contributor key lists (`rules:626-630, 921-923, 1113-1116`). A new field on any of these needs a rules deploy before the code deploy; forgetting gives "permission denied" in production only. Emulator tests cover this as long as CI stays the gate.
- Function list `P-01…P-18` in code: adding or renaming a function is a release. Keys are stable, so no migration.
- `MAX_CHECKINS` 400, activity cap 500, list max 60: mirrored in rules or client.

### 3.4 Single points of failure

| What | Why |
|---|---|
| One Owner account | All admin rights; recovery by Console only |
| One maintainer with the key and the scripts | Restore, rollback, visibility, backfill, rules deploy |
| Backup JSON, taken by hand | Only recovery path on Spark (no PITR, no scheduled export); incomplete (2.11) |
| Daily read quota | Shared by all users; exhaustion stops the app for all |
| One 17k-line `App.jsx`, not type-checked | Known and accepted (Key Decision 14/10) |
| Rules published by hand | No deploy step in the repo; "what is live" is recorded in CLAUDE.md text |
| Legacy `workspaceOwner` e-mail still grants Owner | Second identity for the same right; must be cleared when Owners change |

---

## 4. Risk ranking

Likelihood (L) and cost (C): 1 low – 3 high. Timing: **Before rollout**, **Can wait** (with a trigger), **Accept**.

| # | Risk | L | C | Timing | Recommendation |
|---|---|---|---|---|---|
| 1 | Read quota: full re-read of all open projects on every open and focus; Operation 2027 adds hundreds of docs; app stops for everyone when 50k is hit | 3 | 3 | **Before rollout** | Decide now rather than "after measuring": either move to Blaze (spec's own estimate ≈ USD 0.5 / month, removes the cliff and unlocks scheduled export), or stay on Spark and add a cheap freshness check (for example a `lastChangeAt` stamp on the project doc written with each save, read first on focus). Sub-docs already carry `updatedAt`, so an incremental read is possible later without migration. Also stop the Activity log window from reading 500 × all projects |
| 2 | Recovery depends on CLI + key + maintainer; Backup JSON misses directory, year snapshots, KRs, membership, old activity | 2 | 3 | **Before rollout** | One read-only Admin script that dumps the whole `workspaces/main` tree (all sub-collections) to a dated JSON, run before each phase and monthly; document it in the Rollback table. Then extend the in-app backup with `members`, `invites`, `creditYears`, `keyResults`. Do one restore drill on a copy |
| 3 | Visibility has no UI; every yearly Operation project starts `restricted` with role holders only | 3 | 2 | **Before the first roll-forward (January 2027)** | Add the Owner control the Key Decision of 14/10 describes (Project settings, logged), and let roll-forward copy members, coordinators, visibility and webhook from the source |
| 4 | Work assigned before a person's first sign-in has no `picUid`; they cannot update it | 3 | 2 | **Before rollout** | Process rule for the onboarding day (everyone signs in first, then assign), plus a small fix: when a member doc is claimed or the directory reloads, let the Owner's next project save backfill all matching tasks, not only edited ones. Until then `p2:backfill-uids --summary` after each batch of new people |
| 5 | Rename without alias splits a person's history; names are the join key for credit and Coaching | 2 | 3 | **Before rollout** (small part) | On display-name change, add the previous name to `aliases` automatically. Moving the tree to uid keys is a larger change: **can wait** for the infrastructure move, but do it before any warehouse export |
| 6 | Single Owner; second Owner needs Console + code | 1 | 3 | **Can wait**, with a date | Keep the Console recovery steps tested. Before adding Owner 2: list projects for Owners by workspace role (not `memberIds`), in-app add / remove of `ownerUids` with log, drop the legacy e-mail branch, implement the "other Owner approves" rule. Remove the stale CLAUDE.md line (blocker 1 is fixed) |
| 7 | v1 dead weight: frozen arrays in 8 project docs, v1 write path, v1 rules, three membership fields, legacy owner e-mail, unused `data.ts` writers (`saveProject` overwrites a whole doc) | 2 | 2 | **Can wait** (after 4 stable weeks; before the infrastructure move) | Write the P2.5 plan: full export first, then strip frozen arrays and v1 activity by script, remove v1 branches from shim and rules, delete unused `data.ts` writers and the first-run seed. Make in-app Restore refuse to create a project that is not live |
| 8 | Multi-year pool: figures of later years drift from the pool after tasks are added post-close; closed-year tasks and KRs stay editable | 2 | 2 | **Before the 2026 year close** | One worked example on CRP (close 2026, add tasks in 2027, sum over years). Decide whether a closed year blocks reopening its tasks / editing its KRs, or whether Reopen + Close should show a diff before overwriting the snapshot |
| 9 | Multi-workspace not real: `main` and the domain are literals in client and rules | 1 (near term) | 3 | **Can wait** | Correct the claim in CLAUDE.md / DESIGN.md now. When a second department is real: one `wid` source in the client, rules generalised, function list into `config`. No AF data migration needed |
| 10 | Activity: only the newest 500 events per project are reachable or backed up; busy projects pass that within a year | 3 | 1 | **Can wait** | Page the Activity log by date; include full activity in the Admin export (risk 2) |
| 11 | Config in code: function list, default capacity, app URL in Chat cards, default departments | 2 | 1 | **Can wait** | Move the function list and default capacity to `config` when the list first changes; replace the hard-coded URL with `window.location.origin` (one line; needed on the day the URL changes) |
| 12 | Rules and client allow-lists duplicated; rules deploy is manual and not scripted | 2 | 2 | **Can wait** | Add a scripted rules deploy (CLI) with the ruleset id printed, and a CI check that the published ruleset equals `main`. Keep "rules first, then code" in the PR template |
| 13 | Webhook stored per project, readable by all project readers, re-pasted every year | 2 | 1 | **Accept** for now | Workspace-level default webhook in `config` with per-project override when roll-forward is touched (risk 3) |
| 14 | KR year selector shows only −2 … +1 years | 3 (in 2029) | 1 | **Can wait** | Build the list from the years that have KRs |
| 15 | Snapshot for a person without uid is unreadable by them later; e-mail change or re-created account splits a person | 1 | 2 | **Accept** | Note in the runbook: fix by Console; check after such an event |
| 16 | `service-account.json` on the maintainer's disk while CLAUDE.md says it was deleted | 2 | 3 | **Before rollout** | HOD confirms which key is active, revokes old ones, keeps the current one outside the repo folder |
| 17 | RAID kept in one document per program for the life of the project | 1 | 2 | **Accept** | Re-measure the largest RAID doc yearly with the export of risk 2 |

Routine yearly actions and what they force today:

| Yearly action | Code change? | Script / Console? |
|---|---|---|
| Roll Operation forward, generate quarters, new KRs, close year | No | No |
| Make the new Operation project visible to the department | No | **Yes** (script) or add each member by hand |
| Onboard / offboard people | No | Script only if assigned before first sign-in |
| Restore anything | No | **Yes**, always |
| Add / change an Owner | **Yes** (project list) | **Yes** (Console) |
| Change function list, default capacity, app URL, domain | **Yes** | Rules deploy for the domain |
| Second department | **Yes** | Rules deploy |

---

## 5. Where CLAUDE.md / docs no longer match the code

| Statement | Reality |
|---|---|
| "Owner in the app = `workspaceOwner` e-mail, rules = `ownerUids` → fix before a second Owner" (follow-up after wave 1) | Fixed in wave 2 PR-D: `roleUi.js:75-80`, `storage-shim.ts:174-179`. The remaining blockers are in 2.5 |
| Key Decision 14/10: "Owner switches a project to `department` in Project Settings, logged" | No such control. Script only (`p2:visibility`) |
| Key Decision 14/10 / DESIGN.md:79: "`wid` is a variable everywhere; AF config in `config`; no hard-coded domain / URL" | Partly: v2 sub-collection, `creditYears`, `keyResults` rules only. Client and the other rules are fixed to `main`; domain and URL are literals; `config` holds only `adhocLists` |
| Work-structure spec lines 54, 90, 105, 118: `config.functions`, `config.departments`, `config.capacityHours` | Functions in code; departments under `config.adhocLists`; default capacity in code (150), override per member |
| Roles spec line 134 / DESIGN.md:69: webhook in `private/settings`, Owner + PM only | On the project doc, readable by every project reader |
| File table: "`MembersModal.tsx` writes through its own path (`data.ts saveProject`)" | It uses field-level `updateDoc` helpers (`data.ts:461-507`); `saveProject` in `data.ts` is unused |
| "Service-account key used … local file deleted" | `service-account.json` exists in the repo root (git-ignored) |
| Rollback row "Lost Owner: set `workspaceOwner` to the e-mail" | Still works (legacy branch `rules:81-85`), but a real owner change must also edit `ownerUids` |
| `firestore.rules:6-25` header | Describes the old owner / operator / member model and `firebase deploy` with a project id that is not in the repo |
| `data.ts:107` comment "default 140" | Default is 150 (`loadHours.js:10`) |

## 6. Not verified

- Live production data: actual `memberIds` of each project, current document counts, size of RAID docs, whether any project is `department`, whether duplicate `members` e-mails exist.
- How Firestore bills rule `get()` calls for collection queries; the exact reset time of the daily quota.
- Numeric behaviour of the lifetime pool across a year close (3.2).
- Firebase Auth behaviour when a Google account is re-created with the same e-mail.
- How rules are actually published (no script in the repo).
- `scripts/` were read for paths and guards only, not run.
