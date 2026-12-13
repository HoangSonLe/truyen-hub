import { useCallback, useEffect, useState } from 'react';
import { getDonateGallery } from '../lib/data';
import type { DonateImage } from '../types/novel';
import { DonateModal } from './DonateModal';
import { GiftIcon } from './GiftIcon';

export function DonateButton() {
  const [images, setImages] = useState<DonateImage[]>([]);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    let alive = true;
    getDonateGallery().then((g) => {
      if (alive) setImages(g.images);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Thư mục content/donate trống thì ẩn hẳn nút
  if (images.length === 0) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="Ủng hộ tác giả"
        aria-label="Ủng hộ tác giả"
        className="donate-btn group flex items-center gap-1.5 rounded-full border border-amber-300/70 bg-gradient-to-r from-amber-50 to-rose-50 py-1 pl-1.5 pr-1.5 text-sm font-semibold text-rose-600 shadow-sm transition hover:-translate-y-px hover:shadow-md hover:shadow-rose-500/20 sm:pr-3 dark:border-amber-500/30 dark:from-amber-500/10 dark:to-rose-500/10 dark:text-rose-300"
      >
        <GiftIcon className="h-7 w-7" />
        <span className="hidden sm:inline">Ủng hộ</span>
      </button>
      <DonateModal open={open} images={images} onClose={close} />
    </>
  );
}
