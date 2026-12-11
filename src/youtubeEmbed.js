// Official privacy-enhanced embed, with the documented existing-iframe API parameters.
export function youtubeEmbedUrl(id, origin, start = 0) {
  if (!/^[A-Za-z0-9_-]{11}$/.test(id)) throw new Error('Invalid YouTube video ID');
  const url = new URL(`https://www.youtube-nocookie.com/embed/${id}`);
  url.search = new URLSearchParams({ autoplay: '0', rel: '0', playsinline: '1', enablejsapi: '1', origin,
    start: String(Number.isFinite(start) ? Math.max(0, Math.floor(start)) : 0) });
  return url.toString();
}
