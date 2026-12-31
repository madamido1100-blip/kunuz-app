const CACHE = 'kunuz-v2';
const SHELL = [
    './',
    './index.html',
    './styles.css',
    './app.js',
    './data.json',
    './manifest.webmanifest',
    './icons/icon-192.png',
    './icons/icon-512.png',
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE)
            .then((cache) => cache.addAll(SHELL))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    const request = event.request;
    if (request.method !== 'GET') return;

    if (request.mode === 'navigate') {
        event.respondWith(
            fetch(request).catch(() => caches.match('./index.html'))
        );
        return;
    }

    const isImage = request.destination === 'image';

    event.respondWith(
        caches.match(request).then((hit) => {
            if (hit) return hit;
            return fetch(request).then((response) => {
                const sameOrigin = new URL(request.url).origin === self.location.origin;
                const cacheable = response && (response.ok || (isImage && response.type === 'opaque')) && (sameOrigin || isImage);
                if (cacheable) {
                    const copy = response.clone();
                    caches.open(CACHE).then((cache) => cache.put(request, copy));
                }
                return response;
            }).catch(() => (request.mode === 'navigate' ? caches.match('./index.html') : Response.error()));
        })
    );
});
