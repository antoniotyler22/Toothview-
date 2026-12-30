const V = 'toothview-v4', FILES = ['./', 'index.html', 'styles.css', 'icon.svg', 'smile.svg', 'fonts/jakarta-400.woff2', 'fonts/jakarta-500.woff2', 'fonts/jakarta-700.woff2', 'fonts/jakarta-800.woff2', 'manifest.webmanifest', 'js/app.js', 'js/db.js', 'js/shots.js', 'js/image.js', 'js/demo.js', 'js/i18n.js', 'js/align.js', 'js/camera.js', 'js/media.js', 'js/tracks.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('toothview-') && n !== V).map(n => caches.delete(n))))));
self.addEventListener('fetch', e => { if (e.request.method === 'GET') e.respondWith(fetch(e.request).catch(() => caches.match(e.request))); });
