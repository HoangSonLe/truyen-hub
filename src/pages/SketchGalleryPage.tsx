import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { ScrollButtons } from '../components/ScrollButtons';
import { assetUrl, getSketchGallery, getStoryDetail } from '../lib/data';
import { usePageMeta } from '../lib/seo';
import { SKETCH_GROUP_LABELS, sketchDescription, sketchPath, sketchTitle, storyPath } from '../lib/site-meta.mjs';
import type { SketchGallery, SketchItem, StoryDetail } from '../types/novel';

const groupLabel = (id: string) => SKETCH_GROUP_LABELS[id] ?? id;

function volumeShortLabel(id: string) {
  const m = /^quyen-(\d+)$/.exec(id);
  if (m) return `Quyển ${m[1]}`;
  return id === 'chung' ? 'Chung' : id;
}

function volumeLabel(id: string, story: StoryDetail | null) {
  const arc = story?.arcs.find((a) => a.id === id);
  if (arc) return arc.title;
  return id === 'chung' ? 'Thiết kế chung' : volumeShortLabel(id);
}

function SketchCard({ item }: { item: SketchItem }) {
  const multi = item.images.length > 1;
  return (
    <figure className={multi ? 'md:col-span-2' : ''}>
      <div className={`grid gap-3 ${multi ? 'sm:grid-cols-2' : ''}`}>
        {item.images.map((img, i) => (
          <img
            key={img.src}
            src={assetUrl(img.src)}
            width={img.width}
            height={img.height}
            loading="lazy"
            decoding="async"
            alt={multi ? `${item.name} — cách hình dung ${i + 1}` : item.name}
            className="h-auto max-h-[85vh] w-full rounded-xl border border-stone-200 bg-stone-200/60 object-contain dark:border-slate-800 dark:bg-slate-800/60"
          />
        ))}
      </div>
      <figcaption className="mt-2 text-sm">
        <span className="font-semibold">{item.name}</span>
        {multi && (
          <span className="ml-2 text-xs text-stone-500 dark:text-slate-400">
            {item.images.length} cách hình dung
          </span>
        )}
        {item.desc && <p className="mt-1 text-stone-600 dark:text-slate-400">{item.desc}</p>}
      </figcaption>
    </figure>
  );
}

