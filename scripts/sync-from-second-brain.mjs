/**
 * Đồng bộ chương truyện từ repo second-brain sang thư mục content của web.
 *
 * - Hỗ trợ đồng bộ 1 bộ (`--story <slug>`) hoặc TẤT CẢ các bộ đã khai báo trong
 *   `content/stories/<slug>/story.json` (mặc định khi chạy từ GitHub Actions).
 * - Khớp thư mục nguồn theo trường `sourceDir` trong `story.json` (ví dụ `"01 - Tàn Tro"`,
 *   `"02 - Hỗn Loạn Kỷ"`), fallback khớp slug bỏ dấu tên thư mục.
 * - Chỉ lấy các file ĐÃ COMMIT trong thư mục `chuong/` (git ls-files), bản nháp chưa commit không bị đăng.
 * - Bỏ dòng tiêu đề `# Chương N: ...` (đưa vào frontmatter) và cắt toàn bộ ghi chú nội bộ
 *   từ heading `## ...` đầu tiên trở đi (ví dụ `## Continuity Delta`).
 * - Ngày đăng = ngày commit đầu tiên của file.
 *
 * Cách dùng:
 *   node scripts/sync-from-second-brain.mjs --source ../second-brain
 *   node scripts/sync-from-second-brain.mjs --source ../second-brain --story hon-loan-ky
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

function arg(name, fallback) {
  const idx = process.argv.indexOf(`--${name}`);
  return idx !== -1 && process.argv[idx + 1] ? process.argv[idx + 1] : fallback;
}

function slugifyVi(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .replace(/^\s*\d+\s*[-_.]+\s*/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const ROOT_DIR = process.cwd();
const sourceRepo = path.resolve(arg('source', '../second-brain'));
const targetStorySlug = arg('story', null);
const storiesRoot = path.join(ROOT_DIR, 'content', 'stories');
const projectsDir = path.join(sourceRepo, 'Personal', '01 - Project');

function git(args) {
  return execFileSync('git', ['-c', 'core.quotepath=off', ...args], {
    cwd: sourceRepo,
    encoding: 'utf8',
  });
}

function loadStoryConfigs() {
  if (!fs.existsSync(storiesRoot)) {
    console.error(`[sync] Không tìm thấy thư mục truyện: ${storiesRoot}`);
    process.exit(1);
  }

  const stories = fs
    .readdirSync(storiesRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => {
      const metaPath = path.join(storiesRoot, entry.name, 'story.json');
      if (!fs.existsSync(metaPath)) return null;
      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
      return {
        dirName: entry.name,
        slug: meta.slug || entry.name,
        sourceDir: meta.sourceDir || '',
        showTimeline: Boolean(meta.showTimeline),
      };
    })
    .filter(Boolean);

  if (targetStorySlug) {
    const matched = stories.filter(
      (s) => s.slug === targetStorySlug || s.dirName === targetStorySlug
    );
    if (matched.length === 0) {
      console.error(`[sync] Không tìm thấy story.json cho slug "${targetStorySlug}".`);
      process.exit(1);
    }
    return matched;
  }

  return stories;
}

function matchChapterDir(story, chapterDirs) {
  const normSource = story.sourceDir
    .normalize('NFC')
    .replace(/\\/g, '/')
    .replace(/^\/+|\/+$/g, '');

  if (normSource) {
    const exact = chapterDirs.filter((dir) => {
      const normDir = dir.normalize('NFC');
      const projectFolder = path.posix.dirname(normDir);
      const baseName = path.posix.basename(projectFolder);
      return (
        baseName === normSource ||
        projectFolder === normSource ||
        projectFolder.endsWith(`/${normSource}`)
      );
    });
    if (exact.length > 0) return exact;
  }

  return chapterDirs.filter((dir) => {
    const baseName = path.posix.basename(path.posix.dirname(dir.normalize('NFC')));
    return slugifyVi(baseName) === story.slug;
  });
}

