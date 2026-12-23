/**
 * Chép text vào clipboard. Clipboard API bị chặn (http, webview trong app) thì bôi đen `fallback`
 * rồi thử execCommand; không được thì trả false, chữ vẫn đang bôi đen để người đọc tự chép.
 */
export async function copyText(text: string, fallback: HTMLElement | null): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    if (!fallback) return false;
    const range = document.createRange();
    range.selectNodeContents(fallback);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    return document.execCommand('copy');
  }
}
