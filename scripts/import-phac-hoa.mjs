/**
 * Nhập ảnh phác họa (nhân vật, bối cảnh, vật phẩm...) vào public/phac-hoa/<story>/ để commit thẳng.
 *
 * - Nguồn là 1 thư mục chứa các gói ảnh: file `*.zip` (xuất từ Muse AI) hoặc thư mục con đã giải nén.
 *   Mỗi gói có `gallery.json` ở gốc (mảng `{ path, name, volume, group }`) và ảnh nằm trong `gallery/<path>`.
 *   Gói có chữ `den-trang` trong tên bị bỏ qua (bộ đen trắng trùng nội dung bộ màu).
 * - Ảnh cùng quyển + nhóm + tên được gộp thành 1 mục (nhiều cách hình dung cho cùng 1 nhân vật);
 *   gói xếp trước theo tên thì ảnh của nó hiện trước.
 * - Ảnh nén WebP (~100 KB/ảnh). Ảnh không đổi thì file WebP giữ nguyên từng byte nên git không phình;
 *   ảnh bị xóa khỏi nguồn thì WebP cũ cũng bị xóa.
 * - Chỉ lấy tên hiển thị, bỏ ghi chú nội bộ (`note`). Mô tả cho độc giả (`desc`) thêm tay trong
 *   public/phac-hoa/<story>/gallery.json được giữ lại ở lần nhập sau.
 *
 * Cách dùng:
 *   npm run phac-hoa:import -- --source "D:\AnhPhacHoa\TanTro" --story tan-tro
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';

function arg(name, fallback) {
  const idx = process.argv.indexOf(`--${name}`);
  return idx !== -1 && process.argv[idx + 1] ? process.argv[idx + 1] : fallback;
}

const ROOT_DIR = process.cwd();
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const IMAGE_EXT = /\.(png|jpe?g|webp|avif)$/i;
const SKIP_PACK_RE = /den-trang/i;
const MAX_WIDTH = 1000;
const MAX_HEIGHT = 1400;
const WEBP_OPTIONS = { quality: 78, effort: 5 };
const CONCURRENCY = 4;

const sourceArg = arg('source', null);
const story = arg('story', 'tan-tro');
if (!sourceArg || !fs.existsSync(sourceArg)) {
  console.error('[phac-hoa] Thiếu hoặc sai --source (thư mục chứa các gói ảnh)');
  process.exit(1);
}
if (!SLUG_RE.test(story)) {
  console.error(`[phac-hoa] --story không hợp lệ: ${story}`);
  process.exit(1);
}

const sourceDir = path.resolve(sourceArg);
const outDir = path.join(ROOT_DIR, 'public', 'phac-hoa', story);
const manifestPath = path.join(outDir, 'gallery.json');

function cleanName(name) {
  return String(name || '')
    .replace(/\s*🔒\s*SPOILER/giu, '')
    .replace(/\s*\(mục \d+\)/giu, '')
    // Gói ảnh gốc còn ghi tên cũ; Q1 đã đổi thành Corvin để không trùng Garrick ở Q2
    .replace(/^Garrick Q1(?=\s|$)/u, 'Corvin')
    .replace(/\s+/g, ' ')
    .trim();
}

function safeBase(file) {
  return path.basename(file).replace(IMAGE_EXT, '').replace(/[^A-Za-z0-9_-]+/g, '-');
}

function extractZip(zipPath, dest) {
  // tar của Windows/macOS (bsdtar) đọc được zip; Linux thường chỉ có unzip
  const tools = [
    ['tar', ['-xf', zipPath, '-C', dest]],
    ['unzip', ['-oq', zipPath, '-d', dest]],
  ];
  for (const [cmd, args] of tools) {
    try {
      execFileSync(cmd, args, { stdio: 'ignore' });
      return;
    } catch {
      // thử công cụ kế tiếp
    }
  }
  throw new Error(`Không giải nén được ${path.basename(zipPath)} (cần tar hoặc unzip)`);
}

/** Danh sách gói: [{ name, dir }] đã sẵn sàng đọc gallery.json */
function collectPacks(tmpRoot) {
  if (fs.existsSync(path.join(sourceDir, 'gallery.json'))) {
    return [{ name: path.basename(sourceDir), dir: sourceDir }];
  }
  const packs = [];
  const entries = fs
    .readdirSync(sourceDir, { withFileTypes: true })
    .filter((e) => !SKIP_PACK_RE.test(e.name))
    .sort((a, b) => a.name.localeCompare(b.name, 'en'));
  for (const entry of entries) {
    const full = path.join(sourceDir, entry.name);
    if (entry.isDirectory() && fs.existsSync(path.join(full, 'gallery.json'))) {
      packs.push({ name: entry.name, dir: full });
    } else if (entry.isFile() && /\.zip$/i.test(entry.name)) {
      const dest = path.join(tmpRoot, entry.name.replace(/\.zip$/i, ''));
      fs.mkdirSync(dest, { recursive: true });
      console.log(`[phac-hoa] Giải nén ${entry.name}...`);
      extractZip(full, dest);
      if (fs.existsSync(path.join(dest, 'gallery.json'))) packs.push({ name: entry.name, dir: dest });
      else console.warn(`[phac-hoa] Bỏ qua ${entry.name}: không có gallery.json`);
    }
  }
  return packs;
}

