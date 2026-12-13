import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Heart, Shuffle, X } from 'lucide-react';
import { assetUrl } from '../lib/data';
import type { DonateImage } from '../types/novel';
import { GiftIcon } from './GiftIcon';

interface DonateModalProps {
  open: boolean;
  images: DonateImage[];
  onClose: () => void;
}

// Túi xáo trộn dùng chung giữa các lần mở: đi hết lượt mới lặp lại, không trùng ảnh vừa xem
let bag: number[] = [];
let lastShown = -1;

function drawIndex(count: number): number {
  if (count <= 1) return 0;
  if (bag.length === 0) {
    bag = Array.from({ length: count }, (_, i) => i);
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
    if (bag[bag.length - 1] === lastShown) {
      [bag[0], bag[bag.length - 1]] = [bag[bag.length - 1], bag[0]];
    }
  }
  lastShown = bag.pop()!;
  return lastShown;
}

export function DonateModal({ open, images, onClose }: DonateModalProps) {
  const [index, setIndex] = useState(-1);
  const [loaded, setLoaded] = useState(false);
  const [spin, setSpin] = useState(0);

  const showNext = useCallback(() => {
    if (images.length === 0) return;
    setLoaded(false);
    setIndex(drawIndex(images.length));
    setSpin((s) => s + 1);
  }, [images.length]);

  useEffect(() => {
    if (!open) return;
    showNext();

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
  }, [open, onClose, showNext]);

  // Tải trước ảnh kế tiếp trong túi để bấm "Ảnh khác" hiện ngay
  useEffect(() => {
    const upcoming = bag[bag.length - 1];
    if (open && upcoming !== undefined && images[upcoming]) {
      new Image().src = assetUrl(images[upcoming].src);
    }
  }, [open, index, images]);

  if (!open || images.length === 0) return null;
  const image = images[index] ?? images[0];
  const src = assetUrl(image.src);
  const fileName = image.src.split('/').pop() || 'ung-ho-tac-gia.jpg';

  return createPortal(
    <div
      className="donate-backdrop fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm sm:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="donate-title"
    >
      <div
        className="donate-pop relative flex max-h-full w-full max-w-md flex-col overflow-hidden rounded-3xl bg-white shadow-2xl dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3 px-5 pt-5 pb-3">
          <GiftIcon className="h-10 w-10 shrink-0" />
          <div className="min-w-0 flex-1">
            <h2
              id="donate-title"
              className="text-lg font-bold text-stone-900 dark:text-slate-100"
            >
              Ủng hộ tác giả
            </h2>
            <p className="text-sm leading-snug text-stone-500 dark:text-slate-400">
              Truyện làm bạn vui thì mời tác giả ly cà phê nhé. Quét mã QR trong ảnh bằng app
              ngân hàng.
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

        <div className="relative mx-5 flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-2xl bg-stone-100 dark:bg-slate-800">
          {!loaded && (
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-amber-500 border-t-transparent" />
            </div>
          )}
          <img
            key={src}
            src={src}
            width={image.width}
            height={image.height}
            alt="Ảnh vui kèm mã QR ủng hộ tác giả"
            onLoad={() => setLoaded(true)}
            className={`max-h-[62vh] w-auto max-w-full object-contain transition-opacity duration-300 ${
              loaded ? 'donate-img-in opacity-100' : 'opacity-0'
            }`}
          />
        </div>

        <p className="px-5 pt-2 text-center text-xs text-stone-400 dark:text-slate-500">
          Trên điện thoại: bấm “Lưu ảnh” rồi mở app ngân hàng, chọn quét QR từ thư viện ảnh.
        </p>

        <div className="flex gap-2 p-5 pt-3">
          {images.length > 1 && (
            <button
              type="button"
              onClick={showNext}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-stone-200 px-4 py-2.5 text-sm font-semibold text-stone-700 hover:bg-stone-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Shuffle
                key={spin}
                className="donate-shuffle h-4 w-4"
              />
              Ảnh khác
            </button>
          )}
          <a
            href={src}
            download={fileName}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-rose-500 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-rose-500/20 hover:brightness-110"
          >
            <Download className="h-4 w-4" />
            Lưu ảnh
          </a>
        </div>

        <div className="flex items-center justify-center gap-1 pb-4 text-xs text-stone-400 dark:text-slate-500">
          Cảm ơn bạn đã đọc truyện <Heart className="h-3 w-3 fill-rose-500 text-rose-500" />
        </div>
      </div>
    </div>,
    document.body
  );
}
