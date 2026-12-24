/* سَلَّم — Service Worker
   التطبيق كله بيتخزّن على الجهاز، فبيشتغل من غير نت بعد أول فتحة. */
const VERSION = 'sallam-v64';
const ASSETS = [
  './',
  './index.html',
  './style.css',
  './vendor/three.min.js',
  './vendor/OrbitControls.js',
  './vendor/GLTFLoader.js',
  './assets/props/Barrel_01/Barrel_01.gltf',
  './assets/props/plastic_crate_03/plastic_crate_03.gltf',
  './assets/props/cardboard_box_01/cardboard_box_01.gltf',
  './assets/props/metal_toolbox/metal_toolbox.gltf',
  './vendor/RGBELoader.js',
  './assets/env/empty_warehouse_01_1k.hdr',
  './assets/tex/web/metal_NormalGL.jpg',
  './assets/tex/web/metal_Roughness.jpg',
  './assets/tex/web/metal_Metalness.jpg',
  './assets/tex/web/corr_Color.jpg',
  './assets/tex/web/corr_NormalGL.jpg',
  './assets/tex/web/corr_Roughness.jpg',
  './vendor/SkeletonUtils.js',
  './people3d.js',
  './assets/Worker_Male.min.glb',
  './assets/Worker_Female.min.glb',
  './station3d.js',
  './line3d.js',
  './engine.js',
  './bottling.js',
  './plant.js',
  './process.js',
  './line.js',
  './sim.js',
  './worker.js',
  './hmi.js',
  './rt.js',
  './programs.js',
  './verify.js',
  './projects.js',
  './hall3d-parts-v63.js?v=63',
  './hall3d-v63.js?v=63',
  './app-v64.js?v=64',
  './manifest.webmanifest',
  './fonts/fonts.css',
  './fonts/cairo-1.woff2',
  './fonts/cairo-2.woff2',
  './fonts/cairo-3.woff2',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-512.png'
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
