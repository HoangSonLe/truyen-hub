import { SITE_CONFIG } from '../config/site';

export interface StoryViews {
  total: number;
  chapters: Record<string, number>;
}

const CACHE_TTL_MS = 30_000;

let allViewsCache: { data: Record<string, number>; fetchedAt: number } | null = null;
const storyViewsCache = new Map<string, { data: StoryViews; fetchedAt: number }>();
const inFlightHits = new Set<string>();

function getApiBase(): string {
  return SITE_CONFIG.viewsApiUrl;
}

export function isViewsEnabled(): boolean {
  return Boolean(getApiBase());
}

function sessionKey(slug: string, chapterNumber: number): string {
  return `mylane:viewed:${slug}:${chapterNumber}`;
}

function hasViewedInSession(slug: string, chapterNumber: number): boolean {
  try {
    return sessionStorage.getItem(sessionKey(slug, chapterNumber)) === '1';
  } catch {
    return false;
  }
}

function markViewedInSession(slug: string, chapterNumber: number): void {
  try {
    sessionStorage.setItem(sessionKey(slug, chapterNumber), '1');
  } catch {
    // Bỏ qua nếu trình duyệt chặn sessionStorage
  }
}

export async function getAllStoryViews(): Promise<Record<string, number> | null> {
  const base = getApiBase();
  if (!base) return null;

  if (allViewsCache && Date.now() - allViewsCache.fetchedAt < CACHE_TTL_MS) {
    return allViewsCache.data;
  }

  try {
    const res = await fetch(`${base}/views`);
    if (!res.ok) return null;
    const json = (await res.json()) as { stories?: Record<string, number> };
    const stories = json.stories && typeof json.stories === 'object' ? json.stories : {};
    allViewsCache = { data: stories, fetchedAt: Date.now() };
    return stories;
  } catch {
    return null;
  }
}

export async function getStoryViews(slug: string): Promise<StoryViews | null> {
  const base = getApiBase();
  if (!base || !slug) return null;

  const cached = storyViewsCache.get(slug);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.data;
  }

  try {
    const res = await fetch(`${base}/views/${encodeURIComponent(slug)}`);
    if (!res.ok) return null;
    const json = (await res.json()) as {
      total?: number;
      chapters?: Record<string, number>;
    };
    const data: StoryViews = {
      total: Number(json.total || 0),
      chapters: json.chapters && typeof json.chapters === 'object' ? json.chapters : {},
    };
    storyViewsCache.set(slug, { data, fetchedAt: Date.now() });
    return data;
  } catch {
    return null;
  }
}

export async function recordChapterView(
  slug: string,
  chapterNumber: number
): Promise<{ views: number; total: number } | null> {
  const base = getApiBase();
  if (!base || !slug || !Number.isInteger(chapterNumber) || chapterNumber < 1) {
    return null;
  }

  const key = `${slug}:${chapterNumber}`;
  if (hasViewedInSession(slug, chapterNumber) || inFlightHits.has(key)) {
    return null;
  }

  inFlightHits.add(key);
  try {
    // Dùng text/plain để là CORS simple request (không tốn thêm OPTIONS preflight)
    const res = await fetch(`${base}/hit`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
      body: JSON.stringify({ story: slug, chapter: chapterNumber }),
    });
    if (!res.ok) return null;

    const json = (await res.json()) as { views?: number; total?: number };
    const views = Number(json.views || 0);
    const total = Number(json.total || 0);

    markViewedInSession(slug, chapterNumber);

    const prevStory = storyViewsCache.get(slug)?.data;
    if (prevStory) {
      storyViewsCache.set(slug, {
        data: {
          total,
          chapters: {
            ...prevStory.chapters,
            [String(chapterNumber)]: views,
          },
        },
        fetchedAt: Date.now(),
      });
    }

    if (allViewsCache) {
      allViewsCache = {
        data: { ...allViewsCache.data, [slug]: total },
        fetchedAt: Date.now(),
      };
    }

    return { views, total };
  } catch {
    return null;
  } finally {
    inFlightHits.delete(key);
  }
}
