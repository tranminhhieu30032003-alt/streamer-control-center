# Technical Architecture

Kiến trúc kỹ thuật thực tế (cập nhật đến Milestone 2). Tổng quan: [README](../README.md#kiến-trúc).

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
                                └─ Overlay sockets của user (mọi sự kiện – overlay tự quyết định
                                   hiển thị theo widget có trong layout)
```

Simulator (`POST /api/simulator`) đi qua đúng `ingestEvent()` với provider `simulator`, `isDemo = true`.

## Giọng đọc bình luận và TikFinity Desktop

```
TikFinity Desktop (máy live, ws://127.0.0.1:21213/)
  └─ TikfinityBridge (tab Dashboard)      src/components/dashboard/voice/tikfinity-bridge.ts
       └─ POST /api/connections/tikfinity/events → ingestEvent(provider "tikfinity", isDemo=false)
            └─ bus → WebSocket → Overlay chat, thống kê, và VoiceController
                 └─ CommentFilter → SpeechQueue → speechSynthesis   src/lib/voice/, .../voice/speech.ts
```

- Server trên cloud không truy cập được cổng nội bộ của máy live, nên cầu nối phải chạy trong trình duyệt trên máy đó.
  Trang HTTPS được phép mở `ws://127.0.0.1`; trình duyệt Chromium mới hỏi quyền truy cập thiết bị.
- Định dạng tin nhắn `{event, data}` và cổng 21213 theo các dự án cộng đồng; TikFinity không công bố tài liệu đầy đủ.
- Trạng thái cầu nối thuộc về tab, không lưu ở server, để không còn báo đã kết nối khi tab đã đóng.
- Đóng tab Dashboard: giọng và cầu nối dừng; overlay vẫn chạy.
- Cài đặt: `UserSettings.prefs.chatVoice` (`src/lib/voice/settings.ts`).

## Lệnh từ Dashboard

| Lệnh | API | Bus message | Overlay nhận |
|---|---|---|---|
| Đổi cấu hình / background / layout (Studio) | `PATCH /api/overlays/:id` | `config` (version) | `{t:"config"}` → tải lại `/api/public/overlay/:token` |
| Áp preset / template | `POST /api/overlays/:id/apply` | `config` | như trên |
| Chuyển scene | `POST /api/scenes/:id/activate` | `config` | như trên (nội dung scene được co giãn theo kích thước overlay) |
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

Xem [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md).

## Mô hình nội dung overlay (Milestone 2)

`Overlay.config` (JSON, validate bằng zod ở `src/lib/overlay/config.ts`):

```
{
  background:  { enabled, layers: EffectLayer[≤5] }        # src/lib/overlay/effects.ts
  layout:      { elements: OverlayElement[≤60] }           # src/lib/overlay/elements.ts
  alerts:      { showDemo, durationMs }
  performance: { mode: quality|balanced|low-power, fpsLimit, reducedMotion, autoReduce }
  frame?:      FrameConfig                                 # src/lib/overlay/frame.ts (Gaming Animated Frame)
}
```

- **EffectLayer**: `effect` (15 loại), speed, intensity, density, brightness, color, color2, opacity,
  direction, blur, particleSize.
- **OverlayElement** (discriminated union theo `type`): text, shape, image, video, webcam (khung neon),
  gift-alert, chat, countdown, effect (hiệu ứng trong một vùng). Trường chung: x, y, w, h (px của canvas
  overlay), rotation, opacity, visible, locked, anim {enter, loop, duration, delay}.
- Cấu hình cũ của M1 (`background.effect`) được chuyển đổi tự động (`z.preprocess`), overlay cũ chưa có
  layout được tạo layout mặc định theo loại và lưu lại khi đọc.
- **Template / preset / scene** dùng định dạng không phụ thuộc độ phân giải (`src/lib/overlay/templates.ts`:
  tâm theo tỉ lệ, kích thước theo tỉ lệ cạnh ngắn) → một mẫu vừa 1080×1920, 1920×1080, 1080×1080.
  Khi đổi độ phân giải hoặc áp scene khác kích thước, layout được co giãn (`scaleLayout`).

## Overlay Renderer

- `OverlayStage` render overlay ở **kích thước gốc** (W×H px) rồi `transform: scale()` cho vừa khung →
  Studio, preview Scene Manager và URL overlay dùng **cùng một component**, những gì chỉnh trong Studio
  chính là những gì LIVE Studio hiển thị.
- `LiveBus`: một WebSocket/trang, phân phối sự kiện cho các widget (gift queue, chat, countdown).
- Hiệu ứng: 12 Canvas2D + 3 WebGL shader (plasma, aurora, cyber-tunnel). Một vòng `requestAnimationFrame`
  dùng chung (`effects/ticker.ts`), giới hạn FPS theo layer, tự giảm chất lượng (0.35–1) khi khung hình
  chậm, giới hạn độ phân giải canvas theo chế độ hiệu suất, `prefers-reduced-motion` → khung tĩnh.
  Không có WebGL → layer để trống, overlay không lỗi.
- Font Google tải theo nhu cầu chỉ khi layout dùng font đó.

## Gaming Animated Frame

Overlay loại `GAMING_FRAME` (URL `/overlay/gaming-frame/<token>`) – hoặc bất kỳ overlay nào có `config.frame`.

```
FrameConfig {
  enabled, presetId, artwork: {kind: builtin|media, id}, bottomArtwork?,
  game:   { aspect 16:9|16:10|1:1|custom, x, y, w, h, border {enabled,width,color,color2,glow} }
  areas:  { link, top, bottom }            # chiều cao artwork trên/dưới (link = phủ tới mép khung game)
  motion: { type none|zoom|pan|parallax, speed, amount, focusY, brightness, saturation, sweepColor }
  particles: { type (7 loại), count ≤300, speed, size, opacity, color, color2, direction }
  magic:  { color, color2, intensity }; top/bottom.magic: MagicId[≤3]
  top:    { particles, lightSweep, streamerName, gameName, customText, font, glowColor, textX, textY }
  bottom: { particles, lightSweep, energy, streamerName, logo, visualizer, font, glowColor, textX, textY }
  gift:   { enabled, rose, special, legendary, sound, volume, specialMin, legendaryMin }
  audio:  { enabled, sensitivity, particles, glow }
  guide                                    # khung căn chỉnh (hiện cả trên stream, bật tạm thời)
}
```

- Hình học: `clampGame` giữ khung game trong canvas và đúng tỉ lệ; `frameAreas` tính vùng trên/dưới;
  `frameClipPath` tạo `clip-path: path()` chỉ phủ hai vùng đó.
- `FrameLayer` (trong `OverlayStage`, nằm trên Background, dưới các layer Studio): toàn bộ artwork, hạt,
  phép thuật, chữ, logo, visualizer và phản ứng quà nằm trong **một** lớp bị cắt bởi clip-path → không
  thể vẽ vào vùng gameplay. Viền neon nằm ở lớp riêng, ôm **bên ngoài** mép khung game (glow cũng bị cắt
  phần bên trong). Khi overlay có khung, Gaming Background cũng bị cắt theo clip-path.
- Artwork có sẵn: SVG gốc tạo bằng code (`src/lib/overlay/artworks.ts`), mỗi artwork 3 lớp (bg/mid/fg)
  cho parallax thật. Ảnh tải lên là một lớp: chuyển động nhẹ bằng scale đều + translate (không méo).
- Chuyển động artwork/phép bằng CSS animation (transform/opacity); hạt bằng Canvas2D trên ticker dùng chung,
  số hạt = count × hệ số chế độ (1 / 0.8 / 0.4) × chất lượng tự động; 4 hiệu ứng phép tái dùng
  `EffectCanvas` của Gaming Background (sét, khói, lửa, cực quang).
- Phản ứng quà: `useLive` (LiveBus có sẵn) → `giftTier()` (Rose theo tên; Đặc biệt/Legendary theo
  unitValue × quantity) → hiệu ứng có thời hạn (≤ 4.5 s, tối đa 3 cùng lúc), âm thanh tổng hợp Web Audio.
  Sự kiện demo chỉ hiển thị khi `alerts.showDemo`, kèm nhãn DEMO.
- Audio reaction (`frame/audio.ts`): getUserMedia → AnalyserNode (48 dải), đếm tham chiếu, chỉ chạy trên
  overlay (Dashboard chỉ khi bấm “Thử với micro”). Không có quyền → `denied`, khung không phản ứng.
- Ảnh tải lên: bảng `Media` (bytea), kiểm tra magic bytes, Dashboard đọc `/api/media/:id` (phiên đăng nhập),
  overlay đọc `/api/public/overlay/:token/media/:id` (chỉ ảnh cùng tài khoản). Id không đổi → cache dài.
- Preset: 8 preset trong `FRAME_PRESETS`; preset cá nhân = Template có `frame`. Áp preset/template giữ
  nguyên khung game đã căn chỉnh.
- Lớp trong TikTok LIVE Studio: (1) overlay khung ở trên cùng, phủ toàn màn hình; (2) nguồn game bên dưới,
  căn vào khung game; (3) webcam/widget đặt trong vùng artwork.

## Overlay Studio

`src/components/studio/`: `Studio` (state, lịch sử undo/redo 100 bước có gộp thao tác liên tiếp, tự lưu
debounce 600 ms qua `PATCH`, phím tắt), `StudioCanvas` (lớp hit-target trong suốt trên `OverlayStage`:
chọn, kéo, 8 tay nắm resize, xoay, đường gióng snap), `LayersPanel`, `PropertiesPanel`, `geometry.ts`
(resize hộp đã xoay, snap). Thay đổi từ thiết bị khác được nạp lại khi Studio không có thay đổi chưa lưu.

## Mở rộng sang nhiều instance

Bus đã là PostgreSQL nên nhiều instance nhận cùng thông điệp. Cần thêm khi scale ngang: rate limiter
và dedupe LRU dùng Redis (cùng interface), và ProviderManager chọn một instance giữ kết nối provider
(advisory lock).
