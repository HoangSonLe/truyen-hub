import { useCallback, useState } from 'react';
import { Puzzle } from 'lucide-react';
import { VbookModal } from './VbookModal';

export function VbookButton() {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="Đọc trên app vBook"
        aria-label="Đọc trên app vBook"
        className="flex items-center gap-1.5 rounded-full border border-stone-200 py-1.5 pl-2 pr-2.5 text-sm font-semibold text-stone-600 transition hover:-translate-y-px hover:border-amber-300 hover:text-amber-700 hover:shadow-sm dark:border-slate-700 dark:text-slate-300 dark:hover:border-amber-500/40 dark:hover:text-amber-300"
      >
        <Puzzle className="h-4 w-4" />
        vBook
      </button>
      <VbookModal open={open} onClose={close} />
    </>
  );
}
