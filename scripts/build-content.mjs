import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import { marked } from 'marked';
import sanitizeHtml from 'sanitize-html';
import sharp from 'sharp';

const ROOT_DIR = process.cwd();
const CONTENT_DIR = path.join(ROOT_DIR, 'content', 'stories');
// Truyện khách mời do scripts/fetch-guest-stories.mjs tải về (không commit)
const GUEST_CONTENT_DIR = path.join(ROOT_DIR, 'content', 'guest');

// Chỉ giữ thẻ định dạng văn bản; bỏ script, ảnh, link, iframe, thuộc tính on*... (chống XSS)
const SANITIZE_OPTIONS = {
  allowedTags: [
    'p', 'br', 'em', 'strong', 'b', 'i', 'u', 's', 'del', 'sub', 'sup', 'mark', 'small',
    'code', 'blockquote', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'ul', 'ol', 'li',
  ],
  allowedAttributes: {},
  disallowedTagsMode: 'discard',
};

function cleanHtml(html) {
  return sanitizeHtml(html, SANITIZE_OPTIONS);
}

// gray-matter mặc định `eval` frontmatter dạng `---js`; khóa lại để nội dung không thể chạy mã lúc build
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
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const OUTPUT_DATA_DIR = path.join(PUBLIC_DIR, 'data');
const AUDIO_DIR = path.join(PUBLIC_DIR, 'audio');

// Ảnh "Ủng hộ tác giả": thả ảnh gốc vào content/donate/, build tự thu nhỏ ra public/donate/
const DONATE_SOURCE_DIR = path.join(ROOT_DIR, 'content', 'donate');
const DONATE_OUTPUT_DIR = path.join(PUBLIC_DIR, 'donate');
const DONATE_IMAGE_EXT = /\.(png|jpe?g|webp|avif|gif)$/i;
// Đủ lớn để mã QR nhỏ trong ảnh vẫn quét được khi phóng to, đủ nhẹ để tải nhanh
const DONATE_MAX_SIZE = 1600;

const VOICE_LABELS = {
  'vi-VN-NamMinhNeural': 'Nam Minh (AI Neural)',
  'vi-VN-HoaiMyNeural': 'Hoài My (AI Neural)',
};

marked.setOptions({
  gfm: true,
  breaks: false,
});

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function emptyDir(dir) {
  if (fs.existsSync(dir)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  fs.mkdirSync(dir, { recursive: true });
}

function stripInlineMarkdown(text) {
  return text
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/\*(.+?)\*/g, '$1')
    .replace(/_(.+?)_/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/~~(.+?)~~/g, '$1')
    .replace(/^>\s?/gm, '')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function countWords(text) {
  const cleaned = text.trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).length;
}

function parseParagraphs(markdownBody) {
  const rawBlocks = markdownBody
    .replace(/\r\n/g, '\n')
    .split(/\n\s*\n+/)
    .map((block) => block.trim())
    .filter(Boolean);

  return rawBlocks.map((block, index) => {
    if (/^(?:(?:-\s*){3,}|(?:\*\s*){3,}|(?:_\s*){3,})$/.test(block)) {
      return {
        index,
        type: 'scene-break',
        plainText: '',
        html: '',
      };
    }

    let type = 'narrative';
    if (
      block.startsWith('—') ||
      block.startsWith('–') ||
      block.startsWith('- ') ||
      block.startsWith('“') ||
      block.startsWith('"') ||
      block.startsWith('«')
    ) {
      type = 'dialogue';
    } else if (block.startsWith('>')) {
      type = 'quote';
    } else if (block.startsWith('#')) {
      type = 'heading';
    }

    const plainText = stripInlineMarkdown(block);
    let rendered;
    if (type === 'quote') {
      const subParas = [];
      let cur = [];
      for (const rawLine of block.split('\n')) {
        const cleaned = rawLine.replace(/^>\s?/, '').trim();
        if (!cleaned) {
          if (cur.length) {
            subParas.push(cur.join(' '));
            cur = [];
          }
        } else {
          cur.push(cleaned);
        }
      }
      if (cur.length) subParas.push(cur.join(' '));
      rendered = subParas
        .map((sp) => `<p>${marked.parseInline(sp)}</p>`)
        .join('');
    } else if (type === 'heading') {
      rendered = marked.parse(block);
    } else {
      rendered = marked.parseInline(block.replace(/\n+/g, ' '));
    }

    return {
      index,
      type,
      plainText,
      html: cleanHtml(typeof rendered === 'string' ? rendered.trim() : plainText),
    };
  })
    // Đoạn chỉ gồm HTML bị lọc sạch (vd. <script>) thì bỏ hẳn, rồi đánh số lại
    .filter((p) => p.type === 'scene-break' || p.html.trim() !== '')
    .map((p, index) => ({ ...p, index }));
}

