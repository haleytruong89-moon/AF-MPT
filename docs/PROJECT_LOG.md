# AF-MPT — Project log

Quy tắc làm việc, quyết định đã chốt (Key Decisions), Rollback và lịch sử chi tiết: `CLAUDE.md`.
File này: trạng thái hiện tại, mức độ hoàn thiện, việc tiếp theo, câu hỏi mở, nhật ký (mới nhất ở trên).

## Khởi đầu

- 14/10/2026: audit code + bàn giao (`docs/handover/`). Phạm vi: vá an toàn dữ liệu, thiết kế lại phân quyền & định danh (uid), chuẩn bị đa workspace.
- App: React SPA + Firestore (gói Spark, không backend), deploy Vercel từ `main`, rules deploy qua Rules API sau khi CI emulator xanh.

## Trạng thái hiện tại (11/12/2026)

- Production: `main` @ `a5871cc` (11/12: #121 Owner xóa thứ tạo nhầm; 09/12: Import #117–#120). Rules production: ruleset `5fb12510…` (`importRequests`, 09/12 14:52; hoàn tác về `79f8c2a6…`); #121 không đổi rules.
- Dữ liệu: cả 8 project đang chạy ở schema v2 (từ 13/11). Chưa onboard cả phòng (đang dùng: HOD + PM / Sub-PM pilot).
- Kiểm tra tự động trên `main` @ `284c9b7`: 1249 unit test, typecheck, lint gate (2 errors / 31 warnings), build — qua. Rules test chạy trên CI (thêm w12, w13).

### Mức độ hoàn thiện theo hạng mục

| Hạng mục | Trạng thái | Còn lại |
|---|---|---|
| An toàn dữ liệu (đợt B, `rev` + transaction, ghi theo lô, chống ghi đè, Backup / Restore) | ✅ Production | — |
| Định danh uid + danh bạ (P1), chuyển v2 (P2) | ✅ Production, 8/8 project | P2.5: dọn document v1 (giữ tới khi ổn định) |
| Phân quyền v2: Owner / PM / Deputy / Sub-PM / Coordinator / Assignee, gán vai trò, Replace person | ✅ Production | Owner thứ 2: phải sửa trước (xem "Trước khi thêm Owner thứ 2" trong CLAUDE.md) |
| Duyệt đóng task (P3.1), leo thang 3 ngày, Chat | ✅ Production | P3.2 / P3.3 (Approvals riêng, PIC RAID tự Done) — hoãn |
| UI theo vai trò (P4, wave 3), khung điều hướng + theme SmartOSC + icon | ✅ Production | C2 (ô chọn project + FOCUS) — hoãn; glossary chờ HOD proofread |
| Credit theo năm (G2–G5), chốt sổ năm, Effort, My record | ✅ Production | HOD: nâng pool CRP / MA / UBO, khóa trọng số, rồi chốt 2026 |
| Cấu trúc công việc phần 1 (Kind / Year, Function, lazy-load project đã đóng, sidebar CHANGE / OPERATION) | ✅ Production (#91–#93) | HOD chạy checklist phần 1 |
| Phần 2 (task định kỳ, Generate quarter, Est. hours, roll-forward) | ✅ Production (#94, #95) | HOD chạy checklist phần 2 |
| Phần 3 — vụ Add-hoc | ✅ Production (#96), rules publish 02/12 14:20 | HOD chạy checklist phần 3–5 |
| Phần 4 — Key Results + chia credit KR | ✅ Production (#98, #100), rules 02/12 14:39 | HOD chạy checklist phần 3–5 |
| Phần 5 — tải theo giờ / công suất | ✅ Production (#101) | HOD chạy checklist phần 3–5 |
| Phần 6 — portal dịch vụ, BOD nhiều workspace | ⏸ Chờ hạ tầng công ty (GitLab / data warehouse) | — |
| Cấu hình vận hành đợt 1 (đúng hạn, lượt đọc, Link now, Backup 2, Settings, Lists, visibility, Archive) | ✅ Production (#106–#114) | HOD chạy checklist `docs/testing/2026-12-03-ops-config-wave1-checklist.md`; đợt 2 (phạm vi báo cáo đầy đủ, Chat) sau onboard |
| Onboard cả phòng | ⏳ Chưa | Xem "Điều kiện onboard" |

Ước lượng: **code cho phạm vi đã duyệt ~95%** (còn P3.2 / P3.3, C2, phần 6 — đều đã chủ động hoãn); **chạy trên production ~95%** (mọi code đã viết đều đã lên); **sẵn sàng onboard: chưa** — vướng các việc kiểm thử / chốt của HOD bên dưới, không vướng code.

### Điều kiện onboard cả phòng

1. ~~Merge + deploy F → G → H → I, publish rules F, G~~ (xong 02/12).
2. HOD chạy: smoke test wave 3 (`docs/testing/2026-11-17-wave3-smoke-test.md`), checklist phần 1, 2, 3–5 (`docs/testing/2026-11-30-…`, `2026-12-01-…`, `2026-12-02-…`).
3. HOD proofread glossary (EN + VI).
4. ~~HOD xác nhận các lựa chọn tạm~~ (xong 02/12): danh sách phòng / loại yêu cầu Add-hoc → Owner tự chỉnh trong app (#104); KR như cũ; công suất 150 h (#103); giờ quá hạn tính tháng hiện tại.
5. Xuất JSON + Excel mọi project trước buổi onboard.
6. ~~Đợt 1 của bản rà soát 03/12~~ (xong 05/12, #106–#114) → HOD chạy checklist A1–G8.

### Nợ kỹ thuật đang mở

- `data.ts` helper thành viên còn tính `memberIds` / `roles` từ snapshot (nên dùng `arrayUnion` / `roles.<uid>`).
- Esc đóng modal kể cả form đang sửa dở.
- `markMyWorkSeen` còn ghi meta chung.
- Tổng số trên trang cần mọi project chưa loại project tải lỗi (M4); sidebar N1 / N2; PM thêm contributor thứ 3 trong Operation.
- Lint: 2 errors cũ (cổng CI giữ không tăng).

## Tiếp theo

1. HOD hard-refresh, chạy checklist đợt 1 cấu hình vận hành (`docs/testing/2026-12-03-ops-config-wave1-checklist.md`, A1–G8); xuất JSON + Excel trước lần archive thật đầu tiên.
2. HOD chạy checklist phần 1, 2, 3–5 (gồm dòng 17 Add-hoc lists) + smoke test wave 3; đọc glossary → onboard.
3. Đã xong 02/12: phần 3–5 lên production (#96, #98, #100, #101; rules F 14:20, G 14:39).
4. Cuối năm: chốt credit 2026 (sau khi duyệt hết yêu cầu đóng, khóa trọng số + chia KR).

## Câu hỏi mở chờ HOD

- Giả định A1, Q2, Q3, Q6 trong spec phân quyền v2.
- Khi nào thêm Owner thứ 2 (cần một PR chuẩn bị trước).

## Nhật ký

- 11/12/2026: #121 merged + Vercel deploy (`a5871cc`). HOD hard-refresh, thử: xóa work stream tạo nhầm, work stream có task đã dùng bị chặn, Delete / Drop một task mới.
- 11/12/2026: HOD chọn B — Owner xóa task / work stream / program **tạo nhầm** (mọi task bên trong chưa từng dùng; có lịch sử → chỉ Drop). PR `feat/delete-mistakes`: `src/purgeGuards.js`, planner v2 cho xóa task khi Owner yêu cầu + bản lưu chưa dùng, nút trong Mind map / Outline / panel task (Delete hoặc Drop). Không đổi rules / dữ liệu. CLAUDE.md: sửa Warning "không xóa cứng task" + Key Decision.
- 09/12/2026 14:52: rules PR #120 (`importRequests`) publish qua Rules API, ruleset `5fb12510…` (hoàn tác về `79f8c2a6…`); đã đối chiếu bản đang chạy = file trong commit `64ccaab`, chỉ thêm (60 dòng, không xóa dòng nào). Chờ merge #120.
- 09/12/2026: Import: #117 template, #118 spec, #119 Owner import program vào project có sẵn — merged. PR 3 #120 (PM / Deputy / Coordinator gửi kế hoạch, Owner duyệt; **đổi rules** `importRequests`, test W14 xanh) chờ HOD publish rules rồi merge.
- 09/12/2026: HOD duyệt hướng Import: PR 1 #117 nút Download template (+ cột Contributors, ngày DD/MM/YYYY); PR 2 Owner import program vào project có sẵn; PR 3 PM / Deputy / Coordinator gửi yêu cầu import, Owner duyệt (đổi rules), duyệt xong chốt baseline (không khóa cứng). Spec PR 2–3 đang viết.
- 05/12/2026: PR #116 bộ rút kinh nghiệm UI/UX dùng lại cho app khác (`docs/playbooks/ui-ux-playbook/`: skill 12 quy tắc, playbook, checklist, theme + test tương phản). Chỉ tài liệu.
- 05/12/2026: #114 (G, Archive) merged → **đợt 1 cấu hình vận hành xong trên production** (A–G, #106–#114). Không PR nào của C–G đổi rules. Còn: HOD chạy checklist A1–G8; đợt 2 (phạm vi báo cáo đầy đủ, Chat) sau onboard.
- 04/12/2026: #113 (F, visibility + roll-forward) merged. PR G mở (`feat/ops-g-archive`): **Archive** (Owner; trang Archive trong Management, PM xem chỉ đọc): ẩn project khỏi sidebar, Portfolio, Briefing, Meeting, Minutes, All-projects, Search; My Work vẫn giữ việc mở (ghi "Archived project"), Team và mọi báo cáo vẫn tính; archive hàng loạt theo năm; "Include archived" ở Search / Activity log. Không đổi rules; **ghi dữ liệu** (`archivedAt`) khi Owner archive. PR cuối của đợt 1.
- 04/12/2026: #112 (E2, Lists) merged. PR F mở (`feat/ops-f-visibility`): Project settings → **Visibility** (Owner, lưu ngay; chuyển sang Restricted bị chặn khi người ngoài project còn việc mở — liệt kê để thêm vào Members trước; Activity `visibility_changed`); Copy structure có mục "Also copy" (members, Coordinator, visibility, Chat webhook — mặc định chọn, chỉ người đang active). Kiểm tra dùng chung với `p2:visibility`. Không đổi rules; **ghi dữ liệu** khi Owner bấm đổi visibility / tạo project.
- 04/12/2026: #111 (E1b, stretched trong Settings) merged. PR E2 mở (`feat/ops-e2-lists`): Settings → **Lists** (phòng ban dùng chung, loại yêu cầu / nguồn / nguyên nhân Add-hoc) và **Operation functions** (đổi tên, ẩn, thêm theo nhóm; mã P-NN cố định; Add-hoc cố định); menu "Add-hoc lists…" mở Settings; mặc định contributor = phòng ban đang hiện; People directory chọn phòng ban (giá trị gõ tay cũ giữ nguyên). Không đổi rules / dữ liệu. Tiếp: F (visibility), G (Archive).
- 04/12/2026: #110 (E1, Settings) merged. HOD: ngưỡng "stretched" (≥ 3 task mở) không giữ trong code → PR E1b đưa vào Settings → Workload (kiểm stretched < overloaded). Không đổi rules.
- 03/12/2026: #109 (PR D, Backup format 2) merged. PR E tách 2: **E1** mở (`feat/ops-e-settings`): trang Settings (Owner) — ngày lễ, công suất mặc định, ngưỡng quá tải, nhắc việc; một hàm ngày làm việc dùng chung (trừ ngày lễ); lưu `config.<section>`. Không đổi rules. Hạn rơi vào ngày lễ → ngày làm việc kế tiếp (như cuối tuần hiện nay). E2 (Lists) tiếp theo.
- 03/12/2026: #108 (PR C, Link now + đổi tên giữ alias) merged. PR D mở (`feat/ops-d-backup`): Backup JSON format 2 — đủ activity (đọc theo trang, không còn giới hạn 500), danh bạ, workspace doc, quyền truy cập project, Key Results + chia credit, snapshot năm credit; báo số lượt đọc trước khi chạy; không có webhook. Runbook `docs/runbooks/backup-format-2.md`. Không đổi rules / dữ liệu.
- 03/12/2026: #106 (PR A) + #107 (PR B) merged, Vercel Ready. PR C mở (`feat/ops-c-link`): Owner **Link now** (People directory + banner My Work) gắn uid cho việc giao theo tên trước khi người đó đăng nhập lần đầu (xem trước → xác nhận; thêm member cho project restricted); đổi tên trong People directory tự giữ tên cũ làm alias. Không đổi rules. **Ghi dữ liệu** khi Owner bấm Link now → HOD xuất JSON + Excel trước khi merge.
- 03/12/2026 16:09: rules PR B publish (ruleset `79f8c2a6…`, hoàn tác về `3e9bb324…`); CI #107 xanh (41 file test rules, gồm W11-1..7). Chờ merge #106 → #107.
- 03/12/2026: PR B mở (giảm lượt đọc: mỗi lần lưu đóng dấu `changedAt` lên project, quay lại tab chỉ đọc lại project đổi; đếm lượt đọc theo ngày + banner Owner ≥ 30.000; Activity log đọc theo project). **Đổi rules**: người đọc project ghi được riêng `changedAt`; `usage/{ngày}`. Thứ tự: CI xanh → publish rules → merge.
- 03/12/2026: spec + plan đợt 1 cấu hình vận hành merged (#105). PR A mở: "đúng hạn" theo ngày gửi duyệt ở mọi trang, credit lifetime một con số (Credits / Coaching / Team), "hôm nay" theo giờ VN, dòng My Work = cp năm hiện tại. Không đổi rules / dữ liệu.
- 03/12/2026: rà soát "vận hành nhiều năm không phải sửa code" (`docs/reviews/2026-12-03-config-and-operations-audit.md` + 4 bản chi tiết). Chỉ đọc. Chờ HOD quyết Q1–Q4 (hạn mức đọc, mặc định project đã đóng, thứ tự làm, ngưỡng performance) → rồi mới viết spec.
- 03/12/2026: #103 (công suất 150 h) + #104 (Owner chỉnh danh sách phòng / loại yêu cầu Add-hoc) merged, production `145f47a`. Không đổi rules. HOD thử dòng 17 checklist phần 3–5.
- 02/12/2026: danh sách phòng / loại yêu cầu Add-hoc chỉnh được trong app (Owner, ⋯ → Add-hoc lists…, lưu `workspaces/main.config.adhocLists`; ẩn thay xóa; không đổi rules). HOD chốt: KR như cũ, công suất 150 h (#103), giờ quá hạn tính tháng hiện tại.
- 02/12/2026: #101 (tải theo giờ) merged → **phần 3–5 xong trên production**. Còn: checklist, xác nhận lựa chọn tạm, glossary, onboard.
- 02/12/2026: #100 (chia credit KR) merged. PR I (tải theo giờ) mở — PR cuối của phần 3–5.
- 02/12/2026 14:39: #98 (Key Results) + #99 (biểu đồ Coaching giãn chữ, 0% khi chưa đủ dữ liệu) merged; rules G publish (ruleset `3e9bb324…`, hoàn tác về `29c50915…`). PR H mở.
- 02/12/2026 14:20: #96 (Add-hoc) merged, rules F publish (ruleset `29c50915…`, hoàn tác về `9390d51d…`). PR G mở.
- 02/12/2026: tạo file này; cập nhật trạng thái + mức độ hoàn thiện. Phần 3–5 code xong (F #96 mở; G, H, I trên nhánh, mở lần lượt).
- 01/12/2026: phần 2 merged (#94, #95); phần 1 merged (#91–#93), rules `kind` / `year` publish 09:25.
- Trước 01/12: xem "Current Status" trong `CLAUDE.md` (lịch sử chi tiết từ 14/10).
