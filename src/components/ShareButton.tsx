import { useCallback, useState, type ReactNode } from 'react';
import { SITE_CONFIG } from '../config/site';
import { pageUrl } from '../lib/seo';
import { ShareModal } from './ShareModal';

interface ShareButtonProps {
  /** Tên trang được chia sẻ, ví dụ tên truyện hoặc "Tàn Tro — Chương 1: ..." */
  shareTitle: string;
  /** Route của trang, ví dụ storyPath(slug) */
  path: string;
  /** title và aria-label của nút */
  label: string;
  className: string;
  children: ReactNode;
}

export function ShareButton({ shareTitle, path, label, className, children }: ShareButtonProps) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const url = pageUrl(path);
  const text = `Đọc “${shareTitle}” trên ${SITE_CONFIG.name}`;

  const share = async () => {
    // Điện thoại: mở bảng chia sẻ của máy (có Zalo, Messenger...); máy tính: popup link + mạng xã hội
    if ('share' in navigator && window.matchMedia('(pointer: coarse)').matches) {
      try {
        await navigator.share({ title: shareTitle, text, url });
        return;
      } catch (err) {
        // Người đọc tự đóng bảng chia sẻ thì thôi; lỗi khác (webview chặn...) thì mở popup
        if (err instanceof DOMException && err.name === 'AbortError') return;
      }
    }
    setOpen(true);
  };

  return (
    <>
      <button type="button" onClick={share} title={label} aria-label={label} className={className}>
        {children}
      </button>
      <ShareModal open={open} onClose={close} title={shareTitle} text={text} url={url} />
    </>
  );
}
