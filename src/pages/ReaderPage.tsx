import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, List, Settings, Square, Volume2, X } from 'lucide-react';
import { ListenBar } from '../components/ListenBar';
import { ReaderSettingsModal } from '../components/ReaderSettingsModal';
import { ScrollButtons } from '../components/ScrollButtons';
import { TocDrawer } from '../components/TocDrawer';
import { useWebSpeech } from '../hooks/useWebSpeech';
import { getChapterDetail, getStoryDetail } from '../lib/data';
import { formatDateVi, formatMinutes, formatWordCount } from '../lib/format';
import { getReaderPrefs, saveReaderPrefs, upsertReadingHistory } from '../lib/storage';
import type { ChapterDetail, ReaderPreferences, ReaderTheme, StoryDetail } from '../types/novel';

const THEME_STYLES: Record<
  ReaderTheme,
  { pageBg: string; text: string; muted: string; cardBg: string; border: string; highlight: string }
> = {
  light: {
    pageBg: 'bg-[#fcfbf8]',
    text: 'text-[#1c1917]',
    muted: 'text-stone-500',
    cardBg: 'bg-white',
    border: 'border-stone-200',
    highlight: 'bg-amber-100/80',
  },
  sepia: {
    pageBg: 'bg-[#f4ecd8]',
    text: 'text-[#3b2f20]',
    muted: 'text-[#7c6951]',
    cardBg: 'bg-[#efe4ca]',
    border: 'border-[#dfd0b0]',
    highlight: 'bg-amber-900/10',
  },
  dark: {
    pageBg: 'bg-[#161b22]',
    text: 'text-[#d4dae3]',
    muted: 'text-slate-400',
    cardBg: 'bg-[#1e2530]',
    border: 'border-slate-700/80',
    highlight: 'bg-amber-500/15',
  },
  amoled: {
    pageBg: 'bg-[#050507]',
    text: 'text-[#c4c6cf]',
    muted: 'text-zinc-500',
    cardBg: 'bg-[#111116]',
    border: 'border-zinc-800',
    highlight: 'bg-amber-500/15',
  },
};

