import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { NO_VI_VOICE_MESSAGE, pickVietnameseVoice, speechSupported as supported } from '../lib/speech';
import { getAudioPrefs, saveAudioPrefs } from '../lib/storage';
import type { ChapterParagraph } from '../types/novel';

/** Nhịp chờ sau cancel() trước khi speak(), tránh lỗi Safari bỏ mất câu mới */
const SPEAK_AFTER_CANCEL_MS = 150;
/** Quá thời gian này mà câu đầu chưa phát thì coi như trình duyệt đã bỏ qua */
const START_WATCHDOG_MS = 4000;

const AUTOPLAY_BLOCKED_MESSAGE =
  'Trình duyệt không tự đọc tiếp được chương này. Bấm nút phát trên thanh nghe để đọc tiếp.';

/** Đọc nối sang chương sau mà trang mãi không chuyển tới đúng chương đó thì thôi giữ chuỗi đọc sau chừng này */
const HANDOFF_TIMEOUT_MS = 20000;

function toSpeakable(paragraphs: ChapterParagraph[] | undefined | null): ChapterParagraph[] {
  return (paragraphs || []).filter((p) => p.type !== 'scene-break' && p.plainText.trim());
}

function isSynthBusy(): boolean {
  if (!supported) return false;
  const synth = window.speechSynthesis;
  return synth.speaking || synth.pending;
}

interface WebSpeechOptions {
  /** Gọi khi đã đọc hết chương và đang bật tự sang chương (cách cũ: chuyển trang rồi mới đọc) */
  onAutoNext?: () => void;
  /**
   * Trả về ngay (không chờ mạng) các đoạn của chương sau nếu đã tải sẵn, null nếu chưa có.
   * Có thì đọc nối thẳng sang chương sau trong cùng chuỗi đọc, rồi mới gọi onHandoff để trang chạy theo.
   */
  getNextParagraphs?: () => ChapterParagraph[] | null;
  /** Gọi sau khi đã bắt đầu đọc nối sang chương sau: chuyển trang sang chương đó (không tự đọc lại) */
  onHandoff?: () => void;
}

/**
 * Đọc chương bằng giọng có sẵn của trình duyệt (Web Speech API), từng đoạn một.
 * Tự dừng khi đổi chương hoặc rời trang.
 */
