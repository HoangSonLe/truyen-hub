import type { StoryStatus } from '../types/novel';

export function formatWordCount(words: number): string {
  if (words >= 1000) {
    return `${(words / 1000).toFixed(1).replace(/\.0$/, '')}k chữ`;
  }
  return `${words} chữ`;
}

export function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes} phút`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h}g ${m}p` : `${h} giờ`;
}

export function formatTimeSeconds(totalSec: number): string {
  if (!Number.isFinite(totalSec) || totalSec < 0) return '00:00';
  const sec = Math.floor(totalSec);
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (h > 0) return `${h}:${pad(m)}:${pad(s)}`;
  return `${pad(m)}:${pad(s)}`;
}

export function formatStatusLabel(status: StoryStatus): string {
  switch (status) {
    case 'completed':
      return 'Hoàn thành';
    case 'hiatus':
      return 'Tạm ngưng';
    default:
      return 'Đang ra';
  }
}

export function formatDateVi(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  try {
    return new Date(isoDate).toLocaleDateString('vi-VN');
  } catch {
    return isoDate;
  }
}
