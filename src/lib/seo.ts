import { useEffect } from 'react';

/** Link tuyệt đối của một trang trong router, vd. '/truyen/tan-tro/' → https://…/truyen-hub/truyen/tan-tro/ */
export function pageUrl(path: string): string {
  return __SITE_URL__ + path.replace(/^\/+/, '');
}

interface PageMeta {
  title: string;
  description: string;
  /** Đường dẫn trong router, vd. storyPath(slug) */
  path: string;
}

/**
 * Giữ tiêu đề tab, mô tả và link canonical đúng với trang đang xem khi chuyển trang trong app.
 * Lần tải đầu đã có sẵn các thẻ này trong HTML tĩnh (scripts/prerender.mjs). Truyền null khi dữ liệu chưa tải xong.
 */
export function usePageMeta(meta: PageMeta | null) {
  const title = meta?.title;
  const description = meta?.description;
  const path = meta?.path;

  useEffect(() => {
    if (title === undefined || description === undefined || path === undefined) return;
    document.title = title;
    document.querySelector('meta[name="description"]')?.setAttribute('content', description);
    let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.append(canonical);
    }
    canonical.href = pageUrl(path);
  }, [title, description, path]);
}
