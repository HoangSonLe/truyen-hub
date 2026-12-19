# Đăng truyện "khách mời" lên My Lane

Bạn bè có thể đăng truyện của mình lên web này mà **không cần quyền vào repo `truyen-hub`**: họ để truyện trong repo GitHub **public** của chính họ. Mỗi lần họ push, GitHub gửi tín hiệu (webhook) tới Cloudflare Worker của chủ web → web build lại ngay (khoảng 2–3 phút). Ngoài ra web tự build 1 lần/ngày lúc 03:00 để vớt tín hiệu bị lạc.

## Phần của người đăng ké

### 1. Tạo repo public và xếp thư mục như sau

```text
<repo-cua-ban>/
└── truyen/
    └── ten-truyen/              ← tên thư mục = slug (a-z, 0-9, dấu gạch ngang), sẽ thành URL
        ├── story.json
        ├── cover.jpg            ← ảnh bìa dọc 2:3 (png/jpg/webp, ≤ 10 MB) — không bắt buộc
        └── chapters/
            ├── c001.md
            ├── c002.md
            └── ...
```

Muốn chia quyển thì đặt tên file `q1-c001.md`, `q2-c050.md`... (số chương nên đếm liên tục cả truyện).

### 2. `story.json`

```json
{
  "title": "Tên Truyện",
  "author": "Bút danh của bạn",
  "subtitle": "Một dòng giới thiệu ngắn",
  "cover": "cover.jpg",
  "status": "ongoing",
  "genres": ["Huyền Huyễn", "Phiêu Lưu"],
  "tags": ["Nguyên Sang"],
  "synopsis": "Văn án. Xuống dòng hai lần (\\n\\n) để tách đoạn.",
  "arcs": [{ "id": "quyen-1", "number": 1, "title": "Quyển 1: ..." }]
}
```

Bắt buộc: `title`, `author`. `status` là `ongoing` (đang ra), `completed` (hoàn) hoặc `hiatus` (tạm ngưng).

### 3. File chương

Cách đơn giản nhất — dòng đầu là tiêu đề, phía dưới là nội dung:

```markdown
# Chương 1: Tên chương

Đoạn văn thứ nhất.

— Lời thoại bắt đầu bằng gạch ngang dài.

***

Sau dấu *** là cảnh mới.
```

Hoặc dùng frontmatter nếu muốn ghi rõ ngày đăng (không ghi thì lấy ngày commit đầu tiên của file):

```markdown
---
title: "Chương 1: Tên chương"
publishedAt: 2026-12-20
---

Nội dung...
```

Lưu ý:

- Chỉ dùng Markdown thường (*nghiêng*, **đậm**, `>` trích dẫn). HTML, ảnh, link trong chương sẽ bị **tự động lược bỏ**.
- Mỗi chương ≤ 512 KB. Mỗi repo tối đa 10 truyện.
- Đăng chương mới = commit + push lên repo của bạn. Web cập nhật sau khoảng 2–3 phút (nếu đã gắn webhook ở bước 4), chậm nhất là bản build hằng ngày lúc 03:00.

### 4. Gắn webhook (làm 1 lần, khoảng 1 phút)

Chủ web sẽ gửi bạn 1 **Payload URL** và 1 **Secret**. Vào repo của bạn → **Settings → Webhooks → Add webhook**:

| Ô | Điền |
|---|---|
| Payload URL | link chủ web gửi |
| Content type | `application/json` |
| Secret | mã chủ web gửi (giữ kín, đừng commit vào repo) |
| Which events | **Just the push event** |

Bấm **Add webhook** → GitHub gửi thử 1 tín hiệu; thấy dấu ✓ xanh ở mục *Recent Deliveries* là xong. Push vào nhánh khác `main` hoặc chỉ sửa file ngoài thư mục `truyen/` sẽ không làm web build lại.

## Phần của chủ web (bạn)

### Cài đặt 1 lần duy nhất: cho Worker quyền bấm build

