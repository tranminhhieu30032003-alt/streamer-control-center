# Development Log

## 19/12/2026 – Milestone 2: Overlay Studio, Gaming Background, Animation, Scene Manager
- Mô hình nội dung overlay mới: `background.layers[]` (≤5 lớp) + `layout.elements[]` (≤60 layer) + `performance`; tự chuyển đổi cấu hình M1.
- 15 hiệu ứng nền: 12 Canvas2D + 3 WebGL; vòng animation dùng chung, giới hạn FPS, tự giảm chất lượng, reduced motion.
- Thư viện animation (10 vào, 10 lặp), Webcam Frame (5 kiểu), widget Gift Alert / Chat / Countdown, phần tử Text / Shape / Image / Video / Effect.
- Renderer dùng chung `OverlayStage` cho URL overlay, Studio và preview.
- Overlay Studio (`/dashboard/overlays/:id/studio`): công cụ Select/Move/Resize/Text/Image/Video/Widget/Effects, kéo thả, 8 tay nắm, xoay, snap, layers (kéo sắp xếp, ẩn, khóa, đổi tên), thuộc tính, undo/redo, phím tắt, zoom, đổi độ phân giải, tự lưu + realtime.
- 8 preset Gaming Neon, template người dùng (lưu/áp/xóa), 7 scene mẫu, Scene Manager (`/dashboard/scenes`).
- DB: bảng Template, Scene, cột Overlay.activeSceneId (migration `m2_studio_scenes`).
- Hub gửi mọi sự kiện tới overlay (overlay tự lọc theo widget).
- Sửa lỗi phát hiện khi kiểm thử: thao tác kéo cuối cùng bị mất khi thả chuột (state trễ một nhịp); tay nắm resize bị cắt khi phần tử vượt mép canvas; starfield quá thưa trên khung dọc; favicon 404 trong overlay.
- Tài liệu: tạo `docs/PROJECT_CONTEXT.md`, `PROJECT_STATUS.md`, `DEVELOPMENT_LOG.md`, `DATABASE_SCHEMA.md`, `API_DOCUMENTATION.md`, `DEPLOYMENT_GUIDE.md`; đổi `ARCHITECTURE.md` → `TECHNICAL_ARCHITECTURE.md`.
- Kiểm thử: tsc, eslint, 27 unit, build, e2e 18 PASS / 0 FAIL / 3 NOT IMPLEMENTED.

## 19/12/2026 – Milestone 1: Core Foundation
- Next.js 16 + custom Node server + WebSocket hub, PostgreSQL + Prisma, auth tự xây dựng (scrypt, phiên DB, CSRF Origin, rate limit).
- Overlay URL engine (token 192-bit, mã hóa, xoay vòng, thu hồi), renderer trong suốt, reconnect.
- Event Engine: EventProvider, Demo Provider, processor (validate, dedupe, tách Demo/Real), simulator.
- Dashboard: Overview, Overlay, Background (3 hiệu ứng), Simulator, Connections, Settings.
- e2e: 14 PASS, 3 NOT IMPLEMENTED. Đẩy lên GitHub.
