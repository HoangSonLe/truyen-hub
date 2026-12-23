import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, List, Settings, Share2, Sparkles, Square, Volume2, X } from 'lucide-react';
import { ListenBar } from '../components/ListenBar';
import { ReaderSettingsModal } from '../components/ReaderSettingsModal';
import { ScrollButtons } from '../components/ScrollButtons';
import { ShareButton } from '../components/ShareButton';
import { TocDrawer } from '../components/TocDrawer';
import { useWebSpeech } from '../hooks/useWebSpeech';
import { getChapterDetail, getStoryDetail, peekChapterDetail } from '../lib/data';
import { formatDateVi, formatMinutes, formatViewCount } from '../lib/format';
import {
  getPreferredEdition,
  getReaderPrefs,
  savePreferredEdition,
  saveReaderPrefs,
  upsertReadingHistory,
} from '../lib/storage';
import { usePageMeta } from '../lib/seo';
import { chapterDescription, chapterPath, chapterTitle, storyPath } from '../lib/site-meta.mjs';
import { getStoryViews, recordChapterView } from '../lib/views';
import type {
  ChapterDetail,
  ChapterEdition,
  ReaderPreferences,
  ReaderTheme,
  StoryDetail,
} from '../types/novel';

const THEME_STYLES: Record<
  ReaderTheme,
  {
    pageBg: string;
    paperBg: string;
    paperShadow: string;
    text: string;
    muted: string;
    cardBg: string;
    border: string;
    quoteBg: string;
    quoteBorder: string;
    nextPrimaryBg: string;
    nextPrimaryBorder: string;
    pctBg: string;
    accent: string;
    highlight: string;
  }
> = {
  light: {
    pageBg: 'bg-[#f3f1ec]',
    paperBg: 'bg-white',
    paperShadow: 'shadow-[0_4px_24px_-6px_rgba(28,25,23,0.08)]',
    text: 'text-[#1c1917]',
    muted: 'text-stone-500',
    cardBg: 'bg-white',
    border: 'border-stone-200/90',
    quoteBg: 'bg-amber-50/70',
    quoteBorder: 'border-amber-600/80',
    nextPrimaryBg: 'bg-gradient-to-br from-white via-amber-50/45 to-amber-100/70',
    nextPrimaryBorder: 'border-amber-500/45',
    pctBg: 'bg-amber-100/80',
    accent: 'text-amber-700',
    highlight: 'bg-amber-100/80',
  },
  sepia: {
    pageBg: 'bg-[#ebe1c9]',
    paperBg: 'bg-[#faf3e3]',
    paperShadow: 'shadow-[0_4px_24px_-6px_rgba(59,47,32,0.10)]',
    text: 'text-[#31271c]',
    muted: 'text-[#74634e]',
    cardBg: 'bg-[#f3e8cf]',
    border: 'border-[#e0d2b2]',
    quoteBg: 'bg-[#f1e5ca]/85',
    quoteBorder: 'border-amber-700/75',
    nextPrimaryBg: 'bg-gradient-to-br from-[#faf3e3] via-[#f5e8cc] to-[#edd8ae]',
    nextPrimaryBorder: 'border-amber-700/40',
    pctBg: 'bg-amber-900/10',
    accent: 'text-amber-800',
    highlight: 'bg-amber-900/10',
  },
  dark: {
    pageBg: 'bg-[#0d1117]',
    paperBg: 'bg-[#161b22]',
    paperShadow: 'shadow-[0_8px_32px_-8px_rgba(0,0,0,0.45)]',
    text: 'text-[#d8dee6]',
    muted: 'text-slate-400',
    cardBg: 'bg-[#1c232e]',
    border: 'border-slate-800',
    quoteBg: 'bg-amber-500/[0.06]',
    quoteBorder: 'border-amber-500/70',
    nextPrimaryBg: 'bg-gradient-to-br from-[#161b22] via-[#1c1f24] to-[#282117]',
    nextPrimaryBorder: 'border-amber-500/40',
    pctBg: 'bg-amber-500/15',
    accent: 'text-amber-400',
    highlight: 'bg-amber-500/15',
  },
  amoled: {
    pageBg: 'bg-[#000000]',
    paperBg: 'bg-[#0b0b10]',
    paperShadow: 'shadow-none',
    text: 'text-[#c8cad3]',
    muted: 'text-zinc-500',
    cardBg: 'bg-[#121218]',
    border: 'border-zinc-800/90',
    quoteBg: 'bg-amber-500/[0.07]',
    quoteBorder: 'border-amber-500/70',
    nextPrimaryBg: 'bg-gradient-to-br from-[#0b0b10] via-[#121014] to-[#1e170e]',
    nextPrimaryBorder: 'border-amber-500/40',
    pctBg: 'bg-amber-500/15',
    accent: 'text-amber-400',
    highlight: 'bg-amber-500/15',
  },
};

