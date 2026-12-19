import type {
  ChapterEdition,
  ParagraphBookmark,
  ReaderPreferences,
  ReadingHistoryItem,
  StoryNote,
} from '../types/novel';

const KEYS = {
  uiTheme: 'mylane:ui-theme',
  readerPrefs: 'mylane:reader-prefs',
  preferredEdition: 'mylane:preferred-edition',
  history: 'mylane:reading-history',
  bookmarks: 'mylane:story-bookmarks',
  paragraphBookmarks: 'mylane:paragraph-bookmarks',
  storyNotes: 'mylane:story-notes',
  audioPrefs: 'mylane:audio-prefs',
};

export const DEFAULT_READER_PREFS: ReaderPreferences = {
  theme: 'sepia',
  fontFamily: 'literata',
  fontSize: 19,
  lineHeight: 1.85,
  maxWidth: 'md',
  textAlign: 'left',
  paragraphSpacing: 'relaxed',
};

export interface AudioPrefs {
  playbackRate: number;
  preferredVoice: string;
  autoNext: boolean;
  autoScroll: boolean;
}

export const DEFAULT_AUDIO_PREFS: AudioPrefs = {
  playbackRate: 1.0,
  preferredVoice: '',
  autoNext: true,
  autoScroll: true,
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStorage<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Bỏ qua nếu trình duyệt chặn storage
  }
}

export function getUiTheme(): 'light' | 'dark' {
  try {
    const val = localStorage.getItem(KEYS.uiTheme);
    if (val === 'dark' || val === 'light') return val;
    if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
  } catch {
    // ignore
  }
  return 'light';
}

export function setUiTheme(theme: 'light' | 'dark'): void {
  try {
    localStorage.setItem(KEYS.uiTheme, theme);
  } catch {
    // ignore
  }
}

export function getReaderPrefs(): ReaderPreferences {
  return {
    ...DEFAULT_READER_PREFS,
    ...readStorage<Partial<ReaderPreferences>>(KEYS.readerPrefs, {}),
  };
}

export function saveReaderPrefs(prefs: ReaderPreferences): void {
  writeStorage(KEYS.readerPrefs, prefs);
}

export function getPreferredEdition(): ChapterEdition {
  try {
    const val = localStorage.getItem(KEYS.preferredEdition);
    if (val === 'muse' || val === 'original') return val;
  } catch {
    // ignore
  }
  return 'original';
}

export function savePreferredEdition(edition: ChapterEdition): void {
  try {
    localStorage.setItem(KEYS.preferredEdition, edition);
  } catch {
    // ignore
  }
}

export function getAudioPrefs(): AudioPrefs {
  return {
    ...DEFAULT_AUDIO_PREFS,
    ...readStorage<Partial<AudioPrefs>>(KEYS.audioPrefs, {}),
  };
}

export function saveAudioPrefs(prefs: AudioPrefs): void {
  writeStorage(KEYS.audioPrefs, prefs);
}

export function getReadingHistory(): ReadingHistoryItem[] {
  const list = readStorage<ReadingHistoryItem[]>(KEYS.history, []);
  return list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function getStoryHistory(storySlug: string): ReadingHistoryItem | null {
  return (
    getReadingHistory().find((item) => item.storySlug === storySlug) || null
  );
}

export function upsertReadingHistory(
  entry: Omit<ReadingHistoryItem, 'updatedAt'>
): void {
  const list = getReadingHistory().filter(
    (item) => item.storySlug !== entry.storySlug
  );
  list.unshift({
    ...entry,
    updatedAt: new Date().toISOString(),
  });
  writeStorage(KEYS.history, list.slice(0, 40));
}

export function getBookmarkedSlugs(): string[] {
  return readStorage<string[]>(KEYS.bookmarks, []);
}

export function isStoryBookmarked(slug: string): boolean {
  return getBookmarkedSlugs().includes(slug);
}

export function toggleStoryBookmark(slug: string): boolean {
  const current = getBookmarkedSlugs();
  const exists = current.includes(slug);
  const next = exists ? current.filter((s) => s !== slug) : [slug, ...current];
  writeStorage(KEYS.bookmarks, next);
  return !exists;
}

export function getParagraphBookmarks(): ParagraphBookmark[] {
  return readStorage<ParagraphBookmark[]>(KEYS.paragraphBookmarks, []).sort(
    (a, b) => b.createdAt.localeCompare(a.createdAt)
  );
}

export function toggleParagraphBookmark(
  item: Omit<ParagraphBookmark, 'id' | 'createdAt'>
): { added: boolean; list: ParagraphBookmark[] } {
  const id = `${item.storySlug}:${item.chapterNumber}:${item.paragraphIndex}`;
  const current = getParagraphBookmarks();
  const exists = current.some((p) => p.id === id);
  const next = exists
    ? current.filter((p) => p.id !== id)
    : [
        {
          ...item,
          id,
          createdAt: new Date().toISOString(),
        },
        ...current,
      ];
  writeStorage(KEYS.paragraphBookmarks, next);
  return { added: !exists, list: next };
}

export function removeParagraphBookmark(id: string): ParagraphBookmark[] {
  const next = getParagraphBookmarks().filter((p) => p.id !== id);
  writeStorage(KEYS.paragraphBookmarks, next);
  return next;
}

export function getStoryNote(slug: string): StoryNote | null {
  const map = readStorage<Record<string, StoryNote>>(KEYS.storyNotes, {});
  return map[slug] || null;
}

export function saveStoryNote(slug: string, rating: number, note: string): StoryNote {
  const map = readStorage<Record<string, StoryNote>>(KEYS.storyNotes, {});
  const entry: StoryNote = {
    rating,
    note,
    updatedAt: new Date().toISOString(),
  };
  map[slug] = entry;
  writeStorage(KEYS.storyNotes, map);
  return entry;
}
