import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowUpDown, BookOpen } from 'lucide-react';
import { assetUrl, getStoryDetail } from '../lib/data';
import { formatDateVi, formatStatusLabel, formatWordCount } from '../lib/format';
import { getStoryHistory } from '../lib/storage';
import type { StoryDetail } from '../types/novel';

export function StoryDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const [story, setStory] = useState<StoryDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [newestFirst, setNewestFirst] = useState(false);

  const history = useMemo(() => (slug ? getStoryHistory(slug) : null), [slug]);

  useEffect(() => {
    if (!slug) return;
    setError(null);
    getStoryDetail(slug)
      .then(setStory)
      .catch((err) => setError(err instanceof Error ? err.message : 'Không tải được truyện'));
  }, [slug]);

  const chapters = useMemo(() => {
    if (!story) return [];
    return newestFirst ? [...story.chapters].reverse() : story.chapters;
  }, [story, newestFirst]);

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
          <h1 className="font-serif text-3xl font-bold leading-tight">{story.title}</h1>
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
                to={`/doc/${story.slug}/${firstChapter.number}`}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-amber-700"
              >
                <BookOpen className="h-4 w-4" />
                Đọc từ đầu
              </Link>
            )}
            {history && (
              <Link
                to={`/doc/${story.slug}/${history.chapterNumber}`}
                className="inline-flex items-center gap-2 rounded-xl border border-stone-300 px-5 py-2.5 text-sm font-semibold hover:border-amber-500 dark:border-slate-700"
              >
                Đọc tiếp chương {history.chapterNumber}
              </Link>
            )}
          </div>
        </div>
      </section>

      <section className="mt-10">
        <h2 className="mb-3 border-b border-stone-200 pb-2 font-serif text-xl font-bold dark:border-slate-800">
          Văn án
        </h2>
        <div className="space-y-3 font-serif leading-relaxed text-stone-700 dark:text-slate-300">
          {story.synopsis.split(/\n\s*\n/).map((para, i) => (
            <p key={i}>{para}</p>
          ))}
        </div>
      </section>

      <section className="mt-10">
        <div className="mb-3 flex items-center justify-between border-b border-stone-200 pb-2 dark:border-slate-800">
          <h2 className="font-serif text-xl font-bold">
            Danh sách chương <span className="text-base font-normal text-stone-500">({story.chapterCount})</span>
          </h2>
          <button
            type="button"
            onClick={() => setNewestFirst((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-stone-500 hover:bg-stone-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <ArrowUpDown className="h-3.5 w-3.5" />
            {newestFirst ? 'Mới nhất trước' : 'Cũ nhất trước'}
          </button>
        </div>

        <ul className="grid gap-x-6 sm:grid-cols-2">
          {chapters.map((ch) => (
            <li key={ch.number}>
              <Link
                to={`/doc/${story.slug}/${ch.number}`}
                className={`flex items-baseline justify-between gap-3 border-b border-dashed border-stone-200 py-2.5 text-sm hover:text-amber-600 dark:border-slate-800 ${
                  history?.chapterNumber === ch.number ? 'font-semibold text-amber-700 dark:text-amber-400' : ''
                }`}
              >
                <span className="truncate">{ch.title}</span>
                <span className="shrink-0 text-xs text-stone-400 dark:text-slate-500">
                  {formatDateVi(ch.publishedAt)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

