# My Lane — Truyện Chữ Nguyên Sang

Web đọc truyện chữ tĩnh (Vite + React + Tailwind), chạy trên GitHub Pages: https://hoangsonle.github.io/truyen-hub/

- Trang truyện: tên, văn án, thông tin cơ bản, danh sách chương.
- Trình đọc: 4 màu nền, 4 font, cỡ chữ, giãn dòng, độ rộng khung, căn lề; phím tắt `←`/`→` chuyển chương, `T` mục lục, `S` tùy chỉnh.
- Nghe truyện bằng giọng có sẵn của trình duyệt (Web Speech API) — nút loa trên thanh công cụ.
- Nút hộp quà "Ủng hộ" trên menu: mở popup ảnh vui kèm mã QR, xáo ngẫu nhiên, có nút lưu ảnh.
- Nút "vBook" trên menu: popup hướng dẫn gắn extension My Lane vào app vBook, có nút chép link kho [vbook-extensions](https://github.com/HoangSonLe/vbook-extensions) (`SITE_CONFIG.vbookRepoUrl`).
- Trang "Phác họa" (`/truyen/<slug>/phac-hoa/`): ảnh nhân vật, bối cảnh, vật phẩm chia theo quyển và nhóm, cuộn xem hết một lượt; nút hiện ở trang truyện khi có ảnh.

## Cấu trúc

```text
content/stories/<slug>/
├── story.json        # Tên, văn án, thể loại, danh sách quyển
└── chapters/*.md     # Chương (frontmatter: number, title, arc, publishedAt)
content/donate/       # Ảnh ủng hộ tác giả (png/jpg/webp/avif/gif)
public/covers/        # Ảnh bìa
public/phac-hoa/<slug>/  # Ảnh phác họa WebP + gallery.json (sinh bằng import-phac-hoa.mjs, commit thẳng)
scripts/
├── sync-from-second-brain.mjs  # Lấy chương đã commit từ repo nguồn, cắt ghi chú nội bộ
├── import-phac-hoa.mjs         # Nén ảnh phác họa từ thư mục máy -> public/phac-hoa/<slug>/
├── build-content.mjs           # Biên dịch content/ -> public/data/ (chạy tự động trước dev/build)
└── prerender.mjs               # Sau vite build: HTML tĩnh từng trang, sitemap.xml, 404.html
```

## Chạy local

```bash
npm install
npm run dev
```

## Tìm kiếm Google (SEO)

Đường dẫn dạng `/truyen/<slug>/`, `/doc/<slug>/<n>/`, `/truyen/<slug>/phac-hoa/` (BrowserRouter). Link cũ dạng `#/...` vẫn mở được: `main.tsx` đổi sang đường dẫn mới trước khi render.

`npm run build` chạy `scripts/prerender.mjs` sau `vite build`. Script ghi `index.html` cho trang chủ và từng trang truyện, chương, phác họa. Mỗi trang có title, description, canonical, Open Graph, JSON-LD và nội dung đọc được khi không chạy JavaScript; React thay nội dung này khi tải xong. Script cũng ghi `sitemap.xml` và `404.html`. GitHub Pages trả `404.html` cho đường dẫn lạ, nên link chưa prerender vẫn mở được SPA.

- Địa chỉ site mặc định là `https://hoangsonle.github.io/truyen-hub/`. Đổi domain thì đặt biến môi trường `SITE_URL` lúc build (`scripts/site-url.mjs`); `base` của Vite, canonical và sitemap đều đọc từ đây.
- Google Search Console: property dạng URL prefix `https://hoangsonle.github.io/truyen-hub/`, xác minh bằng file `public/googlee6228896006b96cd.html` (đừng xóa). Sitemap: `https://hoangsonle.github.io/truyen-hub/sitemap.xml`.
- Không có `robots.txt`: Google chỉ đọc file này ở gốc domain (`hoangsonle.github.io/robots.txt`), đặt trong thư mục con không có tác dụng.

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

## Ảnh phác họa

Ảnh gốc (PNG vài MB/ảnh) để ngoài repo, ví dụ `D:\AnhPhacHoa\TanTro\`. Thư mục này chứa các gói ảnh: file `*.zip` xuất từ Muse AI hoặc thư mục con đã giải nén. Mỗi gói có `gallery.json` ở gốc (mảng `{ "path", "name", "volume", "group" }`) và ảnh nằm trong `gallery/<path>`. Gói có chữ `den-trang` trong tên bị bỏ qua.

```bash
node scripts/import-phac-hoa.mjs --source "D:\AnhPhacHoa\TanTro" --story tan-tro
```

Script nén mỗi ảnh xuống WebP ~100 KB (rộng tối đa 1000px), ghi vào `public/phac-hoa/<slug>/` cùng `gallery.json`, rồi chỉ việc commit/push. Nên gọi thẳng bằng `node`: chạy `npm run ... -- --source` trong PowerShell sẽ mất tham số.

- Ảnh cùng quyển + nhóm + tên (`name`) được gộp thành 1 mục, hiện cạnh nhau như nhiều cách hình dung; gói xếp trước theo tên thì ảnh hiện trước. Muốn đổi tên hoặc gộp/tách, sửa `name` trong `gallery.json` của gói nguồn rồi chạy lại.
- Ghi chú nội bộ (`note`) không lên web. Muốn thêm lời giới thiệu cho độc giả, thêm `"desc"` vào mục tương ứng trong `public/phac-hoa/<slug>/gallery.json`; lần import sau vẫn giữ.
- Ảnh không đổi thì file WebP giống hệt từng byte nên git không ghi thêm; ảnh xóa khỏi nguồn thì WebP cũ cũng bị xóa. Chỉ ảnh vẽ lại mới làm lịch sử repo tăng (~100 KB/ảnh).
- Bản Muse (`originalSlug`) dùng chung bộ ảnh của bản gốc.

## Đếm lượt đọc (Cloudflare Worker + D1)

Mã nguồn Worker + bảng SQL nằm trong `worker/` (xem hướng dẫn 4 lệnh deploy tại `worker/README.md`). Sau khi deploy Worker, dán URL vào `SITE_CONFIG.viewsApiUrl` trong `src/config/site.ts` (hoặc đặt biến GitHub Actions `VITE_VIEWS_API_URL`). Để trống sẽ tự ẩn mục lượt đọc mà không ảnh hưởng giao diện.
