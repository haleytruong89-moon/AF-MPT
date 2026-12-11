# AF-MPT — Hướng dẫn cho người quản lý

> Dành cho: trưởng phòng, trưởng nhóm, PM đang quản lý nhiều nhân viên — cần theo dõi công việc, tải việc và đánh giá hiệu suất (performance).
> Ứng dụng: https://af-mpt.vercel.app — đăng nhập bằng tài khoản Google `@smartosc.com`.
> Cập nhật: 11/12/2026. Nhãn trên giao diện giữ tiếng Anh (Plan, My Work, Submit as done…) để khớp với màn hình.

---

## 1. AF-MPT là gì, dùng khi nào

AF-MPT (AF Master Project Tracker) là nơi ghi **việc có kế hoạch** của phòng: dự án thay đổi (change), vận hành thường xuyên (BAU / Operation), mục tiêu năm (Key Results). Mỗi việc có người chịu trách nhiệm, hạn, trạng thái, lịch sử — và khi xong, **được người quản lý duyệt** trước khi tính vào hiệu suất.

| Dùng AF-MPT cho | Không dùng cho |
|---|---|
| Dự án, chương trình nhiều bước, nhiều người | Việc phát sinh lẻ qua email (đã có PMO Tracker) |
| Việc định kỳ của từng mảng (đóng sổ tháng, báo cáo quý…) | Tin nhắn, trao đổi hằng ngày |
| Theo dõi đúng hạn / trễ, tải việc từng người | Chấm công, tính lương |
| Chia điểm đóng góp (credit) cho dự án và KR | |

**Ba câu hỏi người quản lý trả lời được trong app:**
1. *Hôm nay / tuần này tôi cần xử lý gì?* → **My Work**
2. *Đội của tôi đang làm gì, ai quá tải, ai trễ?* → **Team**, **Portfolio**, **Dashboard**
3. *Cuối kỳ, ai đóng góp bao nhiêu, đúng hạn ra sao?* → **Coaching**, **Credits**, **Effort**, **My record**

---

## 2. Cách công việc được tổ chức

```
Project (dự án / mảng vận hành của 1 năm)
 └─ Program (nhánh lớn; trong Operation = 1 mảng chức năng: Treasury, Tax, AP…)
     └─ Work stream (nhóm việc; trong Add-hoc = 1 vụ việc)
         └─ Task (việc cụ thể: PIC, contributors, ngày bắt đầu / kết thúc, giờ ước lượng, deliverable)
```

Đi kèm mỗi project:
- **Actions** — việc nhỏ phát sinh từ họp, có PIC và hạn (có thể gắn vào một task).
- **Decisions** — quyết định đã chốt, ai chốt, ngày nào, liên quan task nào.
- **RAID** — Risks / Assumptions / Issues / Dependencies, kèm biện pháp xử lý (mitigation).
- **Activity** — nhật ký mọi thay đổi (ai, lúc nào, từ gì sang gì).

**Hai loại project:**
- **Change** — dự án có đầu, có cuối; có **quỹ credit** để chia cho người làm.
- **Operation** — mỗi năm một project; mỗi program là một mảng chức năng; việc định kỳ sinh theo quý. Dùng để xem **nguồn lực và đúng hạn**, không chia credit.

---

## 3. Vai trò — ai làm được gì

| Vai trò | Gán bởi | Làm được | Không làm được |
|---|---|---|---|
| **Owner** (HOD) | — | Mọi thứ: tạo project, gán vai trò, duyệt, credit, chốt năm, cài đặt | — |
| **PM / Deputy** (1 program) | Owner | Quản lý task trong program: giao việc, sửa ngày trong hạn work stream, **duyệt đóng task**, gán Sub-PM, gửi kế hoạch import | Tự duyệt task của chính mình; chia credit tay; đổi hạn program |
| **Sub-PM** (1 work stream) | PM | Quản lý task trong work stream của mình, duyệt đóng task | Thêm / xóa work stream |
| **Coordinator** (cả project, tối đa 2) | Owner | Ghi chép: action, decision, RAID ở mọi program | Sửa task, duyệt, credit, xóa |
| **Assignee** (PIC / contributor) | Người quản lý task | Cập nhật tiến độ, check-in, báo blocker, **gửi duyệt khi xong** | Tự đánh Completed / Dropped |
| **Viewer** (thành viên project) | Owner | Xem, bình luận | Sửa |