// Nhóm dùng chung (chung, ...) đứng trước, sau đó quyen-1, quyen-2, ...
function volumeRank(id) {
  const m = /^quyen-(\d+)$/.exec(id);
  return m ? Number(m[1]) : 0;
}

async function runPool(tasks, limit) {
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, tasks.length) }, async () => {
    while (next < tasks.length) await tasks[next++]();
  });
  await Promise.all(workers);
}

const previous = fs.existsSync(manifestPath)
  ? JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
  : { volumes: [] };
const previousDesc = new Map();
for (const volume of previous.volumes || []) {
  for (const group of volume.groups || []) {
    for (const item of group.items || []) {
      if (!item.desc) continue;
      for (const img of item.images || []) previousDesc.set(img.src.split('?')[0], item.desc);
    }
  }
}

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'phac-hoa-'));
try {
  const packs = collectPacks(tmpRoot);
  if (packs.length === 0) {
    console.error('[phac-hoa] Không tìm thấy gói ảnh nào (zip hoặc thư mục có gallery.json)');
    process.exit(1);
  }

  // volumeId -> groupId -> name -> item; Map giữ thứ tự xuất hiện đầu tiên
  const volumes = new Map();
  const usedOut = new Set();
  const jobs = [];

  for (const pack of packs) {
    const list = JSON.parse(fs.readFileSync(path.join(pack.dir, 'gallery.json'), 'utf8'));
    const imageRoot = fs.existsSync(path.join(pack.dir, 'gallery'))
      ? path.join(pack.dir, 'gallery')
      : pack.dir;
    let count = 0;

    for (const entry of list) {
      const rel = String(entry.path || '').replace(/\\/g, '/');
      const [pathVolume, pathGroup] = rel.split('/');
      const volume = entry.volume || pathVolume;
      const group = entry.group || pathGroup;
      const name = cleanName(entry.name);
      const srcPath = path.join(imageRoot, ...rel.split('/'));
      if (!SLUG_RE.test(volume || '') || !SLUG_RE.test(group || '') || !name || !IMAGE_EXT.test(rel)) {
        console.warn(`[phac-hoa] Bỏ qua mục sai định dạng trong ${pack.name}: ${JSON.stringify(entry)}`);
        continue;
      }
      if (!fs.existsSync(srcPath)) {
        console.warn(`[phac-hoa] Bỏ qua ảnh không tồn tại trong ${pack.name}: ${rel}`);
        continue;
      }

      // Hai gói có thể trùng tên file trong cùng nhóm: thêm hậu tố -2, -3...
      const base = safeBase(rel);
      let outRel = `${volume}/${group}/${base}.webp`;
      for (let n = 2; usedOut.has(outRel); n++) outRel = `${volume}/${group}/${base}-${n}.webp`;
      usedOut.add(outRel);

      if (!volumes.has(volume)) volumes.set(volume, new Map());
      const groups = volumes.get(volume);
      if (!groups.has(group)) groups.set(group, new Map());
      const items = groups.get(group);
      if (!items.has(name)) items.set(name, { name, images: [] });
      const image = { src: `phac-hoa/${story}/${outRel}` };
      items.get(name).images.push(image);
      count++;

      jobs.push(async () => {
        const outPath = path.join(outDir, ...outRel.split('/'));
        fs.mkdirSync(path.dirname(outPath), { recursive: true });
        try {
          const { data, info } = await sharp(srcPath)
            .rotate()
            .resize(MAX_WIDTH, MAX_HEIGHT, { fit: 'inside', withoutEnlargement: true })
            .webp(WEBP_OPTIONS)
            .toBuffer({ resolveWithObject: true });
          const same = fs.existsSync(outPath) && fs.readFileSync(outPath).equals(data);
          if (!same) fs.writeFileSync(outPath, data);
          // ?v= đổi theo nội dung để trình duyệt tải lại khi ảnh được vẽ lại cùng tên
          const hash = crypto.createHash('sha1').update(data).digest('hex').slice(0, 8);
          Object.assign(image, { src: `${image.src}?v=${hash}`, width: info.width, height: info.height });
        } catch (err) {
          image.failed = true;
          console.warn(`[phac-hoa] Bỏ qua ảnh lỗi: ${pack.name}/${rel} (${err.message})`);
        }
      });
    }
    console.log(`[phac-hoa] ${pack.name}: ${count} ảnh`);
  }

  await runPool(jobs, CONCURRENCY);

  const manifest = {
    story,
    volumes: [...volumes.entries()]
      .sort(([a], [b]) => volumeRank(a) - volumeRank(b))
      .map(([id, groups]) => ({
        id,
        groups: [...groups.entries()]
          .map(([groupId, items]) => ({
            id: groupId,
            items: [...items.values()]
              .map((item) => {
                const images = item.images.filter((img) => !img.failed);
                const desc = images.map((img) => previousDesc.get(img.src.split('?')[0])).find(Boolean);
                return { name: item.name, ...(desc ? { desc } : {}), images };
              })
              .filter((item) => item.images.length > 0),
          }))
          .filter((group) => group.items.length > 0),
      }))
      .filter((volume) => volume.groups.length > 0),
  };

  // Xóa WebP cũ không còn trong nguồn (ảnh lỗi lần này cũng không giữ bản cũ)
  const keep = new Set(
    manifest.volumes.flatMap((v) =>
      v.groups.flatMap((g) => g.items.flatMap((i) => i.images.map((img) => img.src.split('?')[0])))
    )
  );
  let totalBytes = 0;
  const sweep = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        sweep(full);
        if (fs.readdirSync(full).length === 0) fs.rmdirSync(full);
      } else if (entry.name.endsWith('.webp')) {
        const src = `phac-hoa/${story}/${path.relative(outDir, full).split(path.sep).join('/')}`;
        if (keep.has(src)) totalBytes += fs.statSync(full).size;
        else fs.rmSync(full, { force: true });
      }
    }
  };
  fs.mkdirSync(outDir, { recursive: true });
  sweep(outDir);

  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  const itemCount = manifest.volumes.reduce(
    (sum, v) => sum + v.groups.reduce((s, g) => s + g.items.length, 0),
    0
  );
  console.log(
    `[phac-hoa] Xong: ${itemCount} mục, ${keep.size} ảnh, ${(totalBytes / 1024 / 1024).toFixed(1)} MB -> public/phac-hoa/${story}/`
  );
} finally {
  fs.rmSync(tmpRoot, { recursive: true, force: true });
}
