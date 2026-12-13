/** Cuộn riêng khung chứa để phần tử con nằm giữa khung — không kéo theo cả trang như scrollIntoView */
export function scrollChildToCenter(
  container: HTMLElement,
  child: HTMLElement,
  behavior: ScrollBehavior = 'auto'
) {
  const box = container.getBoundingClientRect();
  const item = child.getBoundingClientRect();
  const top = container.scrollTop + (item.top - box.top) - (container.clientHeight - item.height) / 2;
  container.scrollTo({ top: Math.max(0, top), behavior });
}
