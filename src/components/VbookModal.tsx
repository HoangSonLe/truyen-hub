import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, Puzzle, X } from 'lucide-react';
import { SITE_CONFIG } from '../config/site';

interface VbookModalProps {
  open: boolean;
  onClose: () => void;
}

const STEPS = [
  'Bấm “Sao chép link” ở trên.',
  'Mở app vBook, vào mục Extension (Tiện ích), chọn thêm kho rồi dán link vừa chép.',
  `Cài “${SITE_CONFIG.name}” trong danh sách hiện ra là đọc được ngay trong app.`,
];

function selectContents(el: HTMLElement) {
  const range = document.createRange();
  range.selectNodeContents(el);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

export function VbookModal({ open, onClose }: VbookModalProps) {
  const [copied, setCopied] = useState(false);
  const linkRef = useRef<HTMLElement>(null);
  const url = SITE_CONFIG.vbookRepoUrl;

  useEffect(() => {
    if (!open) return;
    setCopied(false);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      // Clipboard API bị chặn (http, webview trong app): bôi đen link, thử execCommand,
      // không được thì link vẫn đang bôi đen để người đọc tự chép
      if (!linkRef.current) return;
      selectContents(linkRef.current);
      if (document.execCommand('copy')) setCopied(true);
    }
  };

  if (!open) return null;

  return createPortal(
    <div
      className="donate-backdrop fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm sm:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="vbook-title"
    >
      <div
        className="donate-pop relative flex max-h-full w-full max-w-md flex-col overflow-y-auto rounded-3xl bg-white shadow-2xl dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3 px-5 pt-5 pb-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-rose-500 text-white shadow-md shadow-rose-500/20">
            <Puzzle className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2
              id="vbook-title"
              className="text-lg font-bold text-stone-900 dark:text-slate-100"
            >
              Đọc {SITE_CONFIG.name} trên app vBook
            </h2>
            <p className="text-sm leading-snug text-stone-500 dark:text-slate-400">
              vBook là app đọc truyện trên điện thoại, thêm nguồn truyện bằng extension. Gắn
              extension {SITE_CONFIG.name} vào là đọc truyện của trang ngay trong app, có trang
              chủ, thể loại, tìm kiếm và mục lục như các nguồn khác.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="-mr-1 -mt-1 rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-5">
          <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-stone-400 dark:text-slate-500">
            Link kho extension
          </div>
          <code
            ref={linkRef}
            className="block select-all break-all rounded-xl border border-stone-200 bg-stone-50 px-3 py-2.5 font-mono text-xs leading-relaxed text-stone-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200"
          >
            {url}
          </code>
          <button
            type="button"
            onClick={copy}
            className={`mt-2 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-md transition ${
              copied
                ? 'bg-emerald-500 shadow-emerald-500/20'
                : 'bg-gradient-to-r from-amber-500 to-rose-500 shadow-rose-500/20 hover:brightness-110'
            }`}
          >
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? 'Đã chép link' : 'Sao chép link'}
          </button>
        </div>

        <ol className="space-y-2.5 px-5 pt-4">
          {STEPS.map((step, i) => (
            <li key={i} className="flex gap-3 text-sm leading-snug text-stone-600 dark:text-slate-300">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-100 text-xs font-bold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                {i + 1}
              </span>
              <span>{step}</span>
            </li>
          ))}
        </ol>

        <p className="mx-5 mt-4 mb-5 rounded-xl bg-stone-50 px-3 py-2.5 text-xs leading-relaxed text-stone-500 dark:bg-slate-800/60 dark:text-slate-400">
          Mẹo: đã cài extension thì dán link truyện hoặc link chương của trang này vào vBook là
          mở thẳng truyện đó.
        </p>
      </div>
    </div>,
    document.body
  );
}
