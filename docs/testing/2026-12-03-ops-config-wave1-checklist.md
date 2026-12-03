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
