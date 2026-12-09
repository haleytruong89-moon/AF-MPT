# Import programs + PM import requests — plan

Spec: `docs/superpowers/specs/2026-12-09-import-programs-design.md`. PR 1 (template) merged as #117.

## PR 2 — Owner imports programs into an existing project (no rules change)

- `src/importPrograms.js` (pure): `importStatus`, `importPreview(tree, rows, { resolvePerson, groups })`,
  `importSummary(counts)`, `applyImport(tree, preview, { newId, parseRefs })`. Tests `tests/unit/importPrograms.test.js` IP-1..8.
- App: `readImportRows(file)` (first sheet → normalized rows, Excel row numbers); `previewImportPrograms`,
  `confirmImportPrograms` (flush pending save → re-run the preview on the latest tree → add new members
  (`addMembersV2`) → `applyImport` → `updateProject` → Activity `members_added`, `programs_imported`).
- `src/components/ImportProgramsModal.jsx`: template, choose file, preview (programs / work streams new or
  existing, task counts, date ranges, skipped names, blocking errors, new members, not signed in), Import N tasks.
- Menu: project ⋯ → "Import programs…" (Owner, v2, not closed / archived, not View as).
- As built: new programs have no PM (assigned in Roles… after; spec §3 allows "or later").

### Check (Owner, on a test project first)

| # | Steps | Expected |
|---|---|---|
| IP1 | Project ⋯ → Import programs… → Download template | Same 5-sheet template as Import Excel |
| IP2 | Fill 2 rows for an existing program / work stream and 2 rows for a new program; choose the file | Preview: existing program "Existing", new one "New program", dates of the new work stream = earliest start → latest end |
| IP3 | Add a row whose task name is already in that work stream | Listed as "Skipped (already there)", not counted |
| IP4 | Put an unknown PIC, a Completed status, `31/02/2027`, an end date after the existing work stream end | Each listed with its row number; Import button disabled |
| IP5 | Fix, choose again, Import | Tasks appear; save chip Saved; Activity "Imported from …"; existing tasks unchanged |
| IP6 | A PIC who is not a member of a restricted project | Preview says "Added as project members: …"; after import they see the project |
| IP7 | PM / member; closed or archived project | No "Import programs…" in the menu |

## PR 3 — import request (rules change)

As built:
- Rules `importRequests/{reqId}` (`firestore.rules`): create by PM / Deputy of `asProgramId` or a Coordinator
  (`asProgramId` null), Pending, own uid, server time, 1–500 rows, allowed keys, project not closed / archived;
  read Owner + submitter; update: Owner → Approved / Rejected (reason required on Rejected), submitter → Withdrawn,
  only while Pending; no delete. Emulator tests `tests/rules/w14-import-requests.test.js` W14-1..8.
- Shim: `submitImportRequestV2`, `listImportRequestsV2` (Owner: all; others: own), `updateImportRequestV2`
  (transaction: still Pending at the read version).
- Pure `src/importRequests.js` (`submitterRole`, `importRequestLabel`, `ownerImportItems`, `submitterImportItems`)
  + `ownerQueue` kind `import`; tests IR-1..5.
- UI: project ⋯ → "Import plan (Owner approves)…" (PM / Deputy / Coordinator) → same preview → note →
  "Send to Owner for approval". My Work block "My import requests" (pending + decided 7 days, reason, Withdraw)
  / Owner "Import requests waiting for you" + Portfolio "Waiting for you" (Import request, working days) → Review:
  preview re-built on the project as it is now, "Make <submitter> PM of the new programs" (PM / Deputy
  submitters), Approve and import (writes as PR 2, then marks Approved with counts) / Reject (reason).
  Chat card on send / approve / reject when the project has a webhook. Activity `import_requested`,
  `import_withdrawn`, `import_approved`, `import_rejected`.
- Baseline (D3): every task end-date edit path (task panel, deadline approval, My Work approval) already
  appends `deadlineHistory` (`logDeadlineChange` / approval entries), so "Original end" = the imported date. No code change.
- Requests are read when My Work or Portfolio opens (1 read per open v2 project for the Owner; for others,
  only projects where they are PM / Deputy / Coordinator).

### Check

| # | Who | Steps | Expected |
|---|---|---|---|
| IR1 | PM | Project ⋯ → Import plan (Owner approves)… → template → fill → choose | Preview as PR 2; button "Send to Owner for approval"; a note box |
| IR2 | PM | Send | Toast; My Work "My import requests": Waiting for Owner approval; project plan unchanged |
| IR3 | Member (no role) / another PM | Project ⋯ | Member: no menu item. Another PM: does not see the first PM's request |
| IR4 | Owner | My Work and Portfolio | "Import requests waiting for you" / "Import request" row with working days → Review |
| IR5 | Owner | Review → Reject without reason; with reason | Disabled; then PM sees Rejected + reason in My Work; Activity + Chat |
| IR6 | PM → Owner | Send again → Owner Approve with "Make … PM" ticked | Tasks imported; the new program has the PM; PM sees Approved; Activity + Chat |
| IR7 | PM | Withdraw a pending request | Gone from the Owner's list |
| IR8 | Owner | Approve a request after a PM added the same task by hand | That task listed as skipped; the rest imported |
