# Work structure part 2: click-through (Owner, one PM, one PIC)

Covers PR D (recurring templates, create a quarter of tasks, Est. hours) and PR E (roll-forward of an Operation project). Run on the Vercel preview of the PR, then on production after merge. Hard-refresh first (Ctrl+Shift+R). Export JSON + Excel of AF 2026 Operation before step 1. A wrong line: screenshot + row number.

| # | Step | Expected | Pass? |
|---|---|---|---|
| 1 | Owner: AF 2026 Operation → ⋯ → Recurring tasks… → add 3 templates: "VAT return" monthly, 20th of next month; "VAT quarterly" quarterly, last day 1 month after; "Month-end close" monthly, 5th working day after. Give each a PIC and Est. hours, Save | 3 templates listed with their rule in words ("20th of next month", "Last day, 1 month after", "5th working day after"); Activity has "Recurring templates: 3 (added 3, …)" | |
| 2 | Create tasks for a quarter → Q4 → Preview | Monthly templates show Sep / Oct / Nov 2026 periods falling due in Q4; due dates on a weekend move to Monday; close = 5th working day after month end; quarterly shows Q3 2026 due 31 Oct (a Saturday), moved to Mon 2 Nov | |
| 3 | Create | Toast "Created N tasks"; the tasks are in their work streams with start = due − 7 days, PIC and Est. hours from the template | |
| 4 | Preview Q4 again, then Create | Preview lists 0 to create, all "already exist"; Create says "Nothing to create for Q4 2026: N already exist" | |
| 5 | Drop one created task, run Q4 again | Still 0 created (a Dropped task counts as existing) | |
| 6 | Template with a PIC who is not a project member → Preview, Create | Preview says the PIC will be added as a member; after Create the person is in Members and Activity says "added as members: …" | |
| 7 | PM of the program opens a generated task | Est. hours is editable and saves | |
| 8 | PIC (not PM / Sub-PM) opens the same task | Est. hours is read-only | |
| 9 | ⋯ → Export Excel | Task sheet has the Est. hours column with the template values | |
| 10 | Owner: ⋯ → New project → Copy structure from: AF 2026 Operation | Under the select: "Operation: creates year 2027 with the same programs, function keys, roles and recurring templates. No tasks are copied."; name suggested "AF 2027 Operation" | |
| 11 | Create | New project: Project settings shows kind Operation, year 2027, credit pool 0; programs keep their function keys; PM / Deputy / Sub-PM roles copied; Recurring tasks… lists the 3 templates; no tasks, actions, decisions or RAID | |
| 12 | Dialog "Create Q1 tasks?" → Preview in Recurring tasks | Recurring tasks opens with Q1 chosen and the preview shown; it includes the Dec 2026 returns (VAT due 20 Jan 2027, close WD5 Jan 2027, VAT quarterly Q4 2026 due 31 Jan 2027, a Sunday, moved to Mon 1 Feb 2027). Create → tasks created; nothing was written before Create | |
| 13 | Credits (Owner) for 2026, AF 2026 Operation and the other projects | Numbers unchanged from before step 1 (Operation has no credit; the new project's pool is 0) | |