Quy tắc quan trọng cho người quản lý:
- **Không ai tự duyệt việc của mình** (trừ Owner). Task của PM do Owner duyệt.
- Yêu cầu duyệt chờ quá **3 ngày làm việc** → tự đẩy lên cấp trên.
- Project mặc định **restricted**: chỉ thành viên mới thấy. Dự án nhạy cảm giữ restricted; Owner mở rộng sang `department` khi cần.
- Gán sai vai trò? Vào **Roles…** gán lại; nhân viên nghỉ / chuyển việc → **Replace person** (chuyển toàn bộ việc đang mở sang người mới, giữ nguyên lịch sử).

---

## 4. Nhịp làm việc gợi ý cho người quản lý

### Mỗi ngày (5 phút) — **My Work**
- **Needs attention now**: việc quá hạn, blocker mới của người trong nhóm, mention.
- **Needs my approval**: task nhân viên đã *Submit as done* → mở, xem deliverable → **Approve** hoặc **Reject** (bắt buộc ghi lý do). Duyệt sớm vì ngày gửi mới là ngày tính đúng hạn — nhân viên không bị phạt vì quản lý duyệt chậm.
- **Request deadline change** của nhân viên → chuyển Owner (chỉ Owner duyệt đổi hạn).
- **Sent for approval**: việc của chính bạn đang chờ cấp trên.

### Mỗi tuần (30 phút) — **Weekly briefing**, **Dashboard**, **Meeting mode**
- **Weekly briefing**: tóm tắt tuần theo phạm vi bạn quản lý (xong gì, trễ gì, tuần tới đến hạn gì), copy dán vào Chat / email.
- **Dashboard** của project: tiến độ %, việc trễ, rủi ro.
- **Meeting mode** khi họp nhóm: đi từng người / từng program; ghi action và decision ngay trong buổi. **Minutes** tạo biên bản họp từ các action / decision vừa ghi.
- Xem **RAID**: rủi ro nào sắp thành vấn đề, biện pháp nào quá hạn.

### Mỗi tháng — **Team**, **Portfolio**
- **Team** (Owner): mỗi người có bao nhiêu việc mở (Planned + In Progress), bao nhiêu chờ duyệt, bao nhiêu quá hạn; **tải theo giờ** = giờ ước lượng của task trải theo ngày làm việc, so với công suất (mặc định 150 h/tháng, chỉnh từng người trong People directory). Cảnh báo **Stretched** / **Overloaded** theo ngưỡng trong Settings.
- **Portfolio** (Owner): toàn bộ project một màn hình, dải **Waiting for you** (yêu cầu đóng task, đổi hạn, RAID chờ kích hoạt — đỏ khi chờ ≥ 3 ngày làm việc).

### Mỗi quý — Operation
- **Create tasks for a quarter**: sinh việc định kỳ của quý từ mẫu (xem trước trước khi tạo, không tạo trùng).
- **Key Results**: check-in tiến độ KR, ghi bằng chứng.

### Cuối năm — đánh giá
- **Coaching**: tỷ lệ đúng hạn theo người, xu hướng, việc trễ — dùng cho buổi 1:1.
- **Credits** / **Effort**: điểm credit và số task đã đóng theo người × project × năm.
- Owner **khóa trọng số** (Lock weights), **chia credit KR**, rồi **Close credit year** — số năm đã chốt không đổi nữa.

---

## 5. Hiệu suất (performance) được tính thế nào

