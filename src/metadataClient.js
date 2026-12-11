import { providerEnabled, readConsent } from './consent.js';
const ID = /^[A-Za-z0-9_-]{11}$/;
const MAX_BATCH = 50;
export const METADATA_TTL = 5 * 60 * 1000;
export const METADATA_RECHECK_INTERVAL = 24 * 60 * 60 * 1000;
export const METADATA_DISCARD_AGE = 29 * METADATA_RECHECK_INTERVAL;

export function metadataRefreshDelay(value, now = Date.now()) {
  if (!value || value.retryable || !Number.isFinite(value.checkedAt)) return null;
  return Math.max(0, Math.min(METADATA_RECHECK_INTERVAL, value.checkedAt + METADATA_RECHECK_INTERVAL - now));
}

function scheduleExpiry(fn, delay) {
  const timer = setTimeout(fn, delay);
  // Browser timers are numbers; Node timers should not keep unit tests alive.
  timer?.unref?.();
  return timer;
}
const STATES = new Set(['eligible', 'made_for_kids', 'embedding_disabled', 'unavailable', 'unverified']);
const unavailable = id => ({ id, title: null, eligibility: 'unverified', retryable: true });

export function normalizeMetadata(id, item) {
  if (!item || item.id !== id || !STATES.has(item.eligibility)) return unavailable(id);
  const title = typeof item.title === 'string' ? item.title : null;
  const eligibility = item.madeForKids === true ? 'made_for_kids' :
    item.embeddable === false ? 'embedding_disabled' :
    item.eligibility === 'eligible' && item.madeForKids === false && item.embeddable === true ? 'eligible' :
    item.eligibility === 'unavailable' ? 'unavailable' : 'unverified';
  return { id, title: eligibility === 'unverified' ? null : title, eligibility, retryable: eligibility === 'unverified' };
}

export function createMetadataClient({ fetchImpl = (...args) => fetch(...args), now = () => Date.now(),
  schedule = (fn, delay) => setTimeout(fn, delay), expire = scheduleExpiry, batchDelay = 30, requestInterval = 2500, isAllowed = () => true } = {}) {
  const cache = new Map(), pending = new Map();
  let scheduled = false, busy = false, lastRequest = -Infinity, stopped = false, controller;
  const allowed = () => !stopped && isAllowed();
  function stop() {
    stopped = true; controller?.abort(); cache.clear();
    for (const p of pending.values()) p.resolve(unavailable(p.id));
    pending.clear();
  }
  function peek(id) {
    if (!allowed()) return null;
    const entry = cache.get(id);
    if (!entry) return null;
    if (now() >= entry.expires) { cache.delete(id); return null; }
    return entry.value;
  }
  function kick() {
    if (!allowed() || scheduled || busy || !pending.size) return;
    scheduled = true;
    schedule(() => { scheduled = false; void flush(); }, Math.max(batchDelay, lastRequest + requestInterval - now()));
  }
  async function flush() {
    if (!allowed()) { stop(); return; }
    if (busy) return;
    const batch = [...pending.values()].filter(p => !p.started).sort((a,b) => b.priority-a.priority).slice(0, MAX_BATCH);
    if (!batch.length) return;
    busy = true; lastRequest = now();
    for (const p of batch) p.started = true;
    let byId = new Map();
    try {
      controller = new AbortController();
      const response = await fetchImpl('/api/youtube-metadata', {
        method: 'POST', credentials: 'same-origin', cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: batch.map(p => p.id) }), signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]),
      });
      if (!response.ok) throw new Error('metadata_unavailable');
      const data = await response.json();
      if (!Array.isArray(data?.videos)) throw new Error('invalid_response');
      byId = new Map(data.videos.map(item => [item?.id, item]));
    } catch { /* No fallback to unverified embedding. */ }
    controller = null;
    if (!allowed()) { stop(); busy = false; return; }
    for (const p of batch) {
      const value = { ...normalizeMetadata(p.id, byId.get(p.id)), checkedAt: now() };
      if (!value.retryable) {
        for (const [id, entry] of cache) if (entry.expires <= now()) cache.delete(id);
        if (cache.size >= 3000) cache.delete(cache.keys().next().value);
        const entry = { value, expires: value.checkedAt + METADATA_TTL };
        const id = p.id;
        cache.set(id, entry);
        // Delete even when the user never asks for this ID again. An old timer
        // must not evict a replacement fetched after this entry expired.
        expire(() => { if (cache.get(id) === entry) cache.delete(id); }, METADATA_TTL);
      }
      pending.delete(p.id); p.resolve(value);
    }
    busy = false; kick();
  }
  function get(id, priority = 0) {
    if (!allowed() || typeof id !== 'string' || !ID.test(id)) return Promise.resolve(unavailable(id));
    const cached = peek(id); if (cached) return Promise.resolve(cached);
    const prior = pending.get(id);
    if (prior) { prior.priority = Math.max(prior.priority, priority); return prior.promise; }
    if (pending.size >= 3000) return Promise.resolve(unavailable(id));
    let resolve; const promise = new Promise(r => { resolve = r; });
    pending.set(id, { id, priority, promise, resolve, started: false }); kick(); return promise;
  }
  return { get, peek, stop };
}
export const metadataClient = createMetadataClient({ isAllowed: () => {
  try { return providerEnabled(readConsent(globalThis.localStorage), 'youtube'); }
  catch { return false; }
} });