export function SketchGalleryPage() {
  const { slug } = useParams<{ slug: string }>();
  const [gallery, setGallery] = useState<SketchGallery | null>(null);
  const [story, setStory] = useState<StoryDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const navRef = useRef<HTMLElement>(null);

  usePageMeta(
    gallery && story
      ? {
          title: sketchTitle(story.title),
          description: sketchDescription(story.title, gallery),
          path: sketchPath(gallery.story),
        }
      : null
  );

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    window.scrollTo(0, 0);
    setError(null);
    getSketchGallery(slug)
      .then((data) => {
        if (!cancelled) setGallery(data);
      })
      .catch(() => {
        if (!cancelled) setError('Truyện này chưa có ảnh phác họa');
      });
    getStoryDetail(slug)
      .then((data) => {
        if (!cancelled) setStory(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const sections = useMemo(
    () =>
      gallery?.volumes.flatMap((v) => v.groups.map((g) => `${v.id}-${g.id}`)) ?? [],
    [gallery]
  );

  // Đánh dấu mục đang xem trên thanh mục lục và kéo chip đó vào giữa thanh (chỉ cuộn ngang)
  useEffect(() => {
    if (sections.length === 0) return;
    const update = () => {
      let current = sections[0];
      for (const id of sections) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= 140) current = id;
      }
      setActiveId(current);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, [sections]);

  useEffect(() => {
    const nav = navRef.current;
    const chip = activeId ? nav?.querySelector<HTMLElement>(`[data-section="${activeId}"]`) : null;
    if (nav && chip) {
      nav.scrollTo({
        left: chip.offsetLeft - (nav.clientWidth - chip.offsetWidth) / 2,
        behavior: 'smooth',
      });
    }
  }, [activeId]);

  const jumpTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  if (error) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <p className="text-red-600 dark:text-red-400">{error}</p>
        <Link to={slug ? storyPath(slug) : '/'} className="mt-4 inline-block text-amber-600 underline">
          Về trang truyện
        </Link>
      </div>
    );
  }

  if (!gallery) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <div className="h-64 animate-pulse rounded-2xl bg-stone-200/60 dark:bg-slate-800/60" />
      </div>
    );
  }

  const items = gallery.volumes.flatMap((v) => v.groups.flatMap((g) => g.items));
  const imageCount = items.reduce((sum, item) => sum + item.images.length, 0);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <Link
        to={storyPath(slug!)}
        className="inline-flex items-center gap-1.5 text-sm text-stone-500 hover:text-amber-600 dark:text-slate-400"
      >
        <ArrowLeft className="h-4 w-4" />
        {story?.title ?? 'Về trang truyện'}
      </Link>
      <h1 className="mt-2 text-3xl font-bold leading-tight">Phác họa</h1>
      <p className="mt-2 leading-relaxed text-stone-600 dark:text-slate-400">
        Hình dung nhân vật, bối cảnh và vật phẩm trong truyện. Nhiều mục có hơn một cách hình dung, cứ chọn bản hợp
        trí tưởng tượng của bạn. Ảnh có thể hé lộ tình tiết các chương sau.
      </p>
      <p className="mt-1 text-sm text-stone-500 dark:text-slate-500">
        {items.length} mục · {imageCount} ảnh
      </p>

      <nav
        ref={navRef}
        aria-label="Mục lục phác họa"
        className="sticky top-14 z-20 -mx-4 mt-6 flex items-center gap-1.5 overflow-x-auto border-b border-stone-200 bg-[#f8f7f4]/90 px-4 py-2 backdrop-blur-sm sm:-mx-6 sm:px-6 dark:border-slate-800 dark:bg-[#0d1117]/90"
      >
        {gallery.volumes.map((volume, index) => (
          <div key={volume.id} className={`flex shrink-0 items-center gap-1.5 ${index > 0 ? 'ml-3' : ''}`}>
            <button
              type="button"
              onClick={() => jumpTo(volume.id)}
              className="px-1 text-xs font-bold uppercase tracking-wide text-stone-500 hover:text-amber-600 dark:text-slate-400"
            >
              {volumeShortLabel(volume.id)}
            </button>
            {volume.groups.map((group) => {
              const id = `${volume.id}-${group.id}`;
              return (
                <button
                  key={id}
                  type="button"
                  data-section={id}
                  onClick={() => jumpTo(id)}
                  className={`shrink-0 rounded-full border px-3 py-1 text-xs font-semibold ${
                    activeId === id
                      ? 'border-amber-500 bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'
                      : 'border-stone-300 hover:border-amber-500 dark:border-slate-700'
                  }`}
                >
                  {groupLabel(group.id)}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {gallery.volumes.map((volume) => (
        <section key={volume.id} id={volume.id} className="mt-10 scroll-mt-32">
          <h2 className="border-b border-stone-200 pb-2 text-xl font-bold dark:border-slate-800">
            {volumeLabel(volume.id, story)}
          </h2>
          {volume.groups.map((group) => (
            <div key={group.id} id={`${volume.id}-${group.id}`} className="mt-6 scroll-mt-32">
              <h3 className="mb-3 text-lg font-semibold">
                {groupLabel(group.id)}{' '}
                <span className="text-sm font-normal text-stone-500">({group.items.length})</span>
              </h3>
              <div className="grid gap-x-5 gap-y-8 md:grid-flow-dense md:grid-cols-2">
                {group.items.map((item) => (
                  <SketchCard key={item.images[0].src} item={item} />
                ))}
              </div>
            </div>
          ))}
        </section>
      ))}
      <ScrollButtons />
    </div>
  );
}
