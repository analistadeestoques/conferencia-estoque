/* Ao publicar uma versão nova, mude o número abaixo, em app.js (VERSAO), em modo.js e no <html data-versao> das duas páginas.
   A linha nova vai em novidades.js. */
const CACHE = 'conferencia-v193';
const ARQUIVOS = ['./', 'index.html', 'modo.js', 'janelas.js', 'janelas.css', 'core.js', 'supabase.js', 'banco.js', 'virada.js', 'xlsx.js', 'novidades.js', 'xadrez.js', 'registro.js', 'ordem.js', 'qr.js', 'app.js', 'teclado.js', 'pc.js', 'pc-conf.js', 'perdas.js', 'ajuda.js', 'sugestoes.js', 'conferencias.js', 'comparar.js', 'faltas.js', 'tela-comparar.js', 'motel.js', 'tela-motel.js', 'tratamento.html', 'tratamento.js', 'relatorio.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('conferencia-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  /* Só os arquivos desta versão: durante a troca, os da anterior ainda existem e eram entregues no lugar (o aviso mostrava o número velho). */
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
