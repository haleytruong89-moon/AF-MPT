# Rà soát 03/12/2026 — vận hành nhiều năm không phải sửa code

Câu hỏi của HOD: sau khi onboard, những thay đổi thuộc về vận hành (thêm / bớt danh mục, đổi ngưỡng, chọn báo cáo gồm project đang chạy hay cả project đã đóng…) có làm được ngay trong app không, hay vẫn phải sửa code?

Cách làm: đọc code tại `main` @ `145f47a`, chỉ đọc (không sửa code, rules, dữ liệu). Bốn bản chi tiết kèm file:dòng nằm ở `docs/reviews/2026-12-03-config-audit/`:

| File | Nội dung |
|---|---|
| `1-master-lists.md` | 42 danh mục đặt cứng trong code |
| `2-parameters.md` | 57 tham số, ngưỡng, quy tắc thời gian |
| `3-view-scope.md` | Ma trận trang × phạm vi dữ liệu, 16 điểm không nhất quán |
| `4-data-architecture.md` | Mô hình Firestore thực tế, vòng đời năm / người / project, rủi ro cấu trúc |

Các phát hiện ở mục 2 và các dòng đánh dấu ✔ đã được kiểm lại trực tiếp trên code. Số lượt đọc Firestore ở mục 2.1 là ước lượng, chưa đo trên production.

## 1. Kết luận ngắn

- **Hôm nay Owner chỉnh được trong app:** danh bạ (người, alias, công suất riêng từng người), vai trò, Kind / Year / pool / trọng số / webhook của project, mẫu task định kỳ, Key Results, danh sách phòng và loại yêu cầu Add-hoc, chốt / mở năm credit.
- **Chưa chỉnh được, phải sửa code:** mọi thứ còn lại. `workspaces/main.config` hiện chỉ chứa `adhocLists`; chưa có trang cài đặt workspace.
- **Phạm vi báo cáo do code quyết định**, mỗi trang một kiểu. Không có chỗ nào để Owner hay người dùng chọn "gồm project đã đóng" hoặc "năm nào" một cách thống nhất, và gần như không lựa chọn nào được ghi nhớ.
- **Tin tốt:** hầu hết ngưỡng và danh mục chỉ nằm ở client, rules không kiểm theo giá trị. Đưa chúng vào `config` (đã là trường chỉ Owner ghi) **không cần đổi rules, không cần chuyển dữ liệu**.
- **Ba việc không thuộc "cấu hình" nhưng sẽ chặn vận hành** nếu để nguyên: hạn mức đọc của gói Spark, backup thiếu dữ liệu, và việc giao cho người chưa đăng nhập lần đầu.

## 2. Phải xử lý trước khi onboard cả phòng

### 2.1 Rủi ro làm app ngừng chạy hoặc mất dữ liệu

| # | Vấn đề | Bằng chứng | Hệ quả khi vận hành |
|---|---|---|---|
| R1 | **Hạn mức đọc Spark (50.000 lượt / ngày).** Mỗi lần mở app, và mỗi lần quay lại tab sau 60 giây, app đọc lại toàn bộ document của mọi project đang chạy ✔. Ước lượng 600–800 lượt mỗi lần hôm nay; năm 2027 thêm Operation sinh đủ task thì 1.000–1.200 | `App.jsx:13860-13910`, `storage-shim.ts:138-159` | Cả phòng dùng có thể chạm hạn mức; khi đó app báo "Couldn't load" cho **mọi người** tới khi hạn mức đặt lại. App không đo và không cảnh báo |
| R2 | **Backup JSON thiếu.** File chỉ có `meta`, cây project, activity (500 sự kiện mới nhất / project) ✔. Không có: danh bạ, bản chốt năm credit, Key Results và bảng chia, cấu hình workspace, thành viên / visibility của project | `App.jsx:15176-15190` | "Backup là đường khôi phục duy nhất" (CLAUDE.md) nhưng không khôi phục được các phần trên. Cũng chưa có bản xuất đầy đủ cho ngày chuyển sang hạ tầng công ty |
| R3 | **Việc giao cho người chưa đăng nhập lần đầu có `picUid` rỗng.** Chỉ được gắn khi quản lý sửa task đó lần sau, hoặc chạy script `p2:backfill-uids` | `planV2Save.js:429-445`, `firestore.rules:904` | Onboard = nhiều người đăng nhập lần đầu cùng lúc. Người mới **không cập nhật được task của chính mình** cho tới khi có người chạy script |
| R4 | **Restore trong app không dùng được cho project nào** (mọi project đã v2). Luôn cần `npm run p2:restore` + khóa service account | `treeGuards.js:14-25`, `App.jsx:15199-15205` | Owner không tự khôi phục được; phụ thuộc người có máy đã cài sẵn |

