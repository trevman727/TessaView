import test from 'node:test';
import assert from 'node:assert/strict';
import { createHandler, config } from '../netlify/functions/youtube-metadata.mjs';
const id = 'abcdefghijk', kids = '12345678901', unknown = 'ABCDEFGHIJK', missing = 'zzzzzzzzzzz', blocked = 'yyyyyyyyyyy';
const secret = 'test-only-not-real';
const env = name => ({ METADATA_API_ENABLED: 'true', YOUTUBE_API_KEY: secret })[name];
function req(body = { ids: [id] }, opts = {}) {
  return new Request('https://example.test' + (opts.path || config.path), {
    method: opts.method || 'POST', headers: { 'Content-Type': 'application/json', ...opts.headers },
    ...((opts.method || 'POST') === 'GET' ? {} : { body: opts.raw ?? JSON.stringify(body) }),
  });
}
function setup(fetchImpl = async () => Response.json({ items: [] }), getEnv = env) {
  let calls = 0;
  const handler = createHandler({ getEnv, fetchImpl: async (...args) => { calls++; return fetchImpl(...args); } });
  return { handler, calls: () => calls };
}
test('batches and deduplicates IDs, filters returned fields, fails closed for unknown status', async () => {
  const { handler, calls } = setup(async (url, options) => {
    assert.equal(url.origin, 'https://youtube.googleapis.com');
    assert.equal(url.searchParams.get('id'), [id,kids,unknown,missing,blocked].join(','));
    assert.equal(url.searchParams.has('key'), false);
    assert.equal(options.headers['x-goog-api-key'], secret);
    return Response.json({ items: [
      { id, snippet: {title:'Normal', description:'not returned'}, status: { madeForKids:false, embeddable:true } },
      { id:kids, status:{madeForKids:true,embeddable:true} },
      { id:unknown, status:{embeddable:true} },
      { id:blocked, status:{madeForKids:false,embeddable:false} },
    ] });
  });
  const res = await handler(req({ids:[id,id,kids,unknown,missing,blocked]}));
  assert.equal(res.status,200); assert.equal(calls(),1);
  const data = await res.json();
  assert.deepEqual(data.videos.map(v=>v.eligibility), ['eligible','made_for_kids','unverified','unavailable','embedding_disabled']);
  assert.equal(data.videos[0].title,'Normal'); assert.equal(data.videos[2].madeForKids,null);
  assert.equal(JSON.stringify(data).includes(secret),false);
  assert.equal(res.headers.get('cache-control'),'no-store');
});
test('rejects invalid IDs, empty batches, excess IDs and arbitrary parameters', async () => {
  const {handler,calls}=setup();
  for (const body of [{ids:[]},{ids:['https://example.com']},{ids:Array(51).fill(id)},{ids:[id],url:'https://example.com'},null]) {
    assert.equal((await handler(req(body))).status,400);
  }
  assert.equal(calls(),0);
});
test('rejects wrong method and alternative route',async()=>{
  const {handler,calls}=setup();
  assert.equal((await handler(req(undefined,{method:'GET'}))).status,405);
  assert.equal((await handler(req(undefined,{path:'/.netlify/functions/youtube-metadata'}))).status,404);
  assert.equal(calls(),0);
});
test('rejects cross-origin browser requests',async()=>{
  const {handler,calls}=setup();
  assert.equal((await handler(req(undefined,{headers:{origin:'https://other.test'}}))).status,403);
  assert.equal(calls(),0);
});
test('rejects malformed JSON, wrong content type and oversized body',async()=>{
  const {handler,calls}=setup();
  assert.equal((await handler(req(undefined,{raw:'{'}))).status,400);
  assert.equal((await handler(req(undefined,{headers:{'Content-Type':'text/plain'}}))).status,415);
  assert.equal((await handler(req(undefined,{raw:' '.repeat(4097)}))).status,413);
  assert.equal(calls(),0);
});
test('disabled by default and missing key fail without upstream requests',async()=>{
  for (const getEnv of [()=>undefined,n=>n==='METADATA_API_ENABLED'?'true':undefined]) {
    const {handler,calls}=setup(undefined,getEnv);
    assert.equal((await handler(req())).status,503); assert.equal(calls(),0);
  }
});
test('quota or access errors do not expose upstream details',async()=>{
  for (const status of [403,429]) {
    const {handler}=setup(async()=>new Response(secret,{status}));
    const res=await handler(req()); assert.equal(res.status,503); assert.equal((await res.text()).includes(secret),false);
  }
});
test('network failures and malformed upstream responses fail safely',async()=>{
  for (const f of [async()=>{throw new Error(secret)},async()=>Response.json({wrong:true}),async()=>new Response(secret,{status:500})]) {
    const {handler}=setup(f); const res=await handler(req());
    assert.equal(res.status,502); assert.equal((await res.text()).includes(secret),false);
  }
});