function extractArchivalTimeline(raw) {
  const deltaIdx = raw.search(/^##\s+Continuity Delta/im);
  if (deltaIdx === -1) return '';
  const deltaText = raw.slice(deltaIdx);
  const m = deltaText.match(/^-\s*Thời gian\s*\/\s*Địa điểm(?:\s+kết chương)?\s*:\s*(.+)$/im);
  if (!m) return '';
  let s = m[1].trim();
  // Loại bỏ mệnh đề spoil & thuật ngữ sản xuất nội bộ (Tầng A/B, đang dừng ở...)
  s = s.replace(/;\s*phụ lục[^)]*(?=\)|$)/gi, '');
  s = s.replace(/,\s*(?:giải đáp|đang dừng ở|tiết lộ|lộ diện)[^)]*(?=\)|$)/gi, '');
  s = s.replace(/Tầng\s+A\s+bên\s+trong\s+/gi, '');
  s = s.replace(
    /Tầng\s+A\s+và\s+Tầng\s+B\s+(?:trùng\s+thời\s+điểm|đều\s+thuộc)\s+/gi,
    'Điền dã thực địa · '
  );
  s = s.replace(/\s+do\s+Trịnh\s+Hoài\s+Ân\s+trực\s+tiếp\s+điền\s+dã\s+thực\s+địa/gi, '');
  s = s.replace(/\s*\(\s*\)\s*/g, '').replace(/\s{2,}/g, ' ').trim();
  return s;
}

function syncStory(story, trackedFiles, relChapterDir, today) {
  const destDir = path.join(storiesRoot, story.dirName, 'chapters');
  fs.rmSync(destDir, { recursive: true, force: true });
  fs.mkdirSync(destDir, { recursive: true });

  let count = 0;
  for (const relFile of trackedFiles) {
    const m = /q(\d+)-c(\d+)\.md$/i.exec(relFile);
    if (!m) continue;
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
    const bodyLines = notesIndex !== -1 ? lines.slice(0, notesIndex) : lines;
    // Bỏ đường kẻ `---` và dòng trống còn sót ở cuối
    while (
      bodyLines.length &&
      /^\s*(-{3,}|\*{3,})?\s*$/.test(bodyLines[bodyLines.length - 1])
    ) {
      bodyLines.pop();
    }
    const body = bodyLines.join('\n').trim();

    const firstCommit = git([
      'log',
      '--diff-filter=A',
      '--follow',
      '--format=%cs',
      '--',
      relFile,
    ])
      .trim()
      .split('\n')
      .filter(Boolean)
      .pop();

    const timeline = story.showTimeline ? extractArchivalTimeline(raw) : '';

    const frontmatterLines = [
      '---',
      `number: ${number}`,
      `title: ${JSON.stringify(title)}`,
      `arc: "quyen-${quyen}"`,
      `publishedAt: "${firstCommit || today}"`,
    ];
    if (timeline) {
      frontmatterLines.push(`timeline: ${JSON.stringify(timeline)}`);
    }
    frontmatterLines.push('---', '');
    const frontmatter = frontmatterLines.join('\n');

    const outName = `q${String(quyen).padStart(2, '0')}-c${String(number).padStart(3, '0')}.md`;
    fs.writeFileSync(path.join(destDir, outName), `${frontmatter}${body}\n`, 'utf8');
    count += 1;
  }

  console.log(
    `[sync] Đã đồng bộ ${count} chương từ "${relChapterDir}" vào ${path.relative(ROOT_DIR, destDir)}`
  );
  return count;
}

const stories = loadStoryConfigs();

// Tìm tất cả file chương đã commit nằm trong thư mục `chuong/` ở bất kỳ cấp nào dưới `01 - Project`
const relProjectsDir = path.relative(sourceRepo, projectsDir).split(path.sep).join('/');
const allChapters = git(['ls-files', '-z', '--', relProjectsDir])
  .split('\0')
  .filter((f) => /\/chuong\/q\d+-c\d+\.md$/i.test(f));

const chaptersByDir = new Map();
for (const relFile of allChapters) {
  const dir = path.posix.dirname(relFile);
  if (!chaptersByDir.has(dir)) chaptersByDir.set(dir, []);
  chaptersByDir.get(dir).push(relFile);
}

const allChapterDirs = [...chaptersByDir.keys()];
const today = new Date().toISOString().slice(0, 10);
let totalSynced = 0;

for (const story of stories) {
  const matchedDirs = matchChapterDir(story, allChapterDirs);

  if (matchedDirs.length > 1) {
    console.error(
      `[sync] Bộ "${story.slug}" khớp tới ${matchedDirs.length} thư mục chuong/:`,
      matchedDirs
    );
    process.exit(1);
  }

  if (matchedDirs.length === 0) {
    console.log(
      `[sync] Bỏ qua "${story.slug}": chưa có chương đã commit khớp với "${story.sourceDir || story.slug}".`
    );
    continue;
  }

  const relChapterDir = matchedDirs[0];
  totalSynced += syncStory(story, chaptersByDir.get(relChapterDir), relChapterDir, today);
}

if (totalSynced === 0 && targetStorySlug) {
  console.log(`[sync] Không có chương nào để đồng bộ cho "${targetStorySlug}".`);
}
