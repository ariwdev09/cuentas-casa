/* Guarda la app en el equipo para que abra sin internet. Los datos no pasan por aquí. */
const V = 'casa-3';
const BASE = ['./', 'index.html', 'app.css', 'productos.js', 'calculo.js', 'dibujos.js', 'app.js', 'manifest.webmanifest', 'icono.svg', 'icono-192.png', 'icono-512.png', 'lector-correo.txt', 'lector-permisos.json'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(BASE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('casa-') && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // Todo sale de la misma versión guardada; una versión nueva cambia V.
  e.respondWith(caches.open(V).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
