// Visibility, not keyboard focus: a visible secondary-monitor window is eligible.
export const MIN_VISIBLE_RATIO = 0.5;
export function playbackAllowed(pageVisible, intersectionRatio) {
  return pageVisible === true && Number.isFinite(intersectionRatio) && intersectionRatio > MIN_VISIBLE_RATIO;
}

// Observer clips against both the browser viewport and the scrollable grid.
// Native fullscreen can obscure siblings even when their layout rectangles intersect.
export function observePlaybackVisibility(element, onChange, doc = document, Observer = globalThis.IntersectionObserver) {
  let ratio = 0, last, stopped = false;
  function allowed() {
    if (stopped || doc.visibilityState !== 'visible') return false;
    const full = doc.fullscreenElement;
    if (full) {
      if (element.contains(full)) return true;
      if (!full.contains(element)) return false;
    }
    return playbackAllowed(true, ratio);
  }
  function publish() {
    const next = allowed();
    if (next !== last) { last = next; onChange(next); }
  }
  const observer = new Observer(entries => {
    if (stopped) return;
    const entry = entries.filter(e => e.target === element).at(-1);
    if (entry) { ratio = entry.isIntersecting ? entry.intersectionRatio : 0; publish(); }
  }, { threshold: [0, MIN_VISIBLE_RATIO, 0.500001, 1] });
  observer.observe(element);
  doc.addEventListener('visibilitychange', publish);
  doc.addEventListener('fullscreenchange', publish);
  publish();
  return { allowed, disconnect() { stopped = true; observer.disconnect(); doc.removeEventListener('visibilitychange', publish); doc.removeEventListener('fullscreenchange', publish); } };
}
