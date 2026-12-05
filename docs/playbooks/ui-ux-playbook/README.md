# Bộ rút kinh nghiệm UI/UX từ AF-MPT

Dùng lại cho các app nội bộ khác (tracker, luồng duyệt, dashboard nhóm).

| File | Dùng để |
|---|---|
| `SKILL.md` | Skill cho Claude: 12 quy tắc + cách áp vào một app |
| `playbook.md` | Bài học chi tiết: trước đây sai gì, quy tắc sửa, cách làm |
| `checklist.md` | Bảng chấm một app (Đạt / Một phần / Chưa) |
| `templates/theme.js`, `templates/theme.test.js` | Bộ màu / font khởi đầu + test tương phản 4.5:1 |

## Cách dùng

- **Claude Code (máy mình):** chép cả thư mục này vào `~/.claude/skills/internal-app-ui-ux/`. Khi làm app khác, nói "áp quy tắc UI/UX AF-MPT" — Claude tự nạp.
- **claude.ai (gửi người khác):** nén thư mục thành `.zip`, vào Settings → Capabilities → Skills → Upload.
- **Người không dùng Claude:** gửi `playbook.md` + `checklist.md`.

Không chứa dữ liệu, tên người hay cấu hình của AF-MPT. Đổi màu thương hiệu trong `templates/theme.js`, giữ test.
