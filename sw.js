/* Ao publicar uma versão nova, mude o número abaixo, em app.js (VERSAO), em modo.js e no <html data-versao> das duas páginas.
   A linha nova vai em novidades.js. */
const CACHE = 'conferencia-v195';
const ARQUIVOS = ['./', 'index.html', 'modo.js', 'janelas.js', 'janelas.css', 'pele.css', 'pele.js', 'core.js', 'supabase.js', 'banco.js', 'virada.js', 'xlsx.js', 'novidades.js', 'xadrez.js', 'registro.js', 'ordem.js', 'qr.js', 'app.js', 'teclado.js', 'pc.js', 'pc-conf.js', 'perdas.js', 'ajuda.js', 'sugestoes.js', 'conferencias.js', 'comparar.js', 'faltas.js', 'tela-comparar.js', 'motel.js', 'tela-motel.js', 'tratamento.html', 'tratamento.js', 'relatorio.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png',
  /* figuras do visual (pele.js) */
  'objetos/agua.webp', 'objetos/balanca.webp', 'objetos/batata.webp', 'objetos/bife.webp', 'objetos/boia.webp', 'objetos/bola.webp', 'objetos/bombom.webp', 'objetos/borrifador.webp', 'objetos/caixa.webp', 'objetos/caixaferida.webp', 'objetos/caixote.webp', 'objetos/calendario.webp', 'objetos/celular.webp', 'objetos/diamante.webp', 'objetos/drink.webp', 'objetos/engrenagem.webp', 'objetos/etiquetas.webp', 'objetos/garrafa.webp', 'objetos/gelo.webp', 'objetos/guardasol.webp', 'objetos/hotel.webp', 'objetos/lampada.webp', 'objetos/lapis.webp', 'objetos/latinha.webp', 'objetos/latinhalaranja.webp', 'objetos/letreiro.webp', 'objetos/lupa.webp', 'objetos/molho.webp', 'objetos/paleta.webp', 'objetos/peixe.webp', 'objetos/pergunta.webp', 'objetos/picole.webp', 'objetos/prancheta.webp', 'objetos/presente.webp', 'objetos/queijo.webp', 'objetos/recontar.webp', 'objetos/rolo.webp', 'objetos/sabao.webp', 'objetos/saco.webp', 'objetos/selo.webp', 'objetos/suco.webp', 'objetos/taca.webp', 'objetos/termometro.webp', 'objetos/xicara.webp'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('conferencia-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  /* Só os arquivos desta versão: durante a troca, os da anterior ainda existem e eram entregues no lugar (o aviso mostrava o número velho). */
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
