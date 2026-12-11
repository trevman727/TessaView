import test from 'node:test';
import assert from 'node:assert/strict';
import { createYoutubeSession, progressKey, restoreProgress } from '../src/youtubeSession.js';
const a={id:'aaaaaaaaaaa',key:'entry-a'}, b={id:'bbbbbbbbbbb',key:'entry-b'}, repeat={id:a.id,key:'entry-c'};
function setup(canPlay = () => true) {
  const data=new Map();
  const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)};
  const pending=new Map(); let seq=0;
  const timers={setTimeout:f=>{pending.set(++seq,f);return seq;},clearTimeout:k=>pending.delete(k)};
  const statuses=[], ended=[], calls=[];
  const player={id:'',time:0,state:-1,
    getVideoUrl(){return `https://www.youtube.com/watch?v=${this.id}`;},getCurrentTime(){return this.time;},getPlayerState(){return this.state;},
    cueVideoById(v){calls.push(['cue',v]);this.id=v.videoId;this.state=-1;this.time=0;},
    playVideo(){calls.push(['play']);},pauseVideo(){calls.push(['pause']);}};
  const session=createYoutubeSession({panelId:'panel-1',storage,onStatus:(s,m)=>statuses.push([s,m]),onEnded:k=>ended.push(k),timers,canPlay});
  function event(state,time=player.time){player.state=state;player.time=time;session.stateChanged({target:player,data:state});}
  const key=e=>progressKey('panel-1',e);
  return {storage,session,player,event,key,calls,statuses,ended,pending};
}
test('restores legacy progress without play or seek; zero on initialization does not overwrite it',()=>{
  const {storage,session,player,key,calls}=setup();storage.setItem('video-time-panel-1-aaaaaaaaaaa','7213');
  session.attach(player,a,true);assert.deepEqual(calls,[['cue',{videoId:a.id,startSeconds:7213}]]);
  assert.equal(storage.getItem(key(a)),'7213');session.save();assert.equal(storage.getItem(key(a)),'7213');session.dispose();
});
test('cue uses saved timestamp and manual play only after ready',()=>{
  const {storage,session,player,event,key,calls}=setup();storage.setItem(key(a),'7213');session.attach(player,a,false);
  assert.deepEqual(calls,[['cue',{videoId:a.id,startSeconds:7213}]]);assert.equal(session.command('play'),false);
  event(5,0);assert.equal(session.command('play'),true);event(1,0);assert.equal(storage.getItem(key(a)),'7213');
  event(1,7208);assert.equal(storage.getItem(key(a)),'7208');event(2,7240);assert.equal(storage.getItem(key(a)),'7240');
});
test('natural completion advances only once, next entry uses same player and starts cued at zero',()=>{
  const {session,player,event,calls,ended,storage,key}=setup();session.attach(player,a,false);event(5);event(1,42);event(0,60);event(0,60);
  assert.deepEqual(ended,[a.key]);assert.equal(storage.getItem(key(a)),'0');session.cue(b);event(0,0);assert.deepEqual(ended,[a.key]);event(5);assert.equal(session.entryKey,b.key);
  assert.deepEqual(calls,[['cue',{videoId:a.id,startSeconds:0}],['cue',{videoId:b.id,startSeconds:0}]]);
});
test('switching entries saves old position and duplicate video IDs have independent progress',()=>{
  const {session,player,event,storage,key}=setup();session.attach(player,a,false);event(5);event(1,100);player.time=123;session.cue(repeat);
  assert.equal(storage.getItem(key(a)),'123');assert.equal(storage.getItem(key(repeat)),'0');event(0);assert.equal(storage.getItem(key(a)),'123');
});
test('stale callbacks and mismatched video data cannot advance or save',()=>{
  const {session,player,event,storage,key,ended}=setup();session.attach(player,a,false);event(5);event(1,23);player.id=b.id;event(0,99);session.save();
  assert.deepEqual(ended,[]);assert.equal(storage.getItem(key(a)),'23');session.dispose();player.id=a.id;event(0);assert.deepEqual(ended,[]);
});
test('timeout produces recoverable error; explicit retry can restore progress',()=>{
  const {session,player,pending,statuses,storage,key}=setup();storage.setItem(key(a),'120');session.attach(player,a,false);
  [...pending.values()][0]();assert.equal(statuses.at(-1)[0],'error');assert.equal(session.command('play'),false);assert.equal(storage.getItem(key(a)),'120');session.dispose();
  assert.equal(restoreProgress(storage,'panel-1',a),120);
});
test('page close saves valid playback, initializing or paused-before-start player does not erase it',()=>{
  const {session,player,event,storage,key}=setup();storage.setItem(key(a),'200');session.attach(player,a,false);event(5);event(2,0);session.save();assert.equal(storage.getItem(key(a)),'200');
  event(1,201);player.time=240;session.dispose();assert.equal(storage.getItem(key(a)),'240');
});
test('Play Ready starts cued entries, but not playing or deliberately paused entries',()=>{
  const {session,player,event,calls}=setup();session.attach(player,a,false);
  assert.equal(session.isReady(),false);assert.equal(session.command('ready'),false);
  event(5);assert.equal(session.isReady(),true);assert.equal(session.command('ready'),true);
  event(1,10);assert.equal(session.isReady(),false);assert.equal(session.command('ready'),false);
  event(2,20);assert.equal(session.command('ready'),false);assert.equal(session.command('play'),true);
  assert.equal(calls.filter(c=>c[0]==='play').length,2);
});
test('Pause All leaves an unplayed cue ready; each replacement must become ready independently',()=>{
  const {session,player,event,calls}=setup();session.attach(player,a,false);event(5);
  assert.equal(session.command('pause'),true);assert.equal(calls.some(c=>c[0]==='pause'),false);
  assert.equal(session.isReady(),true);event(1,20);event(0,30);session.cue(b);
  assert.equal(session.command('ready'),false);event(5);assert.equal(session.isReady(),true);
});
test('buffering or unexpected recuing does not mark a previously played video ready',()=>{
  const {session,player,event}=setup();session.attach(player,a,false);event(5);event(3);
  assert.equal(session.isReady(),false);assert.equal(session.command('ready'),false);
  event(1,10);event(5);assert.equal(session.isReady(),false);assert.equal(session.command('ready'),false);
});

