import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';

interface ScrollButtonsProps {
  /** Màu nút, để trình đọc truyền màu theo theme đọc */
  buttonClassName?: string;
}

const EDGE_OFFSET = 400;

/** Nút nổi góc phải: lên đầu trang / xuống cuối trang, chỉ hiện khi còn chỗ để cuộn */
export function ScrollButtons({
  buttonClassName = 'border-stone-200 bg-white/90 text-stone-600 dark:border-slate-700 dark:bg-slate-800/90 dark:text-slate-300',
}: ScrollButtonsProps) {
  const [canUp, setCanUp] = useState(false);
  const [canDown, setCanDown] = useState(false);

  useEffect(() => {
    const update = () => {
      const doc = document.documentElement;
      setCanUp(window.scrollY > EDGE_OFFSET);
      setCanDown(window.scrollY + window.innerHeight < doc.scrollHeight - EDGE_OFFSET);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    // Nội dung tải xong làm trang dài ra mà không có sự kiện scroll
    const observer = new ResizeObserver(update);
    observer.observe(document.body);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      observer.disconnect();
    };
  }, []);

  const base = `flex h-10 w-10 items-center justify-center rounded-full border shadow-lg backdrop-blur-sm transition-all duration-200 hover:border-amber-500 hover:text-amber-600 ${buttonClassName}`;
  const hidden = 'pointer-events-none translate-y-2 opacity-0';

  return (
    <div className="fixed right-4 bottom-5 z-30 flex flex-col gap-2 sm:right-6 sm:bottom-6">
      <button
        type="button"
        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        title="Lên đầu trang"
        aria-label="Lên đầu trang"
        tabIndex={canUp ? 0 : -1}
        className={`${base} ${canUp ? '' : hidden}`}
      >
        <ArrowUp className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={() =>
          window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' })
        }
        title="Xuống cuối trang"
        aria-label="Xuống cuối trang"
        tabIndex={canDown ? 0 : -1}
        className={`${base} ${canDown ? '' : hidden}`}
      >
        <ArrowDown className="h-4 w-4" />
      </button>
    </div>
  );
}
