# Work structure parts 3–5: click-through (Owner, one PM, one Sub-PM, one member)

Covers PR F (Add-hoc cases), PR G (Key Results), PR H (KR credit split) and PR I (load by hours). Run on the Vercel preview of each PR, then on production after merge. Hard-refresh first (Ctrl+Shift+R). Before step 1: export JSON + Excel of AF 2026 Operation and take a screenshot of Credits (Owner, 2026). Rules for F and G must be published (previous ruleset recorded) before their steps are tested on production. A wrong line: screenshot + row number.

| # | Step | Expected | Pass? |
|---|---|---|---|
| 1 | Owner: Operation project with an Add-hoc program → program header → Add case → name the work stream | New work stream is created and the Case details dialog opens; Save is disabled until source, type, requester, cause are filled | |
| 2 | Fill Case details (type, requester dept, cause, process, Plan next year ticked, note) → Save | WS header chip shows the request type; Activity has 'Case "<ws>": <type> from <dept>' | |
| 3 | PM of the Add-hoc program opens Case details on another case, edits, Save | Saves; chip updates | |
| 4 | Sub-PM of one case work stream: Case details on their own WS → edit → Save; then try to rename the WS | Case details save; renaming the work stream is not offered / is refused | |
| 5 | ⋯ → Add-hoc review… (Owner, then PM of the Add-hoc program) → Export Excel | Totals (cases, hours, on-time %, late) and the four tables match the cases entered; case list and "Plan next year" list correct; Excel has the same case list | |
| 6 | Owner: roll forward the Operation project to the next year (Copy structure), read the Q1 dialog | Case work streams are not copied; dialog lists "Cases flagged 'plan next year': …" with the case from step 2 | |
| 7 | Owner: Key Results → year 2027 → New key result (name, owner, baseline, target, direction, linked functions, pool) → Save | KR card shows owner, functions, progress 0 %, pool | |
| 8 | Member (not KR owner) opens Key Results | Sees the KR, progress and check-ins; no pool, no outcome, no Edit / Add check-in | |
| 9 | KR owner: Add check-in (today, value, note) | Check-in listed; progress bar moves; latest value vs target updated | |
| 10 | KR owner: Add check-in dated tomorrow | Refused with a message; nothing saved | |
| 11 | Owner: Void the check-in from step 9 | Check-in shown as voided; progress goes back | |
| 12 | Owner: set outcome Met → Suggest split → change one % → Save → Lock | Table shows person, %, cp with the task basis; Save disabled while the total ≠ 100 %; after Lock the table is read-only with locked by / at | |
| 13 | Credits (Owner, 2026) and Effort report | New "KR credit" column, total = project credit + KR credit; project credit column unchanged vs the screenshot taken before step 1 | |
| 14 | Year close with a Met KR whose split is unlocked (Unlock it, or use a throwaway year) — **do not close 2026 for testing**; observe the message only | Close is refused: "Lock the split of KR … first"; nothing written | |
| 15 | PM: set Est. hours and start / end dates on a few open tasks (one spanning two months, one with no end date) → Team and Portfolio (Workload Distribution) | Person shows "N / 150 h this month" (only this month's share of the spanning task, working days only); "1 task without dates" shown; level follows hours (> 150 overloaded, ≥ 120 stretched) | |
| 16 | Owner: People directory → Edit a signed-in member → Capacity (h / month) = 100 → Save; then clear it → Save; open an invited person | Team / Portfolio show "N / 100 h"; after clearing, back to 150 (default); invited people have no capacity field; 0, 301 or 7.5 are refused with a message | |
| 17 | Owner: an Operation project → ⋯ → **Add-hoc lists…** → add a department (e.g. "Purchasing"), rename a request type, Hide one department that an old case uses → Save. Then open Case details on a new case and on that old case; open Add-hoc review. Then as a PM: ⋯ menu | Toast "Add-hoc lists saved". New case: the new department is offered, the hidden one is not; the old case still shows the hidden one as "… (hidden)" and saves; renamed type shows the new name on old cases and in Add-hoc review. PM has no "Add-hoc lists…" item; PM sees the new names after a reload | |
