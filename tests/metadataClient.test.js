import test from 'node:test';
import assert from 'node:assert/strict';
import { createMetadataClient, normalizeMetadata, METADATA_TTL, METADATA_RECHECK_INTERVAL, metadataRefreshDelay } from '../src/metadataClient.js';
const id = 'abcdefghijk';
const item = id => ({ id, title: 'Video', eligibility: 'eligible', madeForKids: false, embeddable: true });
const client = fetchImpl => createMetadataClient({ fetchImpl, batchDelay: 0, requestInterval: 0 });
test('eligibility requires explicit safe flags and matching ID', () => {
  assert.equal(normalizeMetadata(id, item(id)).eligibility, 'eligible');
  assert.equal(normalizeMetadata(id, { ...item(id), madeForKids: true }).eligibility, 'made_for_kids');
  assert.equal(normalizeMetadata(id, { ...item(id), madeForKids: null }).eligibility, 'unverified');
  assert.equal(normalizeMetadata(id, { ...item(id), embeddable: false }).eligibility, 'embedding_disabled');
  assert.equal(normalizeMetadata(id, item('12345678901')).eligibility, 'unverified');
});
test('deduplicates concurrent lookups and batches no more than 50 IDs', async () => {
  const batches = [];
  const c = client(async (url, opts) => {
    assert.equal(url, '/api/youtube-metadata');
    const {ids} = JSON.parse(opts.body); batches.push(ids);
    return Response.json({ videos: ids.map(item) });
  });
  const ids = Array.from({length: 51}, (_,i) => String(i).padStart(11, '0'));
  const values = await Promise.all([...ids, ids[0]].map(id => c.get(id)));
  assert.equal(batches.length, 2); assert.deepEqual(batches.map(x=>x.length), [50,1]);
  assert.ok(values.every(v=>v.eligibility==='eligible'));
});
test('failed request does not authorize playback or cache failure; explicit retry works', async () => {
  let calls = 0;
  const c = client(async () => ++calls===1 ? new Response('',{status:503}) : Response.json({videos:[item(id)]}));
  assert.equal((await c.get(id)).eligibility,'unverified'); assert.equal(c.peek(id),null);
  assert.equal((await c.get(id)).eligibility,'eligible'); assert.equal(calls,2);
});
test('invalid ids do not reach the network', async () => {
  let calls=0; const c=client(async()=>{calls++;});
  assert.equal((await c.get('invalid')).eligibility,'unverified'); assert.equal(calls,0);
});
test('cached metadata expires and is looked up again', async () => {
  let now=0,calls=0;
  const c=createMetadataClient({now:()=>now,batchDelay:0,requestInterval:0,fetchImpl:async()=>{calls++;return Response.json({videos:[item(id)]});}});
  await c.get(id); await c.get(id); assert.equal(calls,1);
  now=METADATA_TTL; assert.equal(c.peek(id),null); await c.get(id); assert.equal(calls,2);
});

test('cache eviction timer removes unused data without evicting replacements', async () => {
  let now = 0, calls = 0;
  const timers = [];
  const c = createMetadataClient({ now: () => now, batchDelay: 0, requestInterval: 0,
    expire: (fn, delay) => timers.push({fn, delay}),
    fetchImpl: async () => { calls++; return Response.json({ videos: [item(id)] }); } });
  const first = await c.get(id);
  assert.equal(first.checkedAt, 0);
  assert.equal(timers[0].delay, METADATA_TTL);
  now = METADATA_TTL;
  const second = await c.get(id);
  timers[0].fn();
  assert.equal(c.peek(id), second);
  assert.equal(calls, 2);
  now += METADATA_TTL;
  timers[1].fn();
  assert.equal(c.peek(id), null);
});
test('long-running entries recheck daily based on retrieval time, not render time', () => {
  const value = { checkedAt: 1000, retryable: false };
  assert.equal(metadataRefreshDelay(value, 1000), METADATA_RECHECK_INTERVAL);
  assert.equal(metadataRefreshDelay(value, 1000 + METADATA_TTL), METADATA_RECHECK_INTERVAL - METADATA_TTL);
  assert.equal(metadataRefreshDelay(value, 1000 + METADATA_RECHECK_INTERVAL), 0);
  assert.equal(metadataRefreshDelay({ ...value, retryable: true }, 1000), null);
  assert.equal(metadataRefreshDelay(null, 1000), null);
});
test('unverified responses do not retain titles', () => {
  assert.equal(normalizeMetadata(id, { ...item(id), madeForKids: null }).title, null);
});
test('disabled consent blocks metadata retrieval and cached titles', async () => {
  let allowed = true, calls = 0;
  const c = createMetadataClient({isAllowed:()=>allowed,batchDelay:0,requestInterval:0,fetchImpl:async()=>{calls++;return Response.json({videos:[item(id)]});}});
  await c.get(id); assert.equal(calls,1); allowed=false;
  assert.equal(c.peek(id),null); assert.equal((await c.get(id)).eligibility,'unverified'); assert.equal(calls,1);
});
test('withdrawal before a queued batch dispatch prevents network calls', async () => {
  let allowed=true, calls=0, run;
  const c=createMetadataClient({isAllowed:()=>allowed,schedule:fn=>{run=fn;},fetchImpl:async()=>{calls++;}});
  const pending=c.get(id);allowed=false;run();assert.equal((await pending).eligibility,'unverified');assert.equal(calls,0);
});
test('stopping metadata client aborts active work, clears cache and rejects future work', async () => {
  let signal, started;
  const begin=new Promise(r=>{started=r;});
  const c=createMetadataClient({batchDelay:0,requestInterval:0,fetchImpl:async(_,opts)=>{signal=opts.signal;started();return new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(new Error('aborted')),{once:true}));}});
  const pending=c.get(id);await begin;c.stop();assert.equal(signal.aborted,true);assert.equal((await pending).eligibility,'unverified');assert.equal(c.peek(id),null);assert.equal((await c.get(id)).eligibility,'unverified');
});
