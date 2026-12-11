export const GAP = 4;
export const MIN_WIDTH = 400;
export const MIN_HEIGHT = 300;
// Allocate pixels proportionally, pinning undersized tracks to the minimum.
// If the viewport is too small, the grid grows and its wrapper scrolls.
export function fitTracks(weights, viewport, minimum, gap = GAP) {
  const count = weights.length;
  if (!count) return [];
  const total = Math.max(count * minimum, Math.floor(viewport || 0) - gap * (count - 1));
  const w = weights.map(n => Number.isFinite(n) && n > 0 ? n : 1);
  const result = Array(count).fill(0);
  let active = w.map((_, i) => i), remaining = total;
  while (active.length) {
    const sum = active.reduce((s, i) => s + w[i], 0);
    const pinned = active.filter(i => remaining * w[i] / sum < minimum);
    if (!pinned.length) {
      active.forEach(i => { result[i] = remaining * w[i] / sum; });
      break;
    }
    pinned.forEach(i => { result[i] = minimum; remaining -= minimum; });
    active = active.filter(i => !pinned.includes(i));
  }
  return result;
}
export function dividerPosition(tracks, index, gap = GAP) {
  return tracks.slice(0, index + 1).reduce((a,b) => a+b,0) + gap * index + gap/2;
}
export function dragTracks(tracks, index, delta, minimum) {
  const applied = Math.max(minimum - tracks[index], Math.min(tracks[index+1] - minimum, delta));
  const next = tracks.map((n,i) => i===index ? n+applied : i===index+1 ? n-applied : n);
  const sum = next.reduce((a,b)=>a+b,0);
  return next.map(n => n/sum*100);
}
