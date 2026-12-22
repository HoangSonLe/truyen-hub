// Chạy sau `vite build`: sinh trang HTML tĩnh cho trang chủ, từng truyện, từng chương và trang phác họa,
// kèm sitemap.xml và 404.html.
//
// Google không đọc phần sau dấu # của URL và gần như bỏ qua trang rỗng chờ JS, nên mỗi link cần sẵn
// một file index.html có tiêu đề, mô tả, canonical, Open Graph, JSON-LD và nội dung chữ của trang đó.
// Nội dung nằm trong <div class="prerendered"> bên trong #root: có JS thì CSS ẩn nó đi và React vẽ trang như cũ.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE_BASE, SITE_URL } from './site-url.mjs';
import {
  HOME_DESCRIPTION,
  HOME_TITLE,
  SITE_NAME,
  SKETCH_GROUP_LABELS,
  chapterDescription,
  chapterPath,
  chapterTitle,
  clip,
  sketchDescription,
  sketchPath,
  sketchTitle,
  storyDescription,
  storyPath,
  storyTitle,
} from '../src/lib/site-meta.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');

// Giống formatStatusLabel trong src/lib/format.ts
const STATUS_LABELS = { completed: 'Hoàn thành', hiatus: 'Tạm ngưng' };
const statusLabel = (status) => STATUS_LABELS[status] || 'Đang ra';

const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(DIST, rel), 'utf8'));
const exists = (rel) => fs.existsSync(path.join(DIST, rel));

const esc = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** Đường dẫn route hoặc file trong dist → link trong trang, vd. /truyen-hub/truyen/tan-tro/ */
const href = (routePath) => SITE_BASE + routePath.replace(/^\/+/, '');
/** Đường dẫn route hoặc file trong dist → URL tuyệt đối (canonical, og:image, sitemap) */
const absolute = (relPath) => SITE_URL + relPath.replace(/^\/+/, '');

const formatDate = (iso) => {
  const [y, m, d] = String(iso || '').split('-');
  return d ? `${d}/${m}/${y}` : iso || '';
};
const isDate = (value) => /^\d{4}-\d{2}-\d{2}/.test(String(value || ''));

// ---------- Khung trang từ dist/index.html ----------

const template = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
const TITLE_RE = /<title>[^<]*<\/title>/;
const DESCRIPTION_RE = /<meta name="description" content="[^"]*"\s*\/?>/;
const ROOT_TAG = '<div id="root"></div>';
for (const [label, found] of [
  ['<title>', TITLE_RE.test(template)],
  ['<meta name="description" content="…" /> (viết trên 1 dòng)', DESCRIPTION_RE.test(template)],
  [ROOT_TAG, template.includes(ROOT_TAG)],
]) {
  if (!found) throw new Error(`[prerender] dist/index.html không có ${label} — kiểm tra lại index.html`);
}

const jsonLdTag = (data) =>
  `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', ...data }).replace(/</g, '\\u003c')}</script>`;

function renderPage({ routePath, title, description, ogType = 'website', image, jsonLd = [], body = '', noindex = false }) {
  const url = absolute(routePath);
  const head = noindex
    ? [`<meta name="description" content="${esc(description)}" />`, '<meta name="robots" content="noindex" />']
    : [
        `<meta name="description" content="${esc(description)}" />`,
        `<link rel="canonical" href="${esc(url)}" />`,
        `<meta property="og:site_name" content="${esc(SITE_NAME)}" />`,
        '<meta property="og:locale" content="vi_VN" />',
        `<meta property="og:type" content="${ogType}" />`,
        `<meta property="og:title" content="${esc(title)}" />`,
        `<meta property="og:description" content="${esc(description)}" />`,
        `<meta property="og:url" content="${esc(url)}" />`,
        ...(image ? [`<meta property="og:image" content="${esc(absolute(image))}" />`] : []),
        '<meta name="twitter:card" content="summary" />',
        ...jsonLd.map(jsonLdTag),
      ];
  // Dùng hàm thay thế để ký tự $ trong nội dung không bị hiểu là mẫu thay thế của String.replace
  return template
    .replace(TITLE_RE, () => `<title>${esc(title)}</title>`)
    .replace(DESCRIPTION_RE, () => head.join('\n    '))
    .replace(ROOT_TAG, () => `<div id="root"><div class="prerendered">\n${body}\n</div></div>`);
}

let pageCount = 0;
function writePage(routePath, html) {
  const file = path.join(DIST, ...routePath.split('/').filter(Boolean), 'index.html');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
  pageCount++;
}

const sitemap = [];
const addToSitemap = (routePath, lastmod) => sitemap.push({ loc: absolute(routePath), lastmod: isDate(lastmod) ? lastmod.slice(0, 10) : '' });

const lines = (...parts) => parts.flat().filter(Boolean).join('\n');

function breadcrumbs(items) {
  const trail = items.map((item, i) =>
    i === items.length - 1 ? esc(item.name) : `<a href="${href(item.path)}">${esc(item.name)}</a>`
  );
  return `<nav aria-label="Đường dẫn">${trail.join(' › ')}</nav>`;
}

