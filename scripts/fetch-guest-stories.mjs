/**
 * Lấy truyện của "khách mời" từ repo GitHub PUBLIC của người khác về web.
 *
 * - Danh sách repo được phép nằm trong `content/guest-sources.json` (chỉ chủ web sửa được).
 * - Kết quả được chuẩn hóa vào `content/guest/<slug>/` và `public/covers/guest/` (KHÔNG commit,
 *   đã nằm trong .gitignore). `build-content.mjs` đọc thư mục này và gắn nhãn "Khách mời".
 * - Repo khách chỉ được ĐỌC, không chạy bất kỳ script nào của họ. Mọi trường được kiểm tra lại:
 *   slug, kích thước file, symlink, frontmatter (chặn `---js` vốn bị gray-matter `eval`), ảnh bìa.
 * - Lỗi ở 1 nguồn/1 truyện/1 chương chỉ bỏ qua phần đó kèm cảnh báo, không làm hỏng build của chủ web.
 *
 * Cách dùng:
 *   node scripts/fetch-guest-stories.mjs
 *   GUEST_GIT_BASE=D:/test-repos/ GUEST_SOURCES_FILE=test.json node scripts/fetch-guest-stories.mjs  # thử cục bộ
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import matter from 'gray-matter';
import sharp from 'sharp';

const ROOT_DIR = process.cwd();
const CONFIG_PATH = process.env.GUEST_SOURCES_FILE
  ? path.resolve(process.env.GUEST_SOURCES_FILE)
  : path.join(ROOT_DIR, 'content', 'guest-sources.json');
const OWN_STORIES_DIR = path.join(ROOT_DIR, 'content', 'stories');
const GUEST_DIR = path.join(ROOT_DIR, 'content', 'guest');
const GUEST_COVER_DIR = path.join(ROOT_DIR, 'public', 'covers', 'guest');
const GIT_BASE = process.env.GUEST_GIT_BASE || 'https://github.com/';

const LIMITS = {
  storiesPerSource: 10,
  chaptersPerStory: 3000,
  chapterBytes: 512 * 1024,
  storyJsonBytes: 64 * 1024,
  coverBytes: 10 * 1024 * 1024,
  title: 200,
  subtitle: 300,
  author: 100,
  synopsis: 6000,
  genres: 10,
  tags: 20,
  label: 40,
  arcs: 50,
};

const REPO_RE = /^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/;
const REF_RE = /^[A-Za-z0-9][A-Za-z0-9._\/-]{0,200}$/;
const PATH_SEGMENT_RE = /^[\p{L}\p{N} ._-]{1,100}$/u;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const CHAPTER_FILE_RE = /^(?:q(\d{1,3})-)?c?(\d{1,5})(?:[-_][\p{L}\p{N}_-]{0,80})?\.md$/iu;
const COVER_EXT_RE = /\.(png|jpe?g|webp|avif)$/i;
const STATUSES = new Set(['ongoing', 'completed', 'hiatus']);

// gray-matter mặc định `eval` frontmatter dạng `---js`; khóa mọi engine thực thi mã.
const blockedEngine = {
  parse() {
    throw new Error('frontmatter dạng mã (js/coffee) không được phép');
  },
};
const MATTER_OPTIONS = {
  engines: {
    javascript: blockedEngine,
    js: blockedEngine,
    coffee: blockedEngine,
    coffeescript: blockedEngine,
    cson: blockedEngine,
  },
};

let warningCount = 0;
function warn(msg) {
  warningCount += 1;
  // `::warning::` hiện nổi bật trong tab Actions của GitHub
  console.warn(process.env.GITHUB_ACTIONS ? `::warning::[guest] ${msg}` : `[guest] CẢNH BÁO: ${msg}`);
}
function log(msg) {
  console.log(`[guest] ${msg}`);
}

function cleanText(value, max) {
  if (typeof value !== 'string') return '';
  // Bỏ ký tự điều khiển (trừ xuống dòng/tab), cắt độ dài
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max);
}

function cleanList(value, maxItems) {
  if (!Array.isArray(value)) return [];
  return value
    .map((v) => cleanText(v, LIMITS.label))
    .filter(Boolean)
    .slice(0, maxItems);
}

function cleanDate(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString().slice(0, 10);
  const s = typeof value === 'string' ? value.trim() : '';
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
}

/** Trả về đường dẫn thật nếu là FILE thường nằm trong `root` (chặn symlink & `..`). */
function safeFile(root, ...segments) {
  const target = path.resolve(root, ...segments);
  if (target !== root && !target.startsWith(root + path.sep)) return null;
  let st;
  try {
    st = fs.lstatSync(target);
  } catch {
    return null;
  }
  return st.isFile() && !st.isSymbolicLink() ? { file: target, size: st.size } : null;
}

