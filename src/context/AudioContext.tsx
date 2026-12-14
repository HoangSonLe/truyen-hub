import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { assetUrl, getAudioTimings, getChapterDetail } from '../lib/data';
import { NO_VI_VOICE_MESSAGE, pickVietnameseVoice } from '../lib/speech';
import {
  getAudioPrefs,
  saveAudioPrefs,
  upsertReadingHistory,
} from '../lib/storage';
import type {
  AudioTimingManifest,
  AudioTrack,
  ChapterDetail,
} from '../types/novel';

export interface SelectableTrack {
  id: string;
  label: string;
  engine: 'neural-mp3' | 'custom-audio' | 'web-speech';
  voiceId?: string;
  audioUrl?: string;
  timingsUrl?: string | null;
}

export type SleepTimerMode = 'off' | 'chapter' | number;

interface PlayChapterOptions {
  trackId?: string;
  startParagraphIndex?: number;
  startTimeSec?: number;
  autoPlay?: boolean;
}

interface AudioContextValue {
  chapter: ChapterDetail | null;
  availableTracks: SelectableTrack[];
  activeTrack: SelectableTrack | null;
  isPlaying: boolean;
  isLoading: boolean;
  error: string | null;
  currentTime: number;
  duration: number;
  activeParagraphIndex: number;
  playbackRate: number;
  autoNext: boolean;
  autoScroll: boolean;
  sleepTimerMode: SleepTimerMode;
  sleepRemainingSec: number | null;
  webSpeechSupported: boolean;
  osVoices: SpeechSynthesisVoice[];
  selectedOsVoiceURI: string;
  playChapter: (
    chapter: ChapterDetail,
    options?: PlayChapterOptions
  ) => Promise<void>;
  togglePlay: () => void;
  pause: () => void;
  stopAndClose: () => void;
  seekToTime: (seconds: number) => void;
  seekByDelta: (deltaSeconds: number) => void;
  seekToParagraph: (paragraphIndex: number) => void;
  prevParagraph: () => void;
  nextParagraph: () => void;
  selectTrack: (trackId: string) => Promise<void>;
  setPlaybackRate: (rate: number) => void;
  setAutoNext: (enabled: boolean) => void;
  setAutoScroll: (enabled: boolean) => void;
  setSleepTimer: (mode: SleepTimerMode) => void;
  setSelectedOsVoiceURI: (uri: string) => void;
  playAdjacentChapter: (direction: 'prev' | 'next') => Promise<void>;
}

const AudioContext = createContext<AudioContextValue | null>(null);

const WEB_SPEECH_TRACK: SelectableTrack = {
  id: 'web-speech',
  label: 'Trình duyệt (Web Speech)',
  engine: 'web-speech',
};

function findSegmentParagraph(
  timings: AudioTimingManifest | null,
  timeSec: number
): number {
  if (!timings || timings.segments.length === 0) return -1;
  // Binary search or linear scan (chapters typically < 300 paragraphs)
  let found = timings.segments[0].paragraphIndex;
  for (const seg of timings.segments) {
    if (timeSec >= seg.start - 0.05) {
      found = seg.paragraphIndex;
    } else {
      break;
    }
  }
  return found;
}