const breadcrumbLd = (items) => ({
  '@type': 'BreadcrumbList',
  itemListElement: items.map((item, i) => ({
    '@type': 'ListItem',
    position: i + 1,
    name: item.name,
    item: absolute(item.path),
  })),
});

const authorLd = (name) => (name ? { '@type': 'Person', name } : undefined);

// ---------- Trang chủ ----------

const catalog = readJson('data/catalog.json');
const stories = catalog.stories;
const HOME_CRUMB = { name: SITE_NAME, path: '/' };

writePage(
  '/',
  renderPage({
    routePath: '/',
    title: HOME_TITLE,
    description: HOME_DESCRIPTION,
    jsonLd: [{ '@type': 'WebSite', name: SITE_NAME, url: SITE_URL, inLanguage: 'vi', description: HOME_DESCRIPTION }],
    body: lines(
      `<h1>${esc(HOME_TITLE)}</h1>`,
      `<p>${esc(HOME_DESCRIPTION)}</p>`,
      stories.map((s) =>
        lines(
          '<article>',
          `<h2><a href="${href(storyPath(s.slug))}">${esc(s.title)}</a></h2>`,
          `<p>${esc(`${s.author} · ${statusLabel(s.status)} · ${s.chapterCount} chương`)}</p>`,
          `<p>${esc(clip(s.synopsis, 320))}</p>`,
          '</article>'
        )
      )
    ),
  })
);
addToSitemap(
  '/',
  stories.map((s) => s.updatedAt).filter(isDate).sort().at(-1)
);

// ---------- Truyện, chương, phác họa ----------

function volumeLabel(id, story) {
  const arc = story.arcs.find((a) => a.id === id);
  if (arc) return arc.title;
  const m = /^quyen-(\d+)$/.exec(id);
  if (m) return `Quyển ${m[1]}`;
  return id === 'chung' ? 'Thiết kế chung' : id;
}

function paragraphHtml(p) {
  // p.html đã được lọc bằng sanitize-html lúc content:build (chỉ còn thẻ định dạng chữ)
  if (p.type === 'scene-break') return '<hr />';
  if (p.type === 'quote') return `<blockquote>${p.html}</blockquote>`;
  return `<p>${p.html}</p>`;
}

