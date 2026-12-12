import { RotateCcw, X } from 'lucide-react';
import { DEFAULT_READER_PREFS } from '../lib/storage';
import type {
  ReaderFont,
  ReaderMaxWidth,
  ReaderPreferences,
  ReaderTheme,
} from '../types/novel';

interface ReaderSettingsModalProps {
  open: boolean;
  prefs: ReaderPreferences;
  onChange: (next: ReaderPreferences) => void;
  onClose: () => void;
}

const THEMES: { id: ReaderTheme; label: string; bg: string; text: string }[] = [
  { id: 'light', label: 'Sáng', bg: '#ffffff', text: '#1c1917' },
  { id: 'sepia', label: 'Giấy cũ', bg: '#f4ecd8', text: '#3d3020' },
  { id: 'dark', label: 'Tối', bg: '#161b22', text: '#d1d5db' },
  { id: 'amoled', label: 'AMOLED', bg: '#050507', text: '#c4c4cc' },
];

const FONTS: { id: ReaderFont; label: string }[] = [
  { id: 'literata', label: 'Literata' },
  { id: 'lora', label: 'Lora' },
  { id: 'merriweather', label: 'Merriweather' },
  { id: 'sans', label: 'Be Vietnam' },
];

const WIDTHS: { id: ReaderMaxWidth; label: string }[] = [
  { id: 'sm', label: 'Hẹp' },
  { id: 'md', label: 'Vừa' },
  { id: 'lg', label: 'Rộng' },
];

export function ReaderSettingsModal({
  open,
  prefs,
  onChange,
  onClose,
}: ReaderSettingsModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-2xl border border-stone-200 bg-white p-5 shadow-2xl sm:rounded-2xl dark:border-slate-700 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-bold text-stone-900 dark:text-slate-100">
            Tùy chỉnh giao diện đọc
          </h3>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onChange(DEFAULT_READER_PREFS)}
              title="Khôi phục mặc định"
              className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-stone-500 hover:bg-stone-100 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Mặc định
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="space-y-4">
          {/* Màu nền */}
          <div>
            <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-slate-400">
              Màu nền trang đọc
            </label>
            <div className="grid grid-cols-4 gap-2">
              {THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onChange({ ...prefs, theme: t.id })}
                  style={{ backgroundColor: t.bg, color: t.text }}
                  className={`rounded-xl border py-2.5 text-xs font-semibold transition-all ${
                    prefs.theme === t.id
                      ? 'border-amber-600 ring-2 ring-amber-500/40'
                      : 'border-stone-300/70'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Font chữ */}
          <div>
            <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-slate-400">
              Kiểu chữ
            </label>
            <div className="grid grid-cols-2 gap-2">
              {FONTS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => onChange({ ...prefs, fontFamily: f.id })}
                  className={`rounded-xl border px-3 py-2 text-sm font-medium transition-colors ${
                    prefs.fontFamily === f.id
                      ? 'border-amber-600 bg-amber-50 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200'
                      : 'border-stone-200 text-stone-700 hover:bg-stone-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Cỡ chữ */}
          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-slate-400">
              <span>Cỡ chữ</span>
              <span className="tabular-nums text-stone-800 dark:text-slate-200">
                {prefs.fontSize}px
              </span>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  onChange({
                    ...prefs,
                    fontSize: Math.max(14, prefs.fontSize - 1),
                  })
                }
                className="rounded-lg border border-stone-200 px-3 py-1 text-sm font-bold dark:border-slate-700"
              >
                A-
              </button>
              <input
                type="range"
                min={14}
                max={26}
                step={1}
                value={prefs.fontSize}
                onChange={(e) =>
                  onChange({ ...prefs, fontSize: Number(e.target.value) })
                }
                className="flex-1 accent-amber-600"
              />
              <button
                type="button"
                onClick={() =>
                  onChange({
                    ...prefs,
                    fontSize: Math.min(26, prefs.fontSize + 1),
                  })
                }
                className="rounded-lg border border-stone-200 px-3 py-1 text-sm font-bold dark:border-slate-700"
              >
                A+
              </button>
            </div>
          </div>

          {/* Giãn dòng */}
          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-slate-400">
              <span>Giãn dòng</span>
              <span className="tabular-nums text-stone-800 dark:text-slate-200">
                {prefs.lineHeight.toFixed(2)}
              </span>
            </div>
            <input
              type="range"
              min={1.45}
              max={2.25}
              step={0.05}
              value={prefs.lineHeight}
              onChange={(e) =>
                onChange({ ...prefs, lineHeight: Number(e.target.value) })
              }
              className="w-full accent-amber-600"
            />
          </div>

          {/* Khổ trang & Căn lề */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-slate-400">
                Độ rộng khung
              </label>
              <div className="grid grid-cols-3 gap-1">
                {WIDTHS.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => onChange({ ...prefs, maxWidth: w.id })}
                    className={`rounded-lg border py-1.5 text-xs font-medium ${
                      prefs.maxWidth === w.id
                        ? 'border-amber-600 bg-amber-50 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200'
                        : 'border-stone-200 dark:border-slate-700'
                    }`}
                  >
                    {w.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-slate-400">
                Căn lề
              </label>
              <div className="grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={() => onChange({ ...prefs, textAlign: 'left' })}
                  className={`rounded-lg border py-1.5 text-xs font-medium ${
                    prefs.textAlign === 'left'
                      ? 'border-amber-600 bg-amber-50 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200'
                      : 'border-stone-200 dark:border-slate-700'
                  }`}
                >
                  Trái
                </button>
                <button
                  type="button"
                  onClick={() => onChange({ ...prefs, textAlign: 'justify' })}
                  className={`rounded-lg border py-1.5 text-xs font-medium ${
                    prefs.textAlign === 'justify'
                      ? 'border-amber-600 bg-amber-50 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200'
                      : 'border-stone-200 dark:border-slate-700'
                  }`}
                >
                  Đều 2 bên
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