function discoverAudioTracks(slug, chapterNumber, customAudioFile) {
  const tracks = [];
  const padded = String(chapterNumber).padStart(3, '0');
  const storyAudioDir = path.join(AUDIO_DIR, slug);

  if (fs.existsSync(storyAudioDir)) {
    const files = fs.readdirSync(storyAudioDir);
    const prefix = `ch-${padded}-`;
    for (const file of files) {
      if (file.startsWith(prefix) && file.endsWith('.mp3')) {
        const voiceId = file.slice(prefix.length, -4);
        const timingsFile = `ch-${padded}-${voiceId}.timings.json`;
        const hasTimings = fs.existsSync(path.join(storyAudioDir, timingsFile));
        tracks.push({
          id: voiceId,
          label: VOICE_LABELS[voiceId] || `${voiceId} (AI)`,
          engine: 'neural-mp3',
          voiceId,
          audioUrl: `audio/${slug}/${file}`,
          timingsUrl: hasTimings ? `audio/${slug}/${timingsFile}` : null,
        });
      }
    }
  }

  // Sort preferred Vietnamese voices first
  tracks.sort((a, b) => {
    const order = ['vi-VN-NamMinhNeural', 'vi-VN-HoaiMyNeural'];
    const ia = order.indexOf(a.voiceId || '');
    const ib = order.indexOf(b.voiceId || '');
    if (ia === -1 && ib === -1) return a.label.localeCompare(b.label, 'vi');
    if (ia === -1) return 1;
    if (ib === -1) return -1;
    return ia - ib;
  });

  if (customAudioFile) {
    const normalized = customAudioFile.replace(/^\/+/, '');
    const absPath = path.join(PUBLIC_DIR, normalized);
    if (fs.existsSync(absPath)) {
      tracks.unshift({
        id: 'custom',
        label: 'Bản thu âm riêng',
        engine: 'custom-audio',
        voiceId: 'custom',
        audioUrl: normalized,
        timingsUrl: null,
      });
    }
  }

  return tracks;
}

