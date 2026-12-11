import { useEffect, useState } from 'react';
import { metadataClient } from './metadataClient.js';

export function useVideoMetadata(id, entryKey, retry = 0, priority = 0) {
  const [result, setResult] = useState(null);
  const token = id ? `${id}:${entryKey}:${retry}` : '';
  // A completed lookup belongs only to the exact current entry and retry.
  // A short-lived cached result permits same-provider transitions without tearing down the iframe.
  const value = id ? (result?.token === token ? result.value : metadataClient.peek(id)) : null;
  useEffect(() => {
    if (!id) return;
    let active = true;
    metadataClient.get(id, priority).then(value => { if (active) setResult({ token, value }); });
    return () => { active = false; };
  }, [id, token, priority]);
  return value;
}
