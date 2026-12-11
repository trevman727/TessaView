import test from 'node:test';
import assert from 'node:assert/strict';
import { createMetadataClient, normalizeMetadata, METADATA_TTL } from '../src/metadataClient.js';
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
