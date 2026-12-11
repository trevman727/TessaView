export const POLICY_VERSION = '1.0-draft';
export const CONSENT_KEY = 'tessaview-consent';
export function hasConsent(storage) {
  try {
    const saved = JSON.parse(storage.getItem(CONSENT_KEY));
    return saved?.version === POLICY_VERSION && saved.terms === true && saved.embeds === true && Number.isFinite(Date.parse(saved.acceptedAt));
  } catch { return false; }
}
export function recordConsent(storage, terms, embeds, now = new Date()) {
  if (terms !== true || embeds !== true) return false;
  try {
    storage.setItem(CONSENT_KEY, JSON.stringify({version: POLICY_VERSION, terms, embeds, acceptedAt: now.toISOString()}));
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
