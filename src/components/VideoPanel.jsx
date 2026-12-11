import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { normalizeEntry, parseVideoUrl, keyed, reorder } from '../video';
import QueueList from './QueueList';
import { createYoutubeSession, restoreProgress } from '../youtubeSession.js';
import { observePlaybackVisibility } from '../playbackVisibility.js';
import { useVideoMetadata } from '../useVideoMetadata.js';
import { metadataClient } from '../metadataClient.js';
import { providerEnabled, readConsent } from '../consent.js';
import { youtubeEmbedUrl } from '../youtubeEmbed.js';
const allowedNow = platform => providerEnabled(readConsent(localStorage), platform);

let youtubeApi;
function getYoutubeApi() {
  if (!allowedNow('youtube')) return Promise.reject(new Error('YouTube disabled'));
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (youtubeApi) return youtubeApi;
  youtubeApi = new Promise((resolve, reject) => {
    let script = document.querySelector('script[data-tessaview-youtube]');
    const old = window.onYouTubeIframeAPIReady;
    let timeout;
    function cleanup() { clearTimeout(timeout); if (window.onYouTubeIframeAPIReady === ready) window.onYouTubeIframeAPIReady = old; script?.removeEventListener('error', failed); }
    function ready() { cleanup(); try { old?.(); } finally { resolve(window.YT); } }
    function failed() { cleanup(); script?.remove(); reject(new Error('YouTube API unavailable')); }
    window.onYouTubeIframeAPIReady = ready;
    if (!script) {
      script = document.createElement('script');
      script.dataset.tessaviewYoutube = 'true';
      script.src = 'https://www.youtube.com/iframe_api';
      script.addEventListener('error', failed);
      document.head.appendChild(script);
    } else script.addEventListener('error', failed);
    timeout = window.setTimeout(failed, 15000);
  }).catch(error => { youtubeApi = null; throw error; });
  return youtubeApi;
}

let twitchApi;
function getTwitchApi() {
  if (!allowedNow('twitch')) return Promise.reject(new Error('Twitch disabled'));
  if (twitchApi) return twitchApi;
  twitchApi = new Promise((resolve, reject) => {
    if (window.Twitch?.Player) return resolve(window.Twitch);
    const script = document.createElement('script');
    script.src = 'https://player.twitch.tv/js/embed/v1.js';
    script.onload = () => window.Twitch?.Player ? resolve(window.Twitch) : reject(new Error('Twitch API unavailable'));
    script.onerror = () => reject(new Error('Twitch player could not load'));
    document.head.appendChild(script);
  }).catch(error => { twitchApi = null; throw error; });
  return twitchApi;
}