function safeDir(root, ...segments) {
  const target = path.resolve(root, ...segments);
  if (target !== root && !target.startsWith(root + path.sep)) return null;
  try {
    const st = fs.lstatSync(target);
    return st.isDirectory() && !st.isSymbolicLink() ? target : null;
  } catch {
    return null;
  }
}

function git(cwd, args, timeout = 180_000) {
  return execFileSync('git', ['-c', 'core.quotepath=off', '-c', 'core.symlinks=false', ...args], {
    cwd,
    encoding: 'utf8',
    timeout,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_LFS_SKIP_SMUDGE: '1' },
  });
}

/** Clone không tải blob thừa nhưng vẫn giữ lịch sử để lấy ngày đăng chương. */
function cloneSource(source, workDir) {
  const url = `${GIT_BASE}${source.repo}${GIT_BASE.startsWith('http') ? '.git' : ''}`;
  const dir = path.join(workDir, source.id);
  git(workDir, ['clone', '--quiet', '--filter=blob:none', '--no-checkout', '--', url, dir]);
  let commit = '';
  for (const candidate of [`origin/${source.ref}`, source.ref]) {
    try {
      commit = git(dir, ['rev-parse', '--verify', '--quiet', `${candidate}^{commit}`]).trim();
      if (commit) break;
    } catch {
      /* thử ứng viên tiếp theo */
    }
  }
  if (!commit) throw new Error(`không tìm thấy nhánh/tag/commit "${source.ref}"`);
  git(dir, ['checkout', '--quiet', '--detach', commit]);
  return { dir, commit };
}

function firstCommitDate(repoDir, relFile) {
  try {
    // Không dùng --follow: dò đổi tên cần tải blob, còn so sánh cây thì clone blob:none vẫn đủ
    const out = git(repoDir, ['log', '--diff-filter=A', '--format=%cs', '--', relFile], 60_000);
    return out.trim().split('\n').filter(Boolean).pop() || '';
  } catch {
    return '';
  }
}

function loadConfig() {
  if (!fs.existsSync(CONFIG_PATH)) return [];
  const raw = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
  const list = Array.isArray(raw.sources) ? raw.sources : [];
  const seenIds = new Set();
  const sources = [];
  for (const s of list) {
    const id = String(s.id || '');
    if (!SLUG_RE.test(id) || seenIds.has(id)) {
      warn(`Bỏ qua nguồn có "id" không hợp lệ hoặc trùng: ${JSON.stringify(s.id)}`);
      continue;
    }
    seenIds.add(id);
    if (s.enabled === false) {
      log(`Nguồn "${id}" đang tắt (enabled: false).`);
      continue;
    }
    const repo = String(s.repo || '');
    const ref = String(s.ref || 'main');
    const storiesPath = String(s.path ?? 'truyen').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
    const segments = storiesPath ? storiesPath.split('/') : [];
    if (!REPO_RE.test(repo) || repo.includes('..')) {
      warn(`Nguồn "${id}": "repo" phải có dạng chu-repo/ten-repo.`);
      continue;
    }
    if (!REF_RE.test(ref) || ref.includes('..')) {
      warn(`Nguồn "${id}": "ref" không hợp lệ.`);
      continue;
    }
    if (segments.some((seg) => seg === '.' || seg === '..' || !PATH_SEGMENT_RE.test(seg))) {
      warn(`Nguồn "${id}": "path" không hợp lệ.`);
      continue;
    }
    sources.push({
      id,
      repo,
      ref,
      segments,
      featured: s.featured === true,
      allowedSlugs: Array.isArray(s.stories) ? new Set(s.stories.map(String)) : null,
    });
  }
  return sources;
}

