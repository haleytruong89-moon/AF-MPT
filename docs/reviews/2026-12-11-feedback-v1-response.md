# Phản hồi góp ý "AF-MPT — Góp ý cải tiến trước khi dùng cho cả phòng" v1.0

> Người phản hồi: người build app (Claude) · 11/12/2026 · đối chiếu với code trên `main` @ `a5871cc`
> Gửi: HOD AF
> Đơn vị effort: **S** ≤ 1 ngày build, **M** 2–3 ngày, **L** 4–6 ngày (chưa tính thời gian HOD thử + duyệt). Mỗi điểm = 1 PR nhỏ.

## 0. Tóm tắt

- Nhóm A: 3/5 điểm **đã có một phần** trong app. Nguyên nhân hiểu nhầm: sheet *Guide* của template đang mô tả đường import cũ (tạo project mới). Tổng effort A ≈ 3–4 ngày.
- Nhóm B: đều làm được trên gói hiện tại (Spark). **6/9 điểm cần đổi rules** (thêm trường vào task / decision / dữ liệu riêng tư). Không điểm nào phải chuyển dữ liệu cũ: chỉ thêm trường mới, dữ liệu cũ hiện là "chưa gắn".
- **Chỉ A5 (backup tự động theo lịch) cần backend.** Phần nhắc backup làm được ngay.
- Mốc **04/01/2027 cho A1–A5 + B1: kịp**, nếu HOD trả lời 4 câu ở mục 4 trong tuần này và thử mỗi PR trong 1–2 ngày. Đề nghị A xong trước 24/12, B1 trước 04/01.

## 1. Nhóm A

