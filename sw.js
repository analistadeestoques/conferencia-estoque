/* Ao publicar uma versão nova, mude o número abaixo. */
const CACHE = 'conferencia-v120';
const ARQUIVOS = ['./', 'index.html', 'modo.js', 'core.js', 'xlsx.js', 'novidades.js', 'xadrez.js', 'app.js', 'pc.js', 'pc-conf.js', 'ajuda.js', 'sugestoes.js', 'conferencias.js', 'comparar.js', 'faltas.js', 'tela-comparar.js', 'motel.js', 'tela-motel.js', 'tratamento.html', 'tratamento.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('conferencia-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
});
