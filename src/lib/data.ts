import type {
  AudioTimingManifest,
  CatalogData,
  ChapterDetail,
  DonateGallery,
  SketchGallery,
  StoryDetail,
} from '../types/novel';

const catalogCache = { data: null as CatalogData | null };
let donatePromise: Promise<DonateGallery> | null = null;
const storyCache = new Map<string, StoryDetail>();
const sketchCache = new Map<string, SketchGallery>();
const chapterCache = new Map<string, ChapterDetail>();
const timingsCache = new Map<string, AudioTimingManifest>();

export function assetUrl(relativePath: string): string {
  const clean = relativePath.replace(/^\/+/, '');
  // Tính từ base (/truyen-hub/), không tính từ trang hiện tại: ./ sẽ hỏng ở trang lồng nhau như /doc/tan-tro/1/
  return `${import.meta.env.BASE_URL}${clean}`;
}

async function fetchJson<T>(relativePath: string): Promise<T> {
  // GitHub Pages cache 10 phút; luôn hỏi lại server để chương/bìa mới hiện ngay (304 nếu không đổi)
  const res = await fetch(assetUrl(relativePath), { cache: 'no-cache' });
  if (!res.ok) {
    throw new Error(`Không thể tải dữ liệu (${res.status}): ${relativePath}`);
  }
  return (await res.json()) as T;
}

export async function getCatalog(): Promise<CatalogData> {
  if (catalogCache.data) return catalogCache.data;
  const data = await fetchJson<CatalogData>('data/catalog.json');
  catalogCache.data = data;
  return data;
}

export async function getStoryDetail(slug: string): Promise<StoryDetail> {
  const cached = storyCache.get(slug);
  if (cached) return cached;
  const data = await fetchJson<StoryDetail>(`data/stories/${slug}.json`);
  storyCache.set(slug, data);
  return data;
}

export async function getSketchGallery(slug: string): Promise<SketchGallery> {
  const cached = sketchCache.get(slug);
  if (cached) return cached;
  const data = await fetchJson<SketchGallery>(`phac-hoa/${slug}/gallery.json`);
  sketchCache.set(slug, data);
  return data;
}

export async function getChapterDetail(
  slug: string,
  chapterNumber: number
): Promise<ChapterDetail> {
  const key = `${slug}:${chapterNumber}`;
  const cached = chapterCache.get(key);
  if (cached) return cached;
  const data = await fetchJson<ChapterDetail>(
    `data/chapters/${slug}/${chapterNumber}.json`
  );
  chapterCache.set(key, data);
  return data;
}

/** Lấy chương đã có trong cache (không tải mạng), null nếu chưa tải */
export function peekChapterDetail(slug: string, chapterNumber: number): ChapterDetail | null {
  return chapterCache.get(`${slug}:${chapterNumber}`) || null;
}

export async function getAudioTimings(
  timingsPath: string
): Promise<AudioTimingManifest | null> {
  const cached = timingsCache.get(timingsPath);
  if (cached) return cached;
  try {
    const data = await fetchJson<AudioTimingManifest>(timingsPath);
    timingsCache.set(timingsPath, data);
    return data;
  } catch {
    return null;
  }
}

export function getDonateGallery(): Promise<DonateGallery> {
  if (!donatePromise) {
    donatePromise = fetchJson<DonateGallery>('data/donate.json').catch(() => {
      donatePromise = null;
      return { images: [] };
    });
  }
  return donatePromise;
}
