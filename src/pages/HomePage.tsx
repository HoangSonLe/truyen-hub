import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, UserRound } from 'lucide-react';
import { SITE_CONFIG } from '../config/site';
import { assetUrl, getCatalog } from '../lib/data';
import { formatDateVi, formatStatusLabel, formatViewCount } from '../lib/format';
import { usePageMeta } from '../lib/seo';
import { HOME_DESCRIPTION, HOME_TITLE, storyPath } from '../lib/site-meta.mjs';
import { getAllStoryViews } from '../lib/views';
import type { StorySummary } from '../types/novel';

export function HomePage() {
  const [stories, setStories] = useState<StorySummary[] | null>(null);
  const [storyViews, setStoryViews] = useState<Record<string, number> | null>(null);
  const [error, setError] = useState<string | null>(null);

  usePageMeta({ title: HOME_TITLE, description: HOME_DESCRIPTION, path: '/' });

  useEffect(() => {
    let cancelled = false;
    getCatalog()
      .then((data) => {
        if (!cancelled) setStories(data.stories);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Không tải được danh sách truyện');
      });
    getAllStoryViews().then((data) => {
      if (!cancelled && data) setStoryViews(data);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <h1 className="mb-1 text-2xl font-bold">{SITE_CONFIG.tagline}</h1>
      <p className="mb-8 text-sm text-stone-500 dark:text-slate-400">{SITE_CONFIG.description}</p>

      {error && <p className="text-red-600 dark:text-red-400">{error}</p>}

      {!stories && !error && (
        <div className="h-48 animate-pulse rounded-2xl bg-stone-200/60 dark:bg-slate-800/60" />
      )}

      <div className="space-y-4">
        {stories?.map((s) => (
          <Link
            key={s.slug}
            to={storyPath(s.slug)}
            className="flex gap-4 rounded-2xl border border-stone-200 bg-white p-4 transition-colors hover:border-amber-500 dark:border-slate-800 dark:bg-slate-900/60"
          >
            {s.cover && (
              <img
                src={assetUrl(s.cover)}
                alt={s.title}
                className="aspect-[2/3] w-24 shrink-0 rounded-lg object-cover shadow sm:w-28"
              />
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold">{s.title}</h2>
                {s.guest && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-semibold text-sky-800 dark:bg-sky-500/20 dark:text-sky-300">
                    <UserRound className="h-3 w-3" />
                    Khách mời
                  </span>
                )}
                {s.editionLabel && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                    <Sparkles className="h-3 w-3" />
                    {s.editionLabel}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-sm text-stone-500 dark:text-slate-400">
                {s.author} · {formatStatusLabel(s.status)} · {s.chapterCount} chương
                {s.museSlug && (s.museChapterCount ?? 0) > 0 && ` · ${s.museChapterCount} ch. Bản Muse`}
                {storyViews !== null && ` · ${formatViewCount(storyViews[s.slug] ?? 0)}`}
              </p>
              <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-stone-700 dark:text-slate-300">
                {s.synopsis}
              </p>
              {s.latestChapter && (
                <p className="mt-2 text-xs text-stone-500 dark:text-slate-500">
                  Mới nhất: {s.latestChapter.title} · {formatDateVi(s.latestChapter.publishedAt)}
                </p>
              )}
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