| # | Hiện trạng trong app | Việc cần làm | Effort | Rules / hạ tầng |
|---|---|---|---|---|
| A1 Import vào project có sẵn | **Đã có** (#119, #120). Owner dùng *Import programs…*, PM / Deputy / Coordinator dùng *Import plan (Owner approves)…*. Có bản xem trước. Chỉ **thêm**. Task cùng tên trong cùng work stream bị bỏ qua, nên import lại cùng file **không tạo trùng**; file thêm 5 dòng thì thêm đúng 5 task. Đuôi " (2)" chỉ xảy ra ở đường *Import Excel* cũ (tạo project mới) | (1) Sửa sheet Guide: ghi rõ hai đường import. (2) Bản xem trước liệt kê từng dòng "thêm" / "bỏ qua vì đã có". **Không làm** "cập nhật task cũ theo mã" (xem câu hỏi Q1) | S | Không |
| A2 Chặn Completed | Đường import vào project có sẵn **đã chặn** Completed / Dropped. Đường *Import Excel* (tạo project mới) **vẫn nhận** Completed: đây là lỗ hổng thật | Áp cùng quy tắc cho đường tạo project mới: chỉ Planned / In Progress. Sửa template và Guide. Nhãn "Lịch sử": xem Q2 | S | Không |
| A3 Người và mã người | So tên **đã không phân biệt hoa thường**, nhận cả email và tên cũ (alias). Sheet People lấy từ People directory, nên thiếu 6 người là **thiếu dữ liệu**, không phải lỗi code. Đường import vào project có sẵn **đã báo mọi tên lạ cùng lúc**. Đường *Import Excel* cũ **dừng ở tên đầu tiên** | HOD thêm 6 người vào People directory (15 phút, không cần code). Sửa đường *Import Excel* để báo đủ mọi tên lạ một lần. Template gợi ý ghi email | S | Không |
| A4 Start / End / Durations | Durations hiện **lưu y nguyên**, không kiểm tra | End date là chuẩn. Durations tự tính theo ngày làm việc (trừ ngày lễ trong Settings). Ô Durations trong file khác số tính được → bản xem trước cảnh báo (không chặn). Ghi quy tắc vào Guide | S | Không |
| A5 Backup theo lịch | Chỉ có Backup JSON làm tay (format 2, đủ dữ liệu) | **Làm ngay:** app ghi lần backup gần nhất; quá 7 ngày thì Owner thấy banner "Backup overdue" kèm nút Backup; thêm checklist backup thứ Sáu. **Tự động hằng tuần vào Drive:** cần chạy theo lịch, gói Spark không có → xem Q3 | S (nhắc) · M (tự động) | Tự động cần backend |

## 2. Nhóm B

| # | Cách làm đề xuất | Effort | Đổi rules | Rủi ro với dữ liệu đang có |
|---|---|---|---|---|
| **B1** Task ↔ KR, giờ theo KR | Thêm trường `krId` trên task: chọn trong panel task, thêm cột "KR" trong import. Nhóm "BAU" cho task Operation tự gán theo loại project, không phải chọn. Task Change chưa chọn KR → cảnh báo, chưa chặn cứng ở đợt đầu. Màn Team thêm góc nhìn "Giờ theo KR × người × quý" kèm % "không gắn KR" | L | Có (thêm `krId` vào danh sách trường của task) | Không phải chuyển dữ liệu. Task cũ = "không gắn KR". Gắn lại task cũ: thêm "Set KR" hàng loạt trong Outline (tính trong L), vì import chỉ thêm, không sửa |
| B2 Tiêu chí đạt | Trường `acceptanceCriteria` (danh sách dòng) trên task và trong import. Màn Approve hiện tiêu chí cạnh deliverable. Khi Reject, tick tiêu chí chưa đạt; lịch sử duyệt lưu kèm | M | Có | Task cũ không có tiêu chí → màn duyệt như hiện nay |
| B3 Milestone / Checkpoint / Task | Trường `taskType`. Checkpoint có danh sách mốc (liên kết task) và tự đếm "x/y đã duyệt". Quản lý chấm Xanh / Vàng / Đỏ kèm ghi chú. Dashboard có dải checkpoint theo quý | L | Có | Task cũ = "Task". Lưu ý: app đang gọi mọi dòng là "task" (đã bỏ từ "milestone" ngày 25/11) → cần thống nhất lại tên gọi |
| **B4** Trang 1:1 + mục phát triển | Collection mới, mỗi người một tài liệu riêng (ghi chú 1:1, tối đa 3 mục phát triển: dimension DNA, mức hiện tại → mục tiêu, phase P1–P4, ghi chú tháng). Chỉ quản lý trực tiếp, nhân viên đó và Owner đọc được: **rules thực thi ở server**, không chỉ ẩn trên giao diện. Phần số liệu (việc mở, trễ, đúng hạn 90 ngày, blocker, KR, decisions) lấy từ dữ liệu có sẵn | L (chia 2 PR: trang số liệu, rồi ghi chú riêng tư) | Có (phần ghi chú) | Cần định nghĩa "quản lý trực tiếp" trong danh bạ (hiện chưa có trường này): xem Q4 |
| B5 Chất lượng quyết định | Thêm 4 trường vào decision (loại, lý do escalate, có phương án, bị đảo ngược — chỉ Owner đánh dấu). Coaching có 3 chỉ số theo người × quý | M | Có | Decision cũ để trống, không tính vào tỷ lệ |
| B6 Dependencies thành liên kết | Trường `dependsOn[]` (id task, kể cả program khác). Gantt vẽ đường nối. Cảnh báo khi task phía trước trễ hoặc bị đổi hạn | L | Có | Text cũ giữ nguyên để đọc. Bản xem trước import gợi ý nối nếu tên trùng task có sẵn |
| B7 PM duyệt đổi hạn ≤ N ngày | Hiện PM / Sub-PM **đã sửa được ngày trong hạn work stream** (quyết định 11/11). Chỉ có luồng *Request deadline change* là luôn chuyển cho Owner. Đổi: yêu cầu ≤ N ngày làm việc và không vượt hạn work stream → người quản lý trực tiếp duyệt; lớn hơn thì lên Owner. Lịch sử và baseline giữ nguyên | M | Có thể (rules không đếm được ngày lễ → rules kiểm hạn work stream, app kiểm N) | Không |
| B8 Tín hiệu chất lượng | Số lần bị Reject và số lần mở lại task lấy từ lịch sử yêu cầu đóng (đã có). RAID Issue mà người đó là owner xử lý: đã có. "Là nguyên nhân" cần thêm trường trên RAID | S (hai chỉ số đầu) · M (nếu có trường "nguyên nhân") | Chỉ khi có trường "nguyên nhân" | Không |
| B9 Công suất theo vai | Owner đặt % BAU cho từng người trong People directory. Team tách tải BAU (project Operation) và tải dự án (Change). Stretched / Overloaded tính trên phần dành cho dự án | M | Không (dữ liệu danh bạ, Owner ghi) | Không. Mặc định 0% BAU = như hiện nay |

**Phụ thuộc:** B1 trước #6 (capacity planning); B9 trước #6; B3 nên làm sau B2 (checkpoint dùng tiêu chí đạt); #3 (báo cáo cuối kỳ theo 4 trụ scorecard) cần B1, B4, B5 để có số.

## 3. Lịch đề nghị

| Đợt | Nội dung | Effort | Mốc |
|---|---|---|---|
| 1 | A1–A4 (4 PR nhỏ) + A5 phần nhắc | ~3 ngày | trước 24/12/2026 |
| 2 | B1 | ~5 ngày | trước 04/01/2027 |
| Q1/2027 | B7 → B2 → B4 (2 PR) → B3 | ~13 ngày | — |
| Q2/2027 | B8 → B9 → B5 → B6 → #3 báo cáo cuối kỳ | ~12 ngày | trước kỳ đánh giá giữa năm |

Đề nghị đưa B7 lên đầu Q1: khi cả phòng vào, mọi yêu cầu đổi hạn đang dồn về HOD, ảnh hưởng ngay từ tuần đầu.

## 4. Cần HOD quyết

**Q1. A1: import có cập nhật task cũ theo mã không?**
- *A. Chỉ thêm, như hiện nay (khuyến nghị).* Ưu: hạn ban đầu (baseline), lịch sử đổi hạn, duyệt đổi hạn đều giữ nguyên. Nhược: muốn sửa nhiều task cũ phải sửa trong app.
- *B. Cập nhật theo mã task.* Ưu: sửa hàng loạt nhanh. Nhược: một file Excel đổi được hạn mà không qua *Request deadline change*, tức là đi vòng qua đúng cơ chế dùng để chấm hiệu suất. Phải chặn riêng ngày / PIC / trạng thái, còn lại chỉ sửa được mô tả.
- Khuyến nghị **A**. Nếu cần sửa hàng loạt, làm "Set KR / Set PIC" hàng loạt trong Outline: vẫn đi qua quyền và lịch sử bình thường.

**Q2. A2: có nhập lịch sử việc đã xong (nhãn "không tính hiệu suất") không?**
- *A. Không nhập; lịch sử để ở file Excel lưu trữ (khuyến nghị).* Ưu: không thêm loại dữ liệu đặc biệt mà mọi báo cáo phải nhớ loại trừ. Nhược: hồ sơ 2026 nằm ngoài app.
- *B. Nhập với nhãn lịch sử.* Ưu: một chỗ xem. Nhược: mỗi báo cáo (Coaching, Credits, Effort, My record, Team) phải loại trừ, sót một chỗ là sai số hiệu suất. Effort M.
- Khuyến nghị **A**.

**Q3. A5: backup tự động bằng cách nào?**
- *A. Nhắc trong app + checklist thứ Sáu ngay; tự động khi có hạ tầng công ty (khuyến nghị).* Ưu: không thêm secret, không thêm hệ thống. Nhược: vẫn phụ thuộc Owner bấm.
- *B. Google Apps Script chạy hằng tuần, đọc Firestore bằng khóa service account, ghi JSON vào Drive của phòng.* Ưu: tự động, miễn phí. Nhược: khóa quyền đọc toàn bộ dữ liệu nằm trong Apps Script; thêm một hệ thống phải bảo trì; khi chuyển hạ tầng công ty phải làm lại.
- *C. Lên gói Blaze (trả phí) để chạy Cloud Functions + export theo lịch.* Ưu: chuẩn, có export của Google. Nhược: HOD đã từ chối Blaze ngày 12/11; có chi phí.
- Khuyến nghị **A** cho tới khi chuyển hạ tầng. Chọn **B** nếu HOD muốn tự động trước kỳ đánh giá.

**Q4. B4 / B7: "quản lý trực tiếp" là ai?**
- *A. Theo vai trò trong project (khuyến nghị):* Sub-PM của work stream → PM của program → Owner, như luồng duyệt đóng task hiện nay. Ưu: không thêm dữ liệu. Nhược: một người làm ở nhiều program thì có nhiều quản lý; ghi chú 1:1 phải chọn một người.
- *B. Trường "Line manager" trong People directory, Owner gán.* Ưu: 1:1 và phát triển gắn đúng sơ đồ tổ chức. Nhược: thêm dữ liệu phải duy trì; rules đọc thêm một tài liệu.
- Khuyến nghị: **A cho B7** (duyệt đổi hạn đi cùng duyệt đóng task), **B cho B4** (1:1 là quan hệ quản lý con người, không theo dự án).

## 5. Rủi ro chung khi đổi cấu trúc dữ liệu

- Mọi thay đổi chỉ **thêm trường không bắt buộc**. Không sửa và không chuyển document cũ. Hoàn tác = revert code + trỏ rules về bản trước (như các đợt rules từ 13/11).
- Mỗi PR đổi rules: test emulator xanh trên CI → publish → đối chiếu bản đang chạy, giữ ruleset cũ để hoàn tác (quy trình hiện tại).
- Trước B1 và B4: HOD xuất JSON + Excel mọi project.
- Gói Spark: B1 và B4 thêm lượt đọc (Team theo KR, trang 1:1). Ước tính còn dưới ngưỡng cảnh báo 30.000 lượt / ngày với ~15 người; bộ đếm lượt đọc hiện có sẽ báo nếu vượt.
