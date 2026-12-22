import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bookmark, Clock, Headphones, Quote, Trash2 } from 'lucide-react';
import { StoryCard } from '../components/StoryCard';
import { useAudio } from '../context/AudioContext';
import { assetUrl, getCatalog, getChapterDetail } from '../lib/data';
import { chapterPath, storyPath } from '../lib/site-meta.mjs';
import {
  getBookmarkedSlugs,
  getParagraphBookmarks,
  getReadingHistory,
  removeParagraphBookmark,
} from '../lib/storage';
import type {
  ParagraphBookmark,
  ReadingHistoryItem,
  StorySummary,
} from '../types/novel';

type LibraryTab = 'history' | 'bookmarks' | 'quotes';

export function LibraryPage() {
  const [tab, setTab] = useState<LibraryTab>('history');
  const [stories, setStories] = useState<StorySummary[]>([]);
  const [history, setHistory] = useState<ReadingHistoryItem[]>([]);
  const [savedSlugs, setSavedSlugs] = useState<string[]>([]);
  const [quotes, setQuotes] = useState<ParagraphBookmark[]>([]);
  const { playChapter } = useAudio();

  useEffect(() => {
    getCatalog()
      .then((c) => setStories(c.stories))
      .catch(() => {});
    setHistory(getReadingHistory());
    setSavedSlugs(getBookmarkedSlugs());
    setQuotes(getParagraphBookmarks());
  }, []);

  const bookmarkedStories = useMemo(
    () => stories.filter((s) => savedSlugs.includes(s.slug)),
    [stories, savedSlugs]
  );

  const handleResumeAudio = async (item: ReadingHistoryItem) => {
    const ch = await getChapterDetail(item.storySlug, item.chapterNumber);
    await playChapter(ch, {
      startParagraphIndex: item.paragraphIndex || 0,
      startTimeSec: item.audioTime || 0,
      autoPlay: true,
    });
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <div>
        <h1 className="text-2xl font-bold text-stone-900 sm:text-3xl dark:text-slate-100">
          Tủ Truyện Cá Nhân
        </h1>
        <p className="mt-1 text-sm text-stone-500 dark:text-slate-400">
          Lịch sử đọc/nghe, truyện đã đánh dấu và những đoạn văn yêu thích của bạn.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-stone-200 pb-3 dark:border-slate-800">
        <button
          type="button"
          onClick={() => setTab('history')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold ${
            tab === 'history'
              ? 'bg-amber-600 text-white'
              : 'text-stone-600 hover:bg-stone-200/60 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          <Clock className="h-4 w-4" />
          Đọc &amp; Nghe gần đây ({history.length})
        </button>

        <button
          type="button"
          onClick={() => setTab('bookmarks')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold ${
            tab === 'bookmarks'
              ? 'bg-amber-600 text-white'
              : 'text-stone-600 hover:bg-stone-200/60 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          <Bookmark className="h-4 w-4" />
          Truyện đã lưu ({bookmarkedStories.length})
        </button>

        <button
          type="button"
          onClick={() => setTab('quotes')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold ${
            tab === 'quotes'
              ? 'bg-amber-600 text-white'
              : 'text-stone-600 hover:bg-stone-200/60 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          <Quote className="h-4 w-4" />
          Đoạn đã đánh dấu ({quotes.length})
        </button>
      </div>

      {tab === 'history' && (
        <div>
          {history.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-stone-300 py-14 text-center text-stone-500 dark:border-slate-700">
              Bạn chưa đọc hoặc nghe bộ truyện nào.
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {history.map((item) => (
                <div
                  key={item.storySlug}
                  className="flex items-center gap-4 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
                >
                  {item.storyCover && (
                    <Link
                      to={storyPath(item.storySlug)}
                      className="h-24 w-16 shrink-0 overflow-hidden rounded-lg bg-stone-900"
                    >
                      <img
                        src={assetUrl(item.storyCover)}
                        alt={item.storyTitle}
                        className="h-full w-full object-cover"
                      />
                    </Link>
                  )}
                  <div className="min-w-0 flex-1">
                    <Link
                      to={storyPath(item.storySlug)}
                      className="block truncate text-base font-bold text-stone-900 hover:text-amber-700 dark:text-slate-100"
                    >
                      {item.storyTitle}
                    </Link>
                    <p className="mt-0.5 truncate text-sm text-stone-600 dark:text-slate-300">
                      {item.chapterTitle}
                    </p>
                    <p className="mt-0.5 text-xs text-stone-400">
                      {item.mode === 'listen' ? 'Đang nghe dở' : 'Đang đọc dở'} ·{' '}
                      {new Date(item.updatedAt).toLocaleDateString('vi-VN')}
                    </p>
                    <div className="mt-2.5 flex items-center gap-2">
                      <Link
                        to={chapterPath(item.storySlug, item.chapterNumber)}
                        className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
                      >
                        Đọc tiếp
                      </Link>
                      <button
                        type="button"
                        onClick={() => void handleResumeAudio(item)}
                        className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Headphones className="h-3.5 w-3.5 text-emerald-600" />
                        Nghe tiếp
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'bookmarks' && (
        <div>
          {bookmarkedStories.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-stone-300 py-14 text-center text-stone-500 dark:border-slate-700">
              Chưa có truyện nào trong tủ lưu. Hãy bấm "Lưu tủ truyện" ở trang chi tiết!
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {bookmarkedStories.map((s) => (
                <StoryCard key={s.slug} story={s} />
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'quotes' && (
        <div className="space-y-3">
          {quotes.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-stone-300 py-14 text-center text-stone-500 dark:border-slate-700">
              Chưa có đoạn văn nào được đánh dấu. Khi đọc chương, rê chuột vào đoạn hay và bấm biểu tượng đánh dấu.
            </div>
          ) : (
            quotes.map((q) => (
              <div
                key={q.id}
                className="flex items-start justify-between gap-4 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
              >
                <Link
                  to={`${chapterPath(q.storySlug, q.chapterNumber)}?p=${q.paragraphIndex}`}
                  className="min-w-0 flex-1 group"
                >
                  <div className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                    {q.storyTitle} · {q.chapterTitle}
                  </div>
                  <p className="mt-1.5 text-sm italic text-stone-700 group-hover:text-stone-900 dark:text-slate-300 dark:group-hover:text-white">
                    “{q.excerpt}...”
                  </p>
                </Link>
                <button
                  type="button"
                  onClick={() => setQuotes(removeParagraphBookmark(q.id))}
                  title="Xóa đánh dấu"
                  className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-red-600 dark:hover:bg-slate-800"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
