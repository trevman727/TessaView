import test from 'node:test';
import assert from 'node:assert/strict';
import { fitTracks, dragTracks, dividerPosition } from '../src/gridSizing.js';
const approx = (a,b) => assert.ok(Math.abs(a-b)<1e-8, `${a} != ${b}`);
test('three columns at 1920 use all available width',()=>{const t=fitTracks([1,1,1],1920,400);approx(t.reduce((a,b)=>a+b,0)+8,1920);assert.ok(t.every(n=>n>=400));});
test('small viewport expands grid instead of shrinking players',()=>assert.deepEqual(fitTracks([30,30,40],800,400),[400,400,400]));
test('skewed saved sizes clamp undersized tracks',()=>{const t=fitTracks([1,49,50],1608,400);assert.equal(t[0],400);approx(t.reduce((a,b)=>a+b,0),1600);});
test('row and column drag clamp both ways',()=>{for(const d of [-900,900]){const w=dragTracks([600,600,600],0,d,400);const t=fitTracks(w,1808,400);assert.ok(t.every(n=>n>=400-1e-8));approx(t[2],600);}});
test('divider sits in actual gutter',()=>assert.equal(dividerPosition([400,500,600],1),906));
