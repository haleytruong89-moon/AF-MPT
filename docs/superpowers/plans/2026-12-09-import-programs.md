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

Tasks, in order: rules `importRequests` + emulator tests (create by PM / Deputy / Coordinator, read
Owner + submitter, update Owner decide / submitter withdraw, no delete, size and key limits) → shim
read / write helpers → submitter "Import plan…" (reuses the PR 2 preview, read-only) + "Sent for
approval" item → Owner "Waiting for you" item + approve (reuses `confirmImportPrograms` on the stored
rows, PM choice for new programs) / reject with reason → Chat + Activity → check every end-date edit
path appends `deadlineHistory` (baseline, spec D3). Detailed tasks written when PR 2 is merged.
