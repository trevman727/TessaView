import { useEffect, useState } from 'react';
import { metadataClient, metadataRefreshDelay, METADATA_DISCARD_AGE } from './metadataClient.js';

export function useVideoMetadata(id, entryKey, retry = 0, priority = 0) {
  const [result, setResult] = useState(null);
  const token = id ? `${id}:${entryKey}:${retry}` : '';
  // A completed lookup belongs only to the exact current entry and retry.
  const stored = result?.token === token ? result.value : null;
  const value = id ? (stored && !(Date.now() - stored.checkedAt >= METADATA_DISCARD_AGE) ? stored : metadataClient.peek(id)) : null;
  useEffect(() => {
    if (!id) { setResult(null); return; }
    let active = true, running = false, timer, last = null;
    setResult(previous => previous?.token === token ? previous : null);
    async function refresh() {
      if (!active || running) return;
      clearTimeout(timer);
      running = true;
      // A long-suspended tab must not keep displaying month-old metadata.
      if (last && Date.now() - last.checkedAt >= METADATA_DISCARD_AGE) {
        last = null;
        setResult(null);
      }
      const next = await metadataClient.get(id, priority);
      running = false;
      if (!active) return;
      last = next;
      setResult({ token, value: next });
      const delay = metadataRefreshDelay(next);
      if (delay !== null) timer = setTimeout(refresh, delay);
    }
    function onVisible() {
      if (!document.hidden && metadataRefreshDelay(last) === 0) void refresh();
    }
    // Recheck long-running entries daily, not every five minutes. If still
    // eligible, the existing YouTube player stays mounted and keeps playing.
    void refresh();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [id, token, priority]);
  return value;
}