const MAX_WIDTH_CLASS = { sm: 'max-w-xl', md: 'max-w-3xl', lg: 'max-w-4xl' };

/** Đang nghe thì tải sẵn bao nhiêu chương phía trước (iPhone khóa màn hình có thể treo mạng rất lâu) */
const PREFETCH_AHEAD = 3;

/** Trang có hiển thị bản Muse thay cho chương `base` không — giống hệt lúc tải chương trong ReaderPage */
function showsMuseOf(story: StoryDetail, base: ChapterDetail): boolean {
  return !story.originalSlug && getPreferredEdition() === 'muse' && Boolean(base.hasMuse && story.museSlug);
}

/** Chương mà trang sẽ hiển thị cho `base`, lấy từ cache; null nếu cần bản Muse mà chưa tải */
function displayedChapterFromCache(story: StoryDetail, base: ChapterDetail): ChapterDetail | null {
  return showsMuseOf(story, base) ? peekChapterDetail(story.museSlug!, base.number) : base;
}

const FONT_CLASS = {
  literata: 'reader-font-literata',
  lora: 'reader-font-lora',
  merriweather: 'reader-font-merriweather',
  sans: 'reader-font-sans',
};

export function ReaderPage() {
  const { slug, chapterNumber } = useParams<{ slug: string; chapterNumber: string }>();
  const navigate = useNavigate();
  const num = Number(chapterNumber || 1);

  const [story, setStory] = useState<StoryDetail | null>(null);
  const [chapter, setChapter] = useState<ChapterDetail | null>(null);
  const [altChapter, setAltChapter] = useState<ChapterDetail | null>(null);
  const [edition, setEdition] = useState<ChapterEdition>('original');
  const [loadingEdition, setLoadingEdition] = useState(false);
  const [chapterViews, setChapterViews] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [prefs, setPrefs] = useState<ReaderPreferences>(() => getReaderPrefs());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tocOpen, setTocOpen] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);

  const isMuseStory = Boolean(story?.originalSlug);
  const activeChapter = useMemo(() => {
    if (!chapter) return null;
    if (!isMuseStory && edition === 'muse' && altChapter) return altChapter;
    if (isMuseStory && edition === 'original' && altChapter) return altChapter;
    return chapter;
  }, [chapter, altChapter, edition, isMuseStory]);

  const paragraphRefs = useRef<Map<number, HTMLElement>>(new Map());
  // Đang nghe hết chương thì mở chương sau và đọc tiếp ngay khi chương đó tải xong
  const autoListenRef = useRef(false);
  const speech = useWebSpeech(activeChapter?.paragraphs, {
    onAutoNext: () => {
      if (!chapter?.nextChapter) return;
      autoListenRef.current = true;
      navigate(chapterPath(chapter.storySlug, chapter.nextChapter.number));
    },
    // Chương sau đã tải sẵn thì đọc nối thẳng sang đó, trang chạy theo sau (onHandoff)
    getNextParagraphs: () => {
      if (!story || !chapter?.nextChapter) return null;
      const next = peekChapterDetail(chapter.storySlug, chapter.nextChapter.number);
      return next ? displayedChapterFromCache(story, next)?.paragraphs ?? null : null;
    },
    onHandoff: () => {
      if (!chapter?.nextChapter) return;
      navigate(chapterPath(chapter.storySlug, chapter.nextChapter.number));
    },
  });

  useEffect(() => {
    if (!slug || !Number.isFinite(num)) return;
    let cancelled = false;
    setError(null);
    setChapter(null);
    setAltChapter(null);
    setLoadingEdition(false);
    window.scrollTo({ top: 0, behavior: 'auto' });

    Promise.all([getStoryDetail(slug), getChapterDetail(slug, num)])
      .then(([s, c]) => {
        if (cancelled) return;
        setStory(s);
        setChapter(c);
        const onMuseStory = Boolean(s.originalSlug);
        const preferred = getPreferredEdition();
        if (onMuseStory) {
          setEdition('muse');
        } else if (preferred === 'muse' && c.hasMuse && s.museSlug) {
          setEdition('muse');
          setLoadingEdition(true);
          getChapterDetail(s.museSlug, num)
            .then((museCh) => {
              if (!cancelled) setAltChapter(museCh);
            })
            .catch(() => {
              if (!cancelled) setEdition('original');
            })
            .finally(() => {
              if (!cancelled) setLoadingEdition(false);
            });
        } else {
          setEdition('original');
        }
        upsertReadingHistory({
          storySlug: s.slug,
          storyTitle: s.title,
          storyCover: s.cover,
          chapterNumber: c.number,
          chapterTitle: c.title,
          scrollPercent: 0,
          paragraphIndex: 0,
          audioTime: 0,
          mode: 'read',
        });
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Không tải được chương');
      });

    return () => {
      cancelled = true;
    };
  }, [slug, num]);

  // Chỉ chạy khi chương mới tải xong (và đã tải xong bản Muse nếu đang chọn)
  useEffect(() => {
    if (!activeChapter || loadingEdition || !autoListenRef.current) return;
    autoListenRef.current = false;
    speech.start(0);
  }, [activeChapter, loadingEdition]);

  // Đang nghe và bật tự sang chương: tải sẵn vài chương sau (đúng bản trang sẽ hiển thị) vào cache để đọc
  // nối thẳng sang chương sau — iPhone khóa màn hình/chạy nền có thể treo fetch rất lâu
  useEffect(() => {
    if (!speech.isPlaying || !speech.autoNext || !story || !chapter?.nextChapter) return;
    let cancelled = false;
    (async () => {
      let nextRef: ChapterDetail['nextChapter'] = chapter.nextChapter;
      for (let i = 0; i < PREFETCH_AHEAD && nextRef && !cancelled; i++) {
        const next: ChapterDetail = await getChapterDetail(chapter.storySlug, nextRef.number);
        if (showsMuseOf(story, next)) await getChapterDetail(story.museSlug!, next.number);
        nextRef = next.nextChapter;
      }
    })().catch(() => {
      // Tải sẵn thất bại thì lúc hết chương sẽ chuyển trang rồi tải như bình thường
    });
    return () => {
      cancelled = true;
    };
  }, [speech.isPlaying, speech.autoNext, story, chapter]);

  // Hiển thị lượt đọc chương và ghi nhận +1 sau 3 giây đọc thực tế (chống bấm lướt nhanh & F5 trong phiên)
  useEffect(() => {
    if (!chapter) {
      setChapterViews(null);
      return;
    }
    let cancelled = false;
    const slugVal = chapter.storySlug;
    const chapterNum = chapter.number;

    getStoryViews(slugVal).then((data) => {
      if (!cancelled && data) {
        setChapterViews(data.chapters[String(chapterNum)] ?? 0);
      }
    });

    const timer = window.setTimeout(() => {
      recordChapterView(slugVal, chapterNum).then((res) => {
        if (!cancelled && res) {
          setChapterViews(res.views);
        }
      });
    }, 3000);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [chapter]);

  useEffect(() => {
    saveReaderPrefs(prefs);
  }, [prefs]);

  useEffect(() => {
    const onScroll = () => {
      const doc = document.documentElement;
      const total = doc.scrollHeight - doc.clientHeight;
      setScrollProgress(total > 0 ? Math.min(100, Math.round((window.scrollY / total) * 100)) : 0);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Cuộn theo đoạn đang được đọc; tua tới đoạn ở xa thì nhảy thẳng tới thay vì cuộn qua cả chương
  useEffect(() => {
    if (speech.currentIndex === null) return;
    const el = paragraphRefs.current.get(speech.currentIndex);
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const far = rect.bottom < -window.innerHeight || rect.top > 2 * window.innerHeight;
    el.scrollIntoView({ behavior: far ? 'instant' : 'smooth', block: 'center' });
  }, [speech.currentIndex]);

  // Phím tắt: ← → chuyển chương, T mục lục, S cài đặt
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (e.key === 'ArrowLeft' && chapter?.prevChapter) {
        navigate(chapterPath(chapter.storySlug, chapter.prevChapter.number));
      } else if (e.key === 'ArrowRight' && chapter?.nextChapter) {
        navigate(chapterPath(chapter.storySlug, chapter.nextChapter.number));
      } else if (e.key === 't' || e.key === 'T') {
        setTocOpen((v) => !v);
      } else if (e.key === 's' || e.key === 'S') {
        setSettingsOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [chapter, navigate]);

  const pageMeta = useMemo(
    () =>
      chapter
        ? {
            title: chapterTitle(chapter),
            description: chapterDescription(chapter),
            path: chapterPath(chapter.storySlug, chapter.number),
          }
        : null,
    [chapter]
  );
  usePageMeta(pageMeta);

  const themeStyle = THEME_STYLES[prefs.theme];
  const arcTitle = useMemo(
    () => (story && chapter ? story.arcs.find((a) => a.id === chapter.arc)?.title || '' : ''),
    [story, chapter]
  );
  const stripChapterPrefix = (t: string) =>
    t.replace(/^Chương\s*\d+\s*[:—\-]\s*/i, '').trim() || t;

  const displayTitle = useMemo(
    () => (activeChapter ? stripChapterPrefix(activeChapter.title) : ''),
    [activeChapter]
  );

  const canSwitchEdition = Boolean(
    chapter &&
      story &&
      ((!isMuseStory && chapter.hasMuse && story.museSlug) ||
        (isMuseStory && chapter.hasOriginal && story.originalSlug))
  );

  const handleSelectEdition = (target: ChapterEdition) => {
    if (!chapter || !story || target === edition) return;
    if (speech.isPlaying) speech.stop();

    if (!isMuseStory) {
      savePreferredEdition(target);
      if (target === 'original') {
        setEdition('original');
        return;
      }
      if (!story.museSlug || !chapter.hasMuse) return;
      if (altChapter && altChapter.storySlug === story.museSlug && altChapter.number === chapter.number) {
        setEdition('muse');
        return;
      }
      setLoadingEdition(true);
      getChapterDetail(story.museSlug, chapter.number)
        .then((museCh) => {
          setAltChapter(museCh);
          setEdition('muse');
        })
        .catch(() => setEdition('original'))
        .finally(() => setLoadingEdition(false));
    } else {
      if (target === 'muse') {
        setEdition('muse');
        return;
      }
      if (!story.originalSlug || !chapter.hasOriginal) return;
      if (
        altChapter &&
        altChapter.storySlug === story.originalSlug &&
        altChapter.number === chapter.number
      ) {
        setEdition('original');
        return;
      }
      setLoadingEdition(true);
      getChapterDetail(story.originalSlug, chapter.number)
        .then((origCh) => {
          setAltChapter(origCh);
          setEdition('original');
        })
        .catch(() => setEdition('muse'))
        .finally(() => setLoadingEdition(false));
    }
  };

  const prevMeta = useMemo(
    () => (story && chapter?.prevChapter ? story.chapters.find((c) => c.number === chapter.prevChapter?.number) || null : null),
    [story, chapter]
  );

  const nextMeta = useMemo(
    () => (story && chapter?.nextChapter ? story.chapters.find((c) => c.number === chapter.nextChapter?.number) || null : null),
    [story, chapter]
  );

  // Đọc tiếp đoạn đang dở nếu nó còn trên màn hình; nếu đã cuộn đi chỗ khác thì đọc từ đoạn đầu tiên đang hiện
  const handleToggleSpeech = () => {
    if (speech.isPlaying) {
      speech.stop();
      return;
    }
    const onScreen = (index: number) => {
      const rect = paragraphRefs.current.get(index)?.getBoundingClientRect();
      return !!rect && rect.bottom > 120 && rect.top < window.innerHeight;
    };
    if (speech.currentIndex !== null && onScreen(speech.currentIndex)) {
      speech.start(speech.currentIndex);
      return;
    }
    const firstVisible = activeChapter?.paragraphs.find((p) => onScreen(p.index));
    speech.start(firstVisible?.index ?? 0);
  };

  if (error) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <p className="text-red-600 dark:text-red-400">{error}</p>
        <Link to={slug ? storyPath(slug) : '/'} className="mt-4 inline-block text-amber-600 underline">
          Quay lại trang truyện
        </Link>
      </div>
    );
  }

  if (!chapter || !activeChapter) {
    return (
      <div className={`min-h-screen ${themeStyle.pageBg} py-12`}>
        <div className="mx-auto max-w-3xl space-y-4 px-4">
          <div className="h-8 w-2/3 animate-pulse rounded bg-stone-300/40" />
          <div className="h-96 animate-pulse rounded-2xl bg-stone-300/30" />
        </div>
      </div>
    );
  }

  const isAfterwordRef = (ref: { number: number; kind?: string } | null | undefined) =>
    Boolean(ref && (ref.kind === 'afterword' || !Number.isInteger(ref.number)));
  const isCurrentAfterword = isAfterwordRef(chapter);

  const toolButton = `inline-flex items-center gap-1 rounded-lg border ${themeStyle.border} px-2.5 py-1.5 text-xs font-medium hover:border-amber-500`;

  return (
    <div className={`min-h-screen pb-16 transition-colors duration-200 ${themeStyle.pageBg} ${themeStyle.text}`}>
      <div className={`sticky top-14 z-30 border-b ${themeStyle.border} ${themeStyle.pageBg}`}>
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-4 py-2 sm:px-6">
          <div className="flex min-w-0 items-center gap-2 text-xs sm:text-sm">
            <Link to={storyPath(chapter.storySlug)} className="truncate font-semibold hover:text-amber-600">
              {chapter.storyTitle}
            </Link>
            <span className={themeStyle.muted}>/</span>
            <span className={`shrink-0 ${themeStyle.muted}`}>
              {isCurrentAfterword ? 'Lời Bạt' : `Chương ${chapter.number}`}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <span
              className={`hidden rounded-full px-2 py-0.5 text-[11px] font-bold sm:inline-block ${themeStyle.pctBg} ${themeStyle.accent}`}
              title="Tiến độ đọc chương"
            >
              {scrollProgress}%
            </span>
            {chapter.prevChapter && (
              <Link
                to={chapterPath(chapter.storySlug, chapter.prevChapter.number)}
                title={`Chương trước (←): ${chapter.prevChapter.title}`}
                aria-label="Chương trước"
                className={toolButton}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </Link>
            )}
            {chapter.nextChapter && (
              <Link
                to={chapterPath(chapter.storySlug, chapter.nextChapter.number)}
                title={`Chương kế tiếp (→): ${chapter.nextChapter.title}`}
                aria-label="Chương kế tiếp"
                className={toolButton}
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            )}
            {speech.supported && (
              <button
                type="button"
                onClick={handleToggleSpeech}
                title={speech.isPlaying ? 'Dừng đọc' : 'Nghe bằng giọng trình duyệt'}
                className={`${toolButton} ${speech.isPlaying ? 'border-amber-500 text-amber-600' : ''}`}
              >
                {speech.isPlaying ? <Square className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              </button>
            )}
            <ShareButton
              shareTitle={`${chapter.storyTitle} — ${chapter.title}`}
              path={chapterPath(chapter.storySlug, chapter.number)}
              label="Chia sẻ chương"
              className={toolButton}
            >
              <Share2 className="h-3.5 w-3.5" />
            </ShareButton>
            <button type="button" onClick={() => setTocOpen(true)} title="Mục lục (T)" className={toolButton}>
              <List className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Mục lục</span>
            </button>
            <button type="button" onClick={() => setSettingsOpen(true)} title="Tùy chỉnh (S)" className={toolButton}>
              <Settings className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Tùy chỉnh</span>
            </button>
          </div>
        </div>
        <div className="h-0.5 bg-amber-600 transition-all duration-150" style={{ width: `${scrollProgress}%` }} />
        {speech.currentIndex !== null && (
          <ListenBar
            isPlaying={speech.isPlaying}
            position={speech.position}
            total={speech.speakable.length}
            rate={speech.rate}
            autoNext={speech.autoNext}
            onToggle={() => (speech.isPlaying ? speech.stop() : speech.start(speech.currentIndex ?? 0))}
            onSeek={(pos) => speech.start(speech.speakable[pos].index)}
            onRateChange={speech.setRate}
            onAutoNextChange={speech.setAutoNext}
            onClose={speech.close}
            className={`border-t ${themeStyle.border} ${themeStyle.cardBg}`}
            controlClassName={`${themeStyle.border} ${themeStyle.cardBg}`}
            mutedClassName={themeStyle.muted}
          />
        )}
        {speech.notice && (
          <div className={themeStyle.cardBg}>
            <div className="mx-auto flex max-w-5xl items-start gap-2 px-4 py-2 text-xs sm:px-6">
              <Volume2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
              <p className="flex-1">{speech.notice}</p>
              <button
                type="button"
                onClick={speech.dismissNotice}
                title="Đóng"
                className={`shrink-0 ${themeStyle.muted} hover:text-amber-600`}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      <div className={`mx-auto px-3 pt-5 sm:px-6 sm:pt-8 ${MAX_WIDTH_CLASS[prefs.maxWidth]}`}>
        <article
          className={`rounded-2xl border px-5 py-8 transition-colors duration-200 sm:px-11 sm:py-12 md:px-14 ${themeStyle.paperBg} ${themeStyle.border} ${themeStyle.paperShadow}`}
        >
          <header className={`mb-8 border-b pb-6 text-center ${themeStyle.border}`}>
            <div className={`text-[11px] font-bold uppercase tracking-[0.14em] sm:text-xs ${themeStyle.accent}`}>
              {arcTitle ? `${arcTitle} · ` : ''}
              {isCurrentAfterword
                ? 'Lời Bạt'
                : `Chương ${chapter.number}${story?.chapterCount ? ` / ${story.chapterCount}` : ''}`}
            </div>
            <h1 className="reader-font-literata mt-2.5 text-2xl font-semibold leading-snug tracking-tight sm:text-3xl">
              {displayTitle}
            </h1>
            <div className={`my-3 text-xs tracking-[0.45em] opacity-70 select-none ${themeStyle.accent}`} aria-hidden="true">
              · ✦ ·
            </div>
            <div className={`flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs ${themeStyle.muted}`}>
              <span>{activeChapter.wordCount.toLocaleString('vi-VN')} chữ</span>
              <span>·</span>
              <span>~{formatMinutes(activeChapter.readingMinutes)} đọc</span>
              <span>·</span>
              <span>{formatDateVi(activeChapter.publishedAt)}</span>
              {chapterViews !== null && (
                <>
                  <span>·</span>
                  <span>{formatViewCount(chapterViews)}</span>
                </>
              )}
            </div>
            {canSwitchEdition && (
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <div
                  className={`inline-flex items-center rounded-xl border p-0.5 text-xs ${themeStyle.border} ${themeStyle.cardBg}`}
                  role="group"
                  aria-label="Chọn phiên bản chương"
                >
                  <button
                    type="button"
                    disabled={loadingEdition}
                    onClick={() => handleSelectEdition('original')}
                    className={`rounded-lg px-3 py-1 font-medium transition-colors ${
                      edition === 'original'
                        ? 'bg-amber-600 text-white shadow-sm'
                        : `${themeStyle.muted} hover:text-amber-600`
                    }`}
                  >
                    Bản gốc
                  </button>
                  <button
                    type="button"
                    disabled={loadingEdition}
                    onClick={() => handleSelectEdition('muse')}
                    className={`inline-flex items-center gap-1 rounded-lg px-3 py-1 font-medium transition-colors ${
                      edition === 'muse'
                        ? 'bg-amber-600 text-white shadow-sm'
                        : `${themeStyle.muted} hover:text-amber-600`
                    }`}
                  >
                    <Sparkles className="h-3 w-3" />
                    Bản Muse
                  </button>
                </div>
                {loadingEdition && (
                  <span className={`text-[11px] ${themeStyle.muted}`}>Đang tải bản chọn…</span>
                )}
              </div>
            )}
            {!isMuseStory && !chapter.hasMuse && story?.museSlug && getPreferredEdition() === 'muse' && (
              <p className={`mt-3 text-[11px] ${themeStyle.muted}`}>
                Đang hiển thị Bản gốc · Chương này chưa có Bản Muse
              </p>
            )}
            {activeChapter.timeline && (
              <p className={`mx-auto mt-3 max-w-2xl text-xs leading-relaxed ${themeStyle.muted}`}>
                {activeChapter.timeline}
              </p>
            )}
          </header>

          <div
            className={`${FONT_CLASS[prefs.fontFamily]} ${prefs.textAlign === 'justify' ? 'text-justify' : 'text-left'} ${
              prefs.paragraphSpacing === 'relaxed' ? 'space-y-5' : 'space-y-3.5'
            }`}
            style={{ fontSize: `${prefs.fontSize}px`, lineHeight: prefs.lineHeight }}
          >
            {activeChapter.paragraphs.map((p) => {
              if (p.type === 'scene-break') {
                return (
                  <div
                    key={p.index}
                    className={`py-4 text-center text-sm tracking-[0.55em] select-none ${themeStyle.muted}`}
                    aria-hidden="true"
                  >
                    ✦ ✦ ✦
                  </div>
                );
              }
              const highlight = speech.currentIndex === p.index ? `${themeStyle.highlight} rounded-lg` : '';
              const setRef = (el: HTMLElement | null) => {
                if (el) paragraphRefs.current.set(p.index, el);
                else paragraphRefs.current.delete(p.index);
              };
              if (p.type === 'quote') {
                return (
                  <blockquote
                    key={p.index}
                    ref={setRef}
                    className={`reader-quote my-5 rounded-r-xl border-l-[3px] px-4 py-3.5 italic sm:px-5 sm:py-4 transition-colors ${themeStyle.quoteBg} ${themeStyle.quoteBorder} ${highlight}`}
                    dangerouslySetInnerHTML={{ __html: p.html }}
                  />
                );
              }
              const indentClass = p.type === 'narrative' ? 'indent-[1.65em]' : 'indent-0 pl-1';
              return (
                <p
                  key={p.index}
                  ref={setRef}
                  className={`-mx-2 px-2 transition-colors ${indentClass} ${highlight}`}
                  dangerouslySetInnerHTML={{ __html: p.html }}
                />
              );
            })}
          </div>
        </article>

        <nav className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2" aria-label="Chuyển chương">
          {chapter.prevChapter ? (
            <Link
              to={chapterPath(chapter.storySlug, chapter.prevChapter.number)}
              className={`group flex flex-col gap-1 rounded-[14px] border px-4 py-3.5 text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-amber-500 ${themeStyle.paperBg} ${themeStyle.border} ${themeStyle.paperShadow}`}
            >
              <span className={`inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-[0.06em] ${themeStyle.accent}`}>
                <ChevronLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" />
                Chương trước
              </span>
              <span className="truncate text-[15px] font-semibold leading-snug">
                {isAfterwordRef(chapter.prevChapter)
                  ? chapter.prevChapter.title
                  : `Ch. ${chapter.prevChapter.number}: ${stripChapterPrefix(chapter.prevChapter.title)}`}
              </span>
              <span className={`text-xs ${themeStyle.muted}`}>
                {prevMeta
                  ? `${prevMeta.wordCount.toLocaleString('vi-VN')} chữ · ~${formatMinutes(prevMeta.readingMinutes)}`
                  : 'Phím ←'}
              </span>
            </Link>
          ) : (
            <div
              className={`flex flex-col gap-1 rounded-[14px] border px-4 py-3.5 text-left opacity-45 select-none ${themeStyle.paperBg} ${themeStyle.border}`}
            >
              <span className={`inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-[0.06em] ${themeStyle.accent}`}>
                <ChevronLeft className="h-3.5 w-3.5" />
                Chương trước
              </span>
              <span className="text-[15px] font-semibold leading-snug">Đang ở chương đầu tiên</span>
              <span className={`text-xs ${themeStyle.muted}`}>Phím ←</span>
            </div>
          )}

          {chapter.nextChapter ? (
            <Link
              to={chapterPath(chapter.storySlug, chapter.nextChapter.number)}
              className={`group flex flex-col items-end gap-1 rounded-[14px] border px-4 py-3.5 text-right transition-all duration-150 hover:-translate-y-0.5 hover:border-amber-500 ${themeStyle.nextPrimaryBg} ${themeStyle.nextPrimaryBorder} ${themeStyle.paperShadow}`}
            >
              <span className={`inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-[0.06em] ${themeStyle.accent}`}>
                Chương kế tiếp
                <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
              <span className="max-w-full truncate text-[15px] font-semibold leading-snug">
                {isAfterwordRef(chapter.nextChapter)
                  ? chapter.nextChapter.title
                  : `Ch. ${chapter.nextChapter.number}: ${stripChapterPrefix(chapter.nextChapter.title)}`}
              </span>
              <span className={`text-xs ${themeStyle.muted}`}>
                {nextMeta
                  ? `${nextMeta.wordCount.toLocaleString('vi-VN')} chữ · ~${formatMinutes(nextMeta.readingMinutes)}`
                  : 'Phím →'}
              </span>
            </Link>
          ) : (
            <Link
              to={storyPath(chapter.storySlug)}
              className={`group flex flex-col items-end gap-1 rounded-[14px] border px-4 py-3.5 text-right transition-all duration-150 hover:-translate-y-0.5 hover:border-amber-500 ${themeStyle.nextPrimaryBg} ${themeStyle.nextPrimaryBorder} ${themeStyle.paperShadow}`}
            >
              <span className={`inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-[0.06em] ${themeStyle.accent}`}>
                Chương kế tiếp
                <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
              <span className="text-[15px] font-semibold leading-snug">Đã tới chương mới nhất</span>
              <span className={`text-xs ${themeStyle.muted}`}>Về trang thông tin truyện · Phím →</span>
            </Link>
          )}
        </nav>

        <div className="mt-4 flex justify-center">
          <button
            type="button"
            onClick={() => setTocOpen(true)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-medium hover:border-amber-500 ${themeStyle.paperBg} ${themeStyle.border}`}
          >
            <List className="h-3.5 w-3.5" />
            Mở mục lục ({story?.chapterCount || chapter.number} chương)
          </button>
        </div>
      </div>

      <ReaderSettingsModal
        open={settingsOpen}
        prefs={prefs}
        onChange={setPrefs}
        onClose={() => setSettingsOpen(false)}
      />
      <TocDrawer open={tocOpen} story={story} currentChapterNumber={chapter.number} onClose={() => setTocOpen(false)} />
      <ScrollButtons buttonClassName={`${themeStyle.border} ${themeStyle.cardBg} ${themeStyle.text}`} />
    </div>
  );
}
