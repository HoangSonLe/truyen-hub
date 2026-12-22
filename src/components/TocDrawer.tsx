import { useEffect, useRef } from 'react';
import { Sparkles, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { scrollChildToCenter } from '../lib/scroll';
import { chapterPath } from '../lib/site-meta.mjs';
import type { StoryDetail } from '../types/novel';

interface TocDrawerProps {
  open: boolean;
  story: StoryDetail | null;
  currentChapterNumber: number;
  onClose: () => void;
}

export function TocDrawer({
  open,
  story,
  currentChapterNumber,
  onClose,
}: TocDrawerProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef<HTMLAnchorElement>(null);

  // Mở mục lục là thấy ngay chương đang đọc
  useEffect(() => {
    if (open && listRef.current && activeRef.current) {
      scrollChildToCenter(listRef.current, activeRef.current);
    }
  }, [open, story, currentChapterNumber]);

  if (!open || !story) return null;

  const arcMap = new Map(story.arcs.map((a) => [a.id, a]));
  const grouped = new Map<string, typeof story.chapters>();

  for (const ch of story.chapters) {
    const key = ch.arc || 'mac-dinh';
    const arr = grouped.get(key) || [];
    arr.push(ch);
    grouped.set(key, arr);
  }

  return (
    <div className="fixed inset-0 z-50 flex bg-black/50" onClick={onClose}>
      <aside
        className="flex h-full w-full max-w-sm flex-col bg-white shadow-2xl dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-stone-200 px-4 py-3.5 dark:border-slate-800">
          <div className="min-w-0">
            <h3 className="truncate text-base font-bold text-stone-900 dark:text-slate-100">
              {story.title}
            </h3>
            <p className="text-xs text-stone-500 dark:text-slate-400">
              Mục lục · {story.chapterCount} chương
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div ref={listRef} className="flex-1 overflow-y-auto overscroll-contain p-4 space-y-5">
          {Array.from(grouped.entries()).map(([arcId, chapters]) => {
            const arc = arcMap.get(arcId);
            return (
              <div key={arcId}>
                <div className="mb-2 text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                  {arc ? arc.title : 'Danh sách chương'}
                </div>
                <div className="space-y-1">
                  {chapters.map((ch) => {
                    const active = ch.number === currentChapterNumber;
                    return (
                      <Link
                        key={ch.number}
                        ref={active ? activeRef : undefined}
                        to={chapterPath(story.slug, ch.number)}
                        onClick={onClose}
                        className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm transition-colors ${
                          active
                            ? 'bg-amber-600/15 font-semibold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                            : 'text-stone-700 hover:bg-stone-100 dark:text-slate-300 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span className="truncate">{ch.title}</span>
                        <span className="flex shrink-0 items-center gap-1">
                          {ch.kind === 'afterword' && (
                            <span className="rounded-full bg-stone-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-stone-600 dark:bg-slate-700/80 dark:text-slate-300">
                              Lời Bạt
                            </span>
                          )}
                          {ch.hasMuse && (
                            <Sparkles
                              className="h-3 w-3 shrink-0 text-amber-500"
                              aria-label="Có Bản Muse"
                            />
                          )}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </aside>
    </div>
  );
}
