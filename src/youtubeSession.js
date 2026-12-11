// One session per mounted YouTube iframe. Queue entries can change without rebuilding it.
export const progressKey = (panelId, entry) => `tessaview-time-${panelId}-${entry.key}`;
const legacyKey = (panelId, entry) => `video-time-${panelId}-${entry.id}`;
const readTime = (storage, key) => {
  try { const raw = storage.getItem(key); const n = Number(raw); return raw !== null && Number.isFinite(n) && n >= 0 ? n : null; }
  catch { return null; }
};
export function restoreProgress(storage, panelId, entry, migrateLegacy = false) {
  const key = progressKey(panelId, entry);
  const saved = readTime(storage, key);
  if (saved !== null) return saved;
  const legacy = migrateLegacy ? readTime(storage, legacyKey(panelId, entry)) : null;
  const time = legacy ?? 0;
  try { storage.setItem(key, String(time)); } catch { /* storage unavailable */ }
  return time;
}
export function createYoutubeSession({ panelId, storage, onStatus, onEnded, timeoutMs = 20000, timers = globalThis, canPlay = () => true }) {
  let player = null, entry = null, status = 'loading', statusMessage = '', timeout, disposed = false;
  let played = false, completed = false, resumeConfirmed = false, start = 0, last = 0;
  const setStatus = (value, message = '') => { if (status === value && statusMessage === message) return; status = value; statusMessage = message; if (!disposed) onStatus(value, message, entry?.key, value === 'ready' && !played); };
  const clearDeadline = () => { timers.clearTimeout(timeout); timeout = undefined; };
  function fail(message) { if (disposed) return; clearDeadline(); setStatus('error', message); }
  function deadline(message) { clearDeadline(); timeout = timers.setTimeout(() => fail(message), timeoutMs); }
  function matches() {
    if (!player || !entry) return false;
    try { return new URL(player.getVideoUrl()).searchParams.get('v') === entry.id; }
    catch { return false; }
  }
  function save() {
    if (disposed || !played || completed || !matches()) return false;
    try {
      const state = player.getPlayerState();
      if (state !== 1 && state !== 2) return false;
      const time = player.getCurrentTime();
      if (!Number.isFinite(time) || time < 0) return false;
      // A cue/seek may briefly report zero or an old position. Never erase a restored
      // position until the new player has demonstrated that it reached that position.
      if (!resumeConfirmed) {
        if (time < Math.max(0, start - 15) || (start > 0 && time === 0)) return false;
        resumeConfirmed = true;
      }
      if (time === 0 && last > 0) return false;
      storage.setItem(progressKey(panelId, entry), String(time));
      last = time;
      return true;
    } catch { return false; }
  }
  function cue(next, migrateLegacy = false) {
    if (disposed || !player || !next || entry?.key === next.key) return;
    save();
    entry = next; played = false; completed = false;
    start = restoreProgress(storage, panelId, entry, migrateLegacy);
    last = start; resumeConfirmed = start === 0;
    setStatus('loading');
    deadline('YouTube did not prepare this video. Retry this panel.');
    try { player.cueVideoById({ videoId: entry.id, startSeconds: start }); }
    catch { fail('Unable to prepare this video. Retry this panel.'); }
  }
  function attach(instance, next, migrateLegacy) {
    if (disposed || player) return;
    clearDeadline(); player = instance;
    cue(next, migrateLegacy);
  }
  function enforceVisibility() {
    if (disposed || !player || canPlay()) return false;
    try {
      const state = player.getPlayerState();
      if (state !== 1 && state !== 3) return false;
      save();
      player.pauseVideo();
      return true;
    } catch { return false; }
  }
  function stateChanged(event) {
    if (disposed || event.target !== player) return;
    if (status === 'error' || completed || !matches()) { enforceVisibility(); return; }
    const state = event.data;
    // Ignore queued state notifications that no longer reflect the live player.
    try { if (player.getPlayerState() !== state) return; } catch { return; }
    if (state === 5) { clearDeadline(); setStatus(played ? 'paused' : 'ready'); }
    else if (state === 3 && status !== 'loading') { setStatus('buffering'); }
    else if (state === 1) { played = true; clearDeadline(); setStatus('playing'); save(); }
    else if (state === 2 && played) { clearDeadline(); setStatus('paused'); save(); }
    else if (state === 0 && played) {
      completed = true; clearDeadline();
      try { storage.setItem(progressKey(panelId, entry), '0'); storage.removeItem(legacyKey(panelId, entry)); } catch { /* unavailable */ }
      setStatus('ended'); onEnded(entry.key);
    }
    if (state === 1 || state === 3) enforceVisibility();
  }
  function tick() { if (disposed || !player) return; try { stateChanged({ target: player, data: player.getPlayerState() }); } catch { /* not ready */ } save(); }
  function isReady() {
    if (disposed || played || completed || status !== 'ready' || !matches()) return false;
    try { return player.getPlayerState() === 5; } catch { return false; }
  }
  function command(action) {
    if (action !== 'pause' && !canPlay()) return false;
    if (disposed || !player || !entry || !matches() || ['loading', 'error', 'ended'].includes(status)) return false;
    if (action === 'ready' && !isReady()) return false;
    if (action === 'pause' && isReady()) return true;
    try { if (action === 'play' || action === 'ready') player.playVideo(); else { save(); player.pauseVideo(); } return true; }
    catch { fail('Unable to control YouTube. Retry this panel.'); return false; }
  }
  function dispose() { if (disposed) return; save(); disposed = true; clearDeadline(); }
  return { attach, cue, stateChanged, command, save, tick, dispose, fail, deadline, isReady, enforceVisibility, get entryKey() { return entry?.key; } };
}
