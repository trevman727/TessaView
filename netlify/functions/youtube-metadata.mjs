const PATH = '/api/youtube-metadata';
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const MAX_BODY = 4096;
const MAX_IDS = 50;

export const config = {
  path: '/api/youtube-metadata',
  rateLimit: {
    windowLimit: 30,
    windowSize: 60,
    aggregateBy: ['ip', 'domain'],
  },
};

function json(status, data, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...extra,
    },
  });
}

// Injectable dependencies keep unit tests completely offline.
export function createHandler({ fetchImpl = globalThis.fetch, getEnv = (name) => process.env[name] } = {}) {
  return async function handler(request) {
    const url = new URL(request.url);
    // Reject any alternative function URL that might bypass the path limit.
    if (url.pathname !== PATH) return json(404, { error: 'not_found' });
    if (request.method !== 'POST') return json(405, { error: 'method_not_allowed' }, { Allow: 'POST' });
    const origin = request.headers.get('origin');
    if (origin && origin !== url.origin) return json(403, { error: 'cross_origin' });
    if (request.headers.get('sec-fetch-site') === 'cross-site') return json(403, { error: 'cross_origin' });
    if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
      return json(415, { error: 'expected_json' });
    }
    if (Number(request.headers.get('content-length')) > MAX_BODY) return json(413, { error: 'request_too_large' });
    let body;
    try {
      const raw = await request.text();
      if (new TextEncoder().encode(raw).length > MAX_BODY) return json(413, { error: 'request_too_large' });
      body = JSON.parse(raw);
    } catch {
      return json(400, { error: 'invalid_json' });
    }
    if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length !== 1 ||
        !Array.isArray(body.ids) || body.ids.length < 1 || body.ids.length > MAX_IDS ||
        !body.ids.every(id => typeof id === 'string' && VIDEO_ID.test(id))) {
      return json(400, { error: 'invalid_video_ids' });
    }
    const ids = [...new Set(body.ids)];
    // Explicit opt-in; merely storing the key does not activate the endpoint.
    if (getEnv('METADATA_API_ENABLED') !== 'true') return json(503, { error: 'metadata_disabled' });
    const key = getEnv('YOUTUBE_API_KEY');
    if (!key) return json(503, { error: 'metadata_unavailable' });
    const upstream = new URL('https://youtube.googleapis.com/youtube/v3/videos');
    upstream.search = new URLSearchParams({
      part: 'id,snippet,status', id: ids.join(','),
      fields: 'items(id,snippet(title),status(madeForKids,embeddable))',
    });
    try {
      const response = await fetchImpl(upstream, {
        headers: { 'x-goog-api-key': key, Accept: 'application/json' },
        redirect: 'error', signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) {
        // Never forward upstream error text, URLs, or credentials to clients.
        if (response.status === 403 || response.status === 429) {
          return json(503, { error: 'metadata_unavailable' });
        }
        return json(502, { error: 'upstream_failed' });
      }
      const data = await response.json();
      if (!Array.isArray(data?.items)) return json(502, { error: 'invalid_upstream_response' });
      const byId = new Map(data.items.filter(item => ids.includes(item?.id)).map(item => [item.id, item]));
      const videos = ids.map(id => {
        const item = byId.get(id);
        const title = typeof item?.snippet?.title === 'string' ? item.snippet.title : null;
        const madeForKids = typeof item?.status?.madeForKids === 'boolean' ? item.status.madeForKids : null;
        const embeddable = typeof item?.status?.embeddable === 'boolean' ? item.status.embeddable : null;
        const eligibility = !item ? 'unavailable' : madeForKids === true ? 'made_for_kids' :
          embeddable === false ? 'embedding_disabled' : madeForKids === false && embeddable === true ? 'eligible' : 'unverified';
        return { id, title, madeForKids, embeddable, eligibility };
      });
      return json(200, { videos, checkedAt: new Date().toISOString() });
    } catch {
      return json(502, { error: 'upstream_failed' });
    }
  };
}

export default createHandler();
