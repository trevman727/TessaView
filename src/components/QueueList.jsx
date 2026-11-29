import { useEffect, useState, useRef } from 'react';
const titles = new Map();
function titleFor(item) {
  if (!titles.has(item.url)) titles.set(item.url, fetch('https://www.youtube.com/oembed?format=json&url='+encodeURIComponent(item.url)).then(r=>{if(!r.ok) throw Error(); return r.json();}).then(d=>d.title).catch(()=>null));
  return titles.get(item.url);
}
function Title({item}) {
  const [title,setTitle]=useState(null);
  useEffect(()=>{let active=true; setTitle(null); if(item.platform==='youtube') titleFor(item).then(t=>{if(active)setTitle(t);}); return ()=>{active=false;};},[item.url,item.platform]);
  return title || (item.platform==='twitch' ? `Twitch · ${item.id}` : item.url);
}
export default function QueueList({queue,index=-1,select,remove,move}) {
 const dragging=useRef(null);
 return <div className="queue-list">{!queue.length ? <p>Queue is empty</p> : queue.map((item,i)=><div key={item.key} className={'queue-item'+(i===index?' active':'')} draggable onDragStart={e=>{dragging.current=i;e.dataTransfer.setData('text/plain',String(i));}} onDragEnd={()=>{dragging.current=null;}} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(dragging.current!==null)move(dragging.current,i);dragging.current=null;}}><span className="queue-grip" title="Drag to reorder">⠿</span><button className="queue-select" title={item.url} onClick={()=>select?.(i)}>{i+1}. <Title item={item}/></button><button disabled={!i} onClick={()=>move(i,i-1)} aria-label="Move up">↑</button><button disabled={i===queue.length-1} onClick={()=>move(i,i+1)} aria-label="Move down">↓</button><button onClick={()=>remove(i)} aria-label="Remove video">×</button></div>)}</div>;
}