function ownSlugs() {
  const slugs = new Set();
  if (!fs.existsSync(OWN_STORIES_DIR)) return slugs;
  for (const entry of fs.readdirSync(OWN_STORIES_DIR, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    slugs.add(entry.name);
    try {
      const meta = JSON.parse(
        fs.readFileSync(path.join(OWN_STORIES_DIR, entry.name, 'story.json'), 'utf8')
      );
      if (meta.slug) slugs.add(meta.slug);
      if (meta.museSlug) slugs.add(meta.museSlug);
    } catch {
      /* thư mục không có story.json */
    }
  }
  return slugs;
}

function parseChapter(raw, fileName) {
  const text = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  // Chỉ chấp nhận frontmatter YAML thuần (`---` trơn), từ chối `---js`, `---coffee`...
  if (/^---[^\S\n]*\S/.test(text)) throw new Error('chỉ chấp nhận frontmatter YAML bắt đầu bằng dòng "---"');
  const parsed = matter(text, MATTER_OPTIONS);
  const data = parsed.data && typeof parsed.data === 'object' ? parsed.data : {};
  let body = parsed.content;

  let title = cleanText(data.title, LIMITS.title);
  // Cho phép ghi tiêu đề bằng dòng `# Chương 1: ...` đầu file thay vì frontmatter
  const h1 = /^\s*#\s+(.+)\n?/.exec(body);
  if (h1) {
    if (!title) title = cleanText(h1[1], LIMITS.title);
    body = body.slice(h1[0].length);
  }

  const m = CHAPTER_FILE_RE.exec(fileName);
  const number = Number(data.number ?? (m ? m[2] : NaN));
  if (!Number.isInteger(number) || number < 0 || number > 100000) {
    throw new Error('thiếu số chương hợp lệ (đặt tên file dạng c001.md hoặc ghi "number:" trong frontmatter)');
  }
  const arcNumber = m && m[1] ? Number(m[1]) : null;
  const arc = SLUG_RE.test(String(data.arc || ''))
    ? String(data.arc)
    : arcNumber
      ? `quyen-${arcNumber}`
      : '';

  return {
    number,
    title: title || `Chương ${number}`,
    arc,
    publishedAt: cleanDate(data.publishedAt),
    summary: cleanText(data.summary, 500),
    body: body.trim(),
  };
}

async function processStory(source, repo, storyDir, storyFolderName, reservedSlugs, guestSlugs) {
  const metaInfo = safeFile(storyDir, 'story.json');
  if (!metaInfo) return;
  if (metaInfo.size > LIMITS.storyJsonBytes) throw new Error('story.json quá lớn');
  const meta = JSON.parse(fs.readFileSync(metaInfo.file, 'utf8').replace(/^\uFEFF/, ''));

  const slug = String(meta.slug || storyFolderName).trim();
  if (!SLUG_RE.test(slug) || slug.length > 60) {
    throw new Error(`slug "${slug}" không hợp lệ (chỉ a-z, 0-9 và dấu gạch ngang, vd. "ten-truyen")`);
  }
  if (source.allowedSlugs && !source.allowedSlugs.has(slug)) {
    log(`Bỏ qua "${slug}" vì không nằm trong danh sách "stories" của nguồn "${source.id}".`);
    return;
  }
  if (reservedSlugs.has(slug)) throw new Error(`slug "${slug}" trùng với truyện của chủ web — hãy đổi slug`);
  if (guestSlugs.has(slug)) throw new Error(`slug "${slug}" trùng với truyện khách mời khác`);

  const title = cleanText(meta.title, LIMITS.title);
  const author = cleanText(meta.author, LIMITS.author);
  if (!title || !author) throw new Error('story.json bắt buộc có "title" và "author"');

  const arcs = (Array.isArray(meta.arcs) ? meta.arcs : [])
    .slice(0, LIMITS.arcs)
    .map((a, i) => ({
      id: SLUG_RE.test(String(a?.id || '')) ? String(a.id) : `quyen-${i + 1}`,
      number: Number.isInteger(a?.number) ? a.number : i + 1,
      title: cleanText(a?.title, LIMITS.title) || `Quyển ${i + 1}`,
    }));

  // ---- Chương ----
  const chaptersDir = safeDir(storyDir, 'chapters');
  if (!chaptersDir) throw new Error('thiếu thư mục chapters/');
  const files = fs
    .readdirSync(chaptersDir)
    .filter((f) => f.toLowerCase().endsWith('.md'))
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  if (files.length > LIMITS.chaptersPerStory) throw new Error(`quá ${LIMITS.chaptersPerStory} chương`);

  const outDir = path.join(GUEST_DIR, slug);
  const outChapters = path.join(outDir, 'chapters');
  fs.mkdirSync(outChapters, { recursive: true });

  const usedNumbers = new Set();
  const today = new Date().toISOString().slice(0, 10);
  let count = 0;
  for (const file of files) {
    const info = safeFile(chaptersDir, file);
    if (!info) continue;
    if (info.size > LIMITS.chapterBytes) {
      warn(`${slug}/${file}: file quá lớn (> ${LIMITS.chapterBytes / 1024} KB), bỏ qua.`);
      continue;
    }
    let ch;
    try {
      ch = parseChapter(fs.readFileSync(info.file, 'utf8'), file);
    } catch (err) {
      warn(`${slug}/${file}: ${err.message}, bỏ qua.`);
      continue;
    }
    if (usedNumbers.has(ch.number)) {
      warn(`${slug}/${file}: trùng số chương ${ch.number}, bỏ qua.`);
      continue;
    }
    if (!ch.body) {
      warn(`${slug}/${file}: chương rỗng, bỏ qua.`);
      continue;
    }
    usedNumbers.add(ch.number);
    const relFile = path.relative(repo.dir, info.file).split(path.sep).join('/');
    const publishedAt = ch.publishedAt || firstCommitDate(repo.dir, relFile) || today;
    const fm = [
      '---',
      `number: ${ch.number}`,
      `title: ${JSON.stringify(ch.title)}`,
      ...(ch.arc ? [`arc: ${JSON.stringify(ch.arc)}`] : []),
      `publishedAt: ${JSON.stringify(publishedAt)}`,
      ...(ch.summary ? [`summary: ${JSON.stringify(ch.summary)}`] : []),
      '---',
      '',
    ].join('\n');
    fs.writeFileSync(path.join(outChapters, `${String(ch.number).padStart(5, '0')}.md`), `${fm}${ch.body}\n`, 'utf8');
    count += 1;
  }
  if (count === 0) {
    fs.rmSync(outDir, { recursive: true, force: true });
    throw new Error('không có chương hợp lệ nào');
  }

  // ---- Ảnh bìa ----
  let cover = '';
  const coverName = typeof meta.cover === 'string' ? meta.cover.replace(/\\/g, '/') : '';
  if (coverName) {
    const segs = coverName.split('/');
    const coverInfo =
      COVER_EXT_RE.test(coverName) && !segs.includes('..') ? safeFile(storyDir, ...segs) : null;
    if (!coverInfo) {
      warn(`${slug}: không đọc được ảnh bìa "${coverName}" (cần png/jpg/webp nằm trong thư mục truyện).`);
    } else if (coverInfo.size > LIMITS.coverBytes) {
      warn(`${slug}: ảnh bìa quá lớn (> 10 MB), bỏ qua.`);
    } else {
      try {
        fs.mkdirSync(GUEST_COVER_DIR, { recursive: true });
        await sharp(coverInfo.file, { limitInputPixels: 60_000_000 })
          .rotate()
          .resize(600, 900, { fit: 'cover' })
          .flatten({ background: '#1c1917' })
          .jpeg({ quality: 85, mozjpeg: true })
          .toFile(path.join(GUEST_COVER_DIR, `${slug}.jpg`));
        cover = `covers/guest/${slug}.jpg`;
      } catch (err) {
        warn(`${slug}: ảnh bìa lỗi (${err.message}), bỏ qua.`);
      }
    }
  }

  const status = STATUSES.has(meta.status) ? meta.status : 'ongoing';
  const cleanMeta = {
    slug,
    title,
    subtitle: cleanText(meta.subtitle, LIMITS.subtitle),
    author,
    cover,
    status,
    genres: cleanList(meta.genres, LIMITS.genres),
    tags: cleanList(meta.tags, LIMITS.tags),
    featured: source.featured,
    defaultVoice: 'web-speech',
    updatedAt: cleanDate(meta.updatedAt) || today,
    synopsis: cleanText(meta.synopsis, LIMITS.synopsis),
    arcs: arcs.length ? arcs : [{ id: 'quyen-1', number: 1, title: 'Quyển 1' }],
    guest: { sourceId: source.id, repo: source.repo, commit: repo.commit },
  };
  fs.writeFileSync(path.join(outDir, 'story.json'), JSON.stringify(cleanMeta, null, 2), 'utf8');
  guestSlugs.add(slug);
  log(`"${source.id}" → ${slug}: ${count} chương (commit ${repo.commit.slice(0, 7)}).`);
}

async function main() {
  fs.rmSync(GUEST_DIR, { recursive: true, force: true });
  fs.rmSync(GUEST_COVER_DIR, { recursive: true, force: true });
  fs.mkdirSync(GUEST_DIR, { recursive: true });

  const sources = loadConfig();
  if (sources.length === 0) {
    log('Không có nguồn khách mời nào đang bật.');
    return;
  }

  const reservedSlugs = ownSlugs();
  const guestSlugs = new Set();
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'truyen-hub-guest-'));

  try {
    for (const source of sources) {
      let repo;
      try {
        repo = cloneSource(source, workDir);
      } catch (err) {
        const lines = String(err.stderr || err.message || err).trim().split('\n');
        const detail = (lines.find((l) => /fatal|error/i.test(l)) || lines[0] || '').trim();
        warn(`Không tải được repo "${source.repo}" (${source.ref}) của nguồn "${source.id}": ${detail}`);
        continue;
      }
      const root = source.segments.length ? safeDir(repo.dir, ...source.segments) : repo.dir;
      if (!root) {
        warn(`Nguồn "${source.id}": không thấy thư mục "${source.segments.join('/')}" trong repo.`);
        continue;
      }
      const storyFolders = fs
        .readdirSync(root, { withFileTypes: true })
        .filter((e) => e.isDirectory() && !e.name.startsWith('.'))
        .map((e) => e.name)
        .slice(0, LIMITS.storiesPerSource);
      for (const folder of storyFolders) {
        const storyDir = safeDir(root, folder);
        if (!storyDir) continue;
        try {
          await processStory(source, repo, storyDir, folder, reservedSlugs, guestSlugs);
        } catch (err) {
          warn(`Nguồn "${source.id}", truyện "${folder}": ${err.message}`);
        }
      }
    }
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }

  log(`Xong: ${guestSlugs.size} truyện khách mời, ${warningCount} cảnh báo.`);
}

await main();