| Chỉ số | Nguồn | Ghi chú |
|---|---|---|
| **Đúng hạn / trễ** | Ngày nhân viên *gửi duyệt* so với hạn task | Không tính task đang Submitted tới khi được duyệt |
| **Số task đã đóng** | Task Completed, ghi vào **năm được duyệt** (giờ VN) | Dự án kéo dài nhiều năm vẫn tính đúng năm |
| **Credit point** | Quỹ credit project → program → work stream → task → PIC / contributors | Trọng số Owner đặt; nhánh không có task không nhận phần |
| **KR credit** | KR đạt → chia theo đề xuất của app, Owner sửa + khóa; KR không đạt = 0 | |
| **Giờ công** | Est. hours trên task | Để xem tải, không phải chấm công |

Nhân viên xem được **My record** của chính mình (việc đã đóng, đúng hạn / trễ, credit theo năm, nhãn *Projected* khi trọng số chưa khóa). PM thấy đúng hạn / trễ của người trong program mình, **không** thấy điểm credit.

**Để số liệu công bằng, người quản lý cần:**
1. Giao task có **PIC rõ ràng** và **hạn thực tế** ngay từ đầu (hạn ban đầu được lưu làm baseline).
2. Đổi hạn qua **Request deadline change** chứ không sửa lén — mọi lần đổi đều có lịch sử.
3. Duyệt trong 3 ngày làm việc.
4. Việc không làm nữa → **Drop** (giữ lịch sử), không xóa. Chỉ việc *tạo nhầm, chưa từng dùng* mới được Owner xóa hẳn.

---

## 6. Bắt đầu với một nhóm mới

1. **Owner** thêm người vào **People directory** (người chưa đăng nhập lần nào vẫn giao việc được; khi họ đăng nhập, **Link now** gắn tài khoản).
2. Owner tạo project (hoặc **Copy structure** từ năm trước), gán **PM** cho từng program.
3. PM tải **Download template** (Excel), điền kế hoạch (Program / Work stream / Task / PIC / ngày DD/MM/YYYY / giờ ước lượng) → **Import plan (Owner approves)…** → Owner duyệt → kế hoạch vào app, hạn lúc duyệt thành baseline.
4. PM gán **Sub-PM** cho work stream (nếu cần).
5. Gắn **Google Chat webhook** trong Project settings để nhóm nhận thông báo (action mới, gửi duyệt, bị từ chối, đổi người duyệt).
6. Nhân viên mở **My Work** mỗi sáng; dùng **Walkthrough** và **Glossary** trong app để làm quen.

---

## 7. Mẹo dùng nhanh

- **Plan** có 3 cách xem: **Mind map** (cấu trúc), **Outline** (sửa nhanh, kéo-thả), **Gantt** (thời gian, gom theo program → work stream).
- Chọn **phạm vi** (program của tôi / cả project / All projects) ở đầu trang — app nhớ lựa chọn.
- **@mention** tên người trong update / comment → họ thấy trong My Work.
- **View as** (Owner): xem app đúng như một nhân viên thấy (chỉ đọc) — dùng khi hướng dẫn hoặc kiểm tra quyền.
- **Archive** project đã xong để danh sách gọn; báo cáo theo năm vẫn tính.
- **Export → Excel / Backup JSON** trước mỗi đợt dọn dữ liệu lớn.

---

## 8. Giới hạn hiện tại (cần biết)

- Không có app di động riêng; dùng trình duyệt trên điện thoại được nhưng tối ưu cho máy tính.
- Thông báo chỉ qua Google Chat (một chiều), chưa có email nhắc việc tự động.
- Không đồng bộ với PMO Tracker / OpenProject.
- Gói Firebase miễn phí: có giới hạn lượt đọc mỗi ngày (Owner thấy cảnh báo khi gần ngưỡng). Không có khôi phục theo thời điểm — Backup JSON là đường khôi phục.
- Chỉ một workspace (phòng AF); dữ liệu đã chuẩn bị cho nhiều phòng ban nhưng chưa có màn chuyển workspace.

---

## 9. Tính năng đề xuất (chưa có, cần HOD duyệt trước khi làm)

Sắp theo giá trị cho người quản lý nhiều nhân viên. Đây là **đề xuất**, không phải cam kết.

