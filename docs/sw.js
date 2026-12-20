// Keeps the page, the recogniser and every sound on the phone, so a story needs no connection after the first visit.
importScripts('version.js');

const PAGE = `page-${self.VERSION}`;
const MODEL = 'ears-model-1';             // the same name as in app.js; change it only when docs/asr changes
const SOUNDS = 'ears-sounds-1';           // kept from one version of the page to the next
const FILES = ['./', 'app.css', 'app.js', 'rules.js', 'i18n.js', 'sound-names.js', 'player.js', 'hear.js', 'hear-worker.js', 'mic-worklet.js', 'rules.json', 'hotwords.txt',
  'sounds.json', 'version.js', 'credits.html', 'manifest.webmanifest', 'icon.svg', 'icon-180.png',
  'fonts/grenze-gotisch.woff2', 'fonts/grenze.woff2'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(PAGE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

// Other pages share this address, so only this page's own old copies are cleared.
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('page-') && k !== PAGE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

const LANG = 'ears-lang-1';               // other languages' models; their word lists (rules.json) go with the page
const home = (path) => (path.includes('/asr/') ? MODEL : path.includes('/snd/') ? SOUNDS : /\/lang\/\w+\/(?:\w+\.onnx(?:\.\d+)?|tokens\.txt)$/.test(path) ? LANG : PAGE);

// From the phone if it is there; otherwise fetched, and kept. `wait` holds this worker alive until the keeping is done.
async function kept(request, name, wait, anySearch = false) {
  const cache = await caches.open(name);
  const hit = await cache.match(request, { ignoreSearch: anySearch });
  if (hit) return hit;
  const fresh = await fetch(request);
  if (fresh.status === 200) wait(cache.put(request, fresh.clone()).catch(() => {}));     // a full phone still plays
  return fresh;
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || !url.pathname.startsWith(new URL('./', location).pathname)) return;
  if (e.request.cache === 'no-store') return;
  e.respondWith(kept(e.request, home(url.pathname), (p) => e.waitUntil(p), e.request.mode === 'navigate'));
});

// Once the page can hear, it asks for every sound to be fetched quietly, a few at a time, and old ones dropped.
self.addEventListener('message', (e) => {
  if (e.data?.type !== 'sounds') return;
  const want = new Set(e.data.names.map((n) => new URL(`snd/${n}.mp3`, location).href));
  const todo = [...want];
  const worker = async () => {
    for (let u = todo.pop(); u; u = todo.pop()) await kept(new Request(u), SOUNDS, (p) => p).catch(() => {});
  };
  const prune = caches.open(SOUNDS).then(async (c) => Promise.all((await c.keys()).filter((r) => !want.has(r.url)).map((r) => c.delete(r))));
  e.waitUntil(Promise.all([prune, worker(), worker(), worker()]));
});
