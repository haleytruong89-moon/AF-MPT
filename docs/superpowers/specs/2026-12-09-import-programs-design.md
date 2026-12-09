# Import programs into an existing project + PM import requests — design

Status: draft for HOD review (09/12/2026). PR 1 (Download template, #117) is separate and already open.

## 1. Why

- The Owner creates a project, assigns PMs, then the plan arrives program by program. Today Import
  Excel only creates a **new** project, and only the Owner can run it.
- Typing every task by hand is slow for PMs; importing everything through the Owner is slow for the Owner.
- Decision 14/10/2026: bulk upload needs Owner approval. Decision 14/10: a single plan edit within
  the work stream dates needs no approval. Both stay.

## 2. Decisions (HOD 09/12/2026)

| # | Decision |
|---|---|
| D1 | PM / Deputy of any program of the project, and the project's Coordinators, may **submit an import request**. Nothing is written to the plan until the Owner approves. |
| D2 | The Owner approves (the Owner's client writes the plan) or rejects with a required reason. |
| D3 | After approval the plan is **baselined, not locked**: work stream dates are Owner-only (already the rule); task end dates beyond the work stream go through "Request deadline change" (already); daily edits (status, updates, PIC, dates inside the work stream, a single new task) stay as today. The imported end date stays visible as "Original end". |
| D4 | The Owner can import programs directly into an existing project (no request), with the same preview. |

## 3. PR 2 — Owner: "Import programs into this project…"

Entry: project ⋯ menu (Owner, v2 project, not archived / closed). Same template as PR 1; the
`Project` column is ignored (the open project is the target).

Flow: choose file → **preview** → confirm → write → Activity `programs_imported` ("Imported 2 programs, 5 work streams, 48 tasks").

Preview shows, before anything is written:
- per program: new or existing, its work streams (new / existing), task count, date range;
- people: unknown names (blocking, as today: nothing saved), people who are not project members
  (added as members on confirm, as New project / Import does today);
- blocking errors: a row without a task name, an end date before the start date, an unreadable date,
  a status other than Planned / In Progress (Completed / Dropped are not imported into a running plan).

Matching rules (my call, simplest safe rule):
- Program name equal (case and spaces ignored) to an existing program → tasks go into that program;
  otherwise a new program (no PM; the Owner assigns it in the preview or later in Roles…).
- Work stream: same rule inside its program.
- A task with the same name already in the same work stream → **skipped and listed** (no duplicates,
  no overwrite). Import never changes or removes existing tasks.

Work stream dates: a new work stream gets start = earliest task start, end = latest task end.
An existing work stream keeps its dates; tasks outside them are blocking errors.

Write path: the existing v2 save (Owner), in batches (≤ 8 work streams per batch, as today).
A failed batch → the preview reports which programs were written; re-running the import skips
the tasks already there (same-name rule).

No rules change. Data change: yes (only when the Owner confirms).

## 4. PR 3 — import request (PM / Deputy / Coordinator → Owner)

### Data

`workspaces/main/projects/{pid}/importRequests/{reqId}` (v2 projects only):

| Field | Meaning |
|---|---|
| `status` | `Pending` / `Approved` / `Rejected` / `Withdrawn` |
| `submittedByUid`, `submittedAt` | the submitter (server time) |
| `fileName`, `note` | file name, optional note to the Owner |
| `rows` | the parsed rows (same fields as the template; ≤ 500 rows, ≤ 600 KB) |
| `summary` | counts shown in lists (programs, work streams, tasks) |
| `decidedByUid`, `decidedAt`, `reason` | Owner's decision; `reason` required on Rejected |
| `result` | after approval: counts written, tasks skipped |

The request stores the **rows**, not a built plan: the Owner's preview re-checks them against the
project as it is at approval time.

### Rules (change, emulator tests required, HOD publishes)

- create: v2 project; the author is PM / Deputy of a program of the project or a Coordinator of the
  project; `status == 'Pending'`; `submittedByUid == request.auth.uid`; size limits; allowed keys only.
- read: the Owner and the submitter (other PMs do not see each other's drafts).
- update: the Owner sets Approved / Rejected (+ reason) and `result`; the submitter sets Withdrawn
  while Pending. Nothing else changes.
- delete: never (the record stays).

The plan itself is still written only by the Owner's client on Approve, so no task / work stream /
program rule changes.

### Screens

- **Submitter**: project ⋯ → "Import plan…" → template / upload → same preview (read-only checks) →
  "Send to Owner for approval" (optional note). My Work "Sent for approval" lists it (Pending /
  Approved / Rejected + reason, kept 7 days after the decision, like task requests). Withdraw while Pending.
- **Owner**: "Waiting for you" (My Work + Portfolio strip) gets "Import request — CRP · 2 programs, 48 tasks · 1 day".
  Open → the PR 2 preview built from the stored rows, plus PM choice for new programs (default: the
  submitter if they are a PM / Deputy) → Approve (writes, as PR 2) or Reject (reason required).
  Escalation colour after 3 working days, as other approvals.
- Google Chat card on submit (to the project webhook) and on decision, if a webhook is set.
- Activity: `import_requested`, `import_approved` (with counts), `import_rejected`.

### Baseline (D3)

- Imported tasks are created with their end date; the first later change of the end date appends to
  `deadlineHistory`, so "Original end" (Export Excel, task panel) shows the imported date.
  The plan will check every end-date edit path records `deadlineHistory`; any path that does not is fixed in PR 3.
- No new lock: the existing rules already make work stream dates Owner-only and send task dates
  beyond the work stream to "Request deadline change".

## 5. Not in scope

- Updating or deleting existing tasks by import (only adds).
- Import into v1 projects (none left), archived or closed projects.
- Import of actions, decisions, RAID.
- PM importing without approval.

## 6. Order and rollback

1. PR 2 (no rules). Rollback: revert; imported items are normal tasks (Drop them if wrong; the
   Activity line lists what was imported).
2. PR 3 (rules). Order: CI green → HOD publishes rules (keep the previous ruleset id) → merge.
   Rollback: point `cloud.firestore` back to the previous ruleset, revert the merge; pending
   requests stay as documents and are ignored by the old app.
3. Before the first real import: HOD exports JSON + Excel of the target project.

## 7. Open questions for HOD

None blocking. My calls, to confirm while reading: same-name tasks skipped (not updated);
Completed / Dropped rows refused in import into a running project; other PMs do not see a
colleague's pending request.
