export type StoryStatus = 'ongoing' | 'completed' | 'hiatus';
export type ChapterEdition = 'original' | 'muse';
export type ChapterKind = 'afterword';

export interface ArcInfo {
  id: string;
  number: number;
  title: string;
  description?: string;
}

export interface AudioTrack {
  id: string;
  label: string;
  engine: 'neural-mp3' | 'custom-audio';
  voiceId?: string;
  audioUrl: string;
  timingsUrl?: string | null;
}

export interface AudioTimingSegment {
  paragraphIndex: number;
  start: number;
  end: number;
}

export interface AudioTimingManifest {
  voice: string;
  duration: number;
  segments: AudioTimingSegment[];
}

export interface ChapterMeta {
  number: number;
  kind?: ChapterKind;
  title: string;
  arc: string;
  publishedAt: string;
  timeline?: string;
  summary?: string;
  wordCount: number;
  readingMinutes: number;
  listeningMinutes: number;
  hasAiAudio: boolean;
  audioTracks: AudioTrack[];
  /** Mã băm nội dung chương, đổi khi sửa chương (vBook dùng để bỏ cache) */
  rev?: string;
  hasMuse?: boolean;
  hasOriginal?: boolean;
}

export interface ChapterParagraph {
  index: number;
  type: 'narrative' | 'dialogue' | 'quote' | 'scene-break' | 'heading';
  plainText: string;
  html: string;
}

export interface ChapterDetail {
  storySlug: string;
  storyTitle: string;
  storyCover: string;
  defaultVoice: string;
  museSlug?: string;
  originalSlug?: string;
  editionLabel?: string;
  hasMuse?: boolean;
  hasOriginal?: boolean;
  number: number;
  kind?: ChapterKind;
  title: string;
  arc: string;
  publishedAt: string;
  timeline?: string;
  summary?: string;
  wordCount: number;
  readingMinutes: number;
  listeningMinutes: number;
  audioTracks: AudioTrack[];
  rev?: string;
  paragraphs: ChapterParagraph[];
  prevChapter: { number: number; title: string; kind?: ChapterKind } | null;
  nextChapter: { number: number; title: string; kind?: ChapterKind } | null;
}

export interface LoreDoc {
  id: string;
  title: string;
  order: number;
  category: string;
  html: string;
}

export interface StorySummary {
  slug: string;
  title: string;
  subtitle?: string;
  author: string;
  cover: string;
  status: StoryStatus;
  genres: string[];
  tags: string[];
  featured: boolean;
  defaultVoice: string;
  updatedAt: string;
  synopsis: string;
  chapterCount: number;
  totalWords: number;
  totalListeningMinutes: number;
  hasAiAudio: boolean;
  museSlug?: string;
  museChapterCount?: number;
  originalSlug?: string;
  editionLabel?: string;
  /** Truyện của khách mời, lấy từ repo GitHub của người khác */
  guest?: boolean;
  latestChapter: {
    number: number;
    title: string;
    publishedAt: string;
  } | null;
}

export interface StoryDetail extends StorySummary {
  /** Slug có bộ ảnh phác họa (chính nó hoặc bản gốc), trang ở /truyen/<sketchSlug>/phac-hoa */
  sketchSlug?: string;
  arcs: ArcInfo[];
  chapters: ChapterMeta[];
  lore: LoreDoc[];
}

export interface CatalogData {
  generatedAt: string;
  genres: string[];
  stories: StorySummary[];
}

export type ReaderTheme = 'light' | 'sepia' | 'dark' | 'amoled';
export type ReaderFont = 'literata' | 'lora' | 'merriweather' | 'sans';
export type ReaderMaxWidth = 'sm' | 'md' | 'lg';

export interface ReaderPreferences {
  theme: ReaderTheme;
  fontFamily: ReaderFont;
  fontSize: number;
  lineHeight: number;
  maxWidth: ReaderMaxWidth;
  textAlign: 'left' | 'justify';
  paragraphSpacing: 'normal' | 'relaxed';
}

export interface ReadingHistoryItem {
  storySlug: string;
  storyTitle: string;
  storyCover: string;
  chapterNumber: number;
  chapterTitle: string;
  scrollPercent: number;
  paragraphIndex: number;
  audioTime: number;
  mode: 'read' | 'listen';
  updatedAt: string;
}

export interface ParagraphBookmark {
  id: string;
  storySlug: string;
  storyTitle: string;
  chapterNumber: number;
  chapterTitle: string;
  paragraphIndex: number;
  excerpt: string;
  createdAt: string;
}

export interface StoryNote {
  rating: number;
  note: string;
  updatedAt: string;
}

export interface DonateImage {
  src: string;
  width: number;
  height: number;
}

export interface DonateGallery {
  images: DonateImage[];
}

export interface SketchImage {
  src: string;
  width: number;
  height: number;
}

/** 1 nhân vật / bối cảnh / vật phẩm; nhiều ảnh = nhiều cách hình dung */
export interface SketchItem {
  name: string;
  desc?: string;
  images: SketchImage[];
}

export interface SketchGroup {
  id: string;
  items: SketchItem[];
}

export interface SketchVolume {
  id: string;
  groups: SketchGroup[];
}

export interface SketchGallery {
  story: string;
  volumes: SketchVolume[];
}
