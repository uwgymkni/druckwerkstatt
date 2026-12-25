// Druckwerkstatt: alles beim ersten Besuch speichern, danach läuft die App auch ohne WLAN.
// Der Film wird in Stücken (Range) aus dem Speicher geliefert, das braucht Safari für Videos.
const CACHE = 'druckwerkstatt-163ad162e0-r1';
const FILES = ['./', './index.html', './app.js?v=163ad162e0', './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png'];

self.addEventListener('install', e => {
  // Programm muss rein, der Film ist ein Bonus: klappt er nicht, kommt er weiter übers Netz
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES).then(() => c.add('./film.mp4').catch(() => {}))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('druckwerkstatt-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    let res = await cache.match(req.url.split('#')[0]);
    if (!res && (url.pathname.endsWith('/') || url.pathname.endsWith('/index.html'))) res = await cache.match('./index.html');
    if (!res && url.pathname.endsWith('/film.mp4')) res = await cache.match('./film.mp4');
    if (!res) {
      try { return await fetch(req); } catch (err) { return new Response('Offline', { status: 503 }); }
    }
    const range = req.headers.get('range');
    if (!range) return res;
    const buf = await res.arrayBuffer(), size = buf.byteLength;
    const m = /bytes=(\d*)-(\d*)/.exec(range);
    if (!m) return new Response(buf, { status: 200, headers: res.headers });
    let start, end;
    if (m[1] === '') { start = Math.max(0, size - Number(m[2])); end = size - 1; }
    else { start = Number(m[1]); end = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1); }
    if (start > end || start >= size) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
    return new Response(buf.slice(start, end + 1), {
      status: 206,
      headers: { 'Content-Type': res.headers.get('Content-Type') || 'video/mp4', 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1), 'Accept-Ranges': 'bytes' },
    });
  })());
});
