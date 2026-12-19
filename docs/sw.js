// Keeps the page, the recogniser and every sound on the phone, so a story needs no connection after the first visit.
importScripts('version.js');

const SHELL = `page-${self.VERSION}`;
const MODEL = 'ears-model-1';             // the same name as in app.js; change it only when docs/asr changes
const FILES = ['./', 'app.css', 'app.js', 'rules.js', 'player.js', 'hear.js', 'hear-worker.js', 'mic-worklet.js', 'rules.json',
  'sounds.json', 'version.js', 'credits.html', 'manifest.webmanifest', 'icon.svg', 'icon-180.png',
  'fonts/grenze-gotisch.woff2', 'fonts/grenze.woff2'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== SHELL && k !== MODEL).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function kept(request, name, anySearch) {
  const cache = await caches.open(name);
  const hit = await cache.match(request, { ignoreSearch: anySearch });
  if (hit) return hit;
  const fresh = await fetch(request);
  if (fresh.status === 200) cache.put(request, fresh.clone()).catch(() => {});     // a full phone still plays
  return fresh;
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || e.request.cache === 'no-store') return;
  const page = e.request.mode === 'navigate';
  e.respondWith(kept(e.request, url.pathname.includes('/asr/') ? MODEL : SHELL, page));
});

// Once the page can hear, it asks for every sound to be fetched quietly, a few at a time.
self.addEventListener('message', (e) => {
  if (e.data?.type !== 'sounds') return;
  const names = [...e.data.names];
  const worker = async () => {
    for (let n = names.pop(); n; n = names.pop()) await kept(new Request(`snd/${n}.mp3`), SHELL).catch(() => {});
  };
  e.waitUntil(Promise.all([worker(), worker(), worker()]));
});