1. **Tạo token GitHub chỉ có quyền chạy build:** GitHub → *Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token*:
   - Token name: `truyen-hub-guest-hook`; Expiration: dài nhất có thể (GitHub sẽ email nhắc trước khi hết hạn).
   - Repository access: **Only select repositories** → chọn `truyen-hub`.
   - Permissions → Repository permissions → **Actions: Read and write** (không cấp gì khác).
   - Bấm *Generate token*, copy token (chỉ hiện 1 lần).
2. **Dán token vào Cloudflare và deploy Worker** (trong thư mục `worker/`):

   ```bash
   cd worker
   npx wrangler secret put GH_DISPATCH_TOKEN   # dán token khi được hỏi — không lưu vào file nào
   npx wrangler deploy
   ```

Token hết hạn thì tạo token mới và chạy lại `npx wrangler secret put GH_DISPATCH_TOKEN`. Trong lúc đó web vẫn tự build 1 lần/ngày.

### Mỗi lần thêm một người bạn

1. Thêm một mục vào [`content/guest-sources.json`](../content/guest-sources.json):

   ```json
   {
     "id": "ten-ban",
     "enabled": true,
     "repo": "github-user-cua-ban/ten-repo",
     "ref": "main",
     "path": "truyen"
   }
   ```

   - `ref`: nhánh/tag/commit. Muốn **duyệt trước khi lên** thì ghi mã commit cụ thể thay vì `main`, mỗi lần duyệt thì đổi mã.
   - `stories` (tuỳ chọn): danh sách slug được phép, vd. `["ten-truyen"]`; bỏ trống = lấy mọi truyện trong `path`.
   - `featured: true` (tuỳ chọn) để ghim lên đầu trang; mặc định truyện khách không được ghim.
2. Commit + push.
3. Tạo mã webhook cho người bạn đó (trong thư mục `worker/`):

   ```bash
   node guest-hook-admin.mjs add ten-ban
   ```

   Lệnh in ra **Payload URL + Secret** kèm hướng dẫn, chỉ việc gửi cho bạn ấy qua tin nhắn riêng (bạn ấy làm bước 4 ở trên). Chạy lại lệnh để đổi mã; `node guest-hook-admin.mjs remove ten-ban` để thu hồi.
4. **Gỡ khẩn cấp:** đổi `"enabled": false` rồi push — truyện biến mất ở lần build ngay sau đó, tín hiệu từ repo đó cũng bị bỏ qua.

Xem kết quả/cảnh báo (slug trùng, chương lỗi, repo không tải được...) trong tab **Actions → Deploy My Lane lên GitHub Pages → bước "Lấy truyện khách mời"**.

Thử ở máy:

```bash
npm run content:guest   # tải truyện khách về content/guest/ (không commit)
npm run dev
```

## Cơ chế an toàn

- Chỉ **đọc** repo khách; không chạy script nào của họ, không cấp cho họ token/quyền ghi.
- Webhook phải có chữ ký đúng mã bí mật riêng của từng người, đúng repo, đúng nhánh trong `guest-sources.json`; tối đa 20 lần build/giờ mỗi người. Mã bí mật bị lộ thì kẻ xấu cũng chỉ bấm được "build lại", không sửa được gì.
- Token GitHub nằm trong Cloudflare của chủ web, chỉ có quyền chạy workflow (không đọc/sửa được code).
- HTML trong chương bị lọc (chỉ giữ thẻ định dạng chữ) → không chèn được mã độc vào trang.
- Frontmatter dạng mã (`---js`) bị chặn, symlink và đường dẫn `..` bị bỏ qua, có giới hạn dung lượng.
- Slug trùng truyện của chủ web hoặc truyện khách khác → bỏ qua, truyện của chủ web luôn ưu tiên.
- Truyện khách luôn có nhãn **Khách mời** và hiện đúng tên tác giả; không thể gắn link sang truyện của chủ web hay dùng audio của chủ web.
- Một nguồn lỗi chỉ bị bỏ qua kèm cảnh báo, không chặn việc cập nhật truyện của chủ web.
