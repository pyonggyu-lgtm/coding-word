// 앱 파일을 고친 뒤에는 `npm run stamp`로 버전을 바꾼다. 그래야 새 파일이 배포된다.
const VERSION = 'cb7eae8feb9d';
const PREFIX = 'coding-word-';
const CACHE = PREFIX + VERSION;
const SDK = 'https://www.gstatic.com/firebasejs/13.5.1/';
const FILES = [
  './', 'index.html', 'style.css', 'app.js', 'store.js', 'terms.js', 'seed.js',
  'firebase-config.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png',
  `${SDK}firebase-app.js`, `${SDK}firebase-auth.js`, `${SDK}firebase-firestore.js`,
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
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

// 보관본을 먼저 쓰므로 인터넷이 느려도 바로 열린다. 새 버전은 다음에 열 때 보인다.
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  if (!request.url.startsWith(SDK) && !request.url.startsWith(self.registration.scope)) return;
  event.respondWith(
    caches.open(CACHE)
      .then((cache) => cache.match(request, { ignoreSearch: true }))
      .then((saved) => saved ?? fetch(request)),
  );
});