export default function VideoPanel({ panelId, playback, globalCount, claimGlobal, reportReady, openControls, controlsTarget, choices, onPrivacy }) {
  const [queue, setQueue] = useState(() => {
    try { return (JSON.parse(localStorage.getItem(`playlist-${panelId}`)) || []).map(normalizeEntry).filter(Boolean); }
    catch { return []; }
  });
  const [selected, setSelected] = useState(() => {
    try { return localStorage.getItem(`tessaview-selected-${panelId}`); } catch { return null; }
  });
  const index = Math.max(0,queue.findIndex(e=>e.key===selected));
  const [input, setInput] = useState('');
  const [playlistOpen, setPlaylistOpen] = useState(false);
  const [error, setError] = useState('');
  const playerMount = useRef(null);
  const youtubeSession = useRef(null);
  const [retry, setRetry] = useState(0);
  const [playerStatus, setPlayerStatus] = useState('loading');
  const [playerError, setPlayerError] = useState('');
  const [readyEntry, setReadyEntry] = useState(null);
  const twitchUnstarted = useRef(false);
  const twitchReady = useRef(false);
  const twitchMount = useRef(null);
  const twitchPlayer = useRef(null);
  const stage = useRef(null);
  const visibility = useRef(null);
  const [visible, setVisible] = useState(false);
  function canPlay() { return visibility.current?.allowed() === true; }
  function pauseHiddenTwitch() {
    if (canPlay() || !twitchReady.current) return;
    try {
      const player = twitchPlayer.current;
      if (player && !player.isPaused()) player.pause();
    } catch { /* player may still be initializing */ }
  }
  useEffect(() => {
    if (!stage.current) return;
    const watcher = observePlaybackVisibility(stage.current, allowed => {
      setVisible(allowed);
      if (!allowed) {
        youtubeSession.current?.enforceVisibility();
        pauseHiddenTwitch();
      }
    });
    visibility.current = watcher;
    return () => { watcher.disconnect(); visibility.current = null; };
  }, []);
  const current = queue[index];
  const currentKey = current?.key || '';
  const currentRef=useRef(current); currentRef.current=current;
  const initialKey = useRef(current?.key);
  const claimGlobalRef = useRef(claimGlobal); claimGlobalRef.current = claimGlobal;
  const isYoutubeEntry = current?.platform === 'youtube';
  const enabled = providerEnabled(choices, current?.platform);
  const isTwitch = enabled && ['twitch', 'twitch-vod'].includes(current?.platform);
  const metadata = useVideoMetadata(enabled && isYoutubeEntry ? current.id : null, currentKey, retry, 2);
  const isYoutube = enabled && isYoutubeEntry && metadata?.eligibility === 'eligible';
  const approvedRef = useRef(null); approvedRef.current = isYoutube ? current : null;
  // Warm the next likely entry; no embedding is performed by this lookup.
  useEffect(() => {
    const upcoming = queue[index + 1] || (index > 0 ? queue[index - 1] : null);
    if (choices.youtube && upcoming?.platform === 'youtube') void metadataClient.get(upcoming.id, 1);
  }, [queue, index, choices.youtube]);
  const queueRef=useRef(queue); queueRef.current=queue;
  const claimed=useRef(false);
  useEffect(()=>{ if(current){claimed.current=false;return;} if(globalCount && !claimed.current){const next=claimGlobal();if(next){claimed.current=true;setQueue([next]);setSelected(next.key);}} },[currentKey,globalCount,claimGlobal]);

  useEffect(() => { localStorage.setItem(`playlist-${panelId}`, JSON.stringify(queue)); if (currentKey) localStorage.setItem(`tessaview-selected-${panelId}`, currentKey); else localStorage.removeItem(`tessaview-selected-${panelId}`); }, [panelId, queue, currentKey]);
  useEffect(() => {
    if (!isYoutube || !playerMount.current) return;
    let disposed = false, instance, ticker;
    const mount = playerMount.current;
    mount.replaceChildren();
    const session = createYoutubeSession({
      panelId, storage: localStorage, canPlay,
      onStatus: (status, message, key, ready) => { setPlayerStatus(status); setPlayerError(message); setReadyEntry(ready ? key : null); },
      onEnded: key => { if (currentRef.current?.key === key) removeKey(key); }
    });
    youtubeSession.current = session;
    setPlayerStatus('loading'); setPlayerError(''); setReadyEntry(null);
    session.deadline('YouTube player did not initialize. Retry this panel.');
    const save = () => session.save();
    window.addEventListener('pagehide', save);
    document.addEventListener('visibilitychange', save);
    getYoutubeApi().then(YT => {
      if (disposed || !allowedNow('youtube')) return;
      const entry = approvedRef.current;
      if (!entry) return;
      // Use the official privacy-enhanced embed URL and attach the IFrame API
      // to the existing iframe (rather than relying on an undocumented host option).
      const node = document.createElement('iframe');
      node.title = 'YouTube video player';
      node.width = '100%'; node.height = '100%';
      node.style.border = '0';
      node.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
      node.allowFullscreen = true;
      node.src = youtubeEmbedUrl(entry.id, window.location.origin,
        restoreProgress(localStorage, panelId, entry, entry.key === initialKey.current));
      mount.replaceChildren(node);
      instance = new YT.Player(node, {
        events: {
          onReady: ev => {
            if (disposed || ev.target !== instance) return;
            const next = approvedRef.current;
            if (next) session.attach(ev.target, next, next.key === initialKey.current);
          },
          onStateChange: ev => { if (!disposed) session.stateChanged(ev); },
          onError: ev => { if (!disposed && ev.target === instance) session.fail(`YouTube player error (${ev.data}). Retry or skip this video.`); },
          onAutoplayBlocked: () => { /* Manual playback remains available through the native player. */ }
        }
      });
      ticker = window.setInterval(() => session.tick(), 1000);
    }).catch(() => { if (!disposed) session.fail('Unable to load YouTube player. Retry this panel.'); });
    return () => {
      disposed = true; session.dispose(); clearInterval(ticker);
      window.removeEventListener('pagehide', save);
      document.removeEventListener('visibilitychange', save);
      if (youtubeSession.current === session) youtubeSession.current = null;
      try { instance?.destroy(); } catch { /* iframe already removed */ }
      mount.replaceChildren();
    };
  // Only a provider switch, panel unmount or explicit retry replaces the iframe.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isYoutube, panelId, retry]);

  useEffect(() => {
    if (isYoutube) youtubeSession.current?.cue(approvedRef.current, currentKey === initialKey.current);
  }, [isYoutube, currentKey]);

  useEffect(() => {
    if (!isTwitch || !twitchMount.current) return;
    let disposed = false, ticker;
    const mount = twitchMount.current;
    const node = document.createElement('div');
    mount.replaceChildren(node);
    twitchReady.current = false;
    twitchUnstarted.current = false;
    setReadyEntry(null);
    getTwitchApi().then(Twitch => {
      if (disposed || !allowedNow('twitch')) return;
      const options = { width: '100%', height: '100%', autoplay: false, parent: [window.location.hostname] };
      if (current.platform === 'twitch') options.channel = current.id;
      else options.video = `v${current.id}`;
      const instance = new Twitch.Player(node, options);
      twitchPlayer.current = instance;
      instance.addEventListener(Twitch.Player.READY, () => {
        if (disposed) return;
        twitchReady.current = true;
        twitchUnstarted.current = true;
        setReadyEntry(current.key);
        pauseHiddenTwitch();
      });
      const onPlay = () => {
        if (disposed) return;
        twitchUnstarted.current = false;
        setReadyEntry(null);
        // Catch native controls and delayed playback events as well as global commands.
        if (!canPlay()) { try { instance.pause(); } catch { /* not ready */ } }
      };
      instance.addEventListener(Twitch.Player.PLAY, onPlay);
      instance.addEventListener(Twitch.Player.PLAYING, onPlay);
      ticker = window.setInterval(pauseHiddenTwitch, 1000);
    }).catch(() => { if (!disposed) setError('Unable to load Twitch player.'); });
    return () => {
      disposed = true; clearInterval(ticker);
      try { twitchPlayer.current?.pause(); } catch { /* noop */ }
      twitchPlayer.current = null;
      twitchReady.current = false;
      twitchUnstarted.current = false;
      mount.replaceChildren();
    };
  }, [currentKey, isTwitch]);

  // Report only the ready state for this exact active entry; clear on unmount.
  useEffect(() => {
    reportReady(panelId, visible && enabled && (!isYoutubeEntry || isYoutube) && readyEntry === currentKey && currentKey ? currentKey : null);
    return () => reportReady(panelId, null);
  }, [panelId, readyEntry, currentKey, reportReady, visible, isYoutubeEntry, isYoutube, enabled]);

  const lastCommand = useRef(playback.sequence);
  useEffect(() => {
    if (lastCommand.current === playback.sequence) return;
    lastCommand.current = playback.sequence;
    const { action, targets } = playback;
    const entry = currentRef.current;
    if (!entry || !allowedNow(entry.platform) || (action !== 'pause' && !canPlay()) || (action === 'ready' && targets?.[panelId] !== entry.key)) return;
    if (entry.platform === 'youtube') {
      if (approvedRef.current?.key === entry.key && youtubeSession.current?.entryKey === entry.key) youtubeSession.current.command(action);
      return;
    }
    try {
      if (!twitchReady.current) return;
      if (action === 'ready' && !twitchUnstarted.current) return;
      if (action === 'pause') {
        if (!twitchUnstarted.current) twitchPlayer.current?.pause();
      } else twitchPlayer.current?.play();
    } catch { /* player may not be ready or playback blocked */ }
  }, [playback]);

  function add() {
    const parsed = parseVideoUrl(input);
    if (!parsed) { setError('Paste a supported YouTube or Twitch video/channel URL.'); return; }
    setError('');
    setQueue(prev => [...prev, keyed(parsed)]);
    setInput('');
  }
  function removeKey(key) {
    const prev=queueRef.current; const pos=prev.findIndex(e=>e.key===key); if(pos<0)return;
    const next=prev.filter(e=>e.key!==key);
    // Claim the next global item before rendering an empty panel. This keeps the
    // existing YouTube iframe alive during the most common global-queue transition.
    if (!next.length && currentRef.current?.key === key) {
      const replacement = claimGlobalRef.current();
      if (replacement) next.push(replacement);
    }
    queueRef.current=next;
    if(currentRef.current?.key===key) {setSelected(next[Math.min(pos,next.length-1)]?.key || null); currentRef.current=null;}
    setQueue(next);
    // Persist the queue immediately: a refresh must not resurrect a completed entry.
    try { localStorage.setItem(`playlist-${panelId}`, JSON.stringify(next));
      if (currentRef.current === null) { const key = next[Math.min(pos,next.length-1)]?.key; if (key) localStorage.setItem(`tessaview-selected-${panelId}`, key); else localStorage.removeItem(`tessaview-selected-${panelId}`); }
    } catch { /* storage unavailable */ }
  }
  function remove(i) { if(queue[i]) removeKey(queue[i].key); }
  function move(a,b) { setSelected(current?.key || null); setQueue(prev=>reorder(prev,a,b)); }
  return <section className="video-panel" aria-label={`Video panel ${panelId}`}>
    <div className="video-stage" ref={stage}>
      {isYoutube && <div className="youtube-mount" ref={playerMount} />}
      {enabled && isYoutubeEntry && !isYoutube && <div className="metadata-state" role="status">
        <strong>{metadata ? 'Playback unavailable' : 'Checking video eligibility…'}</strong>
        <span>{metadata?.title || ''}</span>
        <span>{metadata?.eligibility === 'made_for_kids' ? 'This video is designated Made for Kids.' : metadata?.eligibility === 'embedding_disabled' ? 'Embedding is disabled for this video.' : metadata?.eligibility === 'unavailable' ? 'YouTube did not return this video.' : metadata ? 'Video eligibility could not be verified.' : 'The player will not load until verification succeeds.'}</span>
        <div><a href={current.url} target="_blank" rel="noopener noreferrer">Watch on YouTube</a>
        {metadata?.retryable && <button onClick={() => setRetry(n => n + 1)}>Retry check</button>}
        <button onClick={() => remove(index)}>Skip</button></div>
      </div>}
      {isTwitch && <div className="twitch-mount" ref={twitchMount} />}
      {current && !enabled && <div className="metadata-state" role="status">
        <strong>{isYoutubeEntry ? 'YouTube' : 'Twitch'} is disabled</strong>
        <span>Enable this provider in Privacy Preferences to load its player{isYoutubeEntry ? ' and retrieve video metadata' : ''}.</span>
        <div><button onClick={onPrivacy}>Privacy Preferences</button><button onClick={() => remove(index)}>Skip</button></div>
      </div>}
      {!current && <div className="empty-state"><strong>TessaView</strong><button className="empty-add" onClick={()=>openControls(panelId)}>Add a video · Panel {panelId.slice(6)}</button></div>}
    </div>
    {isYoutube && playerError && <div className="player-recovery" role="alert"><span>{playerError}</span><button onClick={() => setRetry(n => n + 1)}>Retry</button><button onClick={() => remove(index)}>Skip</button></div>}
    {controlsTarget && createPortal(<div className="panel-controls">
      <div className="panel-input-row">
        <input aria-label={`Video URL for ${panelId}`} placeholder="YouTube or Twitch URL" value={input} onChange={e => { setInput(e.target.value); setError(''); }} onKeyDown={e => { if (e.key === 'Enter') add(); }} />
        <button onClick={add}>Add</button>
        <button onClick={() => setPlaylistOpen(v => !v)} aria-expanded={playlistOpen}>Queue ({queue.length})</button>
        <button disabled={!current} onClick={() => remove(index)}>Skip</button>
        {enabled && isYoutubeEntry && <button onClick={() => setRetry(n => n + 1)} title={`Reload this player only (${playerStatus})`}>Retry</button>}
      </div>
      {error && <div className="panel-error" role="alert">{error}</div>}
      {playlistOpen && <QueueList youtubeEnabled={choices.youtube} queue={queue} index={index} select={i=>setSelected(queue[i].key)} remove={remove} move={move}/> }
    </div>, controlsTarget)}
  </section>;
}
