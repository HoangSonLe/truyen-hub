# Mặc Đình — Truyện Chữ Nguyên Sang

Web đọc truyện chữ tĩnh (Vite + React + Tailwind), chạy trên GitHub Pages: https://hoangsonle.github.io/truyen-hub/

- Trang truyện: tên, văn án, thông tin cơ bản, danh sách chương.
- Trình đọc: 4 màu nền, 4 font, cỡ chữ, giãn dòng, độ rộng khung, căn lề; phím tắt `←`/`→` chuyển chương, `T` mục lục, `S` tùy chỉnh.
- Nghe truyện bằng giọng có sẵn của trình duyệt (Web Speech API) — nút loa trên thanh công cụ.

## Cấu trúc

```text
content/stories/<slug>/
├── story.json        # Tên, văn án, thể loại, danh sách quyển
└── chapters/*.md     # Chương (frontmatter: number, title, arc, publishedAt)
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
