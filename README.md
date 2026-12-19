# Streamer Control Center – Gaming Neon Edition

Nền tảng điều khiển livestream Gaming cho **TikTok LIVE Studio** (mở rộng được sang OBS Studio):
Dashboard quản trị, Overlay Engine với URL riêng cho từng overlay, và Realtime Event Engine.

> Trạng thái hiện tại: **Milestone 2 – Overlay Studio, Gaming Background, Animation, Scene Manager hoàn thành.**
> Tài liệu dự án: [docs/](docs/PROJECT_CONTEXT.md) (context, status, log, kiến trúc, database, API, deploy).
> Xem [Trạng thái tính năng](#trạng-thái-tính-năng) và [Kết quả kiểm thử](#kết-quả-kiểm-thử).

---

## Kiến trúc

```
                 ┌──────────────────────────── Node.js process (server.ts) ────────────────────────────┐
 Streamer ──────▶│  DASHBOARD  (/dashboard/*, cần đăng nhập)        REST API (/api/*)                  │
 (trình duyệt)   │        │  WebSocket (cookie phiên)                    │                             │
                 │        ▼                                              ▼                             │
                 │  REALTIME EVENT ENGINE                                                             │
                 │   EventProvider (Demo / TikTok* / OBS*) → Adapter → Event Processor                 │
                 │      (validate zod · chống trùng event ID · chuẩn hóa · giới hạn tải)              │
                 │        │                                                                            │
                 │        ▼                                                                            │
                 │   PostgreSQL ──(LISTEN/NOTIFY bus)──▶ WebSocket Hub (/ws)                           │
                 │                                            │  token overlay                         │
                 │  OVERLAY ENGINE (/overlay/<loại>/<token>) ◀┘  nền trong suốt, không cần đăng nhập   │
                 └─────────────────────────────────────────────────────────────────────────────────────┘
                                                    ▲
                        TikTok LIVE Studio / OBS ───┘  (nguồn Link / Browser Source, HTTPS)
```

- **Ba hệ thống tách biệt**: Dashboard, Overlay và Realtime chỉ giao tiếp qua REST API, bus PostgreSQL
  `LISTEN/NOTIFY` và WebSocket. Đổi trang Dashboard không ảnh hưởng overlay đang chạy; engine có thể tách
  sang process/máy khác mà không đổi code (mọi thông điệp đều đi qua bus).
- **Overlay nhẹ**: root layout riêng (`src/app/(overlay)`), CSS thuần ~5 KB, không nạp Tailwind/thư viện
  Dashboard, một WebSocket duy nhất mỗi trang.
- **Realtime**: WebSocket (`ws`) gắn vào cùng HTTP server với Next.js → một cổng, một chứng chỉ HTTPS.
  Không dùng Vercel vì serverless không giữ được WebSocket lâu dài.

Chi tiết: [docs/TECHNICAL_ARCHITECTURE.md](docs/TECHNICAL_ARCHITECTURE.md).

## Công nghệ

| Lớp | Công nghệ |
|---|---|
| Frontend | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4 |
| Overlay graphics | CSS animation, HTML5 Canvas 2D, WebGL (shader) – vòng animation dùng chung, không thư viện nặng |
| Backend | Node.js custom server, Next.js Route Handlers, `ws` |
| Database | PostgreSQL 16 + Prisma 7 (driver adapter `@prisma/adapter-pg`) |
| Auth | Tự xây dựng: email + mật khẩu (scrypt), phiên DB + cookie httpOnly. Không phụ thuộc dịch vụ ngoài; có thể thay bằng Supabase Auth sau |
| Validate | zod (mọi input API, mọi sự kiện từ provider) |
| Test | Vitest (unit) + Puppeteer/Chrome headless (end-to-end) |

## Cấu trúc thư mục

```
server.ts                      # entry: Next.js + Realtime Engine trên 1 cổng
prisma/                        # schema + migrations
src/
  app/
    (dashboard)/               # root layout Dashboard: login, register, reset, /dashboard/*
    (overlay)/overlay/[kind]/[token]/   # root layout Overlay (trong suốt, tối giản)
    api/                       # REST API (auth, account, overlays, events, stats, simulator, connections)
  components/
    dashboard/                 # UI Dashboard (Shell, RealtimeProvider, ui kit…)
    overlay/                   # Renderer dùng chung: OverlayStage, LiveBus, effects/ (15 hiệu ứng), elements/ (widget)
    studio/                    # Overlay Studio: canvas editor, layers, properties
  lib/                         # dùng chung client/server: schema sự kiện, config overlay, protocol WS, WS client
  server/
    auth/                      # phiên, guard, validation
    events/                    # EventProvider, providers/, processor, dedupe, stats, registry
    overlays/                  # token engine (tạo / xoay vòng / thu hồi)
    realtime/                  # bus (LISTEN/NOTIFY), hub (WebSocket)
tests/                         # unit tests (Vitest)
scripts/e2e.ts                 # kiểm thử chấp nhận end-to-end
```

## Trạng thái tính năng

| Module | Trạng thái |
|---|---|
| Tài khoản: đăng ký, đăng nhập, đăng xuất, quên/đặt lại mật khẩu, đổi mật khẩu, quản lý thiết bị | ✅ Hoạt động (gửi email reset cần cấu hình Resend) |
| Overlay URL Engine: URL riêng theo loại + All-in-One, token 192-bit, xoay vòng, thu hồi tức thì | ✅ Hoạt động |
| Overlay runtime: trong suốt, không scrollbar, tự cập nhật cấu hình, tự reconnect, đồng bộ lại cấu hình bị lỡ | ✅ Hoạt động |
| Realtime Engine: bus Postgres, WebSocket có xác thực, heartbeat, giới hạn kết nối, presence | ✅ Hoạt động |
| Event Processor: validate, chống trùng (LRU + unique key DB), giới hạn tải, tách Demo/Real | ✅ Hoạt động |
| Demo Provider + Event Simulator (gắn nhãn DEMO, không vào thống kê LIVE) | ✅ Hoạt động |
| Overview: trạng thái kết nối thật, thống kê phiên (Real/Demo tách riêng), top gifters, sự kiện gần đây | ✅ Hoạt động |
| Gaming Background: 15 hiệu ứng (12 Canvas2D + 3 WebGL), tối đa 5 lớp, chỉnh tốc độ/cường độ/mật độ/màu/độ sáng/hướng/blur, chế độ hiệu suất, giới hạn FPS | ✅ Hoạt động (M2) |
| Overlay Studio: canvas kéo-thả, resize 8 hướng, xoay, snap, layers, thuộc tính, undo/redo, phím tắt, zoom, đổi độ phân giải, tự lưu + realtime | ✅ Hoạt động (M2) |
| Preset (8 mẫu Gaming Neon), Template cá nhân, Animation Library (10 vào + 10 lặp), Webcam Frame (5 kiểu), Text/Shape/Image/Video/Countdown/Effect | ✅ Hoạt động (M2) – ảnh/video dùng URL https, upload ở M4 |
| Gaming Animated Frame: khung dọc 1080×1920, artwork động trên/dưới, vùng gameplay trong suốt tuyệt đối, 8 preset, Artwork Library (upload JPG/PNG/WEBP), hạt, hiệu ứng phép, phản ứng quà, audio reaction | ✅ Hoạt động – Dashboard › Gaming Animated Frame |
| Scene Manager: 7 scene mẫu, chuyển scene → overlay đang mở đổi ngay, lưu/tạo/đổi tên/xóa | ✅ Hoạt động (M2) – không tự đổi scene của chính LIVE Studio |
| Gift Alert / Chat overlay | ✅ Cơ bản (hàng đợi FIFO, không chồng nhau) – bản đầy đủ ở M3 |
| Gift effects/tiers/combo, Chat settings, Goals & Leaderboard | ⏳ Milestone 3 |
| Music Player, Visualizer, Sound Effects, Media Library | ⏳ Milestone 4 |
| TikTok LIVE adapter | ⏳ Milestone 5 – trạng thái luôn là *Disconnected*, không bao giờ giả *Connected* |
| HTTPS deploy, security audit | ⏳ Milestone 6 (hướng dẫn deploy đã có bên dưới) |

## Chạy trên máy (development)

Yêu cầu: Node.js ≥ 20, PostgreSQL ≥ 14.

```bash
npm install                    # tự chạy prisma generate
cp .env.example .env           # rồi điền DATABASE_URL, APP_ENCRYPTION_KEY (openssl rand -base64 32)
npx prisma migrate deploy      # tạo bảng
npm run dev                    # http://localhost:3000
```

Mở `http://localhost:3000` → Đăng ký → Overlay Studio → Tạo overlay → mở URL → Event Simulator → Test Gift.

## Biến môi trường

Xem [.env.example](.env.example). Bắt buộc: `DATABASE_URL`, `APP_ENCRYPTION_KEY`. Production nên đặt
`APP_URL` (domain HTTPS thật – URL overlay được tạo từ giá trị này) và `TRUST_PROXY=true` khi chạy sau
reverse proxy. Không có secret nào được đưa xuống frontend hoặc vào URL overlay.

## Deploy HTTPS (để thêm vào TikTok LIVE Studio)

Cần một host chạy **Node.js lâu dài có hỗ trợ WebSocket** + PostgreSQL:

- **Railway / Render / Fly.io**: tạo service từ repo, thêm PostgreSQL, đặt biến môi trường, lệnh:
  - Build: `npm ci && npm run build`
  - Release/Pre-deploy: `npx prisma migrate deploy`
  - Start: `npm start`
  - Gắn domain riêng → HTTPS tự động. Đặt `APP_URL=https://<domain>` và `TRUST_PROXY=true`.
- **VPS**: `npm ci && npm run build && npx prisma migrate deploy && npm start` sau Caddy/Nginx
  (Caddy: `your-domain.com { reverse_proxy localhost:3000 }` – tự cấp HTTPS và hỗ trợ WebSocket).

Health check: `GET /healthz`.

## Thêm overlay vào TikTok LIVE Studio

1. Dashboard → Overlay Studio → tạo overlay (ví dụ All-in-One, 1080 × 1920) → **Sao chép** URL.
2. TikTok LIVE Studio → *Add Source* → *Link* (tên có thể khác tùy phiên bản).
3. Dán URL, đặt đúng kích thước overlay. Nền trong suốt, tự kết nối lại khi mất mạng.
4. Lộ URL? Bấm **Tạo URL mới (thu hồi URL cũ)** – overlay cũ tắt ngay lập tức.

**Gaming Animated Frame:** đặt nguồn Link của khung ở **trên cùng**, phủ toàn màn hình dọc; nguồn game ở
dưới, căn vào khung game (bật “khung hướng dẫn” ở tab Gameplay Area để căn, căn xong thì tắt); webcam/widget
đặt trong vùng artwork trên/dưới.

Gameplay/webcam được thêm trực tiếp trong TikTok LIVE Studio. Ứng dụng không tự chuyển Scene trong
LIVE Studio (chưa có API cho việc này).

## TikTok LIVE – nguồn sự kiện

TikTok chưa có API sự kiện LIVE công khai cho bên thứ ba. Các lựa chọn hiện có là dịch vụ/thư viện
không chính thức (tiktok-live-connector, Euler Stream, …) – cần tự đánh giá điều khoản. Ứng dụng
**không bao giờ** thu thập mật khẩu/cookie TikTok. Adapter thật (Milestone 5) chỉ cần implement
`EventProvider` (`src/server/events/provider.ts`) và đăng ký trong `registry.ts`; dedupe, lưu trữ,
phân phối realtime đã sẵn có.

## Kiểm thử

```bash
npm run typecheck     # TypeScript
npm run lint          # ESLint
npm test              # 40 unit tests (Vitest)
npm run build && npm run test:e2e   # end-to-end: server production + PostgreSQL + Chrome headless
```

`test:e2e` cần Chrome (`CHROME_PATH`, mặc định `/usr/bin/google-chrome`) và database trong `.env`.

## Kết quả kiểm thử

Chạy ngày 19/12/2026 (Milestone 2) trên server production build + PostgreSQL 16 + Chrome headless.
TypeScript ✔ · ESLint ✔ · 27 unit tests ✔ · build ✔ · e2e **18 PASS · 0 FAIL · 3 NOT IMPLEMENTED**.

| Test | Kết quả | Ghi chú |
|---|---|---|
| TEST 1 – Tạo Overlay và lấy URL | PASS | `/overlay/all/<token 192-bit>`, không chứa thông tin tài khoản |
| TEST 2 – Mở URL ở cửa sổ riêng tư, nền trong suốt | PASS | 200 không cần đăng nhập; html/body transparent, margin 0, không scrollbar; pixel alpha = 0 |
| TEST 3 – Đổi background → Overlay cập nhật | PASS | ~130 ms, không reload trang |
| TEST 4 – Test Gift | PASS | Alert cơ bản (username, quà, số lượng, nhãn DEMO). Hiệu ứng đầy đủ: M3 |
| TEST 5 – Test Chat | PASS | Realtime; HTML trong bình luận hiển thị dạng text (chống XSS) |
| TEST 6 – Gift Goal | NOT IMPLEMENTED | Milestone 3 |
| TEST 7 – Music Visualizer | NOT IMPLEMENTED | Milestone 4 |
| TEST 8 – Event Queue nhiều Gift liên tục | PASS | 6/6 alert lần lượt, không chồng nhau; đếm đúng; thống kê LIVE thật không lẫn demo |
| TEST 9 – Mất kết nối và reconnect | PASS | Kill server → *reconnecting* → tự kết nối lại, nhận cấu hình bị lỡ + sự kiện mới |
| TEST 10 – Cloud Sync thiết bị khác | PASS | Overlay (layout + nền), template, scene, tùy chọn cá nhân. Music/Media khi module ra mắt |
| TEST 11 – Deploy HTTPS + TikTok LIVE Studio | NOT IMPLEMENTED | Cần domain/hosting (M6); không thể thử LIVE Studio từ môi trường build |
| TEST 12 – Nhiều overlay cùng chạy | PASS | 5 overlay (2 lớp hiệu ứng + chat + gift + webcam frame): ~12–16 % CPU main-thread/overlay, ~5 MB JS heap/overlay (Chrome headless, WebGL phần mềm; chưa đo cùng game/LIVE Studio) |
| M2 – 15 hiệu ứng nền | PASS | 15/15 vẽ ra pixel thật (12 Canvas2D, 3 WebGL) + combo 3 lớp, 0 lỗi console |
| M2 – Preset & Template | PASS | Preset hiện trên overlay đang mở ~40–130 ms; lưu template → đổi preset → áp lại template khôi phục đúng |
| M2 – Scene Manager | PASS | 7 scene mẫu; chuyển scene ~110 ms; scene đang chạy được ghi nhận; tạo scene từ overlay |
| M2 – Overlay Studio bằng chuột thật | PASS | Text tool thêm layer → kéo → kéo góc đổi cỡ → Ctrl+Z → Delete; mỗi bước lưu DB và overlay đang mở cập nhật |
| Bổ sung – Bảo mật API | PASS | 401 chưa đăng nhập, 403 sai Origin (CSRF), 400 input sai |
| Bổ sung – Chống trùng event ID | PASS | Cùng ID 3 lần → 1 accepted, 2 duplicate |
| Bổ sung – Thu hồi token | PASS | Overlay đang mở tắt ~20 ms; URL cũ trống; API public 404 |
| Bổ sung – Demo Provider | PASS | Demo Mode; TikTok vẫn Disconnected, từ chối kết nối giả (409) |
| Bổ sung – Dashboard UI | PASS | Login form, 14 mục sidebar, WebSocket Connected |

### Gaming Animated Frame (19/12/2026)

TypeScript ✔ · ESLint ✔ · 40 unit tests ✔ · build ✔ · e2e toàn bộ **33 PASS · 0 FAIL · 4 NOT IMPLEMENTED**.

| Test | Kết quả | Ghi chú |
|---|---|---|
| GF1 Tỉ lệ 9:16 | PASS | Stage 1080×1920 |
| GF2 Artwork phía trên | PASS | Phủ 100% vùng trên |
| GF3 Artwork phía dưới | PASS | Phủ 100% vùng dưới |
| GF4 Vùng giữa trong suốt | PASS | Alpha lớn nhất = 0 trong toàn bộ khung game |
| GF5 Không che gameplay | PASS | 6 hiệu ứng phép + 300 hạt + Legendary + Rose cùng lúc: vùng game vẫn alpha = 0 |
| GF6 Không scrollbar | PASS | overflow hidden, margin/padding 0 |
| GF7 Không viền đen | PASS | Stage khớp 0,0–1080×1920; ảnh object-fit cover |
| GF8 Animation chạy | PASS | ~30 CSS animation + 2 lớp hạt vẽ liên tục |
| GF9 Đổi artwork không đổi URL | PASS | Built-in và ảnh PNG tải lên; không reload; file giả bị từ chối |
| GF10 Phản ứng quà (Demo) | PASS | Rose / Diamond / Legendary, có âm thanh, tự tắt, tắt DEMO thì không phản ứng |
| GF11 Audio reaction có quyền | PASS | Micro giả lập của Chrome (đã cấp quyền) → visualizer + mức âm thật > 0 |
| GF12 Hoạt động qua HTTPS | PASS | Không có localhost, tài nguyên dùng đường dẫn tương đối |
| GF13 Thêm vào LIVE Studio | NOT IMPLEMENTED | Không chạy được LIVE Studio trong môi trường kiểm thử – cần thử thực tế |
| GF14 Hiệu suất | PASS | ~9–11 % CPU main-thread, ~7 MB heap; chế độ máy yếu giảm hạt 96 → 26 @30 FPS; 0 lỗi console |
| GF-DASH Dashboard | PASS | Bấm preset → overlay đổi ngay; kéo khung game bằng chuột → lưu & overlay cập nhật |

## Bảo mật

- Mật khẩu băm scrypt (N=2¹⁵); so sánh thời gian hằng; chống dò email khi đăng nhập/quên mật khẩu.
- Phiên: token 256-bit, chỉ lưu SHA-256 trong DB, cookie `httpOnly` + `SameSite=Lax` + `Secure`/`__Host-` ở production.
- CSRF: kiểm tra `Origin` cho mọi request thay đổi dữ liệu; WebSocket Dashboard kiểm tra Origin.
- Token overlay: 192-bit, tra cứu bằng hash, lưu mã hóa AES-256-GCM, thu hồi ngắt socket ngay.
- Rate limiting: đăng ký, đăng nhập (theo IP và email), reset, simulator, API public, WebSocket upgrade.
- Validate mọi input bằng zod; giới hạn body 64 KB (ảnh upload ≤ 8 MB, kiểm tra theo nội dung file, không nhận SVG); WebSocket payload 4 KB; URL avatar/ảnh/video chỉ http(s); layout ≤ 60 layer, nền ≤ 5 lớp, template ≤ 100, scene ≤ 60.
- Overlay render text bằng React (không `innerHTML`); Dashboard gửi `X-Frame-Options: DENY`.
