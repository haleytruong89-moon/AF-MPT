# UI/UX playbook — lessons from AF-MPT

Written for: whoever builds or reviews another small internal app (a person or Claude). Each
section says what AF-MPT did first, what went wrong, the rule that fixed it, and how it was built.
Stack-neutral; AF-MPT itself is React + Firestore, but nothing here depends on that.

Sources in this repo, for detail: `docs/superpowers/specs/2026-11-27-nav-shell-design.md`,
`2026-11-13-p4-role-ui-design.md`, `2026-11-13-wave3-design.md`, `2026-12-03-ops-config-wave1-design.md`;
reviews `docs/reviews/2026-11-11-ux-review.md`, `2026-11-25-ux-routine-audit-2.md` and
`docs/reviews/2026-11-25-ux-audit/market-practices.md`.

---

## 1. Layout: one shell that never jumps

**Before.** A header with 11 tabs and ~10 buttons. It wrapped to two or three lines depending on
the page and the screen width, so buttons moved under the cursor. Tabs mixed three kinds of pages
(my pages, one project's pages, management pages).

**Rule.** One fixed shell for every page:

```
┌──────────┬───────────────────────────────────────────────────────────┐
│ SIDEBAR  │ Title · role chip · progress   [Saved] [Scope] 🔍 ? ⋯     │ ← 56 px, one row
│ 240 px   ├───────────────────────────────────────────────────────────┤
│ MINE     │ Plan | Actions | Decisions | RAID | Dashboard             │ ← tabs of the open object only
│  My Work │                                                           │
│  Briefing│                    page content                           │
│ PROJECTS │                                                           │
│  • A 62% │                                                           │
│  • B 40% │                                                           │
│  Closed ▸│                                                           │
│ MANAGE   │                                                           │
│  Team …  │                                                           │
└──────────┴───────────────────────────────────────────────────────────┘
```

- Sidebar groups by *kind of page*: Mine / the tracked objects / Management (by role).
- Each object in the sidebar shows a health dot **with a text title** and a % — the list is also
  a status board. Old or closed objects sit in a collapsed group; archived ones leave it.
- Switching object keeps the current tab (Plan stays Plan).
- Below ~960 px the sidebar is a drawer; its open/closed state is remembered per browser.
- When the object list grows every year, group it (e.g. CHANGE / OPERATION) and load closed
  objects only when opened.

## 2. Role-based UI: land on my work, see only what I can do

**Before.** Everyone saw every tab and every button; members clicked buttons the server then
refused ("permission denied"), and lost the edits they had typed.

**Rules.**

- **Tiers for the UI only**: owner / manager / member, computed from the real roles. Tabs, menus
  and landing page follow the tier. The server rules stay the only authority.
- **Landing**: owner → portfolio; manager → their part of the plan, filtered; member → My Work.
- **Capabilities in one pure module** (AF-MPT: `src/roleUi.js`): `canEditTaskDates`,
  `wsCapabilities`, … each mirroring a rule, each unit-tested per role. Screens call the module;
  no ad-hoc `if (role === …)` in components.
- **Hidden vs locked**: hide what the user never does; lock (greyed + one-line reason) what they
  might expect to do, so they know who to ask.
- **View as** (owner previews another person's screen) is strictly read-only.
- **Rare actions in one ⋯ menu** with sections Export / Import / People / Project, filtered by tier.
- **One "Plan" tab with a remembered view switch** (Mind map / Outline / Gantt) instead of three tabs.

## 3. Saves the user can trust

**Before.** The screen showed the edit even when the save failed; activity lines and Chat
messages were sent before the save; two tabs overwrote each other.

**Rules.**

- Save chip in the top bar: *Saving… / Saved / Not saved – Retry*.
- Optimistic UI is fine **only** if a refusal reverts to the last saved state and says which item
  was refused and why.
- Side effects (activity log, notifications, Chat) run **after** the save succeeds.
- Each record carries a version; writes check it in a transaction; a stale write is refused with
  "Someone changed this — reloaded".
- Coming back to the tab reloads only what changed (a cheap `changedAt` stamp), never while a
  save is pending.
- Destructive or bulk actions: preview (counts + names) → confirm → do → report the real result.

## 4. Status, colour and numbers

- Fixed vocabulary, one word per state, English labels kept consistent across pages.
- One foreground/background token pair per state; colour is never the only signal (text,
  title, or icon too). Dropped = strikethrough, Submitted = dashed / amber, Overdue = red.
- "On time" has **one** definition used on every page (AF-MPT: compare the submit date with the
  due date, not the approval date — the user should not be penalised for a slow approver).
- Numbers (%, points, dates, counts) in a tabular mono font.
- Dates and "today" in the users' time zone, computed in one helper.

## 5. Theme: one token module, tested

- All colours and fonts in one file (`templates/theme.js`). Components import tokens; no hex
  codes elsewhere. AF-MPT moved 143 hard-coded colours into tokens in one PR.
- A unit test (`templates/theme.test.js`) checks every text/background pair at ≥ 4.5:1 (WCAG AA)
  and that shared components contain no old palette values.
- Borders rather than shadows; 6–10 px radii; one accent colour for the single primary button.
- Icons from one icon set in the chrome; emoji only inside generated text (messages, minutes).

## 6. Daily, weekly, monthly: design by rhythm

The best review method found: a table of **role × rhythm** — for each role (member, sub-lead,
lead, owner) and each rhythm (day, week, month, quarter, year), list what they open, what they
decide and how many clicks it takes. Then compare with market practice (Asana My Tasks, Linear
Inbox, Jira dashboards…). AF-MPT's 35 criteria; the ones that mattered most:

| Rhythm | Criterion |
|---|---|
| Day | Home = my work, bucketed (Overdue / Today / This week / Later), filled automatically |
| Day | "Waiting on me" (approvals, blockers, mentions) above plain due-date order |
| Day | Quick actions from the list (update, submit, open in a side panel without leaving) |
| Week | Briefing / meeting view generated from live data, scoped to what I manage |
| Week | Approvals queue with age; escalate after 3 working days |
| Month | Workload per person (open = planned + in progress; awaiting approval shown apart) |
| Month | Slippage shows the change of date, not only the current date |
| Quarter | Roles can be reassigned with a preview ("Replace person") and a log line |
| Year | Close the year: numbers of a closed year never change; closed / archived items stay readable |

## 7. Settings instead of code

**Before.** Thresholds, holidays, department lists were constants; every yearly change was a
code change and a deploy.

**Rules.** An Owner-only Settings page with sections (calendar, capacity, workload thresholds,
reminders, lists). Each value shows its default and "Reset to default"; validation between values
(e.g. stretched < overloaded). List items have a stable code, can be renamed or hidden, never
deleted — old records keep their label. Thresholds that feed performance scoring can stay in
code on purpose; say so.

## 8. Lifecycle words

| Action | Meaning | Reversible |
|---|---|---|
| Drop (task) / Cancel (action) | Not done, kept for history | Yes |
| Close (project) | Finished; loads on demand | Reopen |
| Archive (project) | Hidden from tracking views; still in My Work and reports | Unarchive |
| Delete (project) | Soft delete, owner only, recoverable by admin | Admin |

No hard delete of work items in the UI.

## 9. How the work was run

- Review → owner picks options (each with pros / cons + a recommendation) → mockup approved →
  spec → plan → small PRs, one purpose each, against main (no stacked PRs) → CI green → merge.
- Every PR that changes a screen ships a short manual checklist (role, steps, expected result) the
  product owner runs.
- One person + Claude maintained a 15k-line monolith this way without a rewrite: change the
  minimum, keep each PR revertable in one commit.