for (const summary of stories) {
  const story = readJson(`data/stories/${summary.slug}.json`);
  const storyRoute = storyPath(story.slug);
  const storyCrumb = { name: story.title, path: storyRoute };
  const bookLd = { '@type': 'Book', name: story.title, url: absolute(storyRoute) };
  const firstChapter = story.chapters[0];
  const ownsSketch = story.sketchSlug === story.slug && exists(`phac-hoa/${story.slug}/gallery.json`);

  const info = [
    ['Tác giả', story.author],
    ['Thể loại', story.genres.join(', ')],
    ['Tình trạng', statusLabel(story.status)],
    ['Số chương', String(story.chapterCount)],
    ['Cập nhật', formatDate(story.updatedAt)],
  ].filter(([, value]) => value);

  writePage(
    storyRoute,
    renderPage({
      routePath: storyRoute,
      title: storyTitle(story),
      description: storyDescription(story),
      ogType: 'book',
      image: story.cover,
      jsonLd: [
        {
          ...bookLd,
          alternativeHeadline: story.subtitle || undefined,
          image: story.cover ? absolute(story.cover) : undefined,
          author: authorLd(story.author),
          description: clip(story.synopsis, 500),
          genre: story.genres,
          keywords: story.tags.join(', ') || undefined,
          inLanguage: 'vi',
          bookFormat: 'https://schema.org/EBook',
          dateModified: isDate(story.updatedAt) ? story.updatedAt : undefined,
        },
        breadcrumbLd([HOME_CRUMB, storyCrumb]),
      ],
      body: lines(
        breadcrumbs([HOME_CRUMB, storyCrumb]),
        story.cover && `<img src="${href(story.cover)}" alt="${esc(story.title)}" width="192" />`,
        `<h1>${esc(story.title)}</h1>`,
        story.subtitle && `<p><em>${esc(story.subtitle)}</em></p>`,
        `<dl>${info.map(([label, value]) => `<dt>${esc(label)}</dt><dd>${esc(value)}</dd>`).join('')}</dl>`,
        firstChapter &&
          `<p><a href="${href(chapterPath(story.slug, firstChapter.number))}">Đọc từ đầu: ${esc(firstChapter.title)}</a></p>`,
        story.sketchSlug && `<p><a href="${href(sketchPath(story.sketchSlug))}">Phác họa nhân vật, bối cảnh, vật phẩm</a></p>`,
        '<h2>Văn án</h2>',
        story.synopsis
          .split(/\n\s*\n/)
          .map((para) => para.trim())
          .filter(Boolean)
          .map((para) => `<p>${esc(para)}</p>`),
        `<h2>Danh sách chương (${story.chapterCount})</h2>`,
        story.chapters.length
          ? `<ul>${story.chapters
              .map((ch) => `<li><a href="${href(chapterPath(story.slug, ch.number))}">${esc(ch.title)}</a></li>`)
              .join('')}</ul>`
          : '<p>Truyện đang chuẩn bị phát hành chương đầu tiên.</p>'
      ),
    })
  );
  addToSitemap(storyRoute, story.updatedAt);

  for (const meta of story.chapters) {
    const chapter = readJson(`data/chapters/${story.slug}/${meta.number}.json`);
    const route = chapterPath(story.slug, chapter.number);
    const crumbs = [HOME_CRUMB, storyCrumb, { name: chapter.title, path: route }];
    const arcTitle = story.arcs.find((a) => a.id === chapter.arc)?.title;
    const neighbor = (ref, label) =>
      ref && `<a href="${href(chapterPath(story.slug, ref.number))}" rel="${label === 'Chương trước' ? 'prev' : 'next'}">${label}: ${esc(ref.title)}</a>`;

    writePage(
      route,
      renderPage({
        routePath: route,
        title: chapterTitle(chapter),
        description: chapterDescription(chapter),
        ogType: 'article',
        image: chapter.storyCover || story.cover,
        jsonLd: [
          {
            '@type': 'Chapter',
            name: chapter.title,
            url: absolute(route),
            position: chapter.number,
            author: authorLd(story.author),
            datePublished: isDate(chapter.publishedAt) ? chapter.publishedAt : undefined,
            inLanguage: 'vi',
            isPartOf: bookLd,
          },
          breadcrumbLd(crumbs),
        ],
        body: lines(
          breadcrumbs(crumbs),
          '<article>',
          arcTitle && `<p>${esc(arcTitle)}</p>`,
          `<h1>${esc(chapter.title)}</h1>`,
          `<p>${esc(
            [story.author, formatDate(chapter.publishedAt), `${chapter.wordCount.toLocaleString('vi-VN')} chữ`]
              .filter(Boolean)
              .join(' · ')
          )}</p>`,
          chapter.timeline && `<p><em>${esc(chapter.timeline)}</em></p>`,
          chapter.paragraphs.map(paragraphHtml),
          '</article>',
          `<nav aria-label="Chuyển chương"><p>${[
            neighbor(chapter.prevChapter, 'Chương trước'),
            `<a href="${href(storyRoute)}">Mục lục ${esc(story.title)}</a>`,
            neighbor(chapter.nextChapter, 'Chương sau'),
          ]
            .filter(Boolean)
            .join(' · ')}</p></nav>`
        ),
      })
    );
    addToSitemap(route, chapter.publishedAt);
  }

  if (ownsSketch) {
    const gallery = readJson(`phac-hoa/${story.slug}/gallery.json`);
    const route = sketchPath(story.slug);
    const crumbs = [HOME_CRUMB, storyCrumb, { name: 'Phác họa', path: route }];
    writePage(
      route,
      renderPage({
        routePath: route,
        title: sketchTitle(story.title),
        description: sketchDescription(story.title, gallery),
        image: story.cover,
        jsonLd: [breadcrumbLd(crumbs)],
        body: lines(
          breadcrumbs(crumbs),
          `<h1>Phác họa — ${esc(story.title)}</h1>`,
          '<p>Hình dung nhân vật, bối cảnh và vật phẩm trong truyện. Ảnh có thể hé lộ tình tiết các chương sau.</p>',
          gallery.volumes.map((volume) =>
            lines(
              `<h2>${esc(volumeLabel(volume.id, story))}</h2>`,
              volume.groups.map((group) =>
                lines(
                  `<h3>${esc(SKETCH_GROUP_LABELS[group.id] ?? group.id)}</h3>`,
                  group.items.map((item) =>
                    lines(
                      '<figure>',
                      item.images.map(
                        (img) =>
                          `<img src="${href(img.src)}" width="${img.width}" height="${img.height}" alt="${esc(item.name)}" loading="lazy" decoding="async" />`
                      ),
                      `<figcaption><strong>${esc(item.name)}</strong>${item.desc ? ` — ${esc(item.desc)}` : ''}</figcaption>`,
                      '</figure>'
                    )
                  )
                )
              )
            )
          )
        ),
      })
    );
    addToSitemap(route);
  }
}

// ---------- 404.html, sitemap.xml ----------

// GitHub Pages trả 404.html cho mọi đường dẫn không có file; app vẫn chạy và tự định tuyến phía trình duyệt
fs.writeFileSync(
  path.join(DIST, '404.html'),
  renderPage({ routePath: '/', title: HOME_TITLE, description: HOME_DESCRIPTION, noindex: true })
);

fs.writeFileSync(
  path.join(DIST, 'sitemap.xml'),
  [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...sitemap.map(
      ({ loc, lastmod }) => `  <url><loc>${esc(loc)}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}</url>`
    ),
    '</urlset>',
    '',
  ].join('\n')
);

console.log(`[prerender] ${pageCount} trang tĩnh, sitemap.xml (${sitemap.length} URL), 404.html — ${SITE_URL}`);
