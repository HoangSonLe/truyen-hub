import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowDownToLine,
  ArrowUpDown,
  ArrowUpToLine,
  BookOpen,
  Eye,
  Images,
  Share2,
  Sparkles,
  UserRound,
} from 'lucide-react';
import { ScrollButtons } from '../components/ScrollButtons';
import { ShareButton } from '../components/ShareButton';
import { assetUrl, getStoryDetail } from '../lib/data';
import { formatCompactNumber, formatDateVi, formatStatusLabel, formatWordCount } from '../lib/format';
import { scrollChildToCenter } from '../lib/scroll';
import { usePageMeta } from '../lib/seo';
import { chapterPath, sketchPath, storyDescription, storyPath, storyTitle } from '../lib/site-meta.mjs';
import { getStoryHistory } from '../lib/storage';
import { getStoryViews, type StoryViews } from '../lib/views';
import type { StoryDetail } from '../types/novel';

export function StoryDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const [story, setStory] = useState<StoryDetail | null>(null);
  const [views, setViews] = useState<StoryViews | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [newestFirst, setNewestFirst] = useState(false);
  const [listOverflows, setListOverflows] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef<HTMLAnchorElement>(null);

  const history = useMemo(() => (slug ? getStoryHistory(slug) : null), [slug]);

  usePageMeta(
    story ? { title: storyTitle(story), description: storyDescription(story), path: storyPath(story.slug) } : null
  );

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    setError(null);
    setViews(null);
    getStoryDetail(slug)
      .then((data) => {
        if (!cancelled) setStory(data);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Không tải được truyện');
      });
    getStoryViews(slug).then((data) => {
      if (!cancelled) setViews(data);
    });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const chapters = useMemo(() => {
    if (!story) return [];
    return newestFirst ? [...story.chapters].reverse() : story.chapters;
  }, [story, newestFirst]);

  // Danh sách cuộn riêng: đưa chương đang đọc dở vào giữa khung, không kéo cả trang
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    setListOverflows(list.scrollHeight > list.clientHeight + 1);
    if (activeRef.current) scrollChildToCenter(list, activeRef.current);
    else list.scrollTop = 0;
  }, [chapters]);

  const scrollList = (to: 'top' | 'bottom') => {
    const list = listRef.current;
    if (list) list.scrollTo({ top: to === 'top' ? 0 : list.scrollHeight, behavior: 'smooth' });
  };

  if (error) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <p className="text-red-600 dark:text-red-400">{error}</p>
        <Link to="/" className="mt-4 inline-block text-amber-600 underline">
          Về trang chủ
        </Link>
      </div>
    );
  }

  if (!story) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <div className="h-64 animate-pulse rounded-2xl bg-stone-200/60 dark:bg-slate-800/60" />
      </div>
    );
  }

  const firstChapter = story.chapters[0];
  const info: [string, string][] = [
    ['Tác giả', story.author],
    ['Thể loại', story.genres.join(', ')],
    ['Tình trạng', formatStatusLabel(story.status)],
    ['Số chương', String(story.chapterCount)],
    ['Độ dài', formatWordCount(story.totalWords)],
    ...(views !== null ? [['Lượt đọc', views.total.toLocaleString('vi-VN')] as [string, string]] : []),
    ['Cập nhật', formatDateVi(story.updatedAt)],
  ];

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <section className="flex flex-col gap-6 sm:flex-row">
        {story.cover && (
          <img
            src={assetUrl(story.cover)}
            alt={story.title}
            className="aspect-[2/3] w-40 shrink-0 self-center rounded-xl object-cover shadow-lg sm:w-48 sm:self-start"
          />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-3xl font-bold leading-tight">{story.title}</h1>
            {story.guest && (
              <span
                title="Truyện của tác giả khách mời, đăng ké trên trang"
                className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-semibold text-sky-800 dark:bg-sky-500/20 dark:text-sky-300"
              >
                <UserRound className="h-3 w-3" />
                Khách mời
              </span>
            )}
            {story.editionLabel && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                <Sparkles className="h-3 w-3" />
                {story.editionLabel}
              </span>
            )}
          </div>
          {story.subtitle && (
            <p className="mt-1 italic text-stone-500 dark:text-slate-400">{story.subtitle}</p>
          )}

          <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
            {info.map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="text-stone-500 dark:text-slate-400">{label}</dt>
                <dd className="font-medium">{value}</dd>
              </div>
            ))}
          </dl>

          <div className="mt-5 flex flex-wrap gap-2">
            {firstChapter && (
              <Link
                to={chapterPath(story.slug, firstChapter.number)}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-amber-700"
              >
                <BookOpen className="h-4 w-4" />
                Đọc từ đầu
              </Link>
            )}
            {history && (
              <Link
                to={chapterPath(story.slug, history.chapterNumber)}
                className="inline-flex items-center gap-2 rounded-xl border border-stone-300 px-5 py-2.5 text-sm font-semibold hover:border-amber-500 dark:border-slate-700"
              >
                {Number.isInteger(history.chapterNumber)
                  ? `Đọc tiếp chương ${history.chapterNumber}`
                  : 'Đọc tiếp Lời Bạt'}
              </Link>
            )}
            {story.museSlug && (
              <Link
                to={storyPath(story.museSlug)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-50/70 px-4 py-2.5 text-sm font-semibold text-amber-800 hover:border-amber-500 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
              >
                <Sparkles className="h-4 w-4" />
                Bản Muse ({story.museChapterCount ?? 0} ch.)
              </Link>
            )}
            {story.originalSlug && (
              <Link
                to={storyPath(story.originalSlug)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 px-4 py-2.5 text-sm font-semibold hover:border-amber-500 dark:border-slate-700"
              >
                Xem bản gốc đầy đủ
              </Link>
            )}
            {story.sketchSlug && (
              <Link
                to={sketchPath(story.sketchSlug)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 px-4 py-2.5 text-sm font-semibold hover:border-amber-500 dark:border-slate-700"
              >
                <Images className="h-4 w-4" />
                Phác họa
              </Link>
            )}
            <ShareButton
              shareTitle={story.title}
              path={storyPath(story.slug)}
              label="Chia sẻ truyện"
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 px-4 py-2.5 text-sm font-semibold hover:border-amber-500 dark:border-slate-700"
            >
              <Share2 className="h-4 w-4" />
              Chia sẻ
            </ShareButton>
          </div>
        </div>
      </section>

      <section className="mt-10">
        <h2 className="mb-3 border-b border-stone-200 pb-2 text-xl font-bold dark:border-slate-800">
          Văn án
        </h2>
        <div className="space-y-3 leading-relaxed text-stone-700 dark:text-slate-300">
          {story.synopsis.split(/\n\s*\n/).map((para, i) => (
            <p key={i}>{para}</p>
          ))}
        </div>
      </section>

      <section className="mt-10">
        <div className="mb-3 flex items-center justify-between border-b border-stone-200 pb-2 dark:border-slate-800">
          <h2 className="text-xl font-bold">
            Danh sách chương <span className="text-base font-normal text-stone-500">({story.chapterCount})</span>
          </h2>
          <div className="flex items-center gap-1">
            {listOverflows && (
              <>
                <button
                  type="button"
                  onClick={() => scrollList('top')}
                  title="Lên đầu danh sách"
                  aria-label="Lên đầu danh sách"
                  className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 hover:text-amber-600 dark:text-slate-400 dark:hover:bg-slate-800"
                >
                  <ArrowUpToLine className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollList('bottom')}
                  title="Xuống cuối danh sách"
                  aria-label="Xuống cuối danh sách"
                  className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 hover:text-amber-600 dark:text-slate-400 dark:hover:bg-slate-800"
                >
                  <ArrowDownToLine className="h-3.5 w-3.5" />
                </button>
              </>
            )}
            {chapters.length > 1 && (
              <button
                type="button"
                onClick={() => setNewestFirst((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-stone-500 hover:bg-stone-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <ArrowUpDown className="h-3.5 w-3.5" />
                {newestFirst ? 'Mới nhất trước' : 'Cũ nhất trước'}
              </button>
            )}
          </div>
        </div>

        <div
          ref={listRef}
          className="max-h-[min(60vh,560px)] overflow-y-auto overscroll-contain rounded-xl border border-stone-200 px-4 dark:border-slate-800"
        >
          {chapters.length === 0 ? (
            <p className="py-8 text-center text-sm text-stone-500 dark:text-slate-400">
              Truyện đang chuẩn bị phát hành chương đầu tiên.
            </p>
          ) : (
            <ul className="grid gap-x-6 sm:grid-cols-2">
              {chapters.map((ch) => (
                <li key={ch.number}>
                  <Link
                    ref={history?.chapterNumber === ch.number ? activeRef : undefined}
                    to={chapterPath(story.slug, ch.number)}
                    className={`flex items-baseline justify-between gap-3 border-b border-dashed border-stone-200 py-2.5 text-sm hover:text-amber-600 dark:border-slate-800 ${
                      history?.chapterNumber === ch.number ? 'font-semibold text-amber-700 dark:text-amber-400' : ''
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className="truncate">{ch.title}</span>
                      {ch.kind === 'afterword' && (
                        <span className="inline-flex shrink-0 items-center rounded-full bg-stone-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-stone-700 dark:bg-slate-700/80 dark:text-slate-300">
                          Lời Bạt
                        </span>
                      )}
                      {ch.hasMuse && (
                        <span
                          title="Chương này đã có Bản Muse"
                          className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300"
                        >
                          <Sparkles className="h-2.5 w-2.5" />
                          Muse
                        </span>
                      )}
                    </span>
                    <span className="flex shrink-0 items-center gap-2.5 text-xs text-stone-400 dark:text-slate-500">
                      {views !== null && (views.chapters[String(ch.number)] ?? 0) > 0 && (
                        <span
                          className="inline-flex items-center gap-1"
                          title={`${(views.chapters[String(ch.number)] ?? 0).toLocaleString('vi-VN')} lượt đọc`}
                        >
                          <Eye className="h-3 w-3" />
                          {formatCompactNumber(views.chapters[String(ch.number)] ?? 0)}
                        </span>
                      )}
                      <span>{formatDateVi(ch.publishedAt)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
      <ScrollButtons />
    </div>
  );
}

