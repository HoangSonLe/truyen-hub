import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, Facebook, MoreHorizontal, Send, Share2, X } from 'lucide-react';
import { copyText } from '../lib/clipboard';

interface ShareModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  text: string;
  url: string;
}

function XLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z" />
    </svg>
  );
}

const targetClass =
  'flex flex-col items-center gap-1.5 rounded-xl p-2 text-xs font-medium text-stone-600 hover:bg-stone-100 dark:text-slate-300 dark:hover:bg-slate-800';
const circleClass = 'flex h-11 w-11 items-center justify-center rounded-full text-white';

export function ShareModal({ open, onClose, title, text, url }: ShareModalProps) {
  const [copied, setCopied] = useState(false);
  const linkRef = useRef<HTMLElement>(null);
  const canNativeShare = 'share' in navigator;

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

  if (!open) return null;

  const copy = async () => {
    if (await copyText(url, linkRef.current)) setCopied(true);
  };

  const u = encodeURIComponent(url);
  const t = encodeURIComponent(text);
  // Messenger, Zalo cần app ID mới chia sẻ được từ web; trên điện thoại đã có bảng chia sẻ của máy
  const targets: { name: string; href: string; icon: ReactNode; color: string }[] = [
    {
      name: 'Facebook',
      href: `https://www.facebook.com/sharer/sharer.php?u=${u}`,
      icon: <Facebook className="h-5 w-5" />,
      color: 'bg-[#1877f2]',
    },
    {
      name: 'X',
      href: `https://x.com/intent/tweet?text=${t}&url=${u}`,
      icon: <XLogo className="h-4.5 w-4.5" />,
      color: 'bg-black dark:bg-slate-700',
    },
    {
      name: 'Telegram',
      href: `https://t.me/share/url?url=${u}&text=${t}`,
      icon: <Send className="-ml-0.5 h-5 w-5" />,
      color: 'bg-[#229ed9]',
    },
  ];

  return createPortal(
    <div
      className="donate-backdrop fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm sm:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-title"
    >
      <div
        className="donate-pop relative flex max-h-full w-full max-w-md flex-col overflow-y-auto rounded-3xl bg-white shadow-2xl dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3 px-5 pt-5 pb-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-rose-500 text-white shadow-md shadow-rose-500/20">
            <Share2 className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 id="share-title" className="text-lg font-bold text-stone-900 dark:text-slate-100">
              Chia sẻ
            </h2>
            <p className="line-clamp-2 text-sm leading-snug text-stone-500 dark:text-slate-400">{title}</p>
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

        <div className={`grid gap-1 px-3 ${canNativeShare ? 'grid-cols-4' : 'grid-cols-3'}`}>
          {targets.map((target) => (
            <a
              key={target.name}
              href={target.href}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onClose}
              className={targetClass}
            >
              <span className={`${circleClass} ${target.color}`}>{target.icon}</span>
              {target.name}
            </a>
          ))}
          {canNativeShare && (
            <button
              type="button"
              onClick={() => navigator.share({ title, text, url }).then(onClose, () => {})}
              className={targetClass}
            >
              <span className={`${circleClass} bg-stone-500 dark:bg-slate-600`}>
                <MoreHorizontal className="h-5 w-5" />
              </span>
              Khác
            </button>
          )}
        </div>

        <div className="px-5 pt-3 pb-5">
          <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-stone-400 dark:text-slate-500">
            Link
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
      </div>
    </div>,
    document.body
  );
}
