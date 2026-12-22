const PREFIX = 'coding-word-';
const CACHE = `${PREFIX}v1`;
const SDK = 'https://www.gstatic.com/firebasejs/13.5.1/';
const FILES = [
  './', 'index.html', 'style.css', 'app.js', 'store.js', 'terms.js', 'seed.js',
  'firebase-config.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png',
  `${SDK}firebase-app.js`, `${SDK}firebase-auth.js`, `${SDK}firebase-firestore.js`,
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()),
  );
});

// 같은 github.io 주소를 쓰는 다른 앱의 보관본은 지우지 않는다.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k)),
      ))
      .then(() => self.clients.claim()),
  );
});

async function fromNetwork(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) await cache.put(request, response.clone());
    return response;
  } catch (error) {
    const saved = await cache.match(request, { ignoreSearch: true });
    if (saved) return saved;
    throw error;
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  if (request.url.startsWith(SDK)) {
    event.respondWith(caches.match(request).then((saved) => saved ?? fetch(request)));
  } else if (request.url.startsWith(self.registration.scope)) {
    event.respondWith(fromNetwork(request));
  }
});