### 2.2 Sai lệch số liệu chấm performance

| # | Vấn đề | Bằng chứng | Ghi chú |
|---|---|---|---|
| S1 | **"Đúng hạn" có hai định nghĩa.** Coaching và Add-hoc review so **ngày gửi duyệt** với hạn (đúng quyết định Q3 ngày 27/11). Dashboard, My record, Effort so **ngày duyệt** ✔ | `coaching.js:82-87`, `delivery.js:19-29` | Task gửi đúng hạn nhưng duyệt trễ bị tính "late" ở My record. Đây là lỗi so với quyết định đã chốt, sửa code, không cần hỏi lại |
| S2 | **Credit lifetime có thể hiện 3 con số khác nhau** sau khi chốt một năm: Credits dùng bản chốt, Coaching / Team tính sống, dòng ở My Work tính sống trên project đang chạy | `App.jsx:12673-12675`, `:8064`, `:9635` | Phải thống nhất trước khi chốt 2026 |
| S3 | **Đổi tên người không tự giữ tên cũ làm alias** ✔. Task, credit, tác giả vẫn lưu theo tên | `DirectoryModal.tsx:118-134`, `creditCalc.js:12` | Đổi tên hiển thị một người → lịch sử credit / Coaching của người đó tách đôi, trừ khi Owner nhớ tự thêm alias |
| S4 | **"Hôm nay" tính theo UTC ở một số chỗ** → trước 07:00 giờ VN, "hôm nay" là hôm qua; UTC+7 đặt cứng ở 4 file, chỗ khác dùng giờ trình duyệt | `App.jsx:241, 276-290` | Ảnh hưởng quá hạn / đúng hạn sát ngày |

### 2.3 Thiếu chỗ chỉnh, sẽ bị hỏi ngay trong quý đầu

