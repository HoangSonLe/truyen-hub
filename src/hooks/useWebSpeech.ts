import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChapterParagraph } from '../types/novel';

const supported = typeof window !== 'undefined' && 'speechSynthesis' in window;

function pickVietnameseVoice(): SpeechSynthesisVoice | null {
  if (!supported) return null;
  const voices = window.speechSynthesis.getVoices();
  return voices.find((v) => v.lang.toLowerCase().startsWith('vi')) || null;
}

/**
 * Đọc chương bằng giọng có sẵn của trình duyệt (Web Speech API), từng đoạn một.
 * Tự dừng khi đổi chương hoặc rời trang.
 */
export function useWebSpeech(paragraphs: ChapterParagraph[] | undefined) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const sessionRef = useRef(0);

  const stop = useCallback(() => {
    sessionRef.current += 1;
    if (supported) window.speechSynthesis.cancel();
    setIsPlaying(false);
    setActiveIndex(null);
  }, []);

  const start = useCallback(
    (fromIndex = 0) => {
      if (!supported || !paragraphs) return;
      window.speechSynthesis.cancel();
      const session = ++sessionRef.current;
      const queue = paragraphs.filter(
        (p) => p.type !== 'scene-break' && p.plainText.trim() && p.index >= fromIndex
      );
      const voice = pickVietnameseVoice();

      const speak = (pos: number) => {
        if (sessionRef.current !== session) return;
        if (pos >= queue.length) {
          setIsPlaying(false);
          setActiveIndex(null);
          return;
        }
        const para = queue[pos];
        setActiveIndex(para.index);
        const utter = new SpeechSynthesisUtterance(para.plainText.replace(/^[—–-]\s*/, ''));
        utter.lang = 'vi-VN';
        if (voice) utter.voice = voice;
        utter.onend = () => speak(pos + 1);
        utter.onerror = (ev) => {
          if (ev.error === 'interrupted' || ev.error === 'canceled') return;
          if (sessionRef.current === session) {
            setIsPlaying(false);
            setActiveIndex(null);
          }
        };
        window.speechSynthesis.speak(utter);
      };

      setIsPlaying(true);
      speak(0);
    },
    [paragraphs]
  );

  // Dừng đọc khi đổi chương hoặc rời trang
  useEffect(() => stop, [paragraphs, stop]);

  return { supported, isPlaying, activeIndex, start, stop };
}