export function AudioProvider({ children }: { children: React.ReactNode }) {
  const initialPrefs = useMemo(() => getAudioPrefs(), []);

  const [chapter, setChapter] = useState<ChapterDetail | null>(null);
  const [activeTrack, setActiveTrack] = useState<SelectableTrack | null>(null);
  const [timings, setTimings] = useState<AudioTimingManifest | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [activeParagraphIndex, setActiveParagraphIndex] = useState<number>(0);

  const [playbackRate, setPlaybackRateState] = useState(
    initialPrefs.playbackRate
  );
  const [preferredVoice, setPreferredVoice] = useState(
    initialPrefs.preferredVoice
  );
  const [autoNext, setAutoNextState] = useState(initialPrefs.autoNext);
  const [autoScroll, setAutoScrollState] = useState(initialPrefs.autoScroll);

  const [sleepTimerMode, setSleepTimerMode] = useState<SleepTimerMode>('off');
  const [sleepRemainingSec, setSleepRemainingSec] = useState<number | null>(
    null
  );

  const webSpeechSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;
  const [osVoices, setOsVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedOsVoiceURI, setSelectedOsVoiceURI] = useState('');

  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const speechSessionRef = useRef<number>(0);
  const utterRef = useRef<SpeechSynthesisUtterance | null>(null);
  const stateRef = useRef({
    chapter,
    activeTrack,
    timings,
    isPlaying,
    activeParagraphIndex,
    playbackRate,
    autoNext,
    sleepTimerMode,
    selectedOsVoiceURI,
    osVoices,
  });

  stateRef.current = {
    chapter,
    activeTrack,
    timings,
    isPlaying,
    activeParagraphIndex,
    playbackRate,
    autoNext,
    sleepTimerMode,
    selectedOsVoiceURI,
    osVoices,
  };

  // Persist audio preferences
  useEffect(() => {
    saveAudioPrefs({
      playbackRate,
      preferredVoice,
      autoNext,
      autoScroll,
    });
  }, [playbackRate, preferredVoice, autoNext, autoScroll]);

  // Load OS SpeechSynthesis voices
  useEffect(() => {
    if (!webSpeechSupported) return;
    const loadVoices = () => {
      const voices = window.speechSynthesis.getVoices();
      if (voices.length === 0) return;
      // Put Vietnamese voices at the top
      const sorted = [...voices].sort((a, b) => {
        const aVi = a.lang.toLowerCase().startsWith('vi') ? 0 : 1;
        const bVi = b.lang.toLowerCase().startsWith('vi') ? 0 : 1;
        if (aVi !== bVi) return aVi - bVi;
        return a.name.localeCompare(b.name);
      });
      setOsVoices(sorted);
      setSelectedOsVoiceURI((prev) => {
        if (prev && sorted.some((v) => v.voiceURI === prev)) return prev;
        // Không tự chọn giọng nước ngoài: đọc tiếng Việt bằng giọng đó nghe không ra chữ
        return pickVietnameseVoice(sorted)?.voiceURI || '';
      });
    };
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, [webSpeechSupported]);

  const availableTracks = useMemo<SelectableTrack[]>(() => {
    if (!chapter) return [];
    const list: SelectableTrack[] = chapter.audioTracks.map(
      (t: AudioTrack) => ({
        id: t.id,
        label: t.label,
        engine: t.engine,
        voiceId: t.voiceId,
        audioUrl: t.audioUrl,
        timingsUrl: t.timingsUrl,
      })
    );
    if (webSpeechSupported) {
      list.push(WEB_SPEECH_TRACK);
    }
    return list;
  }, [chapter, webSpeechSupported]);

  const stopWebSpeech = useCallback(() => {
    speechSessionRef.current += 1;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const stopHtmlAudio = useCallback(() => {
    const audio = audioElRef.current;
    if (audio) {
      audio.pause();
    }
  }, []);

  const getSpeakableParagraphs = useCallback((ch: ChapterDetail) => {
    return ch.paragraphs.filter(
      (p) => p.type !== 'scene-break' && p.plainText.trim().length > 0
    );
  }, []);

  const handleChapterCompleted = useCallback(async () => {
    const cur = stateRef.current;
    if (cur.sleepTimerMode === 'chapter') {
      setIsPlaying(false);
      setSleepTimerMode('off');
      setSleepRemainingSec(null);
      return;
    }
    if (cur.autoNext && cur.chapter?.nextChapter) {
      try {
        const nextCh = await getChapterDetail(
          cur.chapter.storySlug,
          cur.chapter.nextChapter.number
        );
        await playChapterInternal(nextCh, {
          trackId: cur.activeTrack?.id,
          startParagraphIndex: 0,
          autoPlay: true,
        });
      } catch {
        setIsPlaying(false);
      }
    } else {
      setIsPlaying(false);
    }
  }, []);

  const speakParagraphAt = useCallback(
    (ch: ChapterDetail, targetParagraphIndex: number) => {
      if (!webSpeechSupported) {
        setError('Trình duyệt hiện tại không hỗ trợ Web Speech API.');
        setIsPlaying(false);
        return;
      }

      stopWebSpeech();

      // Có danh sách giọng mà chưa chọn được giọng nào (máy không có giọng Việt) thì báo, không đọc
      const { osVoices: voices, selectedOsVoiceURI: voiceURI } = stateRef.current;
      if (voices.length > 0 && !voices.some((v) => v.voiceURI === voiceURI)) {
        setError(NO_VI_VOICE_MESSAGE);
        setIsPlaying(false);
        return;
      }

      const sessionId = speechSessionRef.current;
      const speakable = getSpeakableParagraphs(ch);
      if (speakable.length === 0) {
        setIsPlaying(false);
        return;
      }

      let startPos = speakable.findIndex(
        (p) => p.index >= targetParagraphIndex
      );
      if (startPos === -1) startPos = 0;

      setIsPlaying(true);
      setError(null);

      const speakStep = (pos: number) => {
        if (speechSessionRef.current !== sessionId) return;
        if (pos >= speakable.length) {
          void handleChapterCompleted();
          return;
        }

        const para = speakable[pos];
        setActiveParagraphIndex(para.index);
        setCurrentTime(pos + 1);
        setDuration(speakable.length);

        const textToSpeak = para.plainText.replace(/^—\s*/, '');
        const utter = new SpeechSynthesisUtterance(textToSpeak);
        utter.lang = 'vi-VN';
        utter.rate = stateRef.current.playbackRate;

        const chosenVoice = stateRef.current.osVoices.find(
          (v) => v.voiceURI === stateRef.current.selectedOsVoiceURI
        );
        if (chosenVoice) {
          utter.voice = chosenVoice;
        }

        utter.onend = () => {
          if (speechSessionRef.current !== sessionId) return;
          speakStep(pos + 1);
        };

        utter.onerror = (ev) => {
          if (speechSessionRef.current !== sessionId) return;
          // Bị trình duyệt/hệ điều hành ngắt giữa chừng: dừng hẳn, giữ activeParagraphIndex
          // để bấm phát là đọc tiếp đoạn này
          speechSessionRef.current += 1;
          if (ev.error !== 'interrupted' && ev.error !== 'canceled') {
            setError('Không thể phát giọng đọc trình duyệt.');
          }
          setIsPlaying(false);
        };

        // Giữ tham chiếu: Chrome có thể dọn rác utterance và không bao giờ báo onend
        utterRef.current = utter;
        window.speechSynthesis.speak(utter);
      };

      speakStep(startPos);
    },
    [
      getSpeakableParagraphs,
      handleChapterCompleted,
      stopWebSpeech,
      webSpeechSupported,
    ]
  );

  // Create and manage persistent HTMLAudioElement
  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'metadata';
    audioElRef.current = audio;

    const onLoadedMetadata = () => {
      setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
      setIsLoading(false);
    };

    const onTimeUpdate = () => {
      const t = audio.currentTime;
      setCurrentTime(t);
      const curTimings = stateRef.current.timings;
      if (curTimings) {
        const pIdx = findSegmentParagraph(curTimings, t);
        if (pIdx >= 0) {
          setActiveParagraphIndex(pIdx);
        }
      }
    };

    const onPlay = () => setIsPlaying(true);
    const onPause = () => {
      if (stateRef.current.activeTrack?.engine !== 'web-speech') {
        setIsPlaying(false);
      }
    };
    const onEnded = () => {
      void handleChapterCompleted();
    };
    const onError = () => {
      setIsLoading(false);
      setIsPlaying(false);
      setError('Không thể tải file âm thanh của chương này.');
    };

    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);

    return () => {
      audio.pause();
      audio.src = '';
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
    };
  }, [handleChapterCompleted]);

  const playChapterInternal = useCallback(
    async (ch: ChapterDetail, options: PlayChapterOptions = {}) => {
      stopWebSpeech();
      stopHtmlAudio();
      setError(null);

      const tracks: SelectableTrack[] = ch.audioTracks.map((t) => ({
        id: t.id,
        label: t.label,
        engine: t.engine,
        voiceId: t.voiceId,
        audioUrl: t.audioUrl,
        timingsUrl: t.timingsUrl,
      }));
      if (webSpeechSupported) {
        tracks.push(WEB_SPEECH_TRACK);
      }

      const desiredId =
        options.trackId || preferredVoice || ch.defaultVoice || tracks[0]?.id;
      const chosen =
        tracks.find((t) => t.id === desiredId) ||
        tracks[0] ||
        WEB_SPEECH_TRACK;

      setChapter(ch);
      setActiveTrack(chosen);

      const startPara = options.startParagraphIndex ?? 0;
      const shouldAutoPlay = options.autoPlay ?? true;

      if (chosen.engine === 'web-speech') {
        setTimings(null);
        const speakable = getSpeakableParagraphs(ch);
        setDuration(speakable.length);
        setCurrentTime(0);
        setActiveParagraphIndex(startPara);
        setIsLoading(false);
        if (shouldAutoPlay) {
          speakParagraphAt(ch, startPara);
        } else {
          setIsPlaying(false);
        }
        return;
      }

      // Neural MP3 or Custom Audio
      const audio = audioElRef.current;
      if (!audio || !chosen.audioUrl) return;

      setIsLoading(true);
      let loadedTimings: AudioTimingManifest | null = null;
      if (chosen.timingsUrl) {
        loadedTimings = await getAudioTimings(chosen.timingsUrl);
      }
      setTimings(loadedTimings);

      audio.src = assetUrl(chosen.audioUrl);
      audio.playbackRate = stateRef.current.playbackRate;

      let initialTime = options.startTimeSec ?? 0;
      if (
        options.startParagraphIndex !== undefined &&
        loadedTimings &&
        loadedTimings.segments.length > 0
      ) {
        const seg =
          loadedTimings.segments.find(
            (s) => s.paragraphIndex >= options.startParagraphIndex!
          ) || loadedTimings.segments[0];
        if (seg) {
          initialTime = seg.start;
          setActiveParagraphIndex(seg.paragraphIndex);
        }
      } else {
        setActiveParagraphIndex(startPara);
      }

      const applySeekAndPlay = () => {
        if (initialTime > 0 && Number.isFinite(initialTime)) {
          try {
            audio.currentTime = initialTime;
            setCurrentTime(initialTime);
          } catch {
            // ignore before metadata
          }
        }
        if (shouldAutoPlay) {
          audio
            .play()
            .then(() => setIsLoading(false))
            .catch(() => {
              setIsLoading(false);
              setIsPlaying(false);
            });
        } else {
          setIsLoading(false);
        }
      };

      if (audio.readyState >= 1) {
        applySeekAndPlay();
      } else {
        const onReady = () => {
          audio.removeEventListener('loadedmetadata', onReady);
          applySeekAndPlay();
        };
        audio.addEventListener('loadedmetadata', onReady);
      }
    },
    [
      getSpeakableParagraphs,
      preferredVoice,
      speakParagraphAt,
      stopHtmlAudio,
      stopWebSpeech,
      webSpeechSupported,
    ]
  );

  const playChapter = useCallback(
    async (ch: ChapterDetail, options?: PlayChapterOptions) => {
      await playChapterInternal(ch, options);
    },
    [playChapterInternal]
  );

  const togglePlay = useCallback(() => {
    const cur = stateRef.current;
    if (!cur.chapter || !cur.activeTrack) return;

    if (cur.activeTrack.engine === 'web-speech') {
      if (cur.isPlaying) {
        stopWebSpeech();
        setIsPlaying(false);
      } else {
        speakParagraphAt(cur.chapter, cur.activeParagraphIndex);
      }
      return;
    }

    const audio = audioElRef.current;
    if (!audio) return;
    if (audio.paused) {
      audio.play().catch(() => setIsPlaying(false));
    } else {
      audio.pause();
    }
  }, [speakParagraphAt, stopWebSpeech]);

  const pause = useCallback(() => {
    const cur = stateRef.current;
    if (cur.activeTrack?.engine === 'web-speech') {
      stopWebSpeech();
      setIsPlaying(false);
    } else {
      audioElRef.current?.pause();
    }
  }, [stopWebSpeech]);

  const stopAndClose = useCallback(() => {
    stopWebSpeech();
    stopHtmlAudio();
    if (audioElRef.current) {
      audioElRef.current.src = '';
    }
    setIsPlaying(false);
    setChapter(null);
    setActiveTrack(null);
    setTimings(null);
    setCurrentTime(0);
    setDuration(0);
    setSleepTimerMode('off');
    setSleepRemainingSec(null);
  }, [stopHtmlAudio, stopWebSpeech]);

  const seekToTime = useCallback((seconds: number) => {
    const cur = stateRef.current;
    if (cur.activeTrack?.engine === 'web-speech') return;
    const audio = audioElRef.current;
    if (!audio) return;
    const clamped = Math.max(0, Math.min(seconds, audio.duration || seconds));
    audio.currentTime = clamped;
    setCurrentTime(clamped);
    if (cur.timings) {
      const pIdx = findSegmentParagraph(cur.timings, clamped);
      if (pIdx >= 0) setActiveParagraphIndex(pIdx);
    }
  }, []);

  const seekByDelta = useCallback(
    (deltaSeconds: number) => {
      const cur = stateRef.current;
      if (cur.activeTrack?.engine === 'web-speech') {
        if (!cur.chapter) return;
        const speakable = getSpeakableParagraphs(cur.chapter);
        const curPos = speakable.findIndex(
          (p) => p.index >= cur.activeParagraphIndex
        );
        const step = deltaSeconds > 0 ? 1 : -1;
        const nextPos = Math.max(
          0,
          Math.min(speakable.length - 1, (curPos === -1 ? 0 : curPos) + step)
        );
        const targetIdx = speakable[nextPos]?.index ?? 0;
        setActiveParagraphIndex(targetIdx);
        if (cur.isPlaying) speakParagraphAt(cur.chapter, targetIdx);
        return;
      }
      const audio = audioElRef.current;
      if (!audio) return;
      seekToTime(audio.currentTime + deltaSeconds);
    },
    [getSpeakableParagraphs, seekToTime, speakParagraphAt]
  );

  const seekToParagraph = useCallback(
    (paragraphIndex: number) => {
      const cur = stateRef.current;
      if (!cur.chapter || !cur.activeTrack) return;

      if (cur.activeTrack.engine === 'web-speech') {
        setActiveParagraphIndex(paragraphIndex);
        speakParagraphAt(cur.chapter, paragraphIndex);
        return;
      }

      const audio = audioElRef.current;
      if (!audio) return;
      if (cur.timings) {
        const seg =
          cur.timings.segments.find(
            (s) => s.paragraphIndex >= paragraphIndex
          ) || cur.timings.segments[0];
        if (seg) {
          audio.currentTime = seg.start;
          setCurrentTime(seg.start);
          setActiveParagraphIndex(seg.paragraphIndex);
        }
      }
      if (audio.paused) {
        audio.play().catch(() => {});
      }
    },
    [speakParagraphAt]
  );

  const prevParagraph = useCallback(() => {
    const cur = stateRef.current;
    if (!cur.chapter) return;
    const speakable = getSpeakableParagraphs(cur.chapter);
    const pos = speakable.findIndex((p) => p.index >= cur.activeParagraphIndex);
    const target = speakable[Math.max(0, (pos === -1 ? 0 : pos) - 1)];
    if (target) seekToParagraph(target.index);
  }, [getSpeakableParagraphs, seekToParagraph]);

  const nextParagraph = useCallback(() => {
    const cur = stateRef.current;
    if (!cur.chapter) return;
    const speakable = getSpeakableParagraphs(cur.chapter);
    const pos = speakable.findIndex((p) => p.index >= cur.activeParagraphIndex);
    const target =
      speakable[Math.min(speakable.length - 1, (pos === -1 ? 0 : pos) + 1)];
    if (target) seekToParagraph(target.index);
  }, [getSpeakableParagraphs, seekToParagraph]);

  const selectTrack = useCallback(
    async (trackId: string) => {
      const cur = stateRef.current;
      if (!cur.chapter) return;
      setPreferredVoice(trackId);
      await playChapterInternal(cur.chapter, {
        trackId,
        startParagraphIndex: cur.activeParagraphIndex,
        autoPlay: cur.isPlaying,
      });
    },
    [playChapterInternal]
  );

  const setPlaybackRate = useCallback((rate: number) => {
    setPlaybackRateState(rate);
    if (audioElRef.current) {
      audioElRef.current.playbackRate = rate;
    }
    const cur = stateRef.current;
    if (
      cur.activeTrack?.engine === 'web-speech' &&
      cur.isPlaying &&
      cur.chapter
    ) {
      speakParagraphAt(cur.chapter, cur.activeParagraphIndex);
    }
  }, [speakParagraphAt]);

  const setAutoNext = useCallback((enabled: boolean) => {
    setAutoNextState(enabled);
  }, []);

  const setAutoScroll = useCallback((enabled: boolean) => {
    setAutoScrollState(enabled);
  }, []);

  const setSleepTimer = useCallback((mode: SleepTimerMode) => {
    setSleepTimerMode(mode);
    if (typeof mode === 'number') {
      setSleepRemainingSec(mode * 60);
    } else {
      setSleepRemainingSec(null);
    }
  }, []);

  const playAdjacentChapter = useCallback(
    async (direction: 'prev' | 'next') => {
      const cur = stateRef.current;
      if (!cur.chapter) return;
      const adj =
        direction === 'prev'
          ? cur.chapter.prevChapter
          : cur.chapter.nextChapter;
      if (!adj) return;
      const loaded = await getChapterDetail(cur.chapter.storySlug, adj.number);
      await playChapterInternal(loaded, {
        trackId: cur.activeTrack?.id,
        startParagraphIndex: 0,
        autoPlay: true,
      });
    },
    [playChapterInternal]
  );

  // Sleep timer countdown
  useEffect(() => {
    if (typeof sleepTimerMode !== 'number') return;
    const timer = window.setInterval(() => {
      setSleepRemainingSec((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          pause();
          setSleepTimerMode('off');
          return null;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [sleepTimerMode, pause]);

  // Periodically save listening progress into Reading History
  useEffect(() => {
    if (!chapter || !isPlaying) return;
    const saveNow = () => {
      const pct =
        duration > 0 ? Math.min(100, Math.round((currentTime / duration) * 100)) : 0;
      upsertReadingHistory({
        storySlug: chapter.storySlug,
        storyTitle: chapter.storyTitle,
        storyCover: chapter.storyCover,
        chapterNumber: chapter.number,
        chapterTitle: chapter.title,
        scrollPercent: pct,
        paragraphIndex: activeParagraphIndex,
        audioTime: activeTrack?.engine === 'web-speech' ? 0 : currentTime,
        mode: 'listen',
      });
    };
    saveNow();
    const id = window.setInterval(saveNow, 5000);
    return () => window.clearInterval(id);
  }, [chapter, isPlaying, currentTime, duration, activeParagraphIndex, activeTrack]);

  // MediaSession API integration (lockscreen / media keys)
  useEffect(() => {
    if (!chapter || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: chapter.title,
        artist: chapter.storyTitle,
        album: activeTrack?.label || 'My Lane',
        artwork: chapter.storyCover
          ? [{ src: assetUrl(chapter.storyCover), sizes: '600x900', type: 'image/svg+xml' }]
          : [],
      });
      navigator.mediaSession.setActionHandler('play', () => togglePlay());
      navigator.mediaSession.setActionHandler('pause', () => pause());
      navigator.mediaSession.setActionHandler('previoustrack', () =>
        void playAdjacentChapter('prev')
      );
      navigator.mediaSession.setActionHandler('nexttrack', () =>
        void playAdjacentChapter('next')
      );
      navigator.mediaSession.setActionHandler('seekbackward', () =>
        seekByDelta(-15)
      );
      navigator.mediaSession.setActionHandler('seekforward', () =>
        seekByDelta(15)
      );
    } catch {
      // ignore unsupported handlers
    }
  }, [chapter, activeTrack, togglePlay, pause, playAdjacentChapter, seekByDelta]);

  const value: AudioContextValue = {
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
    webSpeechSupported,
    osVoices,
    selectedOsVoiceURI,
    playChapter,
    togglePlay,
    pause,
    stopAndClose,
    seekToTime,
    seekByDelta,
    seekToParagraph,
    prevParagraph,
    nextParagraph,
    selectTrack,
    setPlaybackRate,
    setAutoNext,
    setAutoScroll,
    setSleepTimer,
    setSelectedOsVoiceURI,
    playAdjacentChapter,
  };

  return (
    <AudioContext.Provider value={value}>{children}</AudioContext.Provider>
  );
}

export function useAudio(): AudioContextValue {
  const ctx = useContext(AudioContext);
  if (!ctx) {
    throw new Error('useAudio phải được dùng bên trong AudioProvider');
  }
  return ctx;
}
