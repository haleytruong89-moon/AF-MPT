# Backup JSON — format 2

Owner: ⋯ → Export / Import → **Backup JSON**. Since ops wave 1 PR D (03/12/2026) the file is `format: 2`.
Before it starts, the app shows the estimated Firestore reads (free plan: 50,000 a day); keep the tab open while it reads (progress toast per project).

## Sections

| Key | What | Restored today by |
|---|---|---|
| `meta` | Workspace meta as the app sees it (project ids, names) | — (reference) |
| `projects` | Every project as the app tree (programs, work streams, tasks, actions, RAID, decisions); webhooks removed | v1 project: in-app **Restore JSON**. v2 project: `npm run p2:restore -- <pid> --backup <file>` (preview → HOD approves → `--apply --expect <hash>`) |
| `activity` | **All** events per project, newest first (format 1 kept only the newest 500 of a v2 project) | Not restored (p2-restore only counts them). Kept for audit / manual lookup |
| `workspace` | `workspaces/main` doc (`ownerUids`, `workspaceOwner`, `config`, names…), any webhook key removed | Manual, by the maintainer (Firebase Console or an Admin SDK script, previewed and approved like any data change) |
| `directory` | `members/*` and `invites/*` as `{ id, data }` | Manual, as above (`members` id = uid) |
| `projectsAccess` | Per project: `memberUids`, `memberIds`, `visibility`, `coordinatorUids`, `ownerUids`, `programMeta` (PM / Deputy / dates), `kind`, `year`, `lifecycle`, archive / delete stamps | p2-restore keeps live access; use this to repair access by hand if needed |
| `keyResults` | Each KR doc `{ id, data, split }` (`split` = `private/split`, the credit split) | Manual |
| `creditYears` | Each closed year `{ id, data, people: [...], projects: [...] }` (frozen year-end snapshot) | Manual; never rewrite a closed year without HOD approval |

Timestamps appear as `{ "seconds": …, "nanoseconds": … }`.

## Notes
- In-app Restore reads only `meta`, `projects`, `activity`; the other sections are ignored.
- A full restore script for the workspace sections is planned for wave 2.
- The file contains people's names, emails and credit: store it like the Excel exports (HOD drive, not chat).
