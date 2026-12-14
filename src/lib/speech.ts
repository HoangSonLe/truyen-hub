/**
 * Chọn giọng đọc tiếng Việt cho Web Speech API.
 *
 * Trình duyệt không có giọng Việt (vd. Chrome trên Windows chỉ có giọng Anh/Trung) sẽ lấy giọng
 * mặc định để đọc chữ tiếng Việt, nghe không ra chữ nào — nên khi máy không có giọng Việt thì
 * báo cho người đọc thay vì đọc bừa.
 */
export const speechSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

export const NO_VI_VOICE_MESSAGE =
  'Máy chưa có giọng đọc tiếng Việt. Trên máy tính hãy mở bằng Microsoft Edge (có sẵn giọng HoaiMy, NamMinh); trên điện thoại hãy cài giọng tiếng Việt trong phần chuyển văn bản thành giọng nói.';

export function isVietnameseVoice(voice: SpeechSynthesisVoice): boolean {
  // Android trả về dạng `vi_VN`, các nơi khác `vi-VN`
  return /^vi([-_]|$)/i.test(voice.lang);
}

/** Giọng Việt tốt nhất: ưu tiên giọng Natural/Online (Edge), rồi Google, rồi giọng cài trong máy. */
export function pickVietnameseVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const score = (v: SpeechSynthesisVoice) =>
    /natural|online|neural/i.test(v.name) ? 2 : /google/i.test(v.name) ? 1 : 0;
  return voices.filter(isVietnameseVoice).sort((a, b) => score(b) - score(a))[0] || null;
}
