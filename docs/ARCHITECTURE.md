# Kiến trúc chi tiết

## Luồng sự kiện

```
EventProvider (DemoProvider, TikTok adapter*, …)
  └─ emit(RawEvent)                      src/server/events/provider.ts
       └─ ProviderManager                src/server/events/manager.ts  (chạy trong Realtime Engine)
            └─ ingestEvent()             src/server/events/processor.ts
                 1. rawEventSchema + parseEventData (zod)
                 2. LruSet dedupe  (userId:provider:externalId)
                 3. rate limit 60 sự kiện/giây/user (Gift không bao giờ bị bỏ)
                 4. INSERT StreamEvent (unique userId+provider+externalId → chống trùng lần 2)
                 5. publish({kind:"event"}) → pg_notify("scc_bus")
                      └─ BusSubscriber (LISTEN)  src/server/realtime/bus.ts
                           └─ RealtimeHub         src/server/realtime/hub.ts
                                ├─ Dashboard sockets của user (mọi sự kiện)
                                └─ Overlay sockets của user (lọc theo loại overlay)
```

Simulator (`POST /api/simulator`) đi qua đúng `ingestEvent()` với provider `simulator`, `isDemo = true`.

## Lệnh từ Dashboard

| Lệnh | API | Bus message | Overlay nhận |
|---|---|---|---|
| Đổi cấu hình / background | `PATCH /api/overlays/:id` | `config` (version) | `{t:"config"}` → tải lại `/api/public/overlay/:token` |
| Test Gift / Chat / … | `POST /api/simulator` | `event` | `{t:"event"}` |
| Clear queue / Reload | `POST /api/overlays/:id/command` | `command` | `{t:"command"}` |
| Thu hồi URL | `DELETE /api/overlays/:id/token` | `token-revoked` | socket đóng mã 4403 → trang trống |
| Kết nối provider | `POST /api/connections` | `provider-control` | – (ProviderManager thực thi) |

## Xác thực WebSocket (`/ws`)

- **Overlay**: `?token=<overlay token>` → tra cứu hash, từ chối nếu đã thu hồi. Chỉ đọc sự kiện của
  overlay đó; không có lệnh ghi qua WebSocket.
- **Dashboard**: cookie phiên + Origin phải trùng host (chống Cross-Site WebSocket Hijacking).
- Giới hạn: 60 upgrade/phút/IP, 10 socket Dashboard/user, 8 socket/overlay (cũ nhất bị thay thế),
  payload 4 KB, heartbeat ping 30 s phía server + ping 15 s phía client.

## Reconnect

`RealtimeClient` (`src/lib/realtime/client.ts`): backoff mũ có jitter (0.5 s → 15 s), kết nối lại ngay
khi trình duyệt báo `online`, phát hiện kết nối "treo" qua heartbeat, dừng hẳn khi token bị thu hồi.
Sau mỗi lần reconnect overlay tải lại cấu hình để bắt các thay đổi bị lỡ khi mất mạng.

## Database

Xem `prisma/schema.prisma`: `User`, `Session`, `PasswordResetToken`, `UserSettings`, `Overlay`,
`OverlayToken`, `LiveSession`, `StreamEvent`, `ProviderConnection`. Dữ liệu demo nằm cùng bảng nhưng
luôn có `isDemo = true`, và mọi thống kê tính hai nhóm riêng.

## Mở rộng sang nhiều instance

Bus đã là PostgreSQL nên nhiều instance nhận cùng thông điệp. Cần thêm khi scale ngang: rate limiter
và dedupe LRU dùng Redis (cùng interface), và ProviderManager chọn một instance giữ kết nối provider
(advisory lock).
