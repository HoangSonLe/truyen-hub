# Hướng dẫn đăng truyện lên My Lane

Web: <https://hoangsonle.github.io/truyen-hub>

Bạn giữ truyện trong một repo GitHub của chính bạn, web sẽ tự lấy về và hiển thị. Truyện của bạn hiện với **bút danh của bạn** kèm nhãn **Khách mời**. Bạn không cần tài khoản hay quyền gì trên web của mình; ngược lại, mình cũng chỉ **đọc** repo của bạn, không sửa gì trong đó.

## Tóm tắt

1. Tạo một repo GitHub **public**, xếp truyện theo cấu trúc ở mục 2.
2. Gửi mình **tên repo** (dạng `ten-github/ten-repo`) và **nhánh** (thường là `main`).
3. Mình gửi lại 1 **Payload URL** và 1 **Secret** → bạn gắn webhook (mục 6), làm 1 lần.
4. Từ đó cứ thêm chương mới vào repo, web tự cập nhật sau khoảng 2–3 phút.

## 1. Tạo repo

Vào <https://github.com/new> → đặt tên repo (vd. `truyen-cua-toi`) → chọn **Public** → **Create repository**.

Không quen dùng git cũng được, làm hết trên trang GitHub:

- **Tạo file:** *Add file → Create new file*, gõ cả đường dẫn vào ô tên file, vd. `truyen/ten-truyen/story.json`. Dấu `/` sẽ tự tạo thư mục.
- **Tải file có sẵn lên:** vào đúng thư mục rồi chọn *Add file → Upload files*, kéo thả file vào.
- Xong mỗi lần thì bấm **Commit changes** (giữ lựa chọn *Commit directly to the main branch*).

## 2. Cấu trúc thư mục

```text
<repo-cua-ban>/
└── truyen/
    └── ten-truyen/              ← tên thư mục sẽ thành đường link của truyện
        ├── story.json           ← thông tin truyện (bắt buộc)
        ├── cover.jpg            ← ảnh bìa (không bắt buộc)
        └── chapters/
            ├── c001.md
            ├── c002.md
            └── ...
```

- Tên thư mục truyện: **chữ thường không dấu, số và dấu gạch ngang**, không khoảng trắng, tối đa 60 ký tự. Đúng: `kiem-khach-giang-ho`. Sai: `Kiếm Khách`, `kiem_khach`.
- Mỗi truyện một thư mục trong `truyen/`. Một repo đăng được tối đa 10 truyện.

## 3. File `story.json`

```json
{
  "title": "Tên Truyện",
  "author": "Bút danh của bạn",
  "subtitle": "Một dòng giới thiệu ngắn",
  "cover": "cover.jpg",
  "status": "ongoing",
  "genres": ["Huyền Huyễn", "Phiêu Lưu"],
  "tags": ["Nguyên Sang"],
  "synopsis": "Đoạn văn án thứ nhất.\n\nĐoạn văn án thứ hai.",
  "arcs": [
    { "id": "quyen-1", "number": 1, "title": "Quyển 1: Tên quyển" },
    { "id": "quyen-2", "number": 2, "title": "Quyển 2: Tên quyển" }
  ]
}
```

| Trường | Ý nghĩa |
|---|---|
| `title` | Tên truyện. **Bắt buộc.** |
| `author` | Bút danh hiện trên web. **Bắt buộc.** |
| `subtitle` | Một dòng giới thiệu ngắn. |
| `cover` | Tên file ảnh bìa trong thư mục truyện. Bỏ trống nếu chưa có. |
| `status` | `ongoing` (đang ra), `completed` (hoàn) hoặc `hiatus` (tạm ngưng). Mặc định `ongoing`. |
| `genres`, `tags` | Thể loại (tối đa 10) và nhãn (tối đa 20). |
| `synopsis` | Văn án. Viết `\n\n` để xuống đoạn. |
| `arcs` | Danh sách quyển. Không chia quyển thì bỏ trường này. |

File này là JSON nên rất dễ hỏng vì một dấu phẩy thừa ở cuối danh sách hoặc dấu ngoặc kép cong (`“ ”`). Nếu truyện không lên, hãy kiểm tra file này trước, có thể dán vào <https://jsonlint.com> để soát.

## 4. File chương

**Đặt tên file:** `c001.md`, `c002.md`, `c003.md`... Số trong tên file chính là số chương.

