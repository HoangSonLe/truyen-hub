/**
 * Quản lý mã bí mật webhook cho khách mời (chạy trên máy chủ web, trong thư mục worker/).
 *
 *   node guest-hook-admin.mjs add <id>      # tạo/đổi mã bí mật, in ra Link + Mã để gửi bạn bè
 *   node guest-hook-admin.mjs remove <id>   # xóa mã → tín hiệu của nguồn đó bị từ chối
 *
 * <id> là trường "id" của nguồn trong ../content/guest-sources.json.
 * Mã bí mật chỉ in ra màn hình và lưu trong D1 trên Cloudflare, KHÔNG ghi vào file nào trong repo.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DB_NAME = 'truyen-hub-views';
const WORKER_URL = (process.env.WORKER_URL || 'https://truyen-hub-views.companywork1801.workers.dev').replace(/\/+$/, '');
const ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const [action, id] = process.argv.slice(2);
if (!['add', 'remove'].includes(action) || !ID_RE.test(id || '')) {
  console.log('Cách dùng: node guest-hook-admin.mjs add|remove <id>');
  process.exit(1);
}

let source = null;
try {
  const cfg = JSON.parse(fs.readFileSync(path.join(HERE, '..', 'content', 'guest-sources.json'), 'utf8'));
  source = (cfg.sources || []).find((s) => s.id === id) || null;
} catch {
  /* không có file cấu hình */
}
if (action === 'add' && !source) {
  console.log(`Chưa có nguồn "${id}" trong content/guest-sources.json — thêm vào đó trước.`);
  process.exit(1);
}

const TABLE_SQL =
  'CREATE TABLE IF NOT EXISTS guest_hooks (source_id TEXT PRIMARY KEY, secret TEXT NOT NULL, ' +
  'window_start INTEGER NOT NULL DEFAULT 0, window_count INTEGER NOT NULL DEFAULT 0, ' +
  'last_dispatch INTEGER NOT NULL DEFAULT 0);';

const secret = crypto.randomBytes(32).toString('hex');
// id đã qua ID_RE, secret là hex → an toàn khi ghép vào câu SQL
const sql =
  action === 'add'
    ? `${TABLE_SQL} INSERT INTO guest_hooks (source_id, secret) VALUES ('${id}', '${secret}') ` +
      `ON CONFLICT(source_id) DO UPDATE SET secret = excluded.secret;`
    : `${TABLE_SQL} DELETE FROM guest_hooks WHERE source_id = '${id}';`;

const result = spawnSync('npx', ['wrangler', 'd1', 'execute', DB_NAME, '--remote', '--command', `"${sql}"`], {
  cwd: HERE,
  stdio: ['inherit', 'ignore', 'inherit'],
  shell: true,
});
if (result.status !== 0) {
  console.log('\nLệnh wrangler lỗi. Đã đăng nhập chưa? Thử: npx wrangler login');
  process.exit(result.status || 1);
}

if (action === 'remove') {
  console.log(`\nĐã xóa mã bí mật của "${id}". Tín hiệu từ repo đó sẽ bị từ chối.`);
  process.exit(0);
}

const branch = source.ref || 'main';
console.log(`
Xong! Gửi cho bạn của bạn 2 thông tin dưới đây (qua tin nhắn riêng):

  Payload URL : ${WORKER_URL}/hooks/github/${id}
  Secret      : ${secret}

Bạn ấy vào repo ${source.repo} → Settings → Webhooks → Add webhook:
  - Payload URL : dán link ở trên
  - Content type: application/json
  - Secret      : dán mã ở trên
  - Which events: Just the push event
  - Bấm "Add webhook" → GitHub gửi thử 1 tín hiệu, thấy dấu ✓ xanh là xong.

Từ giờ mỗi lần bạn ấy push vào nhánh "${branch}" (thư mục "${source.path ?? 'truyen'}/"), web tự build lại.
Chạy lại lệnh "add" bất cứ lúc nào để đổi mã mới (mã cũ hết hiệu lực ngay).
`);
