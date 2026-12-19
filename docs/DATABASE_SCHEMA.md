# Database Schema

PostgreSQL 16 + Prisma 7. Nguồn chuẩn: [`prisma/schema.prisma`](../prisma/schema.prisma). Migrations: `prisma/migrations/`.

| Bảng | Mục đích | Trường chính |
|---|---|---|
| `User` | Tài khoản | email (unique), passwordHash (scrypt), displayName |
| `Session` | Phiên đăng nhập Dashboard | tokenHash (SHA-256, unique), userAgent, ip, lastSeenAt, expiresAt |
| `PasswordResetToken` | Đặt lại mật khẩu | tokenHash, expiresAt, usedAt |
| `UserSettings` | Tùy chọn cá nhân (đồng bộ thiết bị) | prefs (JSON) |
| `Overlay` | Một overlay có URL riêng | kind (MAIN, GIFT, CHAT, GOAL, MUSIC, BACKGROUND, ALL_IN_ONE, GAMING_FRAME), name, width, height, **config (JSON)**, version (tăng mỗi lần đổi), activeSceneId |
| `OverlayToken` | Token URL overlay | tokenHash (unique, tra cứu), tokenEnc (AES-256-GCM), revokedAt, lastSeenAt |
| `Template` | Template / preset cá nhân | name, width, height, data (JSON: background + layout + frame nếu có) |
| `Scene` | Scene của Scene Manager | name, templateId (mẫu gốc, nếu có), width, height, data (JSON), sortOrder |
| `Media` | Ảnh Artwork Library | name, category, favorite, mime (jpeg/png/webp), size, width, height, settings (JSON chuyển động mặc định), data (bytea ≤ 8 MB) |
| `LiveSession` | Phiên LIVE (gom thống kê) | startedAt, endedAt |
| `StreamEvent` | Sự kiện đã xử lý | type, provider, externalId (unique theo userId+provider), isDemo, viewer, data |
| `ProviderConnection` | Trạng thái nguồn sự kiện | provider, enabled, status, lastError |

Quan hệ: mọi bảng thuộc về `User` (xóa user → xóa dây chuyền). `Overlay.activeSceneId → Scene` với
`onDelete: SetNull` (xóa scene không làm hỏng overlay).

Cấu trúc JSON của `Overlay.config`, `Template.data`, `Scene.data`: xem
[TECHNICAL_ARCHITECTURE.md › Mô hình nội dung overlay](TECHNICAL_ARCHITECTURE.md#mô-hình-nội-dung-overlay-milestone-2).
Mọi JSON đều được validate bằng zod khi ghi và khi đọc (dữ liệu hỏng → dùng giá trị mặc định theo từng phần).

Dữ liệu demo nằm cùng bảng `StreamEvent` nhưng luôn có `isDemo = true`; thống kê luôn tính Real và Demo riêng.

## Lịch sử migration

| Migration | Milestone | Nội dung |
|---|---|---|
| `init` | M1 | User, Session, PasswordResetToken, UserSettings, Overlay, OverlayToken, LiveSession, StreamEvent, ProviderConnection |
| `m2_studio_scenes` | M2 | Template, Scene, Overlay.activeSceneId |
| `gaming_frame` | Gaming Frame | Enum OverlayKind thêm GAMING_FRAME; bảng Media |