function build() {
  if (!fs.existsSync(CONTENT_DIR)) {
    console.error(`Không tìm thấy thư mục nội dung: ${CONTENT_DIR}`);
    process.exit(1);
  }

  emptyDir(OUTPUT_DATA_DIR);
  const storiesOutDir = path.join(OUTPUT_DATA_DIR, 'stories');
  const chaptersOutDir = path.join(OUTPUT_DATA_DIR, 'chapters');
  ensureDir(storiesOutDir);
  ensureDir(chaptersOutDir);

  const listStoryDirs = (root, isGuest) =>
    fs.existsSync(root)
      ? fs
          .readdirSync(root, { withFileTypes: true })
          .filter((entry) => entry.isDirectory())
          .map((entry) => ({ root, dirName: entry.name, isGuest }))
      : [];
  // Truyện của chủ web đọc trước để luôn thắng khi trùng slug
  const storyDirs = [
    ...listStoryDirs(CONTENT_DIR, false),
    ...listStoryDirs(GUEST_CONTENT_DIR, true),
  ];

  const catalogStories = [];
  const genreSet = new Set();
  const parsedStories = [];
  const storyMap = new Map();

  for (const { root, dirName, isGuest } of storyDirs) {
    const storyDir = path.join(root, dirName);
    const metaPath = path.join(storyDir, 'story.json');
    if (!fs.existsSync(metaPath)) continue;

    const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    const slug = meta.slug || dirName;

    // `"hidden": true` trong story.json: tạm ẩn khỏi web (không xuất dữ liệu), chương vẫn được đồng bộ
    if (meta.hidden) {
      console.log(`[content:build] Ẩn truyện "${slug}" (hidden)`);
      continue;
    }
    if (storyMap.has(slug)) {
      console.warn(`[content:build] Bỏ qua truyện trùng slug "${slug}" (${path.relative(ROOT_DIR, storyDir)})`);
      continue;
    }
    if (isGuest) {
      // Khách mời không được liên kết sang truyện khác hay tự gắn nhãn phiên bản
      delete meta.museSlug;
      delete meta.originalSlug;
      delete meta.editionLabel;
      meta.guest = true;
    } else {
      delete meta.guest;
    }

    for (const g of meta.genres || []) {
      genreSet.add(g);
    }

    // Read Chapters
    const chaptersDir = path.join(storyDir, 'chapters');
    const chapterFiles = fs.existsSync(chaptersDir)
      ? fs.readdirSync(chaptersDir).filter((f) => f.endsWith('.md'))
      : [];

    const rawChapters = [];
    for (const file of chapterFiles) {
      const raw = fs.readFileSync(path.join(chaptersDir, file), 'utf8');
      let parsed;
      try {
        parsed = matter(raw, MATTER_OPTIONS);
      } catch (err) {
        console.warn(`[content:build] Bỏ qua ${slug}/${file}: ${err.message}`);
        continue;
      }
      const fallbackNum = parseInt(file, 10);
      const number = Number(parsed.data.number ?? fallbackNum);
      const paragraphs = parseParagraphs(parsed.content);
      const plainFull = paragraphs
        .map((p) => p.plainText)
        .filter(Boolean)
        .join(' ');
      const wordCount = countWords(plainFull);
      const readingMinutes = Math.max(1, Math.round(wordCount / 220));
      const listeningMinutes = Math.max(1, Math.round(wordCount / 165));
      const audioTracks = discoverAudioTracks(
        slug,
        number,
        isGuest ? undefined : parsed.data.audioFile
      );

      rawChapters.push({
        number,
        kind: parsed.data.kind || '',
        title: parsed.data.title || `Chương ${number}`,
        arc: parsed.data.arc || meta.arcs?.[0]?.id || 'quyen-1',
        publishedAt: parsed.data.publishedAt || meta.updatedAt || '2026-12-12',
        timeline: parsed.data.timeline || '',
        summary: parsed.data.summary || '',
        wordCount,
        readingMinutes,
        listeningMinutes,
        hasAiAudio: audioTracks.some((t) => t.engine === 'neural-mp3'),
        audioTracks,
        paragraphs,
        // Mã phiên bản nội dung: sửa chương cũ là đổi rev, vBook thấy link chương mới nên tải lại thay vì dùng cache
        rev: crypto
          .createHash('sha1')
          .update(JSON.stringify([parsed.data.title || '', parsed.data.timeline || '', paragraphs]))
          .digest('hex')
          .slice(0, 8),
      });
    }

    rawChapters.sort((a, b) => a.number - b.number);

    const parsedStory = {
      slug,
      meta,
      rawChapters,
      chapterNumbers: new Set(rawChapters.map((c) => c.number)),
    };
    parsedStories.push(parsedStory);
    storyMap.set(slug, parsedStory);
  }

  for (const { slug, meta, rawChapters } of parsedStories) {
    // Bản liên kết bị ẩn hoặc không tồn tại thì gỡ liên kết, để web không hiện nút chuyển bản
    if (meta.museSlug && !storyMap.has(meta.museSlug)) delete meta.museSlug;
    if (meta.originalSlug && !storyMap.has(meta.originalSlug)) delete meta.originalSlug;

    const museStory = meta.museSlug ? storyMap.get(meta.museSlug) : null;
    const originalStory = meta.originalSlug ? storyMap.get(meta.originalSlug) : null;
    const museChapterNumbers = museStory ? museStory.chapterNumbers : null;
    const originalChapterNumbers = originalStory ? originalStory.chapterNumbers : null;
    const museChapterCount = museStory ? museStory.rawChapters.length : 0;

    // Emit chapter JSON files
    const storyChapterOutDir = path.join(chaptersOutDir, slug);
    ensureDir(storyChapterOutDir);

    rawChapters.forEach((ch, idx) => {
      const prev = idx > 0 ? rawChapters[idx - 1] : null;
      const next = idx < rawChapters.length - 1 ? rawChapters[idx + 1] : null;

      const chapterJson = {
        storySlug: slug,
        storyTitle: meta.title,
        storyCover: meta.cover,
        defaultVoice: meta.defaultVoice || 'vi-VN-NamMinhNeural',
        ...(meta.museSlug ? { museSlug: meta.museSlug } : {}),
        ...(meta.originalSlug ? { originalSlug: meta.originalSlug } : {}),
        ...(meta.editionLabel ? { editionLabel: meta.editionLabel } : {}),
        ...(museChapterNumbers ? { hasMuse: museChapterNumbers.has(ch.number) } : {}),
        ...(originalChapterNumbers
          ? { hasOriginal: originalChapterNumbers.has(ch.number) }
          : {}),
        number: ch.number,
        ...(ch.kind ? { kind: ch.kind } : {}),
        title: ch.title,
        arc: ch.arc,
        publishedAt: ch.publishedAt,
        timeline: ch.timeline,
        summary: ch.summary,
        wordCount: ch.wordCount,
        readingMinutes: ch.readingMinutes,
        listeningMinutes: ch.listeningMinutes,
        audioTracks: ch.audioTracks,
        rev: ch.rev,
        paragraphs: ch.paragraphs,
        prevChapter: prev
          ? { number: prev.number, title: prev.title, ...(prev.kind ? { kind: prev.kind } : {}) }
          : null,
        nextChapter: next
          ? { number: next.number, title: next.title, ...(next.kind ? { kind: next.kind } : {}) }
          : null,
      };

      fs.writeFileSync(
        path.join(storyChapterOutDir, `${ch.number}.json`),
        JSON.stringify(chapterJson),
        'utf8'
      );
    });

    const totalWords = rawChapters.reduce((sum, ch) => sum + ch.wordCount, 0);
    const totalListeningMinutes = rawChapters.reduce(
      (sum, ch) => sum + ch.listeningMinutes,
      0
    );
    const hasAiAudio = rawChapters.some((ch) => ch.hasAiAudio);
    const storyChaptersOnly = rawChapters.filter((ch) => ch.kind !== 'afterword');
    const chapterCount = storyChaptersOnly.length;
    const latestChapter =
      storyChaptersOnly.length > 0
        ? storyChaptersOnly[storyChaptersOnly.length - 1]
        : rawChapters.length > 0
          ? rawChapters[rawChapters.length - 1]
          : null;

    const chapterSummaries = rawChapters.map((ch) => ({
      number: ch.number,
      ...(ch.kind ? { kind: ch.kind } : {}),
      title: ch.title,
      arc: ch.arc,
      publishedAt: ch.publishedAt,
      summary: ch.summary,
      wordCount: ch.wordCount,
      readingMinutes: ch.readingMinutes,
      listeningMinutes: ch.listeningMinutes,
      hasAiAudio: ch.hasAiAudio,
      audioTracks: ch.audioTracks,
      rev: ch.rev,
      ...(museChapterNumbers ? { hasMuse: museChapterNumbers.has(ch.number) } : {}),
      ...(originalChapterNumbers
        ? { hasOriginal: originalChapterNumbers.has(ch.number) }
        : {}),
    }));

    const editionFields = {
      ...(meta.museSlug ? { museSlug: meta.museSlug, museChapterCount } : {}),
      ...(meta.originalSlug ? { originalSlug: meta.originalSlug } : {}),
      ...(meta.editionLabel ? { editionLabel: meta.editionLabel } : {}),
      ...(meta.guest ? { guest: true } : {}),
    };

    // Ảnh phác họa commit sẵn ở public/phac-hoa/<slug>/ (scripts/import-phac-hoa.mjs); bản Muse dùng chung bộ của bản gốc
    const sketchSlug = [slug, meta.originalSlug].find(
      (s) => s && fs.existsSync(path.join(PUBLIC_DIR, 'phac-hoa', s, 'gallery.json'))
    );

    const storyDetail = {
      slug,
      title: meta.title,
      subtitle: meta.subtitle || '',
      author: meta.author || 'Tác giả',
      cover: meta.cover || '',
      status: meta.status || 'ongoing',
      genres: meta.genres || [],
      tags: meta.tags || [],
      featured: Boolean(meta.featured),
      defaultVoice: meta.defaultVoice || 'vi-VN-NamMinhNeural',
      updatedAt: latestChapter?.publishedAt || meta.updatedAt || '2026-12-12',
      synopsis: meta.synopsis || '',
      arcs: meta.arcs || [],
      chapterCount,
      totalWords,
      totalListeningMinutes,
      hasAiAudio,
      ...editionFields,
      ...(sketchSlug ? { sketchSlug } : {}),
      chapters: chapterSummaries,
      lore: [],
    };

    fs.writeFileSync(
      path.join(storiesOutDir, `${slug}.json`),
      JSON.stringify(storyDetail),
      'utf8'
    );

    catalogStories.push({
      slug,
      title: meta.title,
      subtitle: meta.subtitle || '',
      author: meta.author || 'Tác giả',
      cover: meta.cover || '',
      status: meta.status || 'ongoing',
      genres: meta.genres || [],
      tags: meta.tags || [],
      featured: Boolean(meta.featured),
      defaultVoice: meta.defaultVoice || 'vi-VN-NamMinhNeural',
      updatedAt: storyDetail.updatedAt,
      synopsis: meta.synopsis || '',
      chapterCount,
      totalWords,
      totalListeningMinutes,
      hasAiAudio,
      ...editionFields,
      latestChapter: latestChapter
        ? {
            number: latestChapter.number,
            title: latestChapter.title,
            publishedAt: latestChapter.publishedAt,
          }
        : null,
    });
  }

  // Featured first, then newest updated
  catalogStories.sort((a, b) => {
    if (a.featured !== b.featured) return a.featured ? -1 : 1;
    return b.updatedAt.localeCompare(a.updatedAt);
  });

  const catalog = {
    generatedAt: new Date().toISOString(),
    genres: Array.from(genreSet).sort((a, b) => a.localeCompare(b, 'vi')),
    stories: catalogStories,
  };

  fs.writeFileSync(
    path.join(OUTPUT_DATA_DIR, 'catalog.json'),
    JSON.stringify(catalog, null, 2),
    'utf8'
  );

  console.log(
    `[content:build] Đã biên dịch ${catalogStories.length} truyện vào public/data/`
  );
}

