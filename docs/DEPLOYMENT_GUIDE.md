# Deployment Guide

Overlay chỉ thêm được vào TikTok LIVE Studio khi ứng dụng chạy trên **domain HTTPS thật**. Cần:
một host chạy **Node.js lâu dài có WebSocket** (không dùng được serverless/Vercel) và một **PostgreSQL**.

## Cách nhanh nhất (Railway / Render / Fly.io)

1. Tạo tài khoản, tạo project mới từ GitHub repo `streamer-control-center`.
2. Thêm dịch vụ PostgreSQL, sao chép connection string.
3. Đặt biến môi trường (xem `.env.example`):
   - `DATABASE_URL` = connection string PostgreSQL
   - `APP_ENCRYPTION_KEY` = chuỗi ngẫu nhiên 32 byte (`openssl rand -base64 32`). **Giữ cố định** – đổi khóa làm URL overlay cũ không đọc được.
   - `APP_URL` = `https://<domain của bạn>`
   - `TRUST_PROXY` = `true`
4. Lệnh: Build `npm ci && npm run build` · Pre-deploy `npx prisma migrate deploy` · Start `npm start`.
5. Gắn domain riêng (HTTPS tự cấp). Kiểm tra `https://<domain>/healthz`.

## VPS

```bash
git clone https://github.com/<owner>/streamer-control-center && cd streamer-control-center
npm ci && cp .env.example .env   # điền biến môi trường
npm run build && npx prisma migrate deploy && npm start
```

Đặt sau Caddy (tự cấp HTTPS, hỗ trợ WebSocket): `your-domain.com { reverse_proxy localhost:3000 }`.

## Chạy trên máy (development)

```bash
npm install && cp .env.example .env
npx prisma migrate deploy
npm run dev        # http://localhost:3000
```

## Cập nhật phiên bản

`git pull && npm ci && npm run build && npx prisma migrate deploy && npm start` (migration luôn chạy trước khi khởi động bản mới).

## Thêm overlay vào TikTok LIVE Studio

1. Dashboard → Overlay Studio → chọn overlay → **Sao chép URL**.
2. LIVE Studio → Add Source → Link (tên có thể khác theo phiên bản) → dán URL, đặt đúng kích thước overlay.
3. Đổi scene trong **Scene Manager** của Dashboard: overlay trong LIVE Studio đổi theo ngay.

## Ghi chú Gaming Animated Frame (19/12/2026)
- Migration `gaming_frame` (enum + bảng `Media`) chạy tự động nhờ pre-deploy `npx prisma migrate deploy` trên Railway.
- Ảnh Artwork Library lưu trong PostgreSQL (tối đa 150 MB/tài khoản). Theo dõi dung lượng volume Postgres trên Railway khi có nhiều người dùng; khi cần có thể chuyển sang Object Storage mà không đổi URL overlay.
- Audio reaction cần trang chạy trên HTTPS (Railway đã có) và trình duyệt/phần mềm cho phép micro.
