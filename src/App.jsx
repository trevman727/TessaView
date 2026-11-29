import { useEffect, useRef, useState } from 'react';
import VideoPanel from './components/VideoPanel';
import './App.css';
import QueueList from './components/QueueList';
import { normalizeEntry, parseVideoUrl, keyed, reorder } from './video';

const OPTIONS = { '1×2': [1,2], '2×1': [2,1], '2×2': [2,2], '3×2': [3,2], '3×3': [3,3] };
// Read new TessaView preferences first, then import existing QuadView preferences.
// Legacy keys must remain recognizable so an in-place upgrade preserves layouts.
const read = (key, fallback, legacyKey) => {
  for (const candidate of [key, legacyKey].filter(Boolean)) {
    try { const raw = localStorage.getItem(candidate); if (raw !== null) return JSON.parse(raw) ?? fallback; }
    catch { /* Ignore invalid stored preferences */ }
  }
  return fallback;
};
const equal = n => Array(n).fill(100/n);

export default function App() {
  const [layout, setLayout] = useState(() => OPTIONS[read('tessaview-layout', '2×2', 'quadview-layout')] ? read('tessaview-layout', '2×2', 'quadview-layout') : '2×2');
  const [sizes, setSizes] = useState(() => read('tessaview-sizes', {}, 'quadview-sizes'));
  const [toolbarOpen, setToolbarOpen] = useState(false);
  const [playback, setPlayback] = useState({ paused: false, sequence: 0 });
  const [globalQueue,setGlobalQueue] = useState(()=>read('tessaview-global-queue',[]).map(normalizeEntry).filter(Boolean));
  const globalRef=useRef(globalQueue);
  const [globalOpen,setGlobalOpen]=useState(false);
  const [bulk,setBulk]=useState('');
  const [bulkError,setBulkError]=useState('');
  function updateGlobal(next) { globalRef.current=next; localStorage.setItem('tessaview-global-queue',JSON.stringify(next)); setGlobalQueue(next); }
  function claimGlobal() { const [first,...rest]=globalRef.current; if(first) updateGlobal(rest); return first; }
  function addGlobal() { const tokens=bulk.trim().split(/\s+/).filter(Boolean); const parsed=tokens.map(parseVideoUrl); const invalid=tokens.filter((_,i)=>!parsed[i]); updateGlobal([...globalRef.current,...parsed.filter(Boolean).map(keyed)]); setBulk(invalid.join('\n')); setBulkError(invalid.length ? `${invalid.length} unsupported link(s) left in input.` : ''); }
  const grid = useRef(null);
  const drag = useRef(null);
  const [rows, cols] = OPTIONS[layout];
  const config = sizes[layout] || {};
  const widths = config.cols?.length === cols ? config.cols : equal(cols);
  const heights = config.rows?.length === rows ? config.rows : equal(rows);
  useEffect(() => localStorage.setItem('tessaview-layout', JSON.stringify(layout)), [layout]);
  useEffect(() => localStorage.setItem('tessaview-sizes', JSON.stringify(sizes)), [sizes]);
  useEffect(() => {
    function move(e) {
      if (!drag.current || !grid.current) return;
      const { axis, index, start, original, length } = drag.current;
      const delta = (axis === 'cols' ? e.clientX - start : e.clientY - start) / length * 100;
      const a = original[index] + delta, b = original[index+1] - delta;
      if (a < 8 || b < 8) return;
      setSizes(prev => ({ ...prev, [layout]: { ...prev[layout], [axis]: original.map((v,i) => i === index ? a : i === index+1 ? b : v) } }));
    }
    function up() { drag.current = null; document.body.classList.remove('dragging'); }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
  }, [layout]);
  function beginDrag(e, axis, index) {
    e.preventDefault();
    const rect = grid.current.getBoundingClientRect();
    drag.current = { axis, index, start: axis === 'cols' ? e.clientX : e.clientY, original: [...(axis === 'cols' ? widths : heights)], length: axis === 'cols' ? rect.width : rect.height };
    document.body.classList.add('dragging');
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }
  return <main className="app-shell">
    <div className="global-toolbar-zone">
    <div className="global-controls">
      <button className="toolbar-toggle" onClick={() => setToolbarOpen(v => !v)} aria-expanded={toolbarOpen} title="Show or hide layout controls">▦</button>
      {toolbarOpen && <div className="toolbar-content"><span className="brand">TessaView</span><label>Layout <select value={layout} onChange={e => setLayout(e.target.value)}>{Object.keys(OPTIONS).map(k => <option key={k}>{k}</option>)}</select></label><button onClick={() => setPlayback(prev => ({ paused: !prev.paused, sequence: prev.sequence + 1 }))} aria-label={playback.paused ? "Play all videos" : "Pause all videos"} title={playback.paused ? "Play all videos" : "Pause all videos"}>{playback.paused ? "▶ Play All" : "⏸ Pause All"}</button><button onClick={()=>setGlobalOpen(v=>!v)}>Global Queue ({globalQueue.length})</button><button onClick={() => setSizes(prev => ({ ...prev, [layout]: {} }))}>Equalize</button><button onClick={() => { if (!document.fullscreenElement) document.documentElement.requestFullscreen?.(); else document.exitFullscreen?.(); }}>Fullscreen</button></div>}
    </div>
    </div>
    {globalOpen && <aside className="global-queue"><div className="global-queue-heading"><strong>Global Queue ({globalQueue.length})</strong><button onClick={()=>setGlobalOpen(false)}>Close</button></div><textarea value={bulk} onChange={e=>setBulk(e.target.value)} placeholder="Paste video links, one per line" rows={5}/><button onClick={addGlobal}>Add links</button>{bulkError && <div className="panel-error">{bulkError}</div>}<QueueList queue={globalQueue} remove={i=>updateGlobal(globalRef.current.filter((_,j)=>i!==j))} move={(a,b)=>updateGlobal(reorder(globalRef.current,a,b))}/></aside>}
    <div className="video-grid" ref={grid} style={{ gridTemplateColumns: widths.map(n => `${n}fr`).join(' '), gridTemplateRows: heights.map(n => `${n}fr`).join(' ') }}>
      {Array.from({length: rows*cols}, (_,i) => <VideoPanel key={`panel-${i+1}`} panelId={`panel-${i+1}`} playback={playback} globalCount={globalQueue.length} claimGlobal={claimGlobal} />)}
      {Array.from({length: cols-1}, (_,i) => <div key={`col-${i}`} className="resize-handle vertical" role="separator" aria-label={`Resize column ${i+1}`} onPointerDown={e => beginDrag(e,'cols',i)} style={{left: `${widths.slice(0,i+1).reduce((a,b)=>a+b,0)}%`}} />)}
      {Array.from({length: rows-1}, (_,i) => <div key={`row-${i}`} className="resize-handle horizontal" role="separator" aria-label={`Resize row ${i+1}`} onPointerDown={e => beginDrag(e,'rows',i)} style={{top: `${heights.slice(0,i+1).reduce((a,b)=>a+b,0)}%`}} />)}
    </div>
  </main>;
}
