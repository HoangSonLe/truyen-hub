import { useEffect, useRef, useState } from 'react';
import { Pause, Play, SkipForward, X } from 'lucide-react';

export const SPEECH_RATES = [0.75, 1, 1.25, 1.5, 1.75, 2];

interface ListenBarProps {
  isPlaying: boolean;
  /** Vị trí (tính từ 0) của đoạn đang đọc trong các đoạn đọc được của chương */
  position: number;
  total: number;
  rate: number;
  autoNext: boolean;
  onToggle: () => void;
  onSeek: (position: number) => void;
  onRateChange: (rate: number) => void;
  onAutoNextChange: (autoNext: boolean) => void;
  onClose: () => void;
  /** Màu nền/viền/chữ phụ theo theme đọc */
  className?: string;
  controlClassName?: string;
  mutedClassName?: string;
}

/** Thanh nghe: tiến độ đọc trong chương (kéo để tua tới đoạn khác), tốc độ đọc, tự sang chương sau */
export function ListenBar({
  isPlaying,
  position,
  total,
  rate,
  autoNext,
  onToggle,
  onSeek,
  onRateChange,
  onAutoNextChange,
  onClose,
  className = '',
  controlClassName = '',
  mutedClassName = '',
}: ListenBarProps) {
  // Vị trí đang kéo: chỉ tua khi ngừng kéo một chút, vì hủy rồi đọc lại liên tục dễ làm giọng đọc bị kẹt
  const [dragPos, setDragPos] = useState<number | null>(null);
  const timerRef = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  const shown = Math.max(0, dragPos ?? position);

  const handleSeek = (value: number) => {
    setDragPos(value);
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      setDragPos(null);
      onSeek(value);
    }, 300);
  };

  return (
    <div className={className}>
      <div className="mx-auto flex max-w-5xl items-center gap-2.5 px-4 py-2 text-xs sm:px-6">
        <button
          type="button"
          onClick={onToggle}
          title={isPlaying ? 'Tạm dừng' : 'Nghe tiếp'}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-600 text-white hover:bg-amber-700"
        >
          {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="ml-0.5 h-3.5 w-3.5" />}
        </button>
        <span className="shrink-0 tabular-nums">
          <span className="hidden sm:inline">Đoạn </span>
          {shown + 1}/{total}
        </span>
        <input
          type="range"
          min={0}
          max={Math.max(0, total - 1)}
          step={1}
          value={shown}
          onChange={(e) => handleSeek(Number(e.target.value))}
          aria-label="Tiến độ đọc trong chương"
          className="min-w-0 flex-1 accent-amber-600"
        />
        <select
          value={rate}
          onChange={(e) => onRateChange(Number(e.target.value))}
          title="Tốc độ đọc"
          className={`shrink-0 rounded-md border px-1 py-0.5 ${controlClassName}`}
        >
          {SPEECH_RATES.map((r) => (
            <option key={r} value={r}>
              {r}x
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => onAutoNextChange(!autoNext)}
          aria-pressed={autoNext}
          title={autoNext ? 'Tự sang chương sau khi nghe hết: đang bật' : 'Tự sang chương sau khi nghe hết: đang tắt'}
          className={`flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 ${
            autoNext ? 'bg-amber-500/15 text-amber-600' : `${mutedClassName} line-through decoration-1`
          }`}
        >
          <SkipForward className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Tự qua chương</span>
        </button>
        <button
          type="button"
          onClick={onClose}
          title="Đóng thanh nghe"
          className={`shrink-0 hover:text-amber-600 ${mutedClassName}`}
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
