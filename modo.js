/* Aparência deste aparelho: tema (claro, noite ou auto) e cor de destaque. Fica aqui porque este arquivo é o
   único que as duas páginas carregam no <head>: a cor entra antes de a tela aparecer, sem piscar branco.
   As cores moram no CSS (html[data-tema] e html[data-cor]). Não vai para o banco nem para o backup. */
(function () {
  'use strict';
  const CHAVE = 'conferencia-estoque-v1-aparencia', raiz = document.documentElement;
  const escuro = window.matchMedia('(prefers-color-scheme: dark)');
  const TEMAS = [['claro', 'Claro'], ['noite', 'Noturno'], ['auto', 'Automático']];
  const CORES = [['', 'Dourado', '#c0923f'], ['azul', 'Azul', '#6ea8e0'], ['turquesa', 'Turquesa', '#4db6ac'], ['lilas', 'Lilás', '#a99be0']];
  const ler = () => { try { return Object.assign({ tema: 'claro', cor: '' }, JSON.parse(localStorage.getItem(CHAVE))); } catch (e) { return { tema: 'claro', cor: '' }; } };
  function aplicar() {
    const a = ler(), noite = a.tema === 'noite' || (a.tema === 'auto' && escuro.matches);
    if (noite) raiz.dataset.tema = 'noite'; else delete raiz.dataset.tema;
    if (CORES.some(c => c[0] && c[0] === a.cor)) raiz.dataset.cor = a.cor; else delete raiz.dataset.cor;
    const m = document.querySelector('meta[name=theme-color]');
    if (m) m.content = noite ? '#121d2e' : '#172d4d';
  }
  function mudar(mais) {
    try { localStorage.setItem(CHAVE, JSON.stringify(Object.assign(ler(), mais))); } catch (e) { /* sem memória: vale até fechar */ }
    aplicar();
  }
  /* As duas linhas de escolha, iguais em Configurações (computador) e na Ajuda (celular e tablet). */
  function painel() {
    const cx = document.createElement('div'); cx.className = 'aparencia';
    const desenhar = () => {
      const a = ler();
      const linha = (titulo, campo, opcoes) => {
        const l = document.createElement('div'), t = document.createElement('strong'), g = document.createElement('div');
        t.textContent = titulo; g.className = 'aparOpcoes'; g.setAttribute('role', 'group'); g.setAttribute('aria-label', titulo);
        for (const [valor, nome, tom] of opcoes) {
          const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-pressed', String(a[campo] === valor));
          if (tom) { const p = document.createElement('i'); p.style.background = tom; b.append(p); }
          b.append(nome);
          b.onclick = () => { mudar({ [campo]: valor }); desenhar(); const n = [...cx.querySelectorAll('button')].find(x => x.textContent === nome); if (n) n.focus(); };
          g.append(b);
        }
        l.append(t, g); return l;
      };
      cx.replaceChildren(linha('Tema', 'tema', TEMAS), linha('Cor de destaque', 'cor', CORES));
    };
    desenhar();
    return cx;
  }
  aplicar();
  if (escuro.addEventListener) escuro.addEventListener('change', aplicar);
  addEventListener('storage', e => { if (e.key === CHAVE) aplicar(); });
  addEventListener('pageshow', aplicar);
  window.Aparencia = { painel, ler, mudar };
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
