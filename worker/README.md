# Cloudflare Worker + D1 — Đếm lượt đọc cho My Lane (`truyen-hub` + `vBook`)

Gói Free của Cloudflare (100.000 request/ngày, 100.000 D1 writes/ngày, 5 triệu D1 reads/ngày, không bị tự pause).

## Triển khai 1 lần duy nhất (~3 phút)

Chạy các lệnh sau ngay trong thư mục `worker/`:

```bash
cd worker

# 1. Đăng nhập tài khoản Cloudflare miễn phí
npx wrangler login

# 2. Tạo database D1 -> copy dòng database_id dán vào worker/wrangler.toml
npx wrangler d1 create truyen-hub-views

# 3. Tạo bảng chapter_views trên D1 remote
npx wrangler d1 execute truyen-hub-views --remote --file=schema.sql

# 4. Deploy Worker -> nhận URL dạng https://truyen-hub-views.<subdomain>.workers.dev
npx wrangler deploy
```

## Gắn URL Worker vào Web & vBook

1. **Web (`truyen-hub`):** dán URL Worker vào `viewsApiUrl` trong `src/config/site.ts` (hoặc đặt GitHub Actions variable `VITE_VIEWS_API_URL`), rồi commit & push để GitHub Pages build lại.
2. **App vBook (`vbook-extensions`):** dán cùng URL Worker vào `VIEWS_API` trong `mylane/src/config.js`, tăng `metadata.version` trong `mylane/plugin.json` lên `+1`, rồi chạy `node scripts/vbook.mjs build` và push lên GitHub.

## Kiểm tra nhanh sau khi deploy

- Mở `https://<worker-url>/` → thấy `{"ok":true,"service":"truyen-hub-views"}`.
- Mở `https://<worker-url>/views` → thấy `{"stories":{}}`.
- Mở 1 chương bất kỳ trên web quá 3 giây rồi tải lại `https://<worker-url>/views` → thấy lượt đọc tăng `+1`.

## Webhook khách mời (build lại web ngay khi bạn bè push chương)

Route `POST /hooks/github/:sourceId` (code: `guest-hook.js`). Cài đặt 1 lần:

```bash
npx wrangler secret put GH_DISPATCH_TOKEN   # fine-grained token, chỉ repo truyen-hub, quyền "Actions: Read and write"
npx wrangler deploy
```

Thêm/thu hồi mã webhook cho từng người: `node guest-hook-admin.mjs add|remove <id>` (tự tạo bảng `guest_hooks` trên D1 nếu chưa có). Hướng dẫn đầy đủ: [`../docs/dang-truyen-khach-moi.md`](../docs/dang-truyen-khach-moi.md).
