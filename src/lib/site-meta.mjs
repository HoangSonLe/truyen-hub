// Dùng chung cho web (React) và scripts/prerender.mjs: đường dẫn từng trang, tiêu đề và mô tả cho máy tìm kiếm.
// Sửa định dạng ở đây thì HTML tĩnh lúc build và tiêu đề tab lúc bấm chuyển trang luôn khớp nhau.

export const SITE_NAME = 'My Lane';
export const HOME_TITLE = 'My Lane — Truyện Chữ Nguyên Sang';
export const HOME_DESCRIPTION = 'Đọc truyện chữ nguyên sang tiếng Việt — gọn, nhẹ, tập trung vào câu chữ.';

export const SKETCH_GROUP_LABELS = {
  'nhan-vat': 'Nhân vật',
  'boi-canh': 'Bối cảnh',
  'ban-do': 'Bản đồ',
  'vat-pham': 'Vật phẩm',
  than: 'Thần linh',
  'di-thu': 'Dị thú',
  'dong-phuc': 'Đồng phục',
  'truyen-tranh': 'Truyện tranh',
};

// Đường dẫn trong router (chưa gồm base /truyen-hub/), có dấu / cuối đúng như file index.html tĩnh trên GitHub Pages
export const storyPath = (slug) => `/truyen/${slug}/`;
export const sketchPath = (slug) => `/truyen/${slug}/phac-hoa/`;
export const chapterPath = (slug, number) => `/doc/${slug}/${number}/`;

/** Gộp khoảng trắng và cắt ở ranh giới từ cho vừa thẻ description (~160 ký tự) */
export function clip(text, max = 160) {
  const flat = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,.;:—–-]+$/, '')}…`;
}

export function storyTitle(story) {
  return `${story.title} — Đọc truyện${story.author ? ` của ${story.author}` : ''} | ${SITE_NAME}`;
}

export function storyDescription(story) {
  return clip(story.synopsis || story.subtitle || `Đọc truyện ${story.title} trên ${SITE_NAME}.`);
}

export function chapterTitle(chapter) {
  return `${chapter.title} — ${chapter.storyTitle} | ${SITE_NAME}`;
}

export function chapterDescription(chapter) {
  const lead =
    chapter.summary ||
    chapter.paragraphs
      .filter((p) => p.type !== 'scene-break' && p.type !== 'heading')
      .slice(0, 3)
      .map((p) => p.plainText)
      .join(' ');
  return clip(`${chapter.storyTitle} — ${chapter.title}. ${lead}`);
}

export function sketchTitle(storyName) {
  return `Phác họa ${storyName} — Nhân vật, bối cảnh, vật phẩm | ${SITE_NAME}`;
}

export function sketchDescription(storyName, gallery) {
  const items = gallery.volumes.flatMap((v) => v.groups.flatMap((g) => g.items));
  const images = items.reduce((sum, item) => sum + item.images.length, 0);
  return clip(
    `Ảnh phác họa nhân vật, bối cảnh và vật phẩm trong truyện ${storyName}: ${items.length} mục, ${images} ảnh. Ảnh có thể hé lộ tình tiết các chương sau.`
  );
}
