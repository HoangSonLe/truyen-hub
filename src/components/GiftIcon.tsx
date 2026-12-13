import { useId } from 'react';

interface GiftIconProps {
  className?: string;
}

/** Hộp quà SVG tự chuyển động (nắp nhún, thân nảy, lấp lánh) — hoạt ảnh nằm ở index.css */
export function GiftIcon({ className = 'h-6 w-6' }: GiftIconProps) {
  const uid = useId().replace(/:/g, '');
  const bodyFill = `gift-body-${uid}`;
  const lidFill = `gift-lid-${uid}`;

  return (
    <svg viewBox="0 0 48 48" className={`gift-icon ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id={bodyFill} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#e11d48" />
        </linearGradient>
        <linearGradient id={lidFill} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fbbf24" />
          <stop offset="100%" stopColor="#f43f5e" />
        </linearGradient>
      </defs>

      <g className="gift-sparkle gift-sparkle-1">
        <path d="M6 10 L7 13 L10 14 L7 15 L6 18 L5 15 L2 14 L5 13 Z" fill="#fbbf24" />
      </g>
      <g className="gift-sparkle gift-sparkle-2">
        <path d="M42 6 L42.8 8.2 L45 9 L42.8 9.8 L42 12 L41.2 9.8 L39 9 L41.2 8.2 Z" fill="#fb7185" />
      </g>
      <g className="gift-sparkle gift-sparkle-3">
        <circle cx="43" cy="22" r="1.6" fill="#fcd34d" />
      </g>

      <g className="gift-body">
        <rect x="10" y="23" width="28" height="20" rx="3" fill={`url(#${bodyFill})`} />
        <rect x="21.5" y="23" width="5" height="20" fill="#fef3c7" />
        <rect x="10" y="23" width="28" height="3" fill="#000" opacity="0.12" />
      </g>

      <g className="gift-lid">
        <path
          d="M24 16 C 19 7, 11 10, 15 15 C 17 17, 21 16.5, 24 16 Z"
          fill="#fde68a"
          stroke="#f59e0b"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <path
          d="M24 16 C 29 7, 37 10, 33 15 C 31 17, 27 16.5, 24 16 Z"
          fill="#fde68a"
          stroke="#f59e0b"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <rect x="8" y="15.5" width="32" height="8" rx="2.5" fill={`url(#${lidFill})`} />
        <rect x="21.5" y="15.5" width="5" height="8" fill="#fef3c7" />
        <circle cx="24" cy="16" r="2.2" fill="#f59e0b" />
      </g>
    </svg>
  );
}
