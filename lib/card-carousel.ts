// Shop cards: preserve one SSR hero per product, and mount neighbours only near
// the viewport or after deliberate navigation. Invalid/old indices are ignored.
export function deferredCardSlides(
  length: number,
  active: number,
  nearViewport: boolean,
  visited: ReadonlySet<number>,
  interacted: boolean,
): Set<number> {
  const result = new Set<number>();
  if (length <= 0) return result;
  const normalized = ((active % length) + length) % length;
  result.add(normalized);
  for (const i of visited) if (i >= 0 && i < length) result.add(i);
  if (nearViewport || interacted) result.add((normalized + 1) % length);
  if (interacted) result.add((normalized - 1 + length) % length);
  return result;
}

// One observer for the entire catalog, not one per product card. Stop observing
// each card once near the viewport; a collapsed grid won't start preloading.
const callbacks = new WeakMap<Element, () => void>();
let observer: IntersectionObserver | undefined;

export function watchCardVisibility(element: Element, onVisible: () => void): () => void {
  if (typeof IntersectionObserver === "undefined") return () => {};
  observer ??= new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer?.unobserve(entry.target);
      const callback = callbacks.get(entry.target);
      callbacks.delete(entry.target);
      callback?.();
    }
  }, { rootMargin: "150px 0px", threshold: 0.01 });
  callbacks.set(element, onVisible);
  observer.observe(element);
  return () => {
    observer?.unobserve(element);
    callbacks.delete(element);
  };
}
