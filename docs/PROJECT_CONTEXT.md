# Project Context – Streamer Control Center (Gaming Neon Edition)

**Mục tiêu:** nền tảng web giúp Gaming Streamer thiết kế, quản lý và điều khiển toàn bộ hiệu ứng livestream
từ một Dashboard; mỗi overlay có URL HTTPS riêng để thêm vào **TikTok LIVE Studio** (ưu tiên) hoặc OBS.
Sản phẩm dùng thực tế, không phải demo.

## Ba hệ thống tách biệt
1. **Dashboard** (đăng nhập) – điều khiển.
2. **Overlay Engine** – hiển thị, URL + token riêng, thu hồi được, chạy độc lập khi Dashboard đóng.
3. **Realtime Event Engine** – nhận/chuẩn hóa/chống trùng sự kiện, phát qua WebSocket.
Giao tiếp chỉ qua REST API, bus PostgreSQL LISTEN/NOTIFY và WebSocket.

## Thiết kế
Gaming – Futuristic – Cyberpunk – Neon RGB, dark mode. Màu: nền `#080B12`, surface `#101725`, cyan `#00E5FF`,
blue `#267BFF`, purple `#A855F7`, pink `#FF3CAC`, green `#00FF9C`, text `#F5F7FF`. Glow vừa phải, không rối mắt.

## Nguyên tắc bắt buộc
- Không nút giả, không chức năng chỉ có giao diện, không dữ liệu giả hiển thị như thật.
- Demo luôn gắn nhãn DEMO và tách khỏi thống kê thật. Không bao giờ hiển thị *Connected* khi chưa kết nối thật.
- Không thu thập mật khẩu/cookie TikTok, không vượt cơ chế bảo mật, không giả mạo sự kiện thật.
- Không tuyên bố tự chuyển scene của TikTok LIVE Studio (chưa có API).
- Không secret trong frontend/URL; không hardcode dữ liệu người dùng; không bỏ qua lỗi TypeScript.
- Không xóa/viết lại chức năng đang chạy khi không cần; tái sử dụng code; một WebSocket mỗi trang.
- Không ghi *Completed* khi chưa triển khai và kiểm thử.

## Quy trình mỗi yêu cầu
Phân tích → Đề xuất → Triển khai → Kiểm tra (TypeScript, lint, build, unit, e2e, giao diện, chức năng cũ) → Báo cáo
(tiếng Việt, ít thuật ngữ) → cập nhật tài liệu trong `docs/`.

## Tài liệu
| File | Nội dung |
|---|---|
| [PROJECT_STATUS.md](PROJECT_STATUS.md) | Trạng thái từng module |
| [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md) | Nhật ký thay đổi theo phiên |
| [TECHNICAL_ARCHITECTURE.md](TECHNICAL_ARCHITECTURE.md) | Kiến trúc thực tế |
| [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) | Cấu trúc database |
| [API_DOCUMENTATION.md](API_DOCUMENTATION.md) | API + WebSocket |
| [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md) | Cài đặt & deploy |

## Lộ trình
M1 Core Foundation ✅ · M2 Overlay Studio, Background, Animation, Scene ✅ · M3 Gift Alert đầy đủ, Chat, Goals &
Leaderboard · M4 Music, Visualizer, Sound, Media Library · M5 TikTok LIVE adapter · M6 Deploy HTTPS, bảo mật, tối ưu.

Repo: https://github.com/tranminhhieu30032003-alt/streamer-control-center (nhánh `main`).
