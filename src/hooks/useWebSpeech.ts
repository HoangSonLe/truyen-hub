import { useCallback, useEffect, useRef, useState } from 'react';
import { NO_VI_VOICE_MESSAGE, pickVietnameseVoice, speechSupported as supported } from '../lib/speech';
import type { ChapterParagraph } from '../types/novel';

/**
 * Đọc chương bằng giọng có sẵn của trình duyệt (Web Speech API), từng đoạn một.
 * Tự dừng khi đổi chương hoặc rời trang.
 */
export function useWebSpeech(paragraphs: ChapterParagraph[] | undefined) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const sessionRef = useRef(0);
  // Đoạn đang đọc dở khi bị dừng/ngắt, để bấm nghe lại thì đọc tiếp đúng đoạn đó
  const resumeIndexRef = useRef<number | null>(null);
  // Giữ tham chiếu câu đang đọc: Chrome có thể dọn rác utterance và không bao giờ báo onend, làm đọc đứng giữa chừng
  const utterRef = useRef<SpeechSynthesisUtterance | null>(null);

  // Chrome nạp danh sách giọng bất đồng bộ: gọi sớm để lúc bấm nghe đã có sẵn
  useEffect(() => {
    if (supported) window.speechSynthesis.getVoices();
  }, []);

  const stop = useCallback(() => {
    sessionRef.current += 1;
    if (supported) window.speechSynthesis.cancel();
    utterRef.current = null;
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

      // Chưa nạp được danh sách giọng thì vẫn thử đọc với lang vi-VN; đã có danh sách mà không có
      // giọng Việt thì không đọc, vì giọng nước ngoài đọc tiếng Việt nghe không ra chữ.
      const voices = window.speechSynthesis.getVoices();
      const voice = pickVietnameseVoice(voices);
      if (!voice && voices.length > 0) {
        setNotice(NO_VI_VOICE_MESSAGE);
        return;
      }
      setNotice(null);

      const speak = (pos: number) => {
        if (sessionRef.current !== session) return;
        if (pos >= queue.length) {
          resumeIndexRef.current = null;
          utterRef.current = null;
          setIsPlaying(false);
          setActiveIndex(null);
          return;
        }
        const para = queue[pos];
        resumeIndexRef.current = para.index;
        setActiveIndex(para.index);
        const utter = new SpeechSynthesisUtterance(para.plainText.replace(/^[—–-]\s*/, ''));
        utter.lang = 'vi-VN';
        if (voice) utter.voice = voice;
        utter.onend = () => speak(pos + 1);
        utter.onerror = () => {
          // Lỗi của lượt cũ (do mình dừng hoặc đọc lại) thì bỏ qua
          if (sessionRef.current !== session) return;
          // Trình duyệt/hệ điều hành ngắt giữa chừng (khóa màn hình, chuyển tab...): dừng hẳn,
          // giữ resumeIndexRef để bấm nghe là đọc tiếp đoạn này
          sessionRef.current += 1;
          utterRef.current = null;
          setIsPlaying(false);
          setActiveIndex(null);
        };
        utterRef.current = utter;
        window.speechSynthesis.speak(utter);
      };

      setIsPlaying(true);
      speak(0);
    },
    [paragraphs]
  );

  const dismissNotice = useCallback(() => setNotice(null), []);
  const getResumeIndex = useCallback(() => resumeIndexRef.current, []);

  // Dừng đọc và quên chỗ đọc dở khi đổi chương hoặc rời trang
  useEffect(() => {
    resumeIndexRef.current = null;
    return stop;
  }, [paragraphs, stop]);

  return { supported, isPlaying, activeIndex, notice, dismissNotice, getResumeIndex, start, stop };
}