test('hidden players reject global play and ready; showing does not start playback',()=>{
  let visible=false; const {session,player,event,calls}=setup(()=>visible);
  session.attach(player,a);event(5);
  assert.equal(session.command('play'),false);assert.equal(session.command('ready'),false);
  visible=true;assert.equal(session.enforceVisibility(),false);
  assert.equal(calls.some(c=>c[0]==='play'),false);
  assert.equal(session.command('ready'),true);
});
test('hiding an active player preserves progress and pauses without restarting on return',()=>{
  let visible=true; const {session,player,event,calls,storage,key}=setup(()=>visible);
  session.attach(player,a);event(5);session.command('play');event(1,100);player.time=123;
  visible=false;assert.equal(session.enforceVisibility(),true);assert.equal(storage.getItem(key(a)),'123');
  assert.equal(calls.at(-1)[0],'pause');event(2,123);visible=true;
  assert.equal(session.enforceVisibility(),false);assert.equal(calls.filter(c=>c[0]==='play').length,1);
  assert.equal(session.isReady(),false);assert.equal(session.command('play'),true);
});
test('late native playback and buffering while hidden are paused',()=>{
  let visible=true;const {session,player,event,calls}=setup(()=>visible);
  session.attach(player,a);event(5);session.command('play');visible=false;
  event(3);assert.equal(calls.at(-1)[0],'pause');event(1,4);assert.equal(calls.at(-1)[0],'pause');
});
test('hidden unstarted cues stay ready without a pause command; next video is still cued',()=>{
  let visible=true;const {session,player,event,calls}=setup(()=>visible);
  session.attach(player,a);event(5);visible=false;assert.equal(session.enforceVisibility(),false);
  assert.equal(session.isReady(),true);assert.equal(calls.filter(c=>c[0]==='pause').length,0);
  session.cue(b);event(5);assert.equal(session.command('ready'),false);visible=true;
  assert.equal(session.isReady(),true);assert.equal(calls.filter(c=>c[0]==='play').length,0);
});