const MAX_WIDTH_CLASS = { sm: 'max-w-xl', md: 'max-w-3xl', lg: 'max-w-4xl' };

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
  const [error, setError] = useState<string | null>(null);
  const [prefs, setPrefs] = useState<ReaderPreferences>(() => getReaderPrefs());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tocOpen, setTocOpen] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);

  const paragraphRefs = useRef<Map<number, HTMLElement>>(new Map());
  // Đang nghe hết chương thì mở chương sau và đọc tiếp ngay khi chương đó tải xong
  const autoListenRef = useRef(false);
  const speech = useWebSpeech(chapter?.paragraphs, {
    onAutoNext: () => {
      if (!chapter?.nextChapter) return;
      autoListenRef.current = true;
      navigate(`/doc/${chapter.storySlug}/${chapter.nextChapter.number}`);
    },
  });

  useEffect(() => {
    if (!slug || !Number.isFinite(num)) return;
    setError(null);
    setChapter(null);
    window.scrollTo({ top: 0, behavior: 'auto' });

    Promise.all([getStoryDetail(slug), getChapterDetail(slug, num)])
      .then(([s, c]) => {
        setStory(s);
        setChapter(c);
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
      .catch((err) => setError(err instanceof Error ? err.message : 'Không tải được chương'));
  }, [slug, num]);

  // Chỉ chạy khi chương mới tải xong
  useEffect(() => {
    if (!chapter || !autoListenRef.current) return;
    autoListenRef.current = false;
    speech.start(0);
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
        navigate(`/doc/${chapter.storySlug}/${chapter.prevChapter.number}`);
      } else if (e.key === 'ArrowRight' && chapter?.nextChapter) {
        navigate(`/doc/${chapter.storySlug}/${chapter.nextChapter.number}`);
      } else if (e.key === 't' || e.key === 'T') {
        setTocOpen((v) => !v);
      } else if (e.key === 's' || e.key === 'S') {
        setSettingsOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [chapter, navigate]);

  const themeStyle = THEME_STYLES[prefs.theme];
  const arcTitle = useMemo(
    () => (story && chapter ? story.arcs.find((a) => a.id === chapter.arc)?.title || '' : ''),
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
    const firstVisible = chapter?.paragraphs.find((p) => onScreen(p.index));
    speech.start(firstVisible?.index ?? 0);
  };

  if (error) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <p className="text-red-600 dark:text-red-400">{error}</p>
        <Link to={slug ? `/truyen/${slug}` : '/'} className="mt-4 inline-block text-amber-600 underline">
          Quay lại trang truyện
        </Link>
      </div>
    );
  }

  if (!chapter) {
    return (
      <div className={`min-h-screen ${themeStyle.pageBg} py-12`}>
        <div className="mx-auto max-w-3xl space-y-4 px-4">
          <div className="h-8 w-2/3 animate-pulse rounded bg-stone-300/40" />
          <div className="h-96 animate-pulse rounded-2xl bg-stone-300/30" />
        </div>
      </div>
    );
  }

  const toolButton = `inline-flex items-center gap-1 rounded-lg border ${themeStyle.border} px-2.5 py-1.5 text-xs font-medium hover:border-amber-500`;

  return (
    <div className={`min-h-screen pb-16 transition-colors duration-200 ${themeStyle.pageBg} ${themeStyle.text}`}>
      <div className={`sticky top-14 z-30 border-b ${themeStyle.border} ${themeStyle.pageBg}`}>
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-4 py-2 sm:px-6">
          <div className="flex min-w-0 items-center gap-2 text-xs sm:text-sm">
            <Link to={`/truyen/${chapter.storySlug}`} className="truncate font-semibold hover:text-amber-600">
              {chapter.storyTitle}
            </Link>
            <span className={themeStyle.muted}>/</span>
            <span className={`shrink-0 ${themeStyle.muted}`}>Chương {chapter.number}</span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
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

      <article className={`mx-auto px-4 pt-8 sm:px-6 ${MAX_WIDTH_CLASS[prefs.maxWidth]}`}>
        <header className={`mb-8 border-b pb-6 text-center ${themeStyle.border}`}>
          {arcTitle && (
            <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-amber-600">{arcTitle}</div>
          )}
          <h1 className="text-2xl font-bold leading-snug sm:text-3xl">{chapter.title}</h1>
          <div className={`mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs ${themeStyle.muted}`}>
            <span>{formatWordCount(chapter.wordCount)}</span>
            <span>·</span>
            <span>~{formatMinutes(chapter.readingMinutes)} đọc</span>
            <span>·</span>
            <span>{formatDateVi(chapter.publishedAt)}</span>
          </div>
        </header>

        <div
          className={`${FONT_CLASS[prefs.fontFamily]} ${prefs.textAlign === 'justify' ? 'text-justify' : 'text-left'} ${
            prefs.paragraphSpacing === 'relaxed' ? 'space-y-5' : 'space-y-3.5'
          }`}
          style={{ fontSize: `${prefs.fontSize}px`, lineHeight: prefs.lineHeight }}
        >
          {chapter.paragraphs.map((p) => {
            if (p.type === 'scene-break') {
              return (
                <div key={p.index} className={`py-3 text-center text-lg tracking-[0.5em] ${themeStyle.muted}`}>
                  ✦ ✦ ✦
                </div>
              );
            }
            const highlight = speech.currentIndex === p.index ? `${themeStyle.highlight} rounded-lg` : '';
            const setRef = (el: HTMLElement | null) => {
              if (el) paragraphRefs.current.set(p.index, el);
              else paragraphRefs.current.delete(p.index);
            };
            return p.type === 'quote' ? (
              <blockquote
                key={p.index}
                ref={setRef}
                className={`border-l-3 border-amber-600/70 pl-4 italic opacity-90 ${highlight}`}
                dangerouslySetInnerHTML={{ __html: p.html }}
              />
            ) : (
              <p
                key={p.index}
                ref={setRef}
                className={`-mx-2 px-2 transition-colors ${highlight}`}
                dangerouslySetInnerHTML={{ __html: p.html }}
              />
            );
          })}
        </div>

        <nav className={`mt-12 flex items-center justify-between gap-3 border-t pt-6 ${themeStyle.border}`}>
          {chapter.prevChapter ? (
            <Link
              to={`/doc/${chapter.storySlug}/${chapter.prevChapter.number}`}
              className={`inline-flex items-center gap-2 rounded-xl border ${themeStyle.border} ${themeStyle.cardBg} px-4 py-2.5 text-sm font-semibold hover:border-amber-500`}
            >
              <ChevronLeft className="h-4 w-4" />
              Chương trước
            </Link>
          ) : (
            <span className={`inline-flex items-center gap-2 rounded-xl border ${themeStyle.border} px-4 py-2.5 text-sm opacity-40`}>
              <ChevronLeft className="h-4 w-4" />
              Chương đầu
            </span>
          )}

          <button
            type="button"
            onClick={() => setTocOpen(true)}
            className={`inline-flex items-center gap-1.5 rounded-xl border ${themeStyle.border} ${themeStyle.cardBg} px-4 py-2.5 text-sm font-medium hover:border-amber-500`}
          >
            <List className="h-4 w-4" />
            <span className="hidden sm:inline">Mục lục</span>
          </button>

          {chapter.nextChapter ? (
            <Link
              to={`/doc/${chapter.storySlug}/${chapter.nextChapter.number}`}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-amber-700"
            >
              Chương sau
              <ChevronRight className="h-4 w-4" />
            </Link>
          ) : (
            <Link
              to={`/truyen/${chapter.storySlug}`}
              className={`inline-flex items-center gap-2 rounded-xl border ${themeStyle.border} ${themeStyle.cardBg} px-4 py-2.5 text-sm font-medium`}
            >
              Về trang truyện
            </Link>
          )}
        </nav>
      </article>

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
