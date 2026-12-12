import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Headphones, Search, SlidersHorizontal } from 'lucide-react';
import { StoryCard } from '../components/StoryCard';
import { getCatalog } from '../lib/data';
import type { CatalogData } from '../types/novel';

export function BrowsePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [catalog, setCatalog] = useState<CatalogData | null>(null);

  const query = searchParams.get('q') || '';
  const selectedGenre = searchParams.get('genre') || '';
  const selectedStatus = searchParams.get('status') || 'all';
  const onlyAiAudio = searchParams.get('audio') === '1';
  const sortBy = searchParams.get('sort') || 'updated';

  useEffect(() => {
    getCatalog()
      .then(setCatalog)
      .catch(() => {});
  }, []);

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (!value || value === 'all') {
      next.delete(key);
    } else {
      next.set(key, value);
    }
    setSearchParams(next, { replace: true });
  };

  const filtered = useMemo(() => {
    if (!catalog) return [];
    const q = query.trim().toLowerCase();
    const list = catalog.stories.filter((s) => {
      if (q) {
        const hit =
          s.title.toLowerCase().includes(q) ||
          s.author.toLowerCase().includes(q) ||
          s.synopsis.toLowerCase().includes(q) ||
          s.genres.some((g) => g.toLowerCase().includes(q)) ||
          s.tags.some((t) => t.toLowerCase().includes(q));
        if (!hit) return false;
      }
      if (selectedGenre && !s.genres.includes(selectedGenre)) return false;
      if (selectedStatus !== 'all' && s.status !== selectedStatus) return false;
      if (onlyAiAudio && !s.hasAiAudio) return false;
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'chapters') return b.chapterCount - a.chapterCount;
      if (sortBy === 'words') return b.totalWords - a.totalWords;
      if (sortBy === 'title') return a.title.localeCompare(b.title, 'vi');
      return b.updatedAt.localeCompare(a.updatedAt);
    });

    return list;
  }, [catalog, query, selectedGenre, selectedStatus, onlyAiAudio, sortBy]);

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <div>
        <h1 className="font-serif text-2xl font-bold text-stone-900 sm:text-3xl dark:text-slate-100">
          Kho Truyện Nguyên Sang
        </h1>
        <p className="mt-1 text-sm text-stone-500 dark:text-slate-400">
          Lọc theo thể loại, trạng thái hoặc chỉ hiện các bộ truyện đã tạo sẵn giọng đọc AI.
        </p>
      </div>

      {/* Filters bar */}
      <div className="space-y-4 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="grid gap-3 md:grid-cols-[1fr_auto_auto_auto]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => updateParam('q', e.target.value)}
              placeholder="Tìm tên truyện, tác giả, tag..."
              className="h-10 w-full rounded-xl border border-stone-200 bg-stone-50 pl-9 pr-3 text-sm focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <select
            value={selectedStatus}
            onChange={(e) => updateParam('status', e.target.value)}
            className="h-10 rounded-xl border border-stone-200 bg-stone-50 px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="all">Mọi trạng thái</option>
            <option value="ongoing">Đang ra</option>
            <option value="completed">Hoàn thành</option>
            <option value="hiatus">Tạm ngưng</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => updateParam('sort', e.target.value)}
            className="h-10 rounded-xl border border-stone-200 bg-stone-50 px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="updated">Mới cập nhật</option>
            <option value="chapters">Nhiều chương nhất</option>
            <option value="words">Dài nhất (số chữ)</option>
            <option value="title">Tên A → Z</option>
          </select>

          <button
            type="button"
            onClick={() => updateParam('audio', onlyAiAudio ? '' : '1')}
            className={`inline-flex h-10 items-center justify-center gap-2 rounded-xl border px-3.5 text-sm font-medium transition-colors ${
              onlyAiAudio
                ? 'border-emerald-600 bg-emerald-600 text-white'
                : 'border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
            }`}
          >
            <Headphones className="h-4 w-4" />
            Có giọng AI
          </button>
        </div>

        {/* Genre pills */}
        {catalog && catalog.genres.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="mr-1 inline-flex items-center gap-1 text-xs font-semibold text-stone-500 dark:text-slate-400">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Thể loại:
            </span>
            <button
              type="button"
              onClick={() => updateParam('genre', '')}
              className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                !selectedGenre
                  ? 'bg-amber-600 text-white'
                  : 'bg-stone-100 text-stone-600 hover:bg-stone-200 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              Tất cả
            </button>
            {catalog.genres.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() =>
                  updateParam('genre', selectedGenre === g ? '' : g)
                }
                className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                  selectedGenre === g
                    ? 'bg-amber-600 text-white'
                    : 'bg-stone-100 text-stone-600 hover:bg-stone-200 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Results */}
      {!catalog ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="aspect-[2/3] animate-pulse rounded-2xl bg-stone-200 dark:bg-slate-800"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 py-16 text-center text-stone-500 dark:border-slate-700 dark:text-slate-400">
          Không có bộ truyện nào khớp bộ lọc hiện tại.
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {filtered.map((story) => (
            <StoryCard key={story.slug} story={story} />
          ))}
        </div>
      )}
    </div>
  );
}
