// URL gốc của web, dùng cho base của Vite, link canonical và sitemap.xml.
// Đổi domain (vd. tên miền riêng) thì đặt biến môi trường SITE_URL lúc build, không cần sửa code.
const raw = process.env.SITE_URL || 'https://hoangsonle.github.io/truyen-hub/';

/** Luôn có dấu / ở cuối, vd. https://hoangsonle.github.io/truyen-hub/ */
export const SITE_URL = raw.endsWith('/') ? raw : `${raw}/`;

/** Phần đường dẫn của SITE_URL, vd. /truyen-hub/ */
export const SITE_BASE = new URL(SITE_URL).pathname;