- Có chia quyển thì đặt `q1-c001.md`, `q1-c002.md`, ..., `q2-c050.md`. Số chương **đếm liên tục cả truyện**, không đếm lại từ 1 mỗi quyển. Chữ `q1`, `q2` khớp với `quyen-1`, `quyen-2` trong `arcs` của `story.json`.
- Muốn dễ nhìn có thể thêm đuôi: `c001-mo-dau.md`.
- Hai file trùng số chương thì file sau bị bỏ qua.

**Nội dung:** dòng đầu là tiêu đề, phía dưới là chương.

```markdown
# Chương 1: Tên chương

Đoạn văn thứ nhất.

— Lời thoại bắt đầu bằng gạch ngang dài.

***

Sau dấu *** là cảnh mới.
```

Muốn ghi rõ ngày đăng thì dùng phần đầu file như sau (không ghi thì web lấy ngày bạn tải file đó lên lần đầu):

```markdown
---
title: "Chương 1: Tên chương"
publishedAt: 2026-12-20
---

Nội dung chương...
```

**Định dạng được giữ lại:** *nghiêng* (`*chữ*`), **đậm** (`**chữ**`), trích dẫn (dòng bắt đầu bằng `>`), danh sách, dấu ngắt cảnh `***`. **HTML, ảnh và link trong chương sẽ bị tự động lược bỏ.**

Mỗi file chương tối đa 512 KB, thừa sức cho một chương dài. Chương để trống sẽ bị bỏ qua.

## 5. Ảnh bìa

- Định dạng png, jpg hoặc webp, tối đa 10 MB, đặt ngay trong thư mục truyện (cạnh `story.json`).
- Nên dùng ảnh **dọc tỉ lệ 2:3** (vd. 600×900, 1200×1800). Ảnh khác tỉ lệ sẽ bị cắt bớt cho vừa khung.
- Chưa có bìa thì bỏ trống trường `cover`, truyện vẫn lên bình thường.

## 6. Gắn webhook (làm 1 lần, khoảng 1 phút)

Webhook giúp web cập nhật ngay khi bạn đăng chương. Mình sẽ gửi bạn **Payload URL** và **Secret** qua tin nhắn riêng.

Vào repo của bạn → **Settings → Webhooks → Add webhook**, điền:

| Ô | Điền |
|---|---|
| Payload URL | Link mình gửi |
| Content type | `application/json` |
| Secret | Mã mình gửi |
| Which events would you like to trigger this webhook? | **Just the push event** |

Bấm **Add webhook**. GitHub sẽ gửi thử 1 tín hiệu; vào lại webhook đó, tab **Recent Deliveries** có dấu ✓ xanh là xong.

**Giữ kín Secret:** không dán vào file nào trong repo, không gửi cho người khác. Lỡ bị lộ thì báo mình đổi mã mới.

Chưa gắn webhook thì truyện vẫn lên web, chỉ chậm hơn: web tự cập nhật mỗi ngày một lần lúc 3 giờ sáng.

## 7. Đăng chương mới, sửa, xóa

- **Đăng chương mới:** thêm file vào `chapters/` rồi commit vào nhánh `main`. Web cập nhật sau khoảng 2–3 phút.
- **Sửa chương:** sửa file rồi commit, web cập nhật tương tự.
- **Gỡ chương:** xóa file đó khỏi repo.
- Commit vào nhánh khác `main`, hoặc chỉ sửa file nằm ngoài thư mục `truyen/`, thì web không cập nhật.
- Web nhận tối đa 20 lần cập nhật mỗi giờ từ một repo. Đăng nhiều chương một lúc thì nên gom vào **một lần commit** (Upload files cho phép kéo thả nhiều file cùng lúc).

## Truyện không lên web?

Kiểm tra lần lượt:

1. Repo có đang để **Public** không?
2. Có commit vào đúng nhánh `main` (hoặc nhánh đã báo mình) không?
3. Đường dẫn có đúng dạng `truyen/ten-truyen/story.json` và `truyen/ten-truyen/chapters/c001.md` không? Tên thư mục truyện có đang viết hoa, có dấu hoặc khoảng trắng không?
4. `story.json` có đủ `title` và `author`, và có hợp lệ khi dán vào <https://jsonlint.com> không?
5. Tên file chương có số chương không (`c001.md`)?
6. Tên thư mục truyện có trùng với một truyện đã có trên web không? Trùng thì đổi tên thư mục khác.

Vẫn không được thì nhắn mình, mình xem nhật ký build để biết chương nào lỗi.
