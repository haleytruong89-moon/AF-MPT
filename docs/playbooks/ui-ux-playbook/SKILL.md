---
name: internal-app-ui-ux
description: UI/UX and layout rules for small internal work apps (trackers, approval flows, team dashboards, back-office tools for 5–50 people with roles). Use when building or reviewing the screens, navigation, buttons, permissions-in-the-UI, save feedback, settings or colour theme of such an app, or when asked to "apply the AF-MPT layout / UI rules" to another app. Distilled from what was built, used and corrected in AF-MPT (Dec 2026).
---

# Internal app UI/UX rules (from AF-MPT)

These are rules, not suggestions: each one fixed a real complaint in AF-MPT. Apply them when you
design a screen, add a button, or review an app. Background and the "why" for each rule:
`playbook.md`. A review checklist to run before calling a screen done: `checklist.md`.
A starting theme and its contrast test: `templates/`.

## The 12 rules

1. **One shell, never jumping.** Fixed left sidebar (≈240 px, dark) + one-row top bar (≈56 px).
   Sidebar groups: *Mine* (my work, with a count), *Work* (the objects people track), *Management*
   (only for those who manage). Top bar: page or object name, my role chip, save status, search,
   help, one ⋯ menu. Below ~960 px the sidebar becomes a drawer. Nothing re-flows when data loads.
2. **Land on my own work.** The first screen depends on the role: a member lands on My Work
   (overdue and "waiting on me" first), a manager on what they manage, the owner on the portfolio.
   Managers get *My Work + Waiting for you + My team*, not a different app.
3. **Show only what the user can do.** Compute capabilities in one pure module that mirrors the
   server rules. A control the server would refuse is hidden, or shown locked with a one-line
   reason ("Only the Owner changes dates of a work stream"). Never offer a button that fails.
   The UI hides; the server enforces. Hiding is not security.
4. **Few buttons in the header.** Rare actions (export, import, backup, members, settings) go into
   one ⋯ menu with sections (Export / Import / People / Project), filtered by role. Primary action
   per screen: one, filled accent. Everything else: outline.
5. **Honest saves.** A save chip says *Saving… / Saved / Not saved – Retry*. Nothing looks saved
   unless the server accepted it. A refused save reverts the screen to the saved state and names
   the item. Notifications, activity log lines and chat messages are sent only after the save
   succeeds. Concurrent edits: version check in a transaction; never silently overwrite.
6. **One word and one colour per status, never colour alone.** A fixed status vocabulary
   (Planned / In progress / Submitted / Completed / Dropped / Overdue) with one token pair each;
   every colour dot carries text or a title. Numbers in a tabular mono font so columns line up.
7. **One token file.** All colours and fonts in one module; a unit test checks every text /
   background pair at ≥ 4.5:1 and fails the build on a hard-coded colour in shared components.
   Borders over shadows. Icon set for the chrome (e.g. Lucide), not emoji.
8. **Approvals in place.** Approve / Reject inline where the item is shown, reject needs a reason,
   show "waiting N working days" (red at 3), escalate after 3 working days. No self-approval.
   The submitter sees "Sent for approval" until it is decided.
9. **Never lose history.** No hard delete of work items: Drop / Cancel / Close / Archive, each
   reversible and logged. Archive hides from tracking views but keeps open items in My Work and
   in every report; offer "Include archived" in search and logs.
10. **Settings, not code.** Thresholds, holidays, capacity, picklists live in an Owner settings
    page; each value shows its default with "Reset to default". List items are hidden, never
    deleted, and have stable codes so old records still read.
11. **Preview before anything bulk or risky.** Bulk archive, import, replace person, restore:
    show what will change (counts + names), then confirm. Import validates everything first and
    writes nothing if one row is wrong.
12. **Plain-word refusals and empty states.** Every empty list says why it is empty and what to
    do next. Every refusal says who can do it. First screen: at most ~6 numbers.

## How to apply to an app

1. Read the app's screens and roles. Write the role × rhythm table (day / week / month / quarter /
   year × each role: what do they open, what do they decide). That table drives the landing page,
   the sidebar and what each role sees.
2. Score the app against `checklist.md` (Met / Partial / Not met). Fix in small, separately
   revertable changes, highest-frequency journey first (the daily one).
3. Draw a mockup and get the product owner's approval before coding a layout change.
4. Start from `templates/theme.js` + `templates/theme.test.js`; replace brand values, keep the test.
5. Put capabilities in one pure module with unit tests per role; the server rules stay the authority.
