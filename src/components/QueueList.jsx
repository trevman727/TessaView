import { useRef } from 'react';
import { useVideoMetadata } from '../useVideoMetadata.js';
function Title({item, youtubeEnabled}) {
  const metadata = useVideoMetadata(youtubeEnabled && item.platform === 'youtube' ? item.id : null, item.key);
  return metadata?.title || (item.platform.startsWith('twitch') ? `Twitch · ${item.id}` : item.url);
}
export default function QueueList({queue,youtubeEnabled,index=-1,select,remove,move}) {
 const dragging=useRef(null);
 return <div className="queue-list">{!queue.length ? <p>Queue is empty</p> : queue.map((item,i)=><div key={item.key} className={'queue-item'+(i===index?' active':'')} draggable onDragStart={e=>{dragging.current=i;e.dataTransfer.setData('text/plain',String(i));}} onDragEnd={()=>{dragging.current=null;}} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(dragging.current!==null)move(dragging.current,i);dragging.current=null;}}><span className="queue-grip" title="Drag to reorder">⠿</span><a className="queue-provider" href={item.url} target="_blank" rel="noopener noreferrer" title={`Open on ${item.platform === 'youtube' ? 'YouTube' : 'Twitch'}`}>{item.platform === 'youtube' ? <img className="queue-youtube-icon" src={`${import.meta.env.BASE_URL}branding/youtube-icon.svg`} alt="YouTube" /> : 'Twitch'}</a><button className="queue-select" title={item.url} onClick={()=>select?.(i)}>{i+1}. <Title item={item} youtubeEnabled={youtubeEnabled}/></button><button disabled={!i} onClick={()=>move(i,i-1)} aria-label="Move up">↑</button><button disabled={i===queue.length-1} onClick={()=>move(i,i+1)} aria-label="Move down">↓</button><button onClick={()=>remove(i)} aria-label="Remove video">×</button></div>)}</div>;
}
