// Service worker do Cine Jusce: deixa o app instalável e abre o esqueleto mesmo sem rede.
// Nunca guarda /api, /turn-credentials nem nada de outros domínios (salas e filmes são sempre ao vivo).
const VERSION = 'cj-v17';
const SHELL = ['./', 'index.html', 'base.css', 'core.js', 'room-core.js', 'room-ui.js', 'room-theme.js', 'room-voice.js', 'room-video.js', 'catalog.css', 'catalog-ui.js', 'catalog-store.js', 'catalog-deck.js', 'catalog-push.js', 'catalog-manage.js', 'catalog-pick.js', 'catalog.js', 'manifest.webmanifest', 'icons/icon-192.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// Aviso de que um amigo abriu uma sala (Web Push, veja push.js no Worker)
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) {}
  e.waitUntil(self.registration.showNotification(d.title || 'Cine Jusce', {
    body: d.body || '',
    icon: 'icons/icon-192.png',
    badge: 'icons/icon-192.png',
    tag: d.tag || 'cine-sala',
    data: { url: d.url || './', title: d.title || '', body: d.body || '' },
  }));
});
// Tocar no aviso: abre o app na sala (convite com o código já preenchido)
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const data = e.notification.data || {};
  const url = new URL(data.url || './', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const open = list.find(c => c.url.startsWith(self.registration.scope));
    if (!open) return self.clients.openWindow(url);
    open.postMessage({ type: 'abrir-sala', url, title: data.title, body: data.body }); // a página decide (não derruba uma sala em andamento)
    return open.focus();
  }));
});

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname === '/turn-credentials') return;
  // rede primeiro (sempre a versão nova); o cache só entra quando está offline
  e.respondWith(fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req).then(r => r || caches.match('index.html'))));
});
