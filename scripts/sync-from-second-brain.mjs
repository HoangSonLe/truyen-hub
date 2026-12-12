/**
 * Đồng bộ chương truyện từ repo second-brain sang thư mục content của web.
 *
 * - Chỉ lấy các file ĐÃ COMMIT trong thư mục `chuong/` (git ls-files), bản nháp chưa commit không bị đăng.
 * - Bỏ dòng tiêu đề `# Chương N: ...` (đưa vào frontmatter) và cắt toàn bộ ghi chú nội bộ
 *   từ heading `## ...` đầu tiên trở đi (ví dụ `## Continuity Delta`).
 * - Ngày đăng = ngày commit đầu tiên của file.
 *
 * Cách dùng:
 *   node scripts/sync-from-second-brain.mjs --source ../second-brain [--story tho-san-xac-than]
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

function arg(name, fallback) {
  const idx = process.argv.indexOf(`--${name}`);
  return idx !== -1 && process.argv[idx + 1] ? process.argv[idx + 1] : fallback;
}

const ROOT_DIR = process.cwd();
const sourceRepo = path.resolve(arg('source', '../second-brain'));
const storySlug = arg('story', 'tho-san-xac-than');
const projectsDir = path.join(sourceRepo, 'Personal', '01 - Project');
const destDir = path.join(ROOT_DIR, 'content', 'stories', storySlug, 'chapters');

function git(args) {
  return execFileSync('git', ['-c', 'core.quotepath=off', ...args], {
    cwd: sourceRepo,
    encoding: 'utf8',
  });
}

// Tìm thư mục dự án truyện có thư mục con `chuong/`
const candidates = fs
  .readdirSync(projectsDir, { withFileTypes: true })
  .filter((d) => d.isDirectory() && fs.existsSync(path.join(projectsDir, d.name, 'chuong')))
  .map((d) => path.join(projectsDir, d.name, 'chuong'));

if (candidates.length !== 1) {
  console.error(`[sync] Cần đúng 1 thư mục chuong/, tìm thấy ${candidates.length}:`, candidates);
  process.exit(1);
}

const chapterDir = candidates[0];
const relChapterDir = path.relative(sourceRepo, chapterDir).split(path.sep).join('/');

const tracked = git(['ls-files', '-z', '--', relChapterDir])
  .split('\0')
  .filter((f) => /\/q\d+-c\d+\.md$/i.test(f));

if (tracked.length === 0) {
  console.error('[sync] Không có chương nào đã commit trong', relChapterDir);
  process.exit(1);
}

fs.rmSync(destDir, { recursive: true, force: true });
fs.mkdirSync(destDir, { recursive: true });

const today = new Date().toISOString().slice(0, 10);
let count = 0;

for (const relFile of tracked) {
  const m = /q(\d+)-c(\d+)\.md$/i.exec(relFile);
  const quyen = Number(m[1]);
  const number = Number(m[2]);

  // Đọc đúng nội dung đã commit (HEAD), không đọc bản đang sửa dở trên đĩa
  const raw = git(['show', `HEAD:${relFile}`]).replace(/\r\n/g, '\n');
  const lines = raw.split('\n');

  let title = `Chương ${number}`;
  const h1Index = lines.findIndex((l) => /^#\s+/.test(l));
  if (h1Index !== -1) {
    title = lines[h1Index].replace(/^#\s+/, '').trim();
    lines.splice(h1Index, 1);
  }

  // Cắt ghi chú nội bộ từ heading cấp 2 đầu tiên
  const notesIndex = lines.findIndex((l) => /^##\s+/.test(l));
  let bodyLines = notesIndex !== -1 ? lines.slice(0, notesIndex) : lines;
  // Bỏ đường kẻ `---` và dòng trống còn sót ở cuối
  while (bodyLines.length && /^\s*(-{3,}|\*{3,})?\s*$/.test(bodyLines[bodyLines.length - 1])) {
    bodyLines.pop();
  }
  const body = bodyLines.join('\n').trim();

  const firstCommit = git(['log', '--diff-filter=A', '--follow', '--format=%cs', '--', relFile])
    .trim()
    .split('\n')
    .filter(Boolean)
    .pop();

  const frontmatter = [
    '---',
    `number: ${number}`,
    `title: ${JSON.stringify(title)}`,
    `arc: "quyen-${quyen}"`,
    `publishedAt: "${firstCommit || today}"`,
    '---',
    '',
  ].join('\n');

  const outName = `q${String(quyen).padStart(2, '0')}-c${String(number).padStart(3, '0')}.md`;
  fs.writeFileSync(path.join(destDir, outName), `${frontmatter}${body}\n`, 'utf8');
  count += 1;
}

console.log(`[sync] Đã đồng bộ ${count} chương từ "${relChapterDir}" vào ${path.relative(ROOT_DIR, destDir)}`);