| # | Đề xuất | Giải quyết vấn đề gì | Ưu | Nhược / chi phí | Khuyến nghị |
|---|---|---|---|---|---|
| 1 | **Trang 1:1 theo người** — gom việc mở, việc trễ, đúng hạn 90 ngày, blocker, ghi chú 1:1 (riêng tư giữa quản lý và nhân viên) | Chuẩn bị buổi 1:1 hiện phải mở 3–4 trang | Dùng ngay dữ liệu có sẵn; buổi coaching có số liệu | Ghi chú 1:1 cần rules mới (chỉ 2 người đọc) | **Làm trước** — ít rủi ro, dùng hằng tuần |
| 2 | **Nhắc việc tự động qua Chat** (sáng thứ Hai: việc tuần này; trước hạn 2 ngày; yêu cầu duyệt chờ lâu) | Nhân viên quên hạn, quản lý quên duyệt | Giảm trễ; không cần ai nhớ | Cần chạy theo lịch → phải có backend (Cloud Functions / gói Blaze) hoặc chờ hạ tầng công ty | Làm khi chuyển hạ tầng công ty |
| 3 | **Báo cáo đánh giá cuối kỳ xuất PDF / Excel theo người** (đúng hạn, task đã đóng, credit, KR, nhận xét) | Kỳ đánh giá phải tự tổng hợp | Đầu vào chuẩn cho performance review | Phải chốt mẫu với HR | Làm trước kỳ đánh giá 2026 |
| 4 | **Trang Approvals riêng** (P3.2) + PIC biện pháp RAID tự đánh Done (P3.3) | Người duyệt nhiều nhóm khó gom yêu cầu | Duyệt hàng loạt nhanh hơn | Đã hoãn, rules có sẵn một phần | Làm khi onboard cả phòng |
| 5 | **Ô chọn project + chế độ FOCUS** (C2) | Thanh bên dài khi nhiều project | Quản lý nhiều project gọn hơn | Đụng khung điều hướng | Làm cùng rà soát UI màn project |
| 6 | **Kế hoạch năng lực (capacity planning)** — thử giao việc mới, xem trước ai sẽ quá tải tháng nào | Giao việc theo cảm tính | Tránh quá tải trước khi xảy ra | Cần Est. hours đầy đủ mới có nghĩa | Sau khi đội nhập giờ ước lượng đều |
| 7 | **Kỹ năng / ma trận dự phòng** (ai làm được mảng nào, ai là backup) | Rủi ro người nghỉ đột xuất | Dùng cho Replace person và phân việc | Thêm dữ liệu cần duy trì | Cân nhắc sau |
| 8 | **Mẫu dự án** (template theo loại dự án: audit, đóng sổ, triển khai hệ thống) | Mỗi dự án mới dựng cấu trúc lại từ đầu | Nhanh, chuẩn hóa | Copy structure đã đáp ứng một phần | Thấp — dùng Copy structure trước |
| 9 | **Nhiều workspace + BOD view** (phòng ban khác, tổng hợp cho ban giám đốc) | Mở rộng ra ngoài AF | Dữ liệu đã chuẩn bị sẵn | Cần hạ tầng công ty (GitLab / data warehouse) | Theo lộ trình chuyển hạ tầng |

---

## 10. Thuật ngữ nhanh

| Thuật ngữ | Nghĩa |
|---|---|
| PIC | Người chịu trách nhiệm chính của task / action |
| Contributor | Người cùng làm, được chia credit |
| Submit as done | Nhân viên báo xong, chờ quản lý duyệt |
| Approve / Reject | Quản lý chấp nhận / trả lại (kèm lý do) |
| Drop | Ngừng làm, giữ lịch sử (không xóa) |
| Baseline | Hạn ban đầu lúc kế hoạch được duyệt; mọi lần đổi hạn được ghi lại |
| Credit pool | Quỹ điểm đóng góp của một project / KR |
| Lock weights | Owner khóa trọng số chia credit |
| Close credit year | Chốt sổ credit của năm, không đổi nữa |
| Stretched / Overloaded | Tải việc vượt ngưỡng cảnh báo / quá tải |
| RAID | Risks, Assumptions, Issues, Dependencies |

Có thắc mắc hoặc muốn đề xuất tính năng: liên hệ Workspace Owner (HOD AF).
