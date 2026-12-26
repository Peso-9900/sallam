/* سَلَّم — Service Worker
   التطبيق كله بيتخزّن على الجهاز، فبيشتغل من غير نت بعد أول فتحة. */
const VERSION = 'sallam-v148';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon.svg',
  './fonts/fonts.css',
  './style-v93.css',
  './vendor/three.min.js',
  './vendor/OrbitControls.js',
  './vendor/RGBELoader.js',
  './vendor/GLTFLoader.js',
  './vendor/SkeletonUtils.js',
  './engine-v68.js',
  './plant.js',
  './process.js',
  './line.js',
  './bottling-v68.js',
  './st-v68.js',
  './sim-v87.js',
  './worker-v137.js',
  './programs-v68.js',
  './xref.js',
  './modbus.js',
  './autotune.js',
  './pou.js',
  './pou-ui.js',
  './modbus-real.js',
  './modbus-real-ui.js',
  './fbd.js',
  './sfc.js',
  './verify.js',
  './projects.js',
  './hmi.js',
  './rt-v120.js',
  './hall3d-parts-v63.js',
  './hall3d-v63.js',
  './app-v68.js',
  './icons/icon-512.png',
  './icons/maskable-512.png',
  './fonts/cairo-1.woff2',
  './fonts/cairo-2.woff2',
  './fonts/cairo-3.woff2',
  './fonts/gf.css',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    // بنجيب الملفات من الشبكة مباشرة (cache: 'reload') — من غير كده المتصفح بياخد
    // نسخة قديمة من كاش HTTP بتاعه، والمستخدم بيفضل على محرك قديم رغم إن النسخة اتغيّرت.
    caches.open(VERSION)
      .then((cache) => cache.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(req, copy));
        }
        return res;
      }).catch(() => caches.match('./index.html'));
    })
  );
});