| # | Thiếu | Bằng chứng | Vì sao gấp |
|---|---|---|---|
| C1 | **Visibility của project (`restricted` / `department`) không có giao diện** ✔. Quyết định 14/10 ghi "Owner đổi trong Project Settings", thực tế chỉ có script | Không có lệnh ghi nào trong `App.jsx` / components | Mỗi project Operation roll-forward sang năm mới sinh ra ở `restricted`, không có member |
| C2 | **Lịch làm việc chỉ có Thứ 2–6, không có ngày lễ**, viết 3 lần theo 3 kiểu giờ | `approvalsInbox.js:8-21`, `loadHours.js:25-36`, `recurring.js:47-56` | Tết 02/2027: hạn task định kỳ rơi vào ngày nghỉ, leo thang 3 ngày tính sai, tải giờ tháng 2 sai |
| C3 | **Công suất mặc định 150 h là hằng số** (đã phải sửa code một lần, #103). Thông báo lỗi còn ghi "(empty = 140)" ✔ | `loadHours.js:10, 136` | Đúng loại việc HOD nêu |
| C4 | **Nguồn và nguyên nhân vụ Add-hoc; danh sách function P-01…P-18** còn đặt cứng. Dữ liệu lưu mã, rules không kiểm giá trị | `adhoc.js:9, 20`, `workStructure.js:4, 26` | Thêm một mảng chức năng mới = sửa code. Chỉ riêng mã `ADHOC` phải giữ cố định (rules dùng) |
| C5 | **Ba danh sách phòng ban không liên quan nhau**: Add-hoc (chỉnh được), `DEFAULT_DEPARTMENTS` của contributor (8 mục, cứng), phòng trong danh bạ (chữ tự do) | `App.jsx:131` | Thêm một phòng phải làm ở nhiều chỗ |
| C6 | **Phạm vi báo cáo** — xem mục 3 | | Câu hỏi "tháng 1: xem số 2026" sẽ đến ngay sau khi đóng Operation 2026 |

## 3. Phạm vi của view và báo cáo

Hiện trạng (chi tiết: `3-view-scope.md`, ma trận đầy đủ):

| Câu hỏi | Hiện nay | Ai quyết |
|---|---|---|
| Có gồm project đã đóng? | **Không:** My Work, Portfolio, Briefing, Meeting mode, Minutes, Gantt mọi project. **Có:** Credits, Effort, Coaching, Team, Activity log. **Tùy phiên:** Actions / Decisions / RAID mọi project và Search chỉ thấy project đã đóng nếu project đó tình cờ đã được mở trong phiên | Code |
| Năm nào? | Credits có ô chọn năm. Dashboard theo người: cố định năm hiện tại. Coaching: tuần trượt, tối đa 26. Team / Coaching credit: chỉ lifetime. Tải giờ: chỉ tháng hiện tại. Key Results: cửa sổ cố định năm −2 đến +1 | Code |
| Change hay Operation? | Không báo cáo nào lọc hoặc tách theo loại | Code |
| Ai được liệt kê? | Team bỏ người đã deactivate (kể cả còn task mở); Portfolio, Coaching, Credits vẫn giữ | Code |
| "Quá hạn" / sức khỏe project | Team cộng action quá hạn vào task quá hạn, Portfolio chỉ tính task. Thanh bên đỏ khi ≥ 20 % quá hạn; Portfolio và Minutes đỏ khi có bất kỳ task nào quá hạn | Code |
| Lựa chọn có được nhớ? | Chỉ nhớ: chế độ My Work, sub-view của Plan, phạm vi program theo project, ẩn thanh bên, trang mở đầu. Năm của Credits, cửa sổ Coaching, bộ lọc Actions / RAID, cửa sổ Briefing đều đặt lại mỗi lần vào | Code |

`src/scope.js` chỉ lọc program / work stream **trong một project**. Tập project, đã đóng hay chưa, loại, năm, người — không đi qua lớp chung nào; mỗi trang tự quyết qua prop nhận được (`App.jsx:15428-15867`).

**Hướng đề xuất:** một "bộ phạm vi báo cáo" dùng chung cho các trang tổng hợp (Portfolio, Dashboard, Team, Coaching, Credits, Effort, Activity log, Export): Năm · Loại (All / Change / Operation) · Project (đang chạy / gồm đã đóng) · Người (đang làm / gồm đã nghỉ). Một hàm tính tập project dùng chung, mỗi trang chỉ khai báo mặc định của mình; lựa chọn của người dùng được nhớ theo người. Mặc định do Owner đặt trong Workspace settings. Không đổi rules, không đổi dữ liệu.

## 4. Đề xuất: trang Workspace settings (chỉ Owner)

Một trang, lưu vào `workspaces/main.config` (đã có sẵn cơ chế: chỉ Owner ghi, mọi người đọc, không bị các lần ghi meta thường đè lên). Theo đúng mẫu đã làm cho Add-hoc lists: giá trị mặc định nằm trong code, `config` ghi đè; ẩn thay xóa; có ghi người sửa và thời điểm.

| Nhóm | Nội dung | Đổi rules? |
|---|---|---|
| Lịch | Ngày lễ / nghỉ theo năm; một hàm ngày làm việc dùng chung thay 3 bản hiện có | Không |
| Công suất & tải | Công suất mặc định; ngưỡng quá tải (≥ 6 việc mở / ≥ 2 quá hạn), dải 80 % / 100 % (đang định nghĩa 2 nơi) | Không |
| Nhắc & leo thang | Leo thang sau N ngày làm việc (3), "stale" (7), rà RAID (7), giữ mục Rejected (14) / Approved (7) | Không |
| Danh mục | Nguồn và nguyên nhân Add-hoc; danh sách function + nhóm; một danh sách phòng ban dùng chung | Không |
| Báo cáo | Mặc định của bộ phạm vi (mục 3) | Không |
| Thông báo Chat | Bật / tắt theo loại sự kiện; URL app lấy từ trình duyệt thay cho chuỗi cứng `af-mpt.vercel.app` | Không |
| Project settings (bổ sung) | Visibility `restricted` / `department`, có ghi log | Không (rules đã cho Owner ghi) |

## 5. Cố ý giữ trong code

Đổi các mục này làm thay đổi phân quyền hoặc cách chấm performance; nên đi qua quyết định có ghi ngày + lý do và một PR có test, không phải một ô nhập.

- Trạng thái task / action / RAID / decision / KR, loại project (`change` / `operation`), mã `ADHOC`: rules và phép tính phụ thuộc.
- Vai trò và giới hạn vai trò (1 PM + 1 Deputy / program, 1 Sub-PM / work stream, tối đa 2 Coordinator), luồng duyệt đóng task, cấm tự duyệt.
- Công thức credit: cách chia pool, phần Project Lead 10 % (đang là số viết tay ở 7 chỗ → gom về một hằng số), trọng số tiến độ (Submitted = 0,5), cách xếp năm theo `approvedAt`.
- Định nghĩa đúng hạn / trễ (sau khi thống nhất theo S1), mẫu tối thiểu 3 và các dải màu của Coaching. Ghi chú trong chính màn Coaching nói sẽ hiệu chỉnh sau 4–8 tuần: khi đó chốt một lần, rồi mới xét có đưa vào settings không.
- Domain đăng nhập `smartosc.com`, workspace `main`: nằm trong rules; chỉ đổi khi chuyển hạ tầng hoặc thêm phòng ban.

## 6. Làm sau onboard được

| Việc | Vì sao chờ được |
|---|---|
| Owner thứ 2 (thêm `ownerUids` không có giao diện; Owner 2 không thấy project mình không phải member) | Chưa có kế hoạch thêm; cần một PR chuẩn bị trước, như đã ghi |
| Đa workspace thật (4 chỗ `'main'` ở client, ~14 chỗ trong rules) | Phần 6, chờ hạ tầng công ty; không cần chuyển dữ liệu AF |
| P2.5: dọn document v1 và đường ghi v1 | Chỉ là gánh nặng, không sai số |
| Giá trị lưu bằng nhãn hiển thị (trạng thái action, priority, loại RAID, `'Pushed to OP'`); tên contributor lưu thẳng | Chỉ thành vấn đề khi muốn đổi tên nhãn |
| Cột của file Excel, thứ tự thanh bên, độ sâu Activity log (500), cửa sổ năm của Key Results | Chưa ai hỏi; KR chạm giới hạn năm 2029 |
| Glossary thiếu Coordinator, Key Result, Add-hoc case, Operation / Change, Est. hours | Gộp vào việc HOD đọc glossary |
| `SEED_CRP` (nội dung CRP thật nằm trong bundle, ghi vào workspace mới tinh); mẫu xuất OpenProject có 2 bản khác nhau | Dọn khi tiện |

## 7. Bốn điểm cần HOD quyết

### Q1. Hạn mức đọc (R1)

| Phương án | Ưu | Nhược |
|---|---|---|
| **A. Giữ Spark, giảm lượt đọc trong code:** mỗi lần lưu đóng dấu thời điểm lên document project; khi quay lại tab chỉ đọc dấu đó, project nào đổi mới tải lại. Thêm đếm lượt đọc + cảnh báo cho Owner | Không tốn tiền, không đổi quyết định 12/11; lượt đọc giảm mạnh ở trường hợp phổ biến nhất (quay lại tab) | Một PR vừa, đụng đường lưu (cần test kỹ); lần mở app đầu tiên vẫn đọc đủ |
| B. Chuyển Blaze | Hết trần cứng; mở khóa backup tự động | Đã từ chối 12/11; cần thẻ công ty; sắp chuyển hạ tầng |
| C. Để nguyên, đo sau onboard | Không mất công | Nếu chạm trần thì cả phòng mất app đúng tuần đầu |

**Khuyến nghị: A**, làm trước onboard. Lý do: hậu quả của C rơi vào đúng lúc tệ nhất, còn B đi ngược quyết định đã chốt trong khi sắp đổi hạ tầng.

### Q2. Mặc định "gồm project đã đóng"

| Phương án | Ưu | Nhược |
|---|---|---|
| **A. Theo mục đích trang:** trang điều hành (My Work, Portfolio, Briefing, Meeting, Minutes, Gantt) = chỉ đang chạy; trang đánh giá (Credits, Effort, Coaching, Team, Dashboard theo người, Activity log, Export) = mọi project **của năm đang chọn**, kể cả đã đóng. Người dùng đổi được, lựa chọn được nhớ; Owner đổi mặc định trong settings | Khớp cách dùng: việc hằng ngày không lẫn project cũ, số performance không mất khi project đóng giữa năm | Hai nhóm trang có mặc định khác nhau → phải hiện rõ phạm vi đang áp dụng trên mỗi trang |
| B. Mọi trang chỉ project đang chạy | Đơn giản | Đóng project là số của người làm biến khỏi báo cáo |
| C. Mọi trang gồm tất cả | Không sót | Portfolio / My Work phình theo năm, tải chậm, tốn lượt đọc |

**Khuyến nghị: A.** Lý do: đây gần với hành vi hiện tại nên ít gây bất ngờ, chỉ thêm quyền chọn và tính nhất quán.

### Q3. Thứ tự làm

| Phương án | Ưu | Nhược |
|---|---|---|
| **A. Hai đợt.** Trước onboard: R1–R3, S1–S4, C1–C5 (khung Workspace settings với lịch nghỉ, công suất, ngưỡng, danh mục; visibility). Sau onboard: bộ phạm vi báo cáo (mục 3), Chat, phần còn lại | Onboard không chờ việc lớn nhất; các lỗi số liệu và rủi ro ngừng app được xử lý trước | Tháng 1 có thể vẫn phải mở project đã đóng để xem số 2026 ở vài trang |
| B. Làm hết rồi mới onboard | Một lần là xong | Lùi onboard thêm khoảng 2–3 tuần; bộ phạm vi nên thiết kế sau khi có người dùng thật |
| C. Onboard ngay, sửa dần | Nhanh nhất | R1 và R3 đánh thẳng vào tuần đầu |

**Khuyến nghị: A.** Nếu Operation 2026 sẽ được Close trong tháng 12 thì kéo riêng phần "năm + gồm đã đóng" cho Dashboard / Team lên đợt 1.

### Q4. Ngưỡng gắn với chấm performance (mục 5)

| Phương án | Ưu | Nhược |
|---|---|---|
| **A. Giữ trong code**, đổi qua quyết định + PR | Số liệu các kỳ so được với nhau; có dấu vết ai đổi, vì sao | Mỗi lần đổi vẫn cần sửa code |
| B. Đưa hết vào settings | Linh hoạt | Đổi một ô là số quá khứ đổi theo (các trang tính sống); khó giải thích khi review |

**Khuyến nghị: A.** Lý do: các số này hiếm khi đổi, và khi đổi thì cần được ghi lại như một quyết định.

## 8. Ghi nhận khác

- `service-account.json` đang có trên máy dev (tạo 04/11, đã gitignore, không nằm trong git) ✔. CLAUDE.md ghi "file local đã xóa" cho khóa của đợt P1; khóa này là khóa sau đó, dùng cho migrate và publish rules. Cần quyết: giữ (vì R4 và publish rules cần) hay thu hồi sau mỗi đợt.
- CLAUDE.md còn ghi "Owner trong app = email `workspaceOwner`" là việc phải sửa trước khi thêm Owner 2; phần này đã sửa (`roleUi.js:75-80`). Hai việc còn chặn thật: không có giao diện thêm `ownerUids`, và danh sách project theo `memberIds`.
- Chưa kiểm: hành vi pool cả đời của project nhiều năm khi thêm task sau khi năm đã chốt; project Operation trên production có thực sự sinh dòng credit không. Cả hai nên chạy thử trước khi chốt 2026.

## 9. HOD quyết (03/12/2026)

- Q1–Q4: **theo khuyến nghị** (Q1 A giữ Spark + giảm lượt đọc + cảnh báo; Q2 A mặc định theo mục đích trang; Q3 A hai đợt; Q4 A ngưỡng performance giữ trong code).
- **Bổ sung: Archive project năm cũ**, và cho chọn để project không hiện trên bàn theo dõi; nếu không, danh sách sẽ dài ra theo năm.

### 9.1 Hiện trạng liên quan (đã kiểm)

- Close (G4) chỉ làm được khi project không còn task mở (`projectLifecycle.js:20-24`). Project đã đóng không tải khi mở app, nhưng vẫn nằm trong nhóm "Closed projects (N)" ở thanh bên (`AppSidebar.jsx:89-99`), nhóm này dài thêm mỗi năm.
- Operation năm trước tự vào nhóm "previous year" ở thanh bên (`workStructure.js:49-69`), nhưng vẫn ở Portfolio, Briefing, Meeting, workload khi chưa đóng.
- Không có cách ẩn một project còn task mở (ví dụ Operation 2026 vào tháng 1/2027 còn vài việc dở).
- Document project v2 chỉ Owner ghi (`firestore.rules:186-202`) → thêm trường mới cho project **không cần đổi rules**.

### 9.2 Thiết kế đề xuất: một khái niệm "Archived"

| | Đang theo dõi | Archived |
|---|---|---|
| Thanh bên, Portfolio, Briefing, Meeting, Minutes, Gantt mọi project, Actions / RAID mọi project | Có | **Không** |
| My Work của người được giao (task / action còn mở) | Có | **Có**, ghi nhãn "archived project", để việc dở không bị mất |
| Báo cáo đánh giá theo năm (Credits, Effort, Coaching, Team, Dashboard theo người, Export) | Có | **Có** khi năm đang chọn là năm của project (số performance không mất) |
| Tải khi mở app | Có | Không, trừ khi còn việc mở của chính người dùng |
| Mở xem | Thanh bên | Trang **Archive** (Management, nhóm theo năm), mở được, Owner Unarchive được |

- Ai: chỉ Owner. Archive được cả project đã Close lẫn project còn việc mở (app hiện số việc mở và hỏi lại trước).
- Theo lô: trang Archive có "Archive projects of year Y…" — chọn nhiều project của một năm, xem trước rồi xác nhận.
- Ghi: `archivedAt`, `archivedBy` trên document project; Activity có dòng `project_archived` / `project_unarchived`. Close vẫn giữ nghĩa cũ (xong việc, chốt credit), Archive chỉ là ẩn khỏi bàn theo dõi.
- Không đổi rules, không chuyển dữ liệu. Vào đợt 1 (trước onboard), cùng nhóm với bộ phạm vi project.

Phương án đã cân nhắc và bỏ: hai khái niệm riêng ("Hide from tracking" cho project còn mở + "Archive" cho project đã đóng) — linh hoạt hơn nhưng cả phòng phải học thêm một trạng thái, và hai trạng thái gần như cùng tác dụng; ẩn theo từng người dùng — mỗi người tự dọn, Owner không dọn hộ cả phòng được.
