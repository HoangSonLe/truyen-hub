import { Headphones, BookText, Sparkles, UserRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { assetUrl } from '../lib/data';
import { formatMinutes, formatStatusLabel, formatWordCount } from '../lib/format';
import { storyPath } from '../lib/site-meta.mjs';
import type { StorySummary } from '../types/novel';

interface StoryCardProps {
  story: StorySummary;
}

export function StoryCard({ story }: StoryCardProps) {
  return (
    <Link
      to={storyPath(story.slug)}
      className="group flex flex-col overflow-hidden rounded-2xl border border-stone-200/90 bg-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-amber-500/50 hover:shadow-md dark:border-slate-800 dark:bg-slate-900/90"
    >
      <div className="relative aspect-[2/3] w-full overflow-hidden bg-stone-900">
        {story.cover ? (
          <img
            src={assetUrl(story.cover)}
            alt={story.title}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center p-4 text-center">
            <span className="text-sm font-semibold text-stone-400">{story.title}</span>
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />

        {/* Top badges */}
        <div className="absolute left-2.5 right-2.5 top-2.5 flex items-center justify-between gap-1">
          <span className="rounded-full bg-black/65 px-2.5 py-0.5 text-[11px] font-medium text-stone-100 backdrop-blur-sm">
            {formatStatusLabel(story.status)}
          </span>
          <div className="flex items-center gap-1">
            {story.guest && (
              <span className="inline-flex items-center gap-1 rounded-full bg-sky-600/90 px-2 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-sm">
                <UserRound className="h-3 w-3" />
                Khách mời
              </span>
            )}
            {story.editionLabel && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-600/90 px-2 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-sm">
                <Sparkles className="h-3 w-3" />
                {story.editionLabel}
              </span>
            )}
            {story.hasAiAudio && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600/90 px-2 py-0.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur-sm">
                <Headphones className="h-3 w-3" />
                Audio AI
              </span>
            )}
          </div>
        </div>

        {/* Bottom stats */}
        <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between text-[11px] font-medium text-stone-200">
          <span className="inline-flex items-center gap-1">
            <BookText className="h-3 w-3 text-amber-400" />
            {story.chapterCount} chương
          </span>
          <span>{formatMinutes(story.totalListeningMinutes)} nghe</span>
        </div>
      </div>

      <div className="flex flex-1 flex-col p-3.5">
        <h3 className="line-clamp-2 text-base font-bold leading-snug text-stone-900 group-hover:text-amber-700 dark:text-slate-100 dark:group-hover:text-amber-400">
          {story.title}
        </h3>
        <p className="mt-1 text-xs text-stone-500 dark:text-slate-400">
          {story.author} · {formatWordCount(story.totalWords)}
        </p>

        <div className="mt-2.5 flex flex-wrap gap-1">
          {story.genres.slice(0, 2).map((genre) => (
            <span
              key={genre}
              className="rounded-md bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-600 dark:bg-slate-800 dark:text-slate-300"
            >
              {genre}
            </span>
          ))}
        </div>
      </div>
    </Link>
  );
}
