# API Documentation

Tất cả API trả JSON. API Dashboard cần cookie phiên (`scc_session`, production: `__Host-scc_session`);
request thay đổi dữ liệu phải có header `Origin` trùng host (chống CSRF). Lỗi: `{ "error": { "code", "message" } }`
với mã 400 (dữ liệu sai), 401 (chưa đăng nhập), 403 (sai Origin), 404, 409, 429 (quá giới hạn).

## Tài khoản

| Method | Đường dẫn | Mô tả |
|---|---|---|
| POST | `/api/auth/register` | `{email, password, displayName}` → tạo tài khoản + đăng nhập |
| POST | `/api/auth/login` | `{email, password}` |
| POST | `/api/auth/logout` | Hủy phiên hiện tại |
| GET | `/api/auth/me` | Người dùng hiện tại |
| POST | `/api/auth/forgot-password` | `{email}` → gửi link (luôn trả 200, chống dò email) |
| POST | `/api/auth/reset-password` | `{token, password}` |
| GET/PATCH | `/api/account` | Hồ sơ + `prefs` (đồng bộ thiết bị; `prefs.chatVoice` = cài đặt giọng đọc) |
| POST | `/api/account/password` | Đổi mật khẩu |
| GET/DELETE | `/api/account/sessions` | Danh sách thiết bị / đăng xuất thiết bị khác |

## Overlay

| Method | Đường dẫn | Mô tả |
|---|---|---|
| GET | `/api/overlays` | Danh sách overlay + `baseUrl` |
| POST | `/api/overlays` | `{kind, name, width, height}` → overlay + URL (layout mặc định theo loại) |
| GET | `/api/overlays/:id` | Một overlay (config đầy đủ) |
| PATCH | `/api/overlays/:id` | `{name?, width?, height?, config?}`. `config.background`/`config.layout`/`config.frame` thay thế toàn bộ (`frame: null` = gỡ khung), `alerts`/`performance` cập nhật từng phần. Đổi kích thước mà không gửi layout → layout tự co giãn. Đẩy realtime tới overlay đang mở |
| DELETE | `/api/overlays/:id` | Xóa overlay |
| POST/DELETE | `/api/overlays/:id/token` | Tạo URL mới (thu hồi URL cũ) / thu hồi URL |
| POST | `/api/overlays/:id/command` | `{type: "clear-queue" \| "reload"}` |
| POST | `/api/overlays/:id/apply` | `{source: "preset" \| "template", id}` → thay nền + layout |

## Template & Scene (Milestone 2)

| Method | Đường dẫn | Mô tả |
|---|---|---|
| GET | `/api/templates` | `{presets: [8 preset Gaming Neon], templates: [template của người dùng]}` |
| POST | `/api/templates` | `{name, overlayId}` → lưu nội dung overlay thành template (tối đa 100) |
| DELETE | `/api/templates/:id` | Xóa template |
| GET | `/api/scenes` | Danh sách scene (lần đầu tự tạo 7 scene mẫu) + mẫu + `activeOn` (overlay đang dùng scene) |
| POST | `/api/scenes` | `{name, templateId? , overlayId?, width?, height?}` → scene từ mẫu / từ overlay / trống (tối đa 60) |
| PATCH | `/api/scenes/:id` | `{name?, sortOrder?}` |
| DELETE | `/api/scenes/:id` | Xóa scene |
| POST | `/api/scenes/:id/activate` | `{overlayId}` → chuyển overlay sang scene (overlay đang mở đổi ngay) |
| POST | `/api/scenes/:id/capture` | `{overlayId}` → lưu nội dung hiện tại của overlay vào scene |

## Artwork Library / Media (Gaming Frame)

| Method | Đường dẫn | Mô tả |
|---|---|---|
| GET | `/api/media` | Danh sách ảnh (không kèm dữ liệu ảnh) + giới hạn |
| POST | `/api/media` | multipart: `file` (JPG/PNG/WEBP, kiểm tra theo nội dung, ≤ 8 MB), `name?`, `category?` |
| GET | `/api/media/:id` | Ảnh (chỉ chủ tài khoản) |
| PATCH | `/api/media/:id` | `{name?, category?, favorite?, settings?}` |
| DELETE | `/api/media/:id` | Xoá ảnh |

Template `GET /api/templates` trả thêm `hasFrame` cho từng template (preset khung cá nhân). Áp template giữ nguyên vị trí khung game của overlay đích.

## Sự kiện & Live

| Method | Đường dẫn | Mô tả |
|---|---|---|
| GET | `/api/events?limit=` | Sự kiện gần đây |
| GET | `/api/stats` | Thống kê phiên, tách `real` / `demo` |
| POST | `/api/live-session` | Bắt đầu / kết thúc phiên LIVE |
| POST | `/api/simulator` | Gửi sự kiện thử (luôn `isDemo`) |
| POST | `/api/connections/tikfinity/events` | `{comments: [{externalId, username, displayName?, userId?, avatarUrl?, message}]}` (tối đa 30) – bình luận thật do tab Dashboard chuyển từ TikFinity Desktop; chống trùng theo `externalId` |
| GET/POST | `/api/connections` | Trạng thái provider / `{provider, action: connect \| disconnect}` |

## Public (không cần đăng nhập)

| Method | Đường dẫn | Mô tả |
|---|---|---|
| GET | `/overlay/<loại>/<token>` | Trang overlay (nền trong suốt) |
| GET | `/api/public/overlay/:token` | Cấu hình overlay cho renderer (404 nếu token sai/đã thu hồi) |
| GET | `/api/public/overlay/:token/media/:id` | Ảnh artwork/logo cho overlay – chỉ ảnh của cùng tài khoản; token thu hồi → 404 |
| GET | `/healthz` | Health check |

## WebSocket `/ws`

- Overlay: `/ws?token=<token>[&preview=1]`. Dashboard: cookie phiên + Origin hợp lệ.
- Server → client: `hello`, `event`, `config {overlayId, version}`, `command`, `provider`, `presence`, `stats`, `pong`.
- Mã đóng: 4401 (chưa xác thực), 4403 (token bị thu hồi) – client dừng kết nối lại.
- Chi tiết: `src/lib/realtime/protocol.ts`.
