import { useEffect, useRef, useState } from 'react';
import { normalizeEntry, parseVideoUrl, keyed, reorder } from '../video';
import QueueList from './QueueList';

let youtubeApi;
function getYoutubeApi() {
  if (youtubeApi) return youtubeApi;
  youtubeApi = new Promise((resolve, reject) => {
    if (window.YT?.Player) return resolve(window.YT);
    const old = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { old?.(); resolve(window.YT); };
    if (!document.querySelector('script[data-tessaview-youtube]')) {
      const script = document.createElement('script');
      script.dataset.tessaviewYoutube = 'true';
      script.src = 'https://www.youtube.com/iframe_api';
      script.onerror = () => reject(new Error('YouTube player could not load'));
      document.head.appendChild(script);
    }
  });
  return youtubeApi;
}

let twitchApi;
function getTwitchApi() {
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

export default function VideoPanel({ panelId, playback, globalCount, claimGlobal }) {
  const [queue, setQueue] = useState(() => {
    try { return (JSON.parse(localStorage.getItem(`playlist-${panelId}`)) || []).map(normalizeEntry).filter(Boolean); }
    catch { return []; }
  });
  const [selected, setSelected] = useState(null);
  const index = Math.max(0,queue.findIndex(e=>e.key===selected));
  const [input, setInput] = useState('');
  const [playlistOpen, setPlaylistOpen] = useState(false);
  const [error, setError] = useState('');
  const playerMount = useRef(null);
  const player = useRef(null);
  const twitchMount = useRef(null);
  const twitchPlayer = useRef(null);
  const playbackRef = useRef(playback);
  playbackRef.current = playback;
  const current = queue[index];
  const currentKey = current?.key || '';
  const currentRef=useRef(current); currentRef.current=current;
  const queueRef=useRef(queue); queueRef.current=queue;
  const claimed=useRef(false);
  useEffect(()=>{ if(current){claimed.current=false;return;} if(globalCount && !claimed.current){const next=claimGlobal();if(next){claimed.current=true;setQueue([next]);setSelected(next.key);}} },[currentKey,globalCount,claimGlobal]);

  useEffect(() => { localStorage.setItem(`playlist-${panelId}`, JSON.stringify(queue)); }, [panelId, queue]);
  useEffect(() => {
    if (!current || current.platform !== 'youtube' || !playerMount.current) return;
    let disposed = false;
    let ticker;
    const node = document.createElement('div');
    playerMount.current.replaceChildren(node);
    getYoutubeApi().then(YT => {
      if (disposed) return;
      player.current = new YT.Player(node, {
        width: '100%', height: '100%', videoId: current.id,
        playerVars: { autoplay: 1, rel: 0, playsinline: 1 },
        events: {
          onReady: ev => {
            if (playbackRef.current.paused) ev.target.pauseVideo();
            const saved = Number(localStorage.getItem(`video-time-${panelId}-${current.id}`));
            if (saved > 0) ev.target.seekTo(saved, true);
            ticker = window.setInterval(() => {
              try { const time = ev.target.getCurrentTime(); if (Number.isFinite(time)) localStorage.setItem(`video-time-${panelId}-${current.id}`, String(time)); } catch { /* player destroyed */ }
            }, 1000);
          },
          onStateChange: ev => {
            if (ev.data === YT.PlayerState.ENDED) {
              localStorage.removeItem(`video-time-${panelId}-${current.id}`);
              if (!disposed && currentRef.current?.key === current.key) removeKey(current.key);

            }
          }
        }
      });
    }).catch(() => { if (!disposed) setError('Unable to load YouTube player.'); });
    return () => { disposed = true; clearInterval(ticker); try { player.current?.destroy(); } catch { /* noop */ } player.current = null; if (playerMount.current?.contains(node)) playerMount.current.replaceChildren(); };
  }, [currentKey, panelId]);

  useEffect(() => {
    if (!current || !['twitch', 'twitch-vod'].includes(current.platform) || !twitchMount.current) return;
    let disposed = false;
    const node = document.createElement('div');
    twitchMount.current.replaceChildren(node);
    getTwitchApi().then(Twitch => {
      if (disposed) return;
      const options = { width: '100%', height: '100%', autoplay: false, parent: [window.location.hostname] };
      if (current.platform === 'twitch') options.channel = current.id;
      else options.video = `v${current.id}`;
      const instance = new Twitch.Player(node, options);
      twitchPlayer.current = instance;
      instance.addEventListener(Twitch.Player.READY, () => {
        if (disposed) return;
        // Twitch starts paused by default. A prior Play All command should also apply
        // if the embed was still loading when the command was issued.
        if (playbackRef.current.sequence > 0 && !playbackRef.current.paused) {
          try { instance.play(); } catch { /* playback may be blocked */ }
        }
      });
    }).catch(() => { if (!disposed) setError('Unable to load Twitch player.'); });
    return () => {
      disposed = true;
      try { twitchPlayer.current?.pause(); } catch { /* noop */ }
      twitchPlayer.current = null;
      if (twitchMount.current?.contains(node)) twitchMount.current.replaceChildren();
    };
  }, [currentKey]);

  useEffect(() => {
    if (!playback.sequence) return;
    try {
      if (playback.paused) player.current?.pauseVideo();
      else player.current?.playVideo();
    } catch { /* player may not be ready */ }
    try {
      if (playback.paused) twitchPlayer.current?.pause();
      else twitchPlayer.current?.play();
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
    const next=prev.filter(e=>e.key!==key); queueRef.current=next;
    if(currentRef.current?.key===key) {setSelected(next[Math.min(pos,next.length-1)]?.key || null); currentRef.current=null;}
    setQueue(next);
  }
  function remove(i) { if(queue[i]) removeKey(queue[i].key); }
  function move(a,b) { setSelected(current?.key || null); setQueue(prev=>reorder(prev,a,b)); }
  return <section className="video-panel" aria-label={`Video panel ${panelId}`}>
    <div className="video-stage">
      {current?.platform === 'youtube' && <div className="youtube-mount" ref={playerMount} />}
      {['twitch', 'twitch-vod'].includes(current?.platform) && <div className="twitch-mount" ref={twitchMount} />}
      {!current && <div className="empty-state"><strong>TessaView</strong><span>Paste a YouTube or Twitch URL to begin</span></div>}
    </div>
    <div className="panel-controls">
      <div className="panel-input-row">
        <input aria-label={`Video URL for ${panelId}`} placeholder="YouTube or Twitch URL" value={input} onChange={e => { setInput(e.target.value); setError(''); }} onKeyDown={e => { if (e.key === 'Enter') add(); }} />
        <button onClick={add}>Add</button>
        <button onClick={() => setPlaylistOpen(v => !v)} aria-expanded={playlistOpen}>Queue ({queue.length})</button>
        <button disabled={!current} onClick={() => remove(index)}>Skip</button>
      </div>
      {error && <div className="panel-error" role="alert">{error}</div>}
      {playlistOpen && <QueueList queue={queue} index={index} select={i=>setSelected(queue[i].key)} remove={remove} move={move}/> }
    </div>
  </section>;
}
