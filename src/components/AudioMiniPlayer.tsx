import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Headphones,
  Loader2,
  Moon,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useAudio, type SleepTimerMode } from '../context/AudioContext';
import { assetUrl } from '../lib/data';
import { formatTimeSeconds } from '../lib/format';
import { chapterPath } from '../lib/site-meta.mjs';

const SPEED_OPTIONS = [0.75, 1.0, 1.15, 1.25, 1.5, 1.75, 2.0];
const SLEEP_OPTIONS: { value: SleepTimerMode; label: string }[] = [
  { value: 'off', label: 'Tắt' },
  { value: 15, label: '15 phút' },
  { value: 30, label: '30 phút' },
  { value: 45, label: '45 phút' },
  { value: 60, label: '60 phút' },
  { value: 'chapter', label: 'Hết chương' },
];

export function AudioMiniPlayer() {
  const {
    chapter,
    availableTracks,
    activeTrack,
    isPlaying,
    isLoading,
    error,
    currentTime,
    duration,
    activeParagraphIndex,
    playbackRate,
    autoNext,
    autoScroll,
    sleepTimerMode,
    sleepRemainingSec,
    osVoices,
    selectedOsVoiceURI,
    togglePlay,
    stopAndClose,
    seekToTime,
    seekByDelta,
    selectTrack,
    setPlaybackRate,
    setAutoNext,
    setAutoScroll,
    setSleepTimer,
    setSelectedOsVoiceURI,
    playAdjacentChapter,
  } = useAudio();

  const [panelOpen, setPanelOpen] = useState(false);

  if (!chapter || !activeTrack) return null;

  const isWebSpeech = activeTrack.engine === 'web-speech';
  const progressMax = duration > 0 ? duration : 1;
  const progressValue = Math.min(currentTime, progressMax);

  const cycleSpeed = () => {
    const idx = SPEED_OPTIONS.indexOf(playbackRate);
    const next = SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length];
    setPlaybackRate(next);
  };

  return (
    <div className="fixed inset-x-0 bottom-0 z-50 border-t border-stone-200/90 bg-white/95 shadow-[0_-8px_30px_rgba(0,0,0,0.08)] backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95">
      {/* Expanded Controls Panel */}
      {panelOpen && (
        <div className="border-b border-stone-200/80 bg-stone-50/95 px-4 py-4 dark:border-slate-800 dark:bg-slate-950/90">
          <div className="mx-auto grid max-w-5xl gap-4 sm:grid-cols-3">
            {/* Voice selector */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-slate-400">
                Giọng đọc
              </label>
              <select
                value={activeTrack.id}
                onChange={(e) => void selectTrack(e.target.value)}
                className="w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-sm text-stone-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                {availableTracks.map((track) => (
                  <option key={track.id} value={track.id}>
                    {track.label}
                  </option>
                ))}
              </select>

              {isWebSpeech && osVoices.length > 0 && (
                <select
                  value={selectedOsVoiceURI}
                  onChange={(e) => setSelectedOsVoiceURI(e.target.value)}
                  className="mt-2 w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  {!selectedOsVoiceURI && (
                    <option value="">Chưa có giọng tiếng Việt</option>
                  )}
                  {osVoices.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Sleep timer */}
            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-slate-400">
                <Moon className="h-3.5 w-3.5" />
                Hẹn giờ tắt
              </label>
              <div className="flex flex-wrap gap-1.5">
                {SLEEP_OPTIONS.map((opt) => (
                  <button
                    key={String(opt.value)}
                    type="button"
                    onClick={() => setSleepTimer(opt.value)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      sleepTimerMode === opt.value
                        ? 'bg-amber-600 text-white'
                        : 'border border-stone-200 bg-white text-stone-700 hover:bg-stone-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Behavior toggles */}
            <div className="flex flex-col justify-between gap-2">
              <label className="flex cursor-pointer items-center justify-between rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900">
                <span className="text-stone-700 dark:text-slate-200">
                  Tự chuyển chương tiếp
                </span>
                <input
                  type="checkbox"
                  checked={autoNext}
                  onChange={(e) => setAutoNext(e.target.checked)}
                  className="h-4 w-4 accent-amber-600"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900">
                <span className="text-stone-700 dark:text-slate-200">
                  Tự cuộn theo đoạn đang đọc
                </span>
                <input
                  type="checkbox"
                  checked={autoScroll}
                  onChange={(e) => setAutoScroll(e.target.checked)}
                  className="h-4 w-4 accent-amber-600"
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {/* Progress / Scrub bar */}
      <div className="mx-auto max-w-6xl px-3 pt-1.5 sm:px-6">
        {isWebSpeech ? (
          <div className="flex items-center gap-2 text-[11px] text-stone-500 dark:text-slate-400">
            <div className="h-1 flex-1 overflow-hidden rounded-full bg-stone-200 dark:bg-slate-800">
              <div
                className="h-full bg-amber-600 transition-all"
                style={{
                  width: `${Math.round((progressValue / progressMax) * 100)}%`,
                }}
              />
            </div>
            <span className="shrink-0 tabular-nums">
              Đoạn {Math.max(1, Math.round(progressValue))}/{Math.round(progressMax)}
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-[11px] text-stone-500 dark:text-slate-400">
            <span className="w-10 shrink-0 tabular-nums">
              {formatTimeSeconds(currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={progressMax}
              step={0.5}
              value={progressValue}
              onChange={(e) => seekToTime(Number(e.target.value))}
              className="h-1 flex-1 cursor-pointer accent-amber-600"
              aria-label="Tua thời gian audio"
            />
            <span className="w-10 shrink-0 text-right tabular-nums">
              {formatTimeSeconds(duration)}
            </span>
          </div>
        )}
      </div>

      {/* Main controls row */}
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-3 py-2 sm:px-6">
        {/* Story + Chapter info */}
        <Link
          to={chapterPath(chapter.storySlug, chapter.number)}
          className="flex min-w-0 flex-1 items-center gap-3 group"
        >
          {chapter.storyCover && (
            <img
              src={assetUrl(chapter.storyCover)}
              alt={chapter.storyTitle}
              className="hidden h-11 w-8 shrink-0 rounded object-cover shadow-sm sm:block"
            />
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-sm font-semibold text-stone-900 group-hover:text-amber-700 dark:text-slate-100 dark:group-hover:text-amber-400">
                {chapter.title}
              </span>
              {sleepTimerMode !== 'off' && (
                <span className="shrink-0 rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                  {sleepTimerMode === 'chapter'
                    ? 'Hết chương'
                    : formatTimeSeconds(sleepRemainingSec ?? 0)}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-slate-400">
              <span className="truncate">{chapter.storyTitle}</span>
              <span>·</span>
              <span className="inline-flex shrink-0 items-center gap-1 text-emerald-600 dark:text-emerald-400">
                <Headphones className="h-3 w-3" />
                {activeTrack.label}
              </span>
              {activeParagraphIndex >= 0 && (
                <span className="hidden text-stone-400 md:inline">
                  · Đoạn #{activeParagraphIndex + 1}
                </span>
              )}
            </div>
            {error && (
              <div className="line-clamp-3 text-[11px] text-red-600 dark:text-red-400">
                {error}
              </div>
            )}
          </div>
        </Link>

        {/* Playback Controls */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            disabled={!chapter.prevChapter}
            onClick={() => void playAdjacentChapter('prev')}
            title="Chương trước"
            className="hidden h-8 w-8 items-center justify-center rounded-full text-stone-600 hover:bg-stone-100 disabled:opacity-30 sm:flex dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => seekByDelta(-15)}
            title={isWebSpeech ? 'Đoạn trước' : 'Lùi 15 giây'}
            className="flex h-8 w-8 items-center justify-center rounded-full text-stone-600 hover:bg-stone-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <RotateCcw className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={togglePlay}
            aria-label={isPlaying ? 'Tạm dừng' : 'Phát'}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-600 text-white shadow-sm transition-transform hover:scale-105 hover:bg-amber-700"
          >
            {isLoading ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : isPlaying ? (
              <Pause className="h-5 w-5" />
            ) : (
              <Play className="h-5 w-5 translate-x-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => seekByDelta(15)}
            title={isWebSpeech ? 'Đoạn tiếp' : 'Tới 15 giây'}
            className="flex h-8 w-8 items-center justify-center rounded-full text-stone-600 hover:bg-stone-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <RotateCw className="h-4 w-4" />
          </button>

          <button
            type="button"
            disabled={!chapter.nextChapter}
            onClick={() => void playAdjacentChapter('next')}
            title="Chương sau"
            className="hidden h-8 w-8 items-center justify-center rounded-full text-stone-600 hover:bg-stone-100 disabled:opacity-30 sm:flex dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {/* Speed + More + Close */}
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={cycleSpeed}
            title="Đổi tốc độ đọc"
            className="rounded-lg border border-stone-200 px-2 py-1 text-xs font-semibold tabular-nums text-stone-700 hover:bg-stone-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {playbackRate}x
          </button>

          <button
            type="button"
            onClick={() => setPanelOpen((v) => !v)}
            title="Tùy chọn giọng đọc & hẹn giờ"
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
              panelOpen
                ? 'bg-amber-600 text-white'
                : 'text-stone-600 hover:bg-stone-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={stopAndClose}
            title="Đóng trình phát"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100 hover:text-stone-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
