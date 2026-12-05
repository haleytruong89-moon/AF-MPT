# Ops config wave 1 — checklist (HOD)

Spec: `docs/superpowers/specs/2026-12-03-ops-config-wave1-design.md`. Hard-refresh after each merge.

| # | PR | Do | Expect |
|---|---|---|---|
| A1 | A | My record of a person who submitted a task on its due date and it was approved a few days later | Counted **on time** (was late before) |
| A2 | A | Dashboard → by person, same task | On time, same as Coaching |
| A3 | A | Credits → Lifetime; Coaching credit column; Team overview credit | Same cp per person on all three |
| A4 | A | My Work, "Nothing urgent today" card | "… cp earned in 2026" |
| A5 | A | Before 07:00, add a decision; download an Excel export | Date = today (not yesterday) |
| B1 | B | Two browsers (or PCs): A edits a task, B switches tab away and back after 1 minute | B sees the edit; projects nobody edited are not re-read (DevTools Network: fewer Firestore calls) |
| B2 | B | A PM / Assignee saves a task after the rules are published | Save OK (no "denied"); nothing else changes for them |
| B3 | B | Owner: Activity log window, All projects | First 5 projects listed; "Load 5 more projects" reads the next ones; picking a project reads only it |
| B4 | B | Owner, after a busy day: Firebase Console → Firestore → Usage vs the app | No banner under 30,000 reads; amber banner 30,000–39,999; red from 40,000 (app figure is approximate) |
| C1 | C | Before merge: export JSON + Excel of every project (data phase rule) | Files saved |
| C2 | C | Owner: People directory (or My Work) | If someone was assigned work by name before their first sign-in: "N assignment(s) not linked yet" + Link now; otherwise no banner |
| C3 | C | Link now → read the list (person — PIC / Contributor of task / action, "+ member") → Link now | Toast "Linked N"; banner gone; Activity of each project: "People linked by the Owner: N item(s)"; the person reloads and sees the work in My Work |
| C4 | C | People directory → Edit a person → change the name → Save | Old name appears in Aliases; their credit / Coaching / RAID history still shows under them |
| D1 | D | Owner: ⋯ → Export / Import → Backup JSON | Confirm shows "about N events … about M Firestore reads" before anything is read; Cancel reads nothing more |
| D2 | D | Download | Progress toast per project; file `workspace_backup_<date>.json` with `"format": 2` and sections workspace, directory, projectsAccess, keyResults, creditYears |
| D3 | D | Search the file for "webhook" | No match |
| D4 | D | Activity of CRP in the file vs Activity log in the app | File has all events (older than the newest 500 too) |
| D5 | D | Restore JSON with the new file (v2 project) | Same message as before: restore by script `p2:restore` |
| E1 | E1 | Owner: sidebar MANAGEMENT → Settings. PM / member: sidebar | Owner sees Settings (Calendar, Capacity, Workload, Reminders, Usage); others do not |
| E2 | E1 | Calendar: add the 2027 Tet days (e.g. 05/02–11/02/2027) → Save calendar | Toast "Settings saved"; reload → still listed under 2027 |
| E3 | E1 | Operation project: Create tasks for Q1 2027 with a template due "5th of the month after" | February item due on the first working day after Tet, not on a holiday |
| E4 | E1 | Capacity: 150 → 140, Save; Team overview | Hours badges use 140 for people without their own capacity; People directory shows "140 (default)" |
| E5 | E1 | Workload: overloaded at 8 open tasks, Save; Team + Portfolio | A person with 6–7 open tasks no longer red (same on both pages) |
| E6 | E1 | Reminders: escalate after 5 working days, Save; a close request waiting 4 working days | Not escalated; "Reset to default" puts 3 back |
| E7 | E1 | Type 0 or 2.5 in a number, or amber ≥ red | Save disabled, message "Enter a whole number from … to …" / "amber … below the red" |
| E8 | E1b | Workload: stretched at 4 open tasks, Save; Team | A person with 3 open tasks (no overdue, no hours) shows balanced, with 4 stretched; stretched ≥ overloaded → Save disabled |
| E9 | E2 | Owner: Settings → Lists; Operation project ⋯ → Add-hoc lists… | Lists shows Departments, Add-hoc request types, sources, root causes; the menu item opens Settings at Lists (no separate dialog) |
| E10 | E2 | Lists: add source "Vendor", rename cause "Unforeseen" → "Unexpected", hide cause "Planning gap", Save lists; open Case details of an Add-hoc case | Source offers Vendor; cause reads "Unexpected"; "Planning gap" not offered (a case that already has it shows "Planning gap (hidden)"); Add-hoc review and its Excel show the new names |
| E11 | E2 | Operation functions: rename P-07, hide P-09, add "Payroll" in "Data, people & strategy", Save | New one gets P-19; Function picker on an Operation program, Case details Process and Key Results show the new names; P-09 not offered except where already chosen ("(hidden)"); Add-hoc stays fixed |
| E12 | E2 | Hide every item of a list, or give two items the same name | Save disabled, message "Keep at least one … shown" / "… listed twice" / "same name" |
| E13 | E2 | Departments: add "Purchasing"; New project → Project settings → Contributor registry | Default contributors = shown departments (with Purchasing); "Seed defaults" uses the same list |
| E14 | E2 | People directory → edit a person | Department is a picker of the shown departments; a person whose department was typed before keeps it, marked "(not in list)" |
| F1 | F | Owner: Project settings of a v2 project | Box "Visibility" shows Restricted or Department; PM / member see no button |
| F2 | F | Restricted project → Make department-visible… | Confirm lists the active people outside the project who will be able to view and comment; after OK, Activity "Visibility: Restricted → Department"; that person (other PC) sees the project after reload |
| F3 | F | Department project where someone outside the members holds an open task → Make restricted… | Message lists that person and the task; nothing changes. Add them in Members, try again → confirm lists who will no longer see it; OK → Activity "Visibility: Department → Restricted" |
| F4 | F | New project → Copy structure from a project with members, a Coordinator, Department visibility and a Chat webhook | "Also copy" lists each one, ticked; a deactivated person is not listed |
| F5 | F | Create with every box ticked; open the new project | Members, Coordinator (Roles…), Visibility Department, webhook in Project settings; Activity has a line for each |
| F6 | F | Copy structure again, untick everything | New project restricted, only you and the people given a role; no webhook |
| G1 | G | Owner: sidebar MANAGEMENT → Archive. PM: sidebar | Owner sees Archive (list + "Archive projects of a year"); a PM sees the list only, no Unarchive / bulk; a member sees no Archive |
| G2 | G | Project settings of a project with open tasks → Archive… | First confirm explains what hides; second confirm gives the open task / action counts; after OK the project leaves the sidebar, Portfolio, Briefing, Meeting, Minutes, All-projects Gantt / Actions / Decisions / RAID; Activity "Archived project" |
| G3 | G | The PIC of an open task in that project: My Work | The task is still there, project shown as "… · Archived project"; updating it works and the project name is not changed |
| G4 | G | Team, Credits, Effort, Coaching, My record | The archived project still counts |
| G5 | G | Search (Ctrl+K) a task name of the archived project; tick "Include archived". Activity log: tick "Include archived" | Not found until ticked; the archived project appears in the project filter only when ticked |
| G6 | G | Archive → Open on the archived project | Opens it with a banner "Archived project … Unarchive"; Unarchive → back in the sidebar; Activity "Unarchived project" |
| G7 | G | Archive → "Load details" (if shown), choose a year | Closed projects and projects with no open item are ticked, projects with open work are not; the text counts open items; Archive N… → confirm → all leave the sidebar |
| G8 | G | Archive a closed project, reload the app | It is not loaded at start (Archive shows "not loaded" until Load details); the Closed group of the sidebar no longer lists it |
