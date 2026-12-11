import test from 'node:test';
import assert from 'node:assert/strict';
import { playbackAllowed, observePlaybackVisibility } from '../src/playbackVisibility.js';
function setup() {
  const doc = new EventTarget(); doc.visibilityState = 'visible'; doc.fullscreenElement = null;
  const child = {}; const stage = {contains: e => e === child || e === stage};
  const other = {contains:()=>false}; const root = {contains: e => e === stage};
  const changes = []; let observer;
  class Observer {
    constructor(callback, options){ this.callback=callback; this.options=options; observer=this; }
    observe(el){this.el=el;}
    disconnect(){this.disconnected=true;}
    emit(ratio){this.callback([{target:this.el,isIntersecting:ratio>0,intersectionRatio:ratio}]);}
  }
  const watcher = observePlaybackVisibility(stage, value=>changes.push(value), doc, Observer);
  const show = visible => {doc.visibilityState=visible?'visible':'hidden';doc.dispatchEvent(new Event('visibilitychange'));};
  const full = el => {doc.fullscreenElement=el;doc.dispatchEvent(new Event('fullscreenchange'));};
  return {doc,watcher,changes,observer,show,full,child,other,root};
}
test('visibility gate requires a visible document and strictly more than half the player',()=>{
  assert.equal(playbackAllowed(true,0.5),false);assert.equal(playbackAllowed(true,0.51),true);
  assert.equal(playbackAllowed(false,1),false);assert.equal(playbackAllowed(true,NaN),false);
});
test('initial intersection, scrolling, and tab switching each update eligibility',()=>{
  const {watcher,changes,observer,show}=setup();assert.deepEqual(changes,[false]);
  observer.emit(1);assert.equal(watcher.allowed(),true);show(false);assert.equal(watcher.allowed(),false);
  observer.emit(0.8);show(true);observer.emit(0.2);observer.emit(0.75);
  assert.deepEqual(changes,[false,true,false,true,false,true]);
});
test('focus loss alone has no effect; hidden page overrides geometric visibility',()=>{
  const {doc,watcher,observer,changes,show}=setup();observer.emit(1);
  doc.dispatchEvent(new Event('blur'));assert.equal(watcher.allowed(),true);assert.deepEqual(changes,[false,true]);
  show(false);assert.equal(watcher.allowed(),false);
});
test('fullscreen permits the selected player but not siblings; app fullscreen respects geometry',()=>{
  const {watcher,observer,full,child,other,root,show}=setup();observer.emit(1);full(other);assert.equal(watcher.allowed(),false);
  observer.emit(0);full(child);assert.equal(watcher.allowed(),true);show(false);assert.equal(watcher.allowed(),false);
  show(true);full(root);assert.equal(watcher.allowed(),false);observer.emit(0.9);assert.equal(watcher.allowed(),true);
});
test('disconnect removes observer and document listeners',()=>{
  const {watcher,changes,observer,show}=setup();observer.emit(1);watcher.disconnect();show(false);observer.emit(0);
  assert.equal(observer.disconnected,true);assert.equal(watcher.allowed(),false);assert.deepEqual(changes,[false,true]);
});