export function useWebSpeech(
  paragraphs: ChapterParagraph[] | undefined,
  { onAutoNext, getNextParagraphs, onHandoff }: WebSpeechOptions = {}
) {
  const [isPlaying, setIsPlaying] = useState(false);
  // Đoạn đang đọc; khi bị dừng/ngắt thì giữ lại để bấm nghe lại là đọc tiếp đúng đoạn đó
  const [currentIndex, setCurrentIndex] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [rate, setRateState] = useState(() => getAudioPrefs().playbackRate);
  const rateRef = useRef(rate);
  const [autoNext, setAutoNextState] = useState(() => getAudioPrefs().autoNext);
  const autoNextRef = useRef(autoNext);
  const onAutoNextRef = useRef(onAutoNext);
  const getNextParagraphsRef = useRef(getNextParagraphs);
  const onHandoffRef = useRef(onHandoff);
  useEffect(() => {
    onAutoNextRef.current = onAutoNext;
    getNextParagraphsRef.current = getNextParagraphs;
    onHandoffRef.current = onHandoff;
  });
  // Đang đọc nối sang chương sau: chờ trang chuyển tới đúng các đoạn này, trong lúc đó đổi paragraphs không được dừng đọc
  const handoffRef = useRef<{ paragraphs: ChapterParagraph[]; expiresAt: number } | null>(null);
  const sessionRef = useRef(0);
  // Giữ tham chiếu câu đang đọc: Chrome có thể dọn rác utterance và không bao giờ báo onend, làm đọc đứng giữa chừng
  const utterRef = useRef<SpeechSynthesisUtterance | null>(null);
  // Hẹn giờ: đợi trước khi nói sau cancel(), và canh xem câu đầu có thật sự phát không
  const kickTimerRef = useRef<number | undefined>(undefined);
  const watchdogRef = useRef<number | undefined>(undefined);

  const clearTimers = () => {
    window.clearTimeout(kickTimerRef.current);
    window.clearTimeout(watchdogRef.current);
  };

  const speakable = useMemo(() => toSpeakable(paragraphs), [paragraphs]);

  // Chrome nạp danh sách giọng bất đồng bộ: gọi sớm để lúc bấm nghe đã có sẵn
  useEffect(() => {
    if (supported) window.speechSynthesis.getVoices();
  }, []);

  const stop = useCallback(() => {
    sessionRef.current += 1;
    handoffRef.current = null;
    clearTimers();
    // Chỉ cancel() khi còn đang đọc: Safari gọi cancel() liên tiếp rồi speak() ngay sẽ nuốt mất câu mới
    if (isSynthBusy()) window.speechSynthesis.cancel();
    utterRef.current = null;
    setIsPlaying(false);
  }, []);

  const start = useCallback(
    (fromIndex = 0) => {
      if (!supported || speakable.length === 0) return;
      clearTimers();
      const synth = window.speechSynthesis;
      // Safari: cancel() rồi speak() ngay trong cùng lượt thì câu mới bị bỏ, không phát và không báo onend.
      // Nên chỉ cancel khi thật sự còn đang đọc, và khi đó đợi một nhịp mới nói.
      const hadQueue = isSynthBusy();
      if (hadQueue) synth.cancel();
      handoffRef.current = null;
      const session = ++sessionRef.current;
      let queue = speakable.filter((p) => p.index >= fromIndex);

      // Chưa nạp được danh sách giọng thì vẫn thử đọc với lang vi-VN; đã có danh sách mà không có
      // giọng Việt thì không đọc, vì giọng nước ngoài đọc tiếng Việt nghe không ra chữ.
      const voices = window.speechSynthesis.getVoices();
      const voice = pickVietnameseVoice(voices);
      if (!voice && voices.length > 0) {
        setNotice(NO_VI_VOICE_MESSAGE);
        return;
      }
      setNotice(null);

      const speak = (pos: number, retried = false) => {
        if (sessionRef.current !== session) return;
        if (pos >= queue.length) {
          window.clearTimeout(watchdogRef.current);
          // handoffRef còn nghĩa là trang chưa kịp chuyển sang chương đang đọc: không nối tiếp nữa kẻo đọc lặp
          if (autoNextRef.current && !handoffRef.current) {
            // Đọc nối ngay trong onend của câu cuối, giống hệt chuyển đoạn giữa chương: không cancel,
            // không chờ mạng, không để hàng đợi giọng đọc trống — Safari iPhone hay bỏ speak() gọi sau khoảng trống đó
            const nextParagraphs = getNextParagraphsRef.current?.() ?? null;
            const nextQueue = toSpeakable(nextParagraphs);
            if (nextParagraphs && nextQueue.length > 0) {
              handoffRef.current = { paragraphs: nextParagraphs, expiresAt: Date.now() + HANDOFF_TIMEOUT_MS };
              queue = nextQueue;
              speak(0);
              onHandoffRef.current?.();
              return;
            }
          }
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
        let started = false;
        utter.onstart = () => {
          started = true;
          if (pos === 0) window.clearTimeout(watchdogRef.current);
        };
        utter.onend = () => {
          // utterRef đã trỏ sang câu khác (câu này bị bỏ khi thử lại) thì bỏ qua
          if (sessionRef.current !== session || utterRef.current !== utter) return;
          speak(pos + 1);
        };
        utter.onerror = () => {
          // Lỗi của lượt cũ (do mình dừng hoặc đọc lại) thì bỏ qua
          if (sessionRef.current !== session || utterRef.current !== utter) return;
          // Trình duyệt/hệ điều hành ngắt giữa chừng (khóa màn hình, chuyển tab...): dừng hẳn,
          // giữ currentIndex để bấm nghe là đọc tiếp đoạn này
          sessionRef.current += 1;
          clearTimers();
          utterRef.current = null;
          setIsPlaying(false);
        };
        utterRef.current = utter;
        // Safari đôi khi kẹt ở trạng thái paused sau khi đổi trang: câu vào hàng đợi mà không phát
        if (synth.paused) synth.resume();
        synth.speak(utter);

        // Canh câu đầu của lượt đọc (vd. tự sang chương): Safari có thể lặng lẽ bỏ qua speak().
        // Không thấy phát thì thử lại một lần; vẫn không được thì dừng và nhắc bấm Nghe để đọc tiếp.
        if (pos === 0) {
          window.clearTimeout(watchdogRef.current);
          watchdogRef.current = window.setTimeout(() => {
            // Không dựa vào synth.speaking: Safari có thể báo đang đọc dù câu bị kẹt, không phát ra tiếng
            if (sessionRef.current !== session || started) return;
            if (!retried) {
              utterRef.current = null; // để onerror/onend của câu bị kẹt không dừng lượt thử lại
              synth.cancel();
              kickTimerRef.current = window.setTimeout(() => speak(0, true), SPEAK_AFTER_CANCEL_MS);
              return;
            }
            sessionRef.current += 1;
            utterRef.current = null;
            setIsPlaying(false);
            setNotice(AUTOPLAY_BLOCKED_MESSAGE);
          }, START_WATCHDOG_MS);
        }
      };

      setIsPlaying(true);
      if (hadQueue) {
        kickTimerRef.current = window.setTimeout(() => speak(0), SPEAK_AFTER_CANCEL_MS);
      } else {
        speak(0);
      }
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

  // Dừng đọc và quên chỗ đọc dở khi đổi chương — trừ lúc đang đọc nối sang chương sau và trang chưa chuyển xong
  useEffect(
    () => () => {
      const handoff = handoffRef.current;
      if (handoff && Date.now() < handoff.expiresAt) return;
      close();
    },
    [paragraphs, close]
  );

  // Trang đã chuyển tới đúng chương đang đọc nối: hết giai đoạn chuyển giao
  useEffect(() => {
    if (handoffRef.current && paragraphs === handoffRef.current.paragraphs) handoffRef.current = null;
  }, [paragraphs]);

  // Rời trang đọc thì luôn dừng, kể cả đang chuyển giao
  useEffect(
    () => () => {
      handoffRef.current = null;
      close();
    },
    [close]
  );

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
