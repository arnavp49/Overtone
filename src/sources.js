const youtubeHosts = new Set([
  'youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com',
  'youtu.be', 'www.youtu.be', 'youtube-nocookie.com', 'www.youtube-nocookie.com'
]);

function youtubePlaybackUrl(url) {
  const [kind, id] = url.pathname.split('/').slice(1);
  const shortLink = url.hostname === 'youtu.be' || url.hostname === 'www.youtu.be';
  const video = shortLink ? kind
    : kind === 'watch' ? url.searchParams.get('v')
    : ['shorts', 'live', 'embed'].includes(kind) ? id : null;
  const playlist = url.searchParams.get('list');
  const validVideo = /^[A-Za-z0-9_-]{11}$/.test(video ?? '');
  const validPlaylist = /^[A-Za-z0-9_-]+$/.test(playlist ?? '');
  if (!validVideo && !(kind === 'playlist' && validPlaylist)) return null;

  const host = url.hostname === 'music.youtube.com' ? url.hostname : 'www.youtube.com';
  const playback = new URL(validVideo ? '/watch' : '/playlist', 'https://' + host);
  if (validVideo) playback.searchParams.set('v', video);
  if (validPlaylist) playback.searchParams.set('list', playlist);
  for (const key of ['t', 'start', 'index']) {
    if (url.searchParams.has(key)) playback.searchParams.set(key, url.searchParams.get(key));
  }
  return playback;
}

export function parseAudioSource(input) {
  const value = input.trim();
  const address = /^(?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be)\//i.test(value)
    ? 'https://' + value : value;
  let url;
  try {
    url = new URL(address);
  } catch {
    return {error: 'Enter a YouTube link or a direct audio URL.'};
  }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) {
    return {error: 'Enter an HTTP or HTTPS link without sign-in details.'};
  }
  if (youtubeHosts.has(url.hostname)) {
    const playback = youtubePlaybackUrl(url);
    return playback
      ? {kind: 'youtube', url: playback.href}
      : {error: 'Paste a link to a specific YouTube video or playlist.'};
  }
  return {kind: 'online', url: url.href, name: url.pathname.split('/').pop() || url.hostname};
}
