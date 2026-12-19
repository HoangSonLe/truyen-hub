# My Lane — Truyện Chữ Nguyên Sang

Web đọc truyện chữ tĩnh (Vite + React + Tailwind), chạy trên GitHub Pages: https://hoangsonle.github.io/truyen-hub/

- Trang truyện: tên, văn án, thông tin cơ bản, danh sách chương.
- Trình đọc: 4 màu nền, 4 font, cỡ chữ, giãn dòng, độ rộng khung, căn lề; phím tắt `←`/`→` chuyển chương, `T` mục lục, `S` tùy chỉnh.
- Nghe truyện bằng giọng có sẵn của trình duyệt (Web Speech API) — nút loa trên thanh công cụ.
- Nút hộp quà "Ủng hộ" trên menu: mở popup ảnh vui kèm mã QR, xáo ngẫu nhiên, có nút lưu ảnh.
- Nút "vBook" trên menu: popup hướng dẫn gắn extension My Lane vào app vBook, có nút chép link kho [vbook-extensions](https://github.com/HoangSonLe/vbook-extensions) (`SITE_CONFIG.vbookRepoUrl`).

## Cấu trúc

```text
content/stories/<slug>/
├── story.json        # Tên, văn án, thể loại, danh sách quyển
└── chapters/*.md     # Chương (frontmatter: number, title, arc, publishedAt)
content/donate/       # Ảnh ủng hộ tác giả (png/jpg/webp/avif/gif)
public/covers/        # Ảnh bìa
scripts/
├── sync-from-second-brain.mjs  # Lấy chương đã commit từ repo nguồn, cắt ghi chú nội bộ
└── build-content.mjs           # Biên dịch content/ -> public/data/ (chạy tự động trước dev/build)
```

## Chạy local

```bash
npm install
npm run dev
```

## Đăng chương

Chương được đồng bộ tự động: mỗi lần repo nguồn (private) có commit mới trong thư mục chương trên `main`, workflow bên đó chạy `scripts/sync-from-second-brain.mjs`, commit thay đổi vào `content/stories/*/chapters/` của repo này qua deploy key, và workflow `deploy.yml` build lại GitHub Pages.

Đồng bộ thủ công từ máy:

```bash
node scripts/sync-from-second-brain.mjs --source ../second-brain
```

## Truyện khách mời (bạn bè đăng ké)

Bạn bè để truyện trong repo GitHub public của họ; khai báo repo vào `content/guest-sources.json`. Mỗi lần họ push, webhook → Cloudflare Worker (`worker/guest-hook.js`) bấm build lại ngay; `deploy.yml` còn tự build 1 lần/ngày (03:00) để vớt tín hiệu lạc. Truyện được lấy về bằng `scripts/fetch-guest-stories.mjs`, lọc HTML và gắn nhãn "Khách mời". Gỡ nhanh: `"enabled": false`. Chi tiết định dạng, cài đặt webhook & cơ chế an toàn: [docs/dang-truyen-khach-moi.md](docs/dang-truyen-khach-moi.md).

## Thêm ảnh ủng hộ

Chép ảnh vào `content/donate/` rồi commit/push — xong. Lúc build, `build-content.mjs` tự thu ảnh về tối đa 1600px (JPEG; GIF giữ nguyên) ra `public/donate/` và ghi danh sách vào `public/data/donate.json`. Thư mục trống thì nút "Ủng hộ" tự ẩn.

Trước khi thêm, thử quét QR trong ảnh bằng app ngân hàng: ảnh AI ghép QR nhỏ, nghiêng hoặc bị vẽ lại có thể quét không ra.

## Đếm lượt đọc (Cloudflare Worker + D1)

Mã nguồn Worker + bảng SQL nằm trong `worker/` (xem hướng dẫn 4 lệnh deploy tại `worker/README.md`). Sau khi deploy Worker, dán URL vào `SITE_CONFIG.viewsApiUrl` trong `src/config/site.ts` (hoặc đặt biến GitHub Actions `VITE_VIEWS_API_URL`). Để trống sẽ tự ẩn mục lượt đọc mà không ảnh hưởng giao diện.
