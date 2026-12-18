export const SITE_CONFIG = {
  name: 'My Lane',
  tagline: 'Truyện chữ nguyên sang',
  author: 'Lê Hoàng Sơn',
  description: 'Đọc truyện chữ nguyên sang tiếng Việt — gọn, nhẹ, tập trung vào câu chữ.',
  // Kho extension vBook (repo vbook-extensions) — người đọc dán link này vào app
  vbookRepoUrl: 'https://raw.githubusercontent.com/HoangSonLe/vbook-extensions/main/plugin.json',
  // URL Cloudflare Worker đếm lượt đọc (xem worker/README.md). Để trống sẽ tự ẩn lượt đọc.
  viewsApiUrl: (
    import.meta.env.VITE_VIEWS_API_URL || 'https://truyen-hub-views.companywork1801.workers.dev'
  )
    .trim()
    .replace(/\/+$/, ''),
};
