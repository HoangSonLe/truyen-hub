/**
 * Đồng bộ chương truyện từ repo second-brain sang thư mục content của web.
 *
 * - Hỗ trợ đồng bộ 1 bộ (`--story <slug>`) hoặc TẤT CẢ các bộ đã khai báo trong
 *   `content/stories/<slug>/story.json` (mặc định khi chạy từ GitHub Actions).
 * - Khớp thư mục nguồn theo trường `sourceDir` (vd. `"01 - Tàn Tro"`) và `chaptersDir`
 *   (mặc định `"chuong"`, hoặc `"chuong-muse"` cho bản trau chuốt Muse).
 * - Hỗ trợ `fallbackChaptersDir` (vd. `"chuong"`): nếu bản Muse bỏ qua dòng tiêu đề `# ...`
 *   hoặc mục `## Continuity Delta` (chứa `timeline`), script tự kế thừa từ file cùng tên ở thư mục gốc.
 * - Chỉ lấy các file ĐÃ COMMIT trong thư mục chương (git ls-files), bản nháp chưa commit không bị đăng.
 * - Bỏ dòng tiêu đề `# Chương N: ...` (đưa vào frontmatter) và cắt toàn bộ ghi chú nội bộ
 *   từ heading `## ...` đầu tiên trở đi (ví dụ `## Continuity Delta`).
 * - Ngày đăng = ngày commit đầu tiên của file.
 *
 * Cách dùng:
 *   node scripts/sync-from-second-brain.mjs --source ../second-brain
 *   node scripts/sync-from-second-brain.mjs --source ../second-brain --story tan-tro-muse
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

function normalizeSegment(value, fallback = '') {
  return String(value || fallback)
    .normalize('NFC')
    .replace(/\\/g, '/')
    .replace(/^\/+|\/+$/g, '');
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
        chaptersDir: normalizeSegment(meta.chaptersDir, 'chuong'),
        fallbackChaptersDir: normalizeSegment(meta.fallbackChaptersDir, ''),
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

function matchChapterDir(story, chapterDirs, targetSubdir) {
  const normSubdir = normalizeSegment(targetSubdir, 'chuong');
  const candidates = chapterDirs.filter(
    (dir) => path.posix.basename(dir.normalize('NFC')) === normSubdir
  );
  if (candidates.length === 0) return [];

  const normSource = normalizeSegment(story.sourceDir);

  if (normSource) {
    const exact = candidates.filter((dir) => {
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

  return candidates.filter((dir) => {
    const baseName = path.posix.basename(path.posix.dirname(dir.normalize('NFC')));
    return slugifyVi(baseName) === story.slug;
  });
}

function extractH1Title(raw) {
  const lines = raw.split('\n');
  const h1 = lines.find((l) => /^#\s+/.test(l));
  return h1 ? h1.replace(/^#\s+/, '').trim() : '';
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

const CHAPTER_FILE_RE = /^q(\d+)-c(\d+)\.md$/i;
const AFTERWORD_FILE_RE = /^q(\d+)-loi-bat\.md$/i;
const SYNCABLE_FILE_RE = /^q\d+-(?:c\d+|loi-bat)\.md$/i;

function syncStory(story, trackedFiles, relChapterDir, fallbackFiles, today) {
  const destDir = path.join(storiesRoot, story.dirName, 'chapters');
  fs.rmSync(destDir, { recursive: true, force: true });
  fs.mkdirSync(destDir, { recursive: true });

  const fallbackByName = new Map();
  for (const relFallback of fallbackFiles || []) {
    fallbackByName.set(path.posix.basename(relFallback).toLowerCase(), relFallback);
  }

  // Tìm số chương lớn nhất của mỗi quyển để gắn lời bạt (qN-loi-bat.md) đúng vị trí N_max + 0.5
  const maxChapterByVolume = new Map();
  for (const relFile of [...trackedFiles, ...(fallbackFiles || [])]) {
    const m = CHAPTER_FILE_RE.exec(path.posix.basename(relFile));
    if (!m) continue;
    const q = Number(m[1]);
    const num = Number(m[2]);
    const prev = maxChapterByVolume.get(q) ?? 0;
    if (num > prev) maxChapterByVolume.set(q, num);
  }

  let count = 0;
  for (const relFile of trackedFiles) {
    const fileName = path.posix.basename(relFile);
    const chMatch = CHAPTER_FILE_RE.exec(fileName);
    const awMatch = !chMatch ? AFTERWORD_FILE_RE.exec(fileName) : null;
    if (!chMatch && !awMatch) continue;

    const isAfterword = Boolean(awMatch);
    const quyen = Number((chMatch || awMatch)[1]);
    let number;
    if (isAfterword) {
      const maxInVol = maxChapterByVolume.get(quyen);
      if (!maxInVol) continue;
      number = maxInVol + 0.5;
    } else {
      number = Number(chMatch[2]);
    }

    // Đọc đúng nội dung đã commit (HEAD), không đọc bản đang sửa dở trên đĩa
    const raw = git(['show', `HEAD:${relFile}`]).replace(/\r\n/g, '\n');
    const lines = raw.split('\n');

    let fallbackRaw = null;
    const getFallbackRaw = () => {
      if (fallbackRaw !== null) return fallbackRaw;
      const fallbackRel = fallbackByName.get(fileName.toLowerCase());
      fallbackRaw = fallbackRel
        ? git(['show', `HEAD:${fallbackRel}`]).replace(/\r\n/g, '\n')
        : '';
      return fallbackRaw;
    };

    let title = '';
    const h1Index = lines.findIndex((l) => /^#\s+/.test(l));
    if (h1Index !== -1) {
      title = lines[h1Index].replace(/^#\s+/, '').trim();
      lines.splice(h1Index, 1);
    } else if (fallbackByName.size > 0) {
      title = extractH1Title(getFallbackRaw());
    }
    if (!title) {
      title = isAfterword ? `Lời Bạt Quyển ${quyen}` : `Chương ${number}`;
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

    let timeline = !isAfterword && story.showTimeline ? extractArchivalTimeline(raw) : '';
    if (!isAfterword && story.showTimeline && !timeline && fallbackByName.size > 0) {
      timeline = extractArchivalTimeline(getFallbackRaw());
    }

    const frontmatterLines = [
      '---',
      `number: ${number}`,
      `title: ${JSON.stringify(title)}`,
      `arc: "quyen-${quyen}"`,
      `publishedAt: "${firstCommit || today}"`,
    ];
    if (isAfterword) {
      frontmatterLines.push('kind: "afterword"');
    }
    if (timeline) {
      frontmatterLines.push(`timeline: ${JSON.stringify(timeline)}`);
    }
    frontmatterLines.push('---', '');
    const frontmatter = frontmatterLines.join('\n');

    // Dùng mẫu qNN-c990N.md để khớp kiểm tra đường dẫn của workflow sync-truyen-hub.yml;
    // thứ tự hiển thị và URL đọc trên web lấy hoàn toàn từ frontmatter (`number`, `kind`).
    const outName = isAfterword
      ? `q${String(quyen).padStart(2, '0')}-c${9900 + quyen}.md`
      : `q${String(quyen).padStart(2, '0')}-c${String(number).padStart(3, '0')}.md`;
    fs.writeFileSync(path.join(destDir, outName), `${frontmatter}${body}\n`, 'utf8');
    count += 1;
  }

  console.log(
    `[sync] Đã đồng bộ ${count} chương từ "${relChapterDir}" vào ${path.relative(ROOT_DIR, destDir)}`
  );
  return count;
}

const stories = loadStoryConfigs();
const allowedSubdirs = new Set(
  stories.flatMap((s) => [s.chaptersDir, s.fallbackChaptersDir]).filter(Boolean)
);

// Tìm tất cả file chương đã commit nằm trong các thư mục chương đã khai báo (`chuong/`, `chuong-muse/`, ...)
const relProjectsDir = path.relative(sourceRepo, projectsDir).split(path.sep).join('/');
const allChapters = git(['ls-files', '-z', '--', relProjectsDir])
  .split('\0')
  .filter((f) => {
    if (!f) return false;
    const norm = f.normalize('NFC');
    const fileName = path.posix.basename(norm);
    if (!SYNCABLE_FILE_RE.test(fileName)) return false;
    const parentName = path.posix.basename(path.posix.dirname(norm));
    return allowedSubdirs.has(parentName);
  });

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
  const matchedDirs = matchChapterDir(story, allChapterDirs, story.chaptersDir);

  if (matchedDirs.length > 1) {
    console.error(
      `[sync] Bộ "${story.slug}" khớp tới ${matchedDirs.length} thư mục ${story.chaptersDir}/:`,
      matchedDirs
    );
    process.exit(1);
  }

  if (matchedDirs.length === 0) {
    const destDir = path.join(storiesRoot, story.dirName, 'chapters');
    if (fs.existsSync(destDir)) {
      for (const file of fs.readdirSync(destDir)) {
        if (SYNCABLE_FILE_RE.test(file)) {
          fs.rmSync(path.join(destDir, file), { force: true });
        }
      }
    }
    console.log(
      `[sync] Bỏ qua "${story.slug}": chưa có chương đã commit trong "${story.chaptersDir}/" khớp với "${story.sourceDir || story.slug}".`
    );
    continue;
  }

  const relChapterDir = matchedDirs[0];
  let fallbackFiles = [];
  if (story.fallbackChaptersDir) {
    const matchedFallback = matchChapterDir(story, allChapterDirs, story.fallbackChaptersDir);
    if (matchedFallback.length === 1) {
      fallbackFiles = chaptersByDir.get(matchedFallback[0]) || [];
    }
  }

  totalSynced += syncStory(
    story,
    chaptersByDir.get(relChapterDir),
    relChapterDir,
    fallbackFiles,
    today
  );
}

if (totalSynced === 0 && targetStorySlug) {
  console.log(`[sync] Không có chương nào để đồng bộ cho "${targetStorySlug}".`);
}