async function buildDonateGallery() {
  ensureDir(DONATE_OUTPUT_DIR);
  const sources = fs.existsSync(DONATE_SOURCE_DIR)
    ? fs
        .readdirSync(DONATE_SOURCE_DIR)
        .filter((f) => DONATE_IMAGE_EXT.test(f))
        .sort((a, b) => a.localeCompare(b, 'vi'))
    : [];

  const images = [];
  const keep = new Set();

  for (const file of sources) {
    const srcPath = path.join(DONATE_SOURCE_DIR, file);
    const base = file.replace(DONATE_IMAGE_EXT, '');
    // GIF giữ nguyên để không mất chuyển động; còn lại xuất JPEG cho mọi app ngân hàng đọc được
    const isGif = /\.gif$/i.test(file);
    const outName = isGif ? file : `${base}.jpg`;
    const outPath = path.join(DONATE_OUTPUT_DIR, outName);
    keep.add(outName);

    try {
      const upToDate =
        fs.existsSync(outPath) &&
        fs.statSync(outPath).mtimeMs >= fs.statSync(srcPath).mtimeMs;
      if (!upToDate) {
        if (isGif) {
          fs.copyFileSync(srcPath, outPath);
        } else {
          await sharp(srcPath)
            .rotate()
            .resize(DONATE_MAX_SIZE, DONATE_MAX_SIZE, {
              fit: 'inside',
              withoutEnlargement: true,
            })
            .flatten({ background: '#ffffff' })
            .jpeg({ quality: 88, mozjpeg: true })
            .toFile(outPath);
        }
      }
      const { width, height } = await sharp(outPath).metadata();
      images.push({ src: `donate/${outName}`, width, height });
    } catch (err) {
      console.warn(`[content:build] Bỏ qua ảnh ủng hộ lỗi: ${file} (${err.message})`);
    }
  }

  // Xóa ảnh đã build nhưng không còn ảnh gốc
  for (const file of fs.readdirSync(DONATE_OUTPUT_DIR)) {
    if (!keep.has(file)) fs.rmSync(path.join(DONATE_OUTPUT_DIR, file), { force: true });
  }

  fs.writeFileSync(
    path.join(OUTPUT_DATA_DIR, 'donate.json'),
    JSON.stringify({ images }),
    'utf8'
  );
  console.log(`[content:build] Đã chuẩn bị ${images.length} ảnh ủng hộ vào public/donate/`);
}

build();
await buildDonateGallery();
