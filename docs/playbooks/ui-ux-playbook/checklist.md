# UI/UX review checklist

Score each line Met / Partial / Not met / Not checked, per role. Fix the daily journey first.

## Shell and navigation
- [ ] Sidebar fixed; groups Mine / tracked objects / Management (by role); counts on My Work
- [ ] Top bar is one row at every page and at 1280 px and 960 px widths; nothing jumps on load
- [ ] Tabs belong to the open object only; switching object keeps the tab
- [ ] Narrow screens: sidebar becomes a drawer; state remembered
- [ ] Old / closed objects collapsed; archived ones out of the list

## Role and permissions in the UI
- [ ] Landing page differs by role (member → My Work, manager → their scope, owner → portfolio)
- [ ] Capabilities come from one pure, unit-tested module that mirrors the server rules
- [ ] No visible button the server would refuse; locked controls say who can do it
- [ ] Rare actions in one ⋯ menu with sections, filtered by role
- [ ] "View as" is read-only

## Saving
- [ ] Save chip: Saving / Saved / Not saved – Retry
- [ ] A refused save reverts and names the item
- [ ] Notifications / activity / chat sent only after a successful save
- [ ] Concurrent edits detected (version check); no silent overwrite
- [ ] Bulk or destructive actions: preview → confirm → real result

## Daily work
- [ ] My Work bucketed: Overdue / Today / This week / Later; "waiting on me" on top
- [ ] Approve / reject inline; reject needs a reason; days waiting shown; escalation after 3 working days
- [ ] Open an item in a side panel without leaving the list
- [ ] Mentions are clickable and land on the item

## Status and visuals
- [ ] One word + one colour pair per status; never colour alone
- [ ] One definition of "on time", same on every page
- [ ] All colours from the token file; contrast test ≥ 4.5:1 passes
- [ ] Numbers in tabular font; dates in the users' time zone
- [ ] Icons from one set in the chrome

## Words
- [ ] Empty states say why and what to do next
- [ ] Refusals in plain words, naming who can do it
- [ ] First screen ≤ ~6 numbers
- [ ] Glossary of the app's terms exists and the UI uses its words

## Data life
- [ ] No hard delete of work items: Drop / Cancel / Close / Archive, each logged and reversible
- [ ] "Include archived" in search and logs
- [ ] Thresholds, holidays, lists in Owner settings with defaults and "Reset to default"
- [ ] List items hidden, not deleted; stable codes
