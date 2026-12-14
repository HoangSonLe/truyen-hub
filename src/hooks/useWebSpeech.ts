import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { NO_VI_VOICE_MESSAGE, pickVietnameseVoice, speechSupported as supported } from '../lib/speech';
import { getAudioPrefs, saveAudioPrefs } from '../lib/storage';
import type { ChapterParagraph } from '../types/novel';

interface WebSpeechOptions {
  /** Gọi khi đã đọc hết chương và đang bật tự sang chương */
  onAutoNext?: () => void;
}

/**
 * Đọc chương bằng giọng có sẵn của trình duyệt (Web Speech API), từng đoạn một.
 * Tự dừng khi đổi chương hoặc rời trang.
 */
export function useWebSpeech(paragraphs: ChapterParagraph[] | undefined, { onAutoNext }: WebSpeechOptions = {}) {
  const [isPlaying, setIsPlaying] = useState(false);
  // Đoạn đang đọc; khi bị dừng/ngắt thì giữ lại để bấm nghe lại là đọc tiếp đúng đoạn đó
  const [currentIndex, setCurrentIndex] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [rate, setRateState] = useState(() => getAudioPrefs().playbackRate);
  const rateRef = useRef(rate);
  const [autoNext, setAutoNextState] = useState(() => getAudioPrefs().autoNext);
  const autoNextRef = useRef(autoNext);
  const onAutoNextRef = useRef(onAutoNext);
  useEffect(() => {
    onAutoNextRef.current = onAutoNext;
  });
  const sessionRef = useRef(0);
  // Giữ tham chiếu câu đang đọc: Chrome có thể dọn rác utterance và không bao giờ báo onend, làm đọc đứng giữa chừng
  const utterRef = useRef<SpeechSynthesisUtterance | null>(null);

  const speakable = useMemo(
    () => (paragraphs || []).filter((p) => p.type !== 'scene-break' && p.plainText.trim()),
    [paragraphs]
  );

  // Chrome nạp danh sách giọng bất đồng bộ: gọi sớm để lúc bấm nghe đã có sẵn
  useEffect(() => {
    if (supported) window.speechSynthesis.getVoices();
  }, []);

  const stop = useCallback(() => {
    sessionRef.current += 1;
    if (supported) window.speechSynthesis.cancel();
    utterRef.current = null;
    setIsPlaying(false);
  }, []);

  const start = useCallback(
    (fromIndex = 0) => {
      if (!supported || speakable.length === 0) return;
      window.speechSynthesis.cancel();
      const session = ++sessionRef.current;
      const queue = speakable.filter((p) => p.index >= fromIndex);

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
          utterRef.current = null;
          setIsPlaying(false);
          setCurrentIndex(null);
          if (autoNextRef.current) onAutoNextRef.current?.();
          return;
        }
        const para = queue[pos];
        setCurrentIndex(para.index);
        const utter = new SpeechSynthesisUtterance(para.plainText.replace(/^[—–-]\s*/, ''));
        utter.lang = 'vi-VN';
        utter.rate = rateRef.current;
        if (voice) utter.voice = voice;
        utter.onend = () => speak(pos + 1);
        utter.onerror = () => {
          // Lỗi của lượt cũ (do mình dừng hoặc đọc lại) thì bỏ qua
          if (sessionRef.current !== session) return;
          // Trình duyệt/hệ điều hành ngắt giữa chừng (khóa màn hình, chuyển tab...): dừng hẳn,
          // giữ currentIndex để bấm nghe là đọc tiếp đoạn này
          sessionRef.current += 1;
          utterRef.current = null;
          setIsPlaying(false);
        };
        utterRef.current = utter;
        window.speechSynthesis.speak(utter);
      };

      setIsPlaying(true);
      speak(0);
    },
    [speakable]
  );

  // Giọng trình duyệt không đổi được tốc độ của câu đang đọc, nên đang nghe thì đọc lại đoạn hiện tại với tốc độ mới
  const setRate = useCallback(
    (next: number) => {
      rateRef.current = next;
      setRateState(next);
      saveAudioPrefs({ ...getAudioPrefs(), playbackRate: next });
      if (isPlaying && currentIndex !== null) start(currentIndex);
    },
    [isPlaying, currentIndex, start]
  );

  const setAutoNext = useCallback((next: boolean) => {
    autoNextRef.current = next;
    setAutoNextState(next);
    saveAudioPrefs({ ...getAudioPrefs(), autoNext: next });
  }, []);

  // Dừng và quên chỗ đọc dở (ẩn thanh nghe)
  const close = useCallback(() => {
    stop();
    setCurrentIndex(null);
  }, [stop]);

  const dismissNotice = useCallback(() => setNotice(null), []);

  // Dừng đọc và quên chỗ đọc dở khi đổi chương hoặc rời trang
  useEffect(() => close, [paragraphs, close]);

  const position = currentIndex === null ? -1 : speakable.findIndex((p) => p.index === currentIndex);

  return {
    supported,
    isPlaying,
    /** Đoạn đang đọc hoặc đọc dở (để tô sáng), null nếu chưa nghe hoặc đã nghe hết chương */
    currentIndex,
    /** Vị trí (tính từ 0) của đoạn hiện tại trong các đoạn đọc được của chương, -1 nếu chưa có */
    position,
    speakable,
    rate,
    setRate,
    autoNext,
    setAutoNext,
    notice,
    dismissNotice,
    start,
    stop,
    close,
  };
}
