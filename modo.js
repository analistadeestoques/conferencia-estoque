/* Página de uma versão com arquivos de outra: acontece se o app abre no instante em que a atualização entra, e a tela
   ficava em branco (24/12/2026). Recarrega uma vez, antes de desenhar. O número é o mesmo de <html data-versao>. */
(function () {
  'use strict';
  const VERSAO = '188', marca = 'conferencia-pagina-' + VERSAO;
  if (document.documentElement.dataset.versao === VERSAO) return;
  try { if (sessionStorage.getItem(marca)) return; sessionStorage.setItem(marca, '1'); } catch (e) { return; }
  location.reload();
})();
/* Aparência e preferências deste aparelho: tema (claro, noite ou auto), cor de destaque, tamanho da letra,
   som ou vibração ao gravar e onde o app abre. Fica aqui porque este arquivo é o
   único que as duas páginas carregam no <head>: a cor entra antes de a tela aparecer, sem piscar branco.
   As cores moram no CSS (html[data-tema] e html[data-cor]). Não vai para o banco nem para o backup. */
(function () {
  'use strict';
  const CHAVE = 'conferencia-estoque-v1-aparencia', raiz = document.documentElement;
  const escuro = window.matchMedia('(prefers-color-scheme: dark)');
  const TEMAS = [['claro', 'Claro'], ['noite', 'Noturno'], ['auto', 'Automático']];
  const CORES = [['', 'Dourado', '#c0923f'], ['azul', 'Azul', '#6ea8e0'], ['turquesa', 'Turquesa', '#4db6ac'], ['lilas', 'Lilás', '#a99be0']];
  const LETRAS = [['', 'Normal'], ['g', 'Grande'], ['gg', 'Muito grande']];
  /* Uma cor por propriedade, na faixa do topo. Longe do laranja, do verde e do dourado, que já dizem falta, certo e sobra. */
  const EMPRESAS = [[/portal beach/, '#3d8fd6'], [/portal a/, '#8b6cd6'], [/shangri/, '#22a39c'], [/status/, '#d0558f'], [/diamond/, '#93a4bb']];
  const PADRAO = { tema: 'claro', cor: '', letra: '', aviso: '', inicio: {} };
  const ler = () => { try { return Object.assign({}, PADRAO, JSON.parse(localStorage.getItem(CHAVE))); } catch (e) { return Object.assign({}, PADRAO); } };
  const toque = window.matchMedia('(pointer: coarse)').matches;
  /* O iPhone não deixa página nenhuma vibrar. */
  const AVISOS = [['', 'Nenhum'], ['som', 'Som']].concat(toque && navigator.vibrate ? [['vibra', 'Vibração']] : []);
  let audio = null;
  function tocar(qual) {
    const a = qual === undefined ? ler().aviso : qual;
    try {
      if (a === 'vibra' && navigator.vibrate) return void navigator.vibrate(60);
      if (a !== 'som') return;
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
      o.frequency.value = 880; g.gain.setValueAtTime(.15, t); g.gain.exponentialRampToValueAtTime(.001, t + .15);
      o.connect(g); g.connect(audio.destination); o.start(t); o.stop(t + .16);
    } catch (e) { /* sem som, a contagem continua */ }
  }
  function empresa(nome) {
    const n = String(nome || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), x = EMPRESAS.find(e => e[0].test(n));
    if (x) raiz.style.setProperty('--cor-emp', x[1]); else raiz.style.removeProperty('--cor-emp');
  }
  function aplicar() {
    const a = ler(), noite = a.tema === 'noite' || (a.tema === 'auto' && escuro.matches);
    if (noite) raiz.dataset.tema = 'noite'; else delete raiz.dataset.tema;
    if (CORES.some(c => c[0] && c[0] === a.cor)) raiz.dataset.cor = a.cor; else delete raiz.dataset.cor;
    if (LETRAS.some(l => l[0] && l[0] === a.letra)) raiz.dataset.letra = a.letra; else delete raiz.dataset.letra;
    const m = document.querySelector('meta[name=theme-color]');
    if (m) m.content = noite ? '#121d2e' : '#172d4d';
  }
  function mudar(mais) {
    try { localStorage.setItem(CHAVE, JSON.stringify(Object.assign(ler(), mais))); } catch (e) { /* sem memória: vale até fechar */ }
    aplicar();
  }
  /* As linhas de escolha, iguais em Configurações (computador) e na Ajuda (celular e tablet). */
  /* quem = { usuario, empresas: [nome], telas: [[id, nome]] }: sem isto, a parte "Abrir em" não aparece. */
  function painel(quem) {
    const cx = document.createElement('div'); cx.className = 'aparencia';
    const desenhar = () => {
      const a = ler();
      const linha = (titulo, campo, opcoes) => {
        const l = document.createElement('div'), t = document.createElement('strong'), g = document.createElement('div');
        t.textContent = titulo; g.className = 'aparOpcoes'; g.dataset.campo = campo; g.setAttribute('role', 'group'); g.setAttribute('aria-label', titulo);
        for (const [valor, nome, tom] of opcoes) {
          const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-pressed', String(a[campo] === valor));
          if (tom) { const p = document.createElement('i'); p.style.background = tom; b.append(p); }
          b.append(nome);
          b.onclick = () => { mudar({ [campo]: valor }); if (campo === 'aviso') tocar(valor); if (campo === 'letra') dispatchEvent(new Event('resize')); desenhar(); const n = [...cx.querySelectorAll('[data-campo="' + campo + '"] button')].find(x => x.textContent === nome); if (n) n.focus(); };
          g.append(b);
        }
        l.append(t, g); return l;
      };
      const abrirEm = () => {
        const l = document.createElement('div'), t = document.createElement('strong'), g = document.createElement('div'), meu = (a.inicio || {})[quem.usuario] || {};
        t.textContent = 'Ao entrar, abrir em'; g.className = 'aparOpcoes';
        const escolha = (rotulo, campo, opcoes) => {
          const s = document.createElement('select'); s.setAttribute('aria-label', rotulo);
          s.append(...opcoes.map(([v, nome]) => { const o = document.createElement('option'); o.value = v; o.textContent = nome; return o; }));
          s.value = opcoes.some(o => o[0] === meu[campo]) ? meu[campo] : '';
          s.onchange = () => { const i = Object.assign({}, ler().inicio); i[quem.usuario] = Object.assign({}, i[quem.usuario], { [campo]: s.value }); mudar({ inicio: i }); };
          g.append(s);
        };
        escolha('Empresa', 'empresa', [['', 'A última empresa que usei'], ...quem.empresas.map(n => [n, n])]);
        if (quem.telas) escolha('Tela', 'tela', quem.telas);
        l.append(t, g); return l;
      };
      cx.replaceChildren(linha('Tema', 'tema', TEMAS), linha('Cor de destaque', 'cor', CORES), linha('Tamanho da letra', 'letra', LETRAS),
        linha('Aviso ao gravar a quantidade', 'aviso', AVISOS), ...(quem && quem.usuario ? [abrirEm()] : []));
    };
    desenhar();
    return cx;
  }
  aplicar();
  if (escuro.addEventListener) escuro.addEventListener('change', aplicar);
  addEventListener('storage', e => { if (e.key === CHAVE) aplicar(); });
  addEventListener('pageshow', aplicar);
  window.Aparencia = { painel, ler, mudar, tocar, empresa, inicioDe: u => (ler().inicio || {})[u] || {} };
})();
/* Escolhe a tela pelo aparelho e pela forma de abrir. Tablet: site no navegador = versão web;
   aplicativo instalado = contagem (com o topo do telefone). Telefone e computador não mudam. */
(function () {
  'use strict';
  const original = window.matchMedia.bind(window);
  if (!original('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 600) return;
  const instalado = ['standalone', 'fullscreen', 'minimal-ui'].some(m => original('(display-mode: ' + m + ')').matches);
  const SIM = '(min-width: 0px)', NAO = '(max-width: 0px)';
  const trocas = instalado
    ? [[/\(max-width:\s*720px\)/g, SIM], [/\(min-width:\s*721px\)/g, NAO]]
    : [[/\(pointer:\s*fine\)/g, SIM], [/\(pointer:\s*coarse\)/g, NAO]];
  const trocar = q => trocas.reduce((t, [de, para]) => t.replace(de, para), q);
  window.matchMedia = q => original(trocar(q));
  const regras = lista => Array.from(lista).forEach(r => {
    if (r.media && r.cssRules) r.media.mediaText = trocar(r.media.mediaText);
    if (r.cssRules) regras(r.cssRules);
  });
  Array.from(document.styleSheets).forEach(s => regras(s.cssRules));
})();
