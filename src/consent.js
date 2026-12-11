export const POLICY_VERSION = '1.1-draft';
export const CONSENT_KEY = 'tessaview-consent';
export function readConsent(storage) {
  try {
    const saved = JSON.parse(storage.getItem(CONSENT_KEY));
    return saved?.version === POLICY_VERSION && saved.terms === true &&
      typeof saved.youtube === 'boolean' && typeof saved.twitch === 'boolean' &&
      Number.isFinite(Date.parse(saved.acceptedAt)) ? saved : null;
  } catch { return null; }
}
export function hasConsent(storage) { return readConsent(storage) !== null; }
export function providerEnabled(choices, platform) {
  return platform === 'youtube' ? choices?.youtube === true :
    ['twitch', 'twitch-vod'].includes(platform) ? choices?.twitch === true : false;
}
export function recordConsent(storage, terms, youtube, twitch, now = new Date()) {
  if (terms !== true || typeof youtube !== 'boolean' || typeof twitch !== 'boolean') return false;
  try {
    storage.setItem(CONSENT_KEY, JSON.stringify({version: POLICY_VERSION, terms, youtube, twitch, acceptedAt: now.toISOString()}));
    return hasConsent(storage);
  } catch { return false; }
}
export function isTessaViewKey(key) {
  return typeof key === 'string' && (/^(tessaview-|quadview-)/.test(key) || /^playlist-panel-\d+$/.test(key) || /^video-time-panel-\d+-/.test(key));
}
export function clearTessaViewData(storage) {
  const keys = Array.from({length: storage.length}, (_, i) => storage.key(i)).filter(isTessaViewKey);
  storage.removeItem(CONSENT_KEY);
  for (const key of keys) storage.removeItem(key);
  return keys.length;
}
