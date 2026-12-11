import { useCallback, useEffect, useRef, useState } from 'react';
import VideoPanel from './components/VideoPanel';
import './App.css';
import { fitTracks, dividerPosition, dragTracks, GAP, MIN_WIDTH, MIN_HEIGHT } from './gridSizing.js';
import QueueList from './components/QueueList';
import { metadataClient } from './metadataClient.js';
import { normalizeEntry, parseVideoUrl, keyed, reorder } from './video';

const OPTIONS = { '1×2': [1,2], '2×1': [2,1], '2×2': [2,2], '2×3': [2,3], '3×2': [3,2], '3×3': [3,3] };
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

export default function App({onReset, onPrivacy, choices}) {
  const [layout, setLayout] = useState(() => OPTIONS[read('tessaview-layout', '2×2', 'quadview-layout')] ? read('tessaview-layout', '2×2', 'quadview-layout') : '2×2');
  const [sizes, setSizes] = useState(() => read('tessaview-sizes', {}, 'quadview-sizes'));
  const [toolbarOpen, setToolbarOpen] = useState(false);
  const [toolbarHidden, setToolbarHidden] = useState(() => read('tessaview-toolbar-hidden', false) === true);
  const [playback, setPlayback] = useState({ action: 'pause', sequence: 0 });
  const [readyPanels, setReadyPanels] = useState({});
  const reportReady = useCallback((panelId, entryKey) => {
    setReadyPanels(prev => {
      if (entryKey) return prev[panelId] === entryKey ? prev : { ...prev, [panelId]: entryKey };
      if (!(panelId in prev)) return prev;
      const next = { ...prev }; delete next[panelId]; return next;
    });
  }, []);
  const [globalQueue,setGlobalQueue] = useState(()=>read('tessaview-global-queue',[]).map(normalizeEntry).filter(Boolean));
  const globalRef=useRef(globalQueue);
  useEffect(() => {
    if (!choices.youtube) return;
    for (const entry of globalQueue.slice(0, 9)) if (entry.platform === 'youtube') void metadataClient.get(entry.id, 1);
  }, [globalQueue, choices.youtube]);
  const [globalOpen,setGlobalOpen]=useState(false);
  const [panelOpen,setPanelOpen]=useState(null);
  const [drawerTarget,setDrawerTarget]=useState(null);
  const viewport = useRef(null);
  const [viewportSize,setViewportSize]=useState({width:0,height:0});
  const [bulk,setBulk]=useState('');
  const [bulkError,setBulkError]=useState('');
  function updateGlobal(next) { globalRef.current=next; localStorage.setItem('tessaview-global-queue',JSON.stringify(next)); setGlobalQueue(next); }
  function claimGlobal() { const [first,...rest]=globalRef.current; if(first) updateGlobal(rest); return first; }
  function addGlobal() { const tokens=bulk.trim().split(/\s+/).filter(Boolean); const parsed=tokens.map(parseVideoUrl); const invalid=tokens.filter((_,i)=>!parsed[i]); updateGlobal([...globalRef.current,...parsed.filter(Boolean).map(keyed)]); setBulk(invalid.join('\n')); setBulkError(invalid.length ? `${invalid.length} unsupported link(s) left in input.` : ''); }
  const grid = useRef(null);
  const drag = useRef(null);
  const [rows, cols] = OPTIONS[layout];
  const readyTargets = Object.fromEntries(Object.entries(readyPanels).filter(([id]) => Number(id.slice(6)) <= rows * cols));
  const readyCount = Object.keys(readyTargets).length;
  function sendPlayback(action) {
    // Snapshot the currently ready entries. A later queue assignment must not
    // inherit a prior click, even if it lands in the same panel.
    setPlayback(prev => ({ action, sequence: prev.sequence + 1, targets: action === 'ready' ? readyTargets : undefined }));
  }
  function toggleToolbar() { if (toolbarOpen) { setGlobalOpen(false); setPanelOpen(null); } setToolbarOpen(!toolbarOpen); }
  function openPanel(id) { setToolbarHidden(false); setToolbarOpen(true); setGlobalOpen(false); setPanelOpen(id); }
  const hideToolbar = useCallback(() => {
    // Move focus to the persistent grid before removing the focused toolbar.
    viewport.current?.focus({ preventScroll: true });
    setGlobalOpen(false);
    setPanelOpen(null);
    setToolbarOpen(false);
    setToolbarHidden(true);
  }, []);
  const showToolbar = useCallback(() => {
    setToolbarHidden(false);
    setToolbarOpen(true);
  }, []);
  useEffect(() => {
    localStorage.setItem('tessaview-toolbar-hidden', JSON.stringify(toolbarHidden));
  }, [toolbarHidden]);
  useEffect(() => {
    function onKeyDown(e) {
      if (e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.key.toLowerCase() !== 'h') return;
      if (e.target instanceof Element && (e.target.isContentEditable || e.target.closest('input, textarea, select, [role="textbox"]'))) return;
      e.preventDefault();
      if (toolbarHidden) showToolbar(); else hideToolbar();
    }
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [toolbarHidden, hideToolbar, showToolbar]);
  function showToolbarFromDivider(e) {
    if (!toolbarHidden) return;
    e.preventDefault();
    viewport.current?.focus({ preventScroll: true });
    showToolbar();
  }
  const config = sizes[layout] || {};
  const widths = config.cols?.length === cols ? config.cols : equal(cols);
  const heights = config.rows?.length === rows ? config.rows : equal(rows);
  const colPixels = fitTracks(widths, viewportSize.width, MIN_WIDTH);
  const rowPixels = fitTracks(heights, viewportSize.height, MIN_HEIGHT);
  const pixelTotal = tracks => tracks.reduce((a,b)=>a+b,0) + GAP*(tracks.length-1);
  useEffect(() => {
    const el = viewport.current;
    const measure = () => { const width=el.clientWidth, height=el.clientHeight; setViewportSize(old=>old.width===width && old.height===height ? old : {width,height}); };
    measure();
    const observer = new ResizeObserver(measure); observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useEffect(() => { if (panelOpen && Number(panelOpen.slice(6)) > rows*cols) setPanelOpen(null); }, [rows,cols,panelOpen]);
  useEffect(() => localStorage.setItem('tessaview-layout', JSON.stringify(layout)), [layout]);
  useEffect(() => localStorage.setItem('tessaview-sizes', JSON.stringify(sizes)), [sizes]);
  useEffect(() => {
    function move(e) {
      if (!drag.current || !grid.current) return;
      const { axis, index, start, original } = drag.current;
      const delta = axis === 'cols' ? e.clientX - start : e.clientY - start;
      const next = dragTracks(original, index, delta, axis === 'cols' ? MIN_WIDTH : MIN_HEIGHT);
      setSizes(prev => ({ ...prev, [layout]: { ...prev[layout], [axis]: next } }));
    }
    function up() { drag.current = null; document.body.classList.remove('dragging'); }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
  }, [layout]);
  function beginDrag(e, axis, index) {
    if (e.button !== 0) return;
    e.preventDefault();
    // preventDefault cancels native focus transfer, so focus the host explicitly.
    viewport.current?.focus({ preventScroll: true });
    drag.current = { axis, index, start: axis === 'cols' ? e.clientX : e.clientY, original: [...(axis === 'cols' ? colPixels : rowPixels)] };
    document.body.classList.add('dragging');
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }
  return <main className="app-shell">
    {!toolbarHidden && <header className={`global-toolbar ${toolbarOpen ? 'expanded' : 'collapsed'}`}>
      <button className="toolbar-toggle" onClick={toggleToolbar} aria-expanded={toolbarOpen} aria-controls="global-toolbar-content" title={toolbarOpen ? 'Minimize global controls' : 'Open global controls'}>{toolbarOpen ? '▴' : '▦'}</button>
      {toolbarOpen && <div id="global-toolbar-content" className="toolbar-content">
        <span className="brand">TessaView</span>
        <label>Layout <select value={layout} onChange={e => setLayout(e.target.value)}>{Object.keys(OPTIONS).map(k => <option key={k}>{k}</option>)}</select></label>
        <button onClick={() => sendPlayback('play')} title="Start or resume visible players">▶ Play All</button>
        <button onClick={() => sendPlayback('pause')}>⏸ Pause All</button>
        <button className="play-ready" disabled={!readyCount} onClick={() => sendPlayback('ready')} title="Start only visible cued videos that have not played yet">▶ Play Ready ({readyCount})</button>
        <label>Panel <select aria-label="Individual panel controls" value={panelOpen || ''} onChange={e=>{ if(e.target.value) openPanel(e.target.value); else setPanelOpen(null); }}><option value="">Choose panel</option>{Array.from({length:rows*cols},(_,i)=><option key={i} value={`panel-${i+1}`}>Panel {i+1}</option>)}</select></label>
        <button onClick={()=>{setPanelOpen(null);setGlobalOpen(v=>!v);}} aria-expanded={globalOpen}>Global Queue ({globalQueue.length})</button>
        <button onClick={() => setSizes(prev => ({ ...prev, [layout]: {} }))}>Equalize</button>
        <a className="policy-link" href="?policy=privacy" target="_blank" rel="noopener">Privacy</a>
        <a className="policy-link" href="?policy=terms" target="_blank" rel="noopener">Terms</a>
        <button onClick={onPrivacy}>Privacy Preferences</button>
        <button onClick={onReset}>Clear TessaView Data</button>
        <button onClick={hideToolbar} title="Restore with H when the page has focus, or right-click any grid divider">Hide HUD (H)</button>
        <button onClick={() => { if (!document.fullscreenElement) document.documentElement.requestFullscreen?.(); else document.exitFullscreen?.(); }}>Fullscreen</button>
      </div>}
    </header>}
    {!toolbarHidden && toolbarOpen && globalOpen && <aside className="global-queue"><div className="global-queue-heading"><strong>Global Queue ({globalQueue.length})</strong><button onClick={()=>setGlobalOpen(false)}>Close</button></div><textarea value={bulk} onChange={e=>setBulk(e.target.value)} placeholder="Paste video links, one per line" rows={4}/><button onClick={addGlobal}>Add links</button>{bulkError && <div className="panel-error">{bulkError}</div>}<QueueList youtubeEnabled={choices.youtube} queue={globalQueue} remove={i=>updateGlobal(globalRef.current.filter((_,j)=>i!==j))} move={(a,b)=>updateGlobal(reorder(globalRef.current,a,b))}/></aside>}
    <aside className="panel-drawer" hidden={toolbarHidden || !toolbarOpen || !panelOpen}>
      <div className="global-queue-heading"><strong>{panelOpen ? `Panel ${panelOpen.slice(6)}` : 'Panel controls'}</strong><button onClick={()=>setPanelOpen(null)}>Close</button></div>
      <div ref={setDrawerTarget}/>
    </aside>
    <div className="grid-viewport" ref={viewport} tabIndex={-1} aria-label="Video grid" style={{outline: 'none'}}>
    <div key="video-grid" className="video-grid" ref={grid} style={{ width:pixelTotal(colPixels), height:pixelTotal(rowPixels), gap:GAP, gridTemplateColumns:colPixels.map(n=>`${n}px`).join(' '), gridTemplateRows:rowPixels.map(n=>`${n}px`).join(' ') }}>
      {Array.from({length: rows*cols}, (_,i) => <VideoPanel choices={choices} onPrivacy={onPrivacy} key={`panel-${i+1}`} panelId={`panel-${i+1}`} playback={playback} globalCount={globalQueue.length} claimGlobal={claimGlobal} reportReady={reportReady} openControls={openPanel} controlsTarget={panelOpen === `panel-${i+1}` && toolbarOpen && !toolbarHidden ? drawerTarget : null} />)}
      {Array.from({length: cols-1}, (_,i) => <div key={`col-${i}`} className="resize-handle vertical" role="separator" aria-label={`Resize column ${i+1}`} onPointerDown={e => beginDrag(e,'cols',i)} onContextMenu={showToolbarFromDivider} style={{left: dividerPosition(colPixels,i)}} />)}
      {Array.from({length: rows-1}, (_,i) => <div key={`row-${i}`} className="resize-handle horizontal" role="separator" aria-label={`Resize row ${i+1}`} onPointerDown={e => beginDrag(e,'rows',i)} onContextMenu={showToolbarFromDivider} style={{top: dividerPosition(rowPixels,i)}} />)}
    </div>
    </div>
  </main>;
}
