// FORGE service worker: lets the app open with poor or no signal.
// - index.html and the other app files: network first (3 s), then the saved copy, so updates still arrive.
// - CDN scripts and fonts (Supabase JS, Chart.js, Google Fonts): saved on first use, then served from the cache.
// - Everything else (Supabase API calls, writes) goes straight to the network and is never cached.
// Bump CACHE when the PRECACHE list changes.
var CACHE = 'forge-v1';
var PRECACHE = [
  './',
  'index.html',
  'manifest.webmanifest',
  'FORGE.png',
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2',
  'https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js',
  'https://fonts.googleapis.com/css2?family=Inter+Tight:wght@300;400;500;600;700&family=DM+Sans:wght@300;400;500;600&family=DM+Mono:wght@400;500&display=swap'
];
var CDN_HOSTS = ['cdn.jsdelivr.net', 'cdnjs.cloudflare.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', function (e) {
  // Each file on its own: one blocked CDN must not stop the app itself from being saved.
  e.waitUntil(caches.open(CACHE).then(function (cache) {
    return Promise.all(PRECACHE.map(function (u) {
      return fetch(u, { mode: /^https?:/.test(u) ? 'no-cors' : 'same-origin' }).then(function (r) { return cache.put(u, r); }).catch(function () {});
    }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

function networkFirst(req, ms) {
  return new Promise(function (resolve) {
    var settled = false;
    function fromCache() { return caches.match(req, { ignoreSearch: false }).then(function (c) { return c || caches.match('index.html'); }); }
    var timer = setTimeout(function () { fromCache().then(function (c) { if (c && !settled) { settled = true; resolve(c); } }); }, ms);
    fetch(req).then(function (res) {
      clearTimeout(timer);
      if (res && res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
      if (!settled) { settled = true; resolve(res); }
    }).catch(function () {
      clearTimeout(timer);
      if (!settled) fromCache().then(function (c) { settled = true; resolve(c || Response.error()); });
    });
  });
}

function cacheFirst(req) {
  return caches.match(req).then(function (hit) {
    if (hit) return hit;
    return fetch(req).then(function (res) {
      if (res && (res.ok || res.type === 'opaque')) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
      return res;
    });
  });
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin === self.location.origin) { e.respondWith(networkFirst(req, 3000)); return; }
  if (CDN_HOSTS.indexOf(url.hostname) !== -1) e.respondWith(cacheFirst(req));
});
