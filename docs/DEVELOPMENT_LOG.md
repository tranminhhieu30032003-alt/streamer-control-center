# Development Log

## 23/12/2026 – Giọng đọc bình luận + nguồn bình luận TikFinity
- Trang `/dashboard/chat-voice`: đọc bình luận bằng Web Speech API của trình duyệt (không cần API key). Chỉ tự chọn giọng tiếng Việt; không có thì báo và gợi ý Microsoft Edge.
- Lọc trước khi đọc: link, emoji, chữ kéo dài, từ/người bị chặn, bình luận lặp, giãn cách mỗi người; mở rộng chữ viết tắt; hàng đợi bỏ câu cũ nhất khi quá tải.
- Bộ đọc nằm ở khung Dashboard (`VoiceProvider`), chuyển trang không làm dừng; Web Locks để chỉ một tab đọc.
- Nguồn bình luận thật: tab Dashboard đọc WebSocket nội bộ của TikFinity Desktop rồi gửi `POST /api/connections/tikfinity/events` vào đúng Event Processor. Chỉ báo "Đang nhận LIVE" khi đã có sự kiện LIVE thật.
- Quyết định: giọng không phát từ overlay vì trình duyệt nhúng (OBS và tương tự) thường không có giọng đọc.
- Chưa kiểm chứng: giọng thật, TikFinity thật và TikTok LIVE Studio (môi trường kiểm thử không chạy được).

## 19/12/2026 – Gaming Animated Frame
- Loại overlay mới `GAMING_FRAME` (URL `/overlay/gaming-frame/<token>`), phần cấu hình `frame` (tuỳ chọn) dùng được cho mọi overlay. Migration `gaming_frame`: enum + bảng `Media`.
- Renderer `src/components/overlay/frame/`: artwork nhiều lớp (parallax/zoom/pan bằng transform – không méo), ánh sáng quét, 7 loại hạt (canvas, dùng ticker chung, giới hạn theo chế độ hiệu suất + tự giảm), 10 hiệu ứng phép (4 tái dùng engine Gaming Background: sét, khói, lửa, cực quang), chữ, logo, thanh năng lượng, visualizer, viền neon nằm ngoài khung game, khung căn chỉnh.
- Mọi thứ trang trí nằm trong một lớp có `clip-path` chỉ phủ vùng trên/dưới → vùng gameplay không bao giờ bị vẽ (kiểm chứng bằng pixel alpha = 0, kể cả khi có quà Legendary). Gaming Background trên overlay có khung cũng được cắt như vậy.
- Phản ứng quà qua LiveBus sẵn có: Rose (theo tên), Đặc biệt / Legendary (theo giá trị quà, ngưỡng chỉnh được), âm thanh tổng hợp bằng Web Audio, tự tắt, nhãn DEMO, tôn trọng tuỳ chọn hiển thị DEMO.
- Audio reaction: getUserMedia + AnalyserNode, chỉ phản ứng với tín hiệu thật; trạng thái `data-audio` (active/denied/unsupported).
- 9 artwork gốc dạng SVG tạo bằng code (không dùng nhân vật có bản quyền), 8 preset; áp preset giữ nguyên vị trí khung game đã căn.
- API Media (upload multipart, kiểm tra magic bytes, giới hạn 8 MB/ảnh, 60 ảnh, 150 MB/tài khoản), ảnh cho overlay qua link token.
- Dashboard `/dashboard/gaming-frame`: 9 tab (Artwork Library, Top, Bottom, Gameplay Area, Animation, Particle, Gift Reaction, Audio Reaction, Export), preview trực tiếp kéo/đổi cỡ khung game, Preview / Play / Pause / Reset / Save Preset / Copy Overlay URL. Template/Scene lưu kèm khung.
- Sửa lỗi có sẵn phát hiện khi kiểm thử: trạng thái provider có thể bị ghi đè sai thứ tự (CONNECTING ghi sau DEMO) → hàng đợi ghi trạng thái. ColorField tràn khung khi đặt trong lưới 2 cột.
- Kiểm thử: tsc, eslint, 40 unit, build, e2e 33 PASS / 0 FAIL / 4 NOT IMPLEMENTED.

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
