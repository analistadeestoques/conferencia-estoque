/* O visual do app: cada empresa é um lugar e cada coisa tem a sua figura (30/12/2026).
   As duas páginas carregam este arquivo e o pele.css: mexeu aqui, vale nas duas. As cores de cada lugar estão no pele.css;
   as figuras, em objetos/. Tudo aqui é enfeite: aria-hidden, sem clique, e a tela funciona igual se uma figura faltar. */
(function () {
  'use strict';
  const raiz = document.documentElement, norm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
  const img = nome => { const i = el('img'); i.src = 'objetos/' + nome + '.webp'; i.alt = ''; i.decoding = 'async'; i.draggable = false; return i; };
  const caixa = (nome, cls) => { const s = el('span', cls); s.setAttribute('aria-hidden', 'true'); s.append(img(nome)); return s; };

  /* Figura do produto: primeiro pelo nome; se não reconhece, pela do grupo. A primeira regra que serve vale. */
  const PRODUTOS = [
    [/\blata$/, 'latinha', /tonica|fanta|zero|citrus|suco/], [/\b(cerveja|heineken|amstel|devassa|eisenbahn|baden|licor)\b/, 'garrafa'],
    [/\b(papel|guardanapo|bobina|toalha interf)/, 'rolo'], [/\b(sabao|amaciante para roupa|lava roupa|clax)/, 'sabao'],
    [/\b(detergente|desinfetante|alcool|agua sanitaria|cloro|limpador|limpa vidro|borrifador|inseticida|multiuso|sabonete|shampoo|sapolio|lustra)/, 'borrifador'],
    [/\bagua (tonica)/, 'latinhalaranja'], [/\bagua (mineral|com gas|sem gas|de coco)|^agua\b/, 'agua'], [/\b(suco|polpa)\b/, 'suco'],
    [/\b(cha|cafe|cappuccino|achocolatado|chocolate quente)\b|^ce /, 'xicara'],
    [/\b(vinho|espumante|lambrusco|frisante|chandon|almaden|miolo|tarapaca|esporao)\b/, 'taca'], [/\b(tonica|energetico|red bull|fanta|schweppes|smirnoff ice)\b/, 'latinhalaranja'],
    [/^(coca|refrigerante).*zero/, 'latinhalaranja'], [/\b(refrigerante|coca|guarana|sprite|cerveja lata)\b|\blata$/, 'latinha'],
    [/\b(cerveja|heineken|amstel|devassa|eisenbahn|baden|long neck|vodka|gin|rum|whisky|cachaca|tequila|conhaque|licor|campari|aperol|martini|azeite|oleo de|vinagre)\b/, 'garrafa'],
    [/\b(catchup|ketchup|maionese|mostarda|molho|extrato de tomate|barbecue)\b/, 'molho'], [/\b(queijo|requeijao|manteiga|margarina)\b/, 'queijo'],
    [/\b(peixe|dourado|panga|camarao|atum|sardinha|salmao|tilapia)\b/, 'peixe'], [/\bbatata\b/, 'batata'], [/\b(picole|paletita|sorvete)/, 'picole'],
    [/\b(bala|balas|bombom|chocolate|pirulito|halls|goiabada|doce de)\b/, 'bombom'], [/\b(carne|file|contrafile|linguica|hamburguer|frango|costela|presunto|picanha|alcatra)\b/, 'bife'],
    [/\b(lapis|caneta|caderno|clips|grampo|grampeador|apontador|calculadora|cola)\b/, 'lapis']];
  const GRUPOS = [[/nao alco|refrigerante/, 'latinha'], [/alco[oó]?lic|cerveja|dose/, 'garrafa'], [/vinho|espumante/, 'taca'], [/polpa|suco/, 'suco'], [/bebida|frigobar/, 'latinhalaranja'],
    [/cerea/, 'saco'], [/frios|embutido/, 'queijo'], [/proteina|carne/, 'bife'], [/lavanderia/, 'sabao'], [/limpeza/, 'borrifador'], [/uso e consumo|descartav/, 'rolo'], [/escritorio/, 'lapis'],
    [/pietra|paletita|sorvete/, 'picole'], [/porc|lanche|refeic/, 'batata'], [/bomboniere|doce/, 'bombom'], [/esporte|lazer/, 'bola'], [/sex/, 'presente'], [/apartamento/, 'hotel']];
  const acha = (l, t) => { const x = l.find(r => r[0].test(t) && !(r[2] && r[2].test(t))); return x ? x[1] : ''; };
  const doProduto = (nome, grupo) => acha(PRODUTOS, norm(nome)) || doGrupo(grupo);
  const doGrupo = g => acha(GRUPOS, norm(g).replace(/_/g, ' ')) || 'caixote';
  const SITUACOES = [[/^no celular/, 'celular'], [/falta o saldo|sem saldo/, 'pergunta'], [/recontagem/, 'recontar'], [/cancelada|perda ou quebra/, 'caixaferida'], [/conclu/, 'selo'], [/recebida|pronto/, 'prancheta'],
    [/^vencido/, 'calendario'], [/^congelada/, 'gelo'], [/^choca/, 'termometro'], [/^total/, 'caixa']];

  /* Põe a figura antes do texto da célula. */
  const antes = (td, nome) => { if (!nome) return td; td.prepend(caixa(nome, 'fig')); td.classList.add('comFig'); return td; };
  const produto = (td, nome, grupo) => antes(td, doProduto(nome, grupo)), grupo = (td, g) => antes(td, doGrupo(g)), situacao = (td, t) => antes(td, acha(SITUACOES, norm(t)));

  /* ---------- o lugar ---------- */
  const LUGARES = { pb: 'guardasol', ab: 'drink', sh: 'hotel', st: 'letreiro', di: 'diamante' };
  const CENAS = {
pb:`<svg viewBox="0 0 1200 300" preserveAspectRatio="none"><path fill="var(--s1)" d="M0 120Q75 84 150 120T300 120T450 120T600 120T750 120T900 120T1050 120T1200 120V300H0z"/><path fill="var(--s2)" d="M0 178Q100 140 200 178T400 178T600 178T800 178T1000 178T1200 178V300H0z"/><path fill="var(--s3)" d="M0 262Q300 206 640 236T1200 206V300H0z"/></svg>`,
ab:`<svg viewBox="0 0 1200 300" preserveAspectRatio="none"><rect y="128" width="1200" height="172" fill="var(--s1)"/><path stroke="var(--s2)" stroke-width="3" fill="none" d="M0 172H1200M0 216H1200M0 260H1200M60 128V300M180 128V300M300 128V300M420 128V300M540 128V300M660 128V300M780 128V300M900 128V300M1020 128V300M1140 128V300"/><rect y="112" width="1200" height="18" fill="var(--s3)"/></svg>`,
sh:`<svg viewBox="0 0 1200 300" preserveAspectRatio="none"><path fill="var(--s1)" d="M0 300V159h74V300zM74 300V71h110V300zM192 300V176h110V300zM310 300V72h74V300zM384 300V133h110V300zM494 300V72h110V300zM612 300V71h110V300zM722 300V154h110V300zM832 300V154h110V300zM950 300V189h92V300zM1050 300V152h74V300zM1132 300V115h74V300z"/><path fill="var(--s2)" d="M0 300V150h120V300zM120 300V211h120V300zM240 300V228h138V300zM378 300V169h138V300zM524 300V186h96V300zM628 300V223h138V300zM774 300V207h120V300zM902 300V174h120V300zM1022 300V198h96V300zM1118 300V212h96V300z"/><path fill="#ffffff" opacity=".7" d="M14 166h10v13h-10zM14 190h10v13h-10zM14 214h10v13h-10zM36 166h10v13h-10zM36 190h10v13h-10zM36 214h10v13h-10zM58 166h10v13h-10zM58 190h10v13h-10zM58 214h10v13h-10zM80 166h10v13h-10zM80 190h10v13h-10zM80 214h10v13h-10zM134 227h10v13h-10zM156 227h10v13h-10zM178 227h10v13h-10zM200 227h10v13h-10zM392 185h10v13h-10zM392 209h10v13h-10zM414 185h10v13h-10zM414 209h10v13h-10zM436 185h10v13h-10zM436 209h10v13h-10zM458 185h10v13h-10zM458 209h10v13h-10zM480 185h10v13h-10zM480 209h10v13h-10zM538 202h10v13h-10zM538 226h10v13h-10zM560 202h10v13h-10zM560 226h10v13h-10zM582 202h10v13h-10zM582 226h10v13h-10zM788 223h10v13h-10zM810 223h10v13h-10zM832 223h10v13h-10zM854 223h10v13h-10zM916 190h10v13h-10zM916 214h10v13h-10zM938 190h10v13h-10zM938 214h10v13h-10zM960 190h10v13h-10zM960 214h10v13h-10zM982 190h10v13h-10zM982 214h10v13h-10zM1036 214h10v13h-10zM1058 214h10v13h-10zM1080 214h10v13h-10zM1132 228h10v13h-10zM1154 228h10v13h-10zM1176 228h10v13h-10z"/><path fill="var(--s2)" d="M68 262v-22h4v22z"/><circle cx="70" cy="232" r="15" fill="#6fbf97"/><path fill="var(--s2)" d="M248 262v-22h4v22z"/><circle cx="250" cy="232" r="15" fill="#6fbf97"/><path fill="var(--s2)" d="M428 262v-22h4v22z"/><circle cx="430" cy="232" r="15" fill="#6fbf97"/><path fill="var(--s2)" d="M638 262v-22h4v22z"/><circle cx="640" cy="232" r="15" fill="#6fbf97"/><path fill="var(--s2)" d="M818 262v-22h4v22z"/><circle cx="820" cy="232" r="15" fill="#6fbf97"/><path fill="var(--s2)" d="M1008 262v-22h4v22z"/><circle cx="1010" cy="232" r="15" fill="#6fbf97"/><path fill="var(--s2)" d="M1148 262v-22h4v22z"/><circle cx="1150" cy="232" r="15" fill="#6fbf97"/><rect y="262" width="1200" height="38" fill="var(--s3)"/><path stroke="#fff" stroke-width="3" stroke-dasharray="34 26" d="M0 283H1200"/></svg>`,
st:`<svg viewBox="0 0 1200 300" preserveAspectRatio="none"><path fill="var(--s3)" d="M90 60l2.80 7.19 7.19 2.80 -7.19 2.80 -2.80 7.19 -2.80 -7.19 -7.19 -2.80 7.19 -2.80zM230 123l1.96 5.04 5.04 1.96 -5.04 1.96 -1.96 5.04 -1.96 -5.04 -5.04 -1.96 5.04 -1.96zM380 41l2.52 6.47 6.47 2.52 -6.47 2.52 -2.52 6.47 -2.52 -6.47 -6.47 -2.52 6.47 -2.52zM520 98l3.36 8.64 8.64 3.36 -8.64 3.36 -3.36 8.64 -3.36 -8.64 -8.64 -3.36 8.64 -3.36zM680 53l1.96 5.04 5.04 1.96 -5.04 1.96 -1.96 5.04 -1.96 -5.04 -5.04 -1.96 5.04 -1.96zM790 131l2.52 6.47 6.47 2.52 -6.47 2.52 -2.52 6.47 -2.52 -6.47 -6.47 -2.52 6.47 -2.52zM1120 110l2.80 7.19 7.19 2.80 -7.19 2.80 -2.80 7.19 -2.80 -7.19 -7.19 -2.80 7.19 -2.80zM1050 23l1.96 5.04 5.04 1.96 -5.04 1.96 -1.96 5.04 -1.96 -5.04 -5.04 -1.96 5.04 -1.96z"/><path fill="var(--s3)" d="M945 38a52 58 0 1 0 38 96a46 50 0 0 1 -38 -96z"/><path fill="var(--s1)" d="M0 214q40-46 96-24q34-52 96-14q56-30 92 22q60-34 108 10q46-52 110-16q48-40 98 6q60-36 104 12q50-46 112-10q52-38 104 8q46-40 92-8q48-36 88 6q52-24 100 14V300H0z"/><path fill="var(--s2)" d="M0 262q52-44 112-14q46-46 112-8q60-36 118 10q54-44 120-8q54-42 118 4q62-40 122 6q58-42 124-4q56-38 120 4q58-34 116 2q66-34 138 6V300H0z"/></svg>`,
di:`<svg viewBox="0 0 1200 300" preserveAspectRatio="none"><path fill="var(--s1)" d="M0 180L200 90L400 200L620 70L860 190L1040 100L1200 170V300H0z"/><path fill="var(--s2)" d="M200 90L400 200L240 300H0V180zM620 70L860 190L700 300H470L400 200zM1040 100L1200 170V300H930L860 190z"/><path fill="var(--s3)" d="M0 300L240 236L470 300zM470 300L700 226L930 300zM930 300L1100 240L1200 300z"/></svg>`};
  /* Chamado pelo modo.js quando a empresa muda (data-lugar em <html>). */
  function cena() {
    if (!document.body) return;
    const k = raiz.dataset.lugar || '';
    if (document.body.dataset.cena === k) return;
    document.body.dataset.cena = k;
    document.querySelectorAll('.cena,.ondaMenu,#lugarTopo').forEach(x => x.remove());
    if (!CENAS[k]) return;
    const fundo = el('div', 'cena'), onda = el('div', 'ondaMenu'), topo = caixa(LUGARES[k], ''); topo.id = 'lugarTopo';
    for (const x of [fundo, onda]) { x.setAttribute('aria-hidden', 'true'); x.innerHTML = CENAS[k]; }
    document.body.prepend(fundo);
    const lado = document.getElementById('lado'), cab = document.querySelector('body>header');
    if (lado) lado.append(onda);
    if (cab) cab.append(topo);
    arrumar();
  }

  /* ---------- título em etiqueta, com a figura da tela e uma frase do que fazer ---------- */
  const TELAS = { inicio: 'prancheta', conf: 'lupa', comp: 'balanca', req: 'caixa', perdas: 'caixaferida', cad: 'etiquetas', itens: 'etiquetas', saldo: 'pergunta', config: 'engrenagem', ajuda: 'boia', sug: 'lampada' };
  function titulo(onde, tela, frase) {
    raiz.dataset.tela = tela;
    let tag = onde.querySelector('.tagTela');
    if (!tag) {
      const h = onde.querySelector('h1');
      if (!h || !TELAS[tela]) return;
      const sub = h.nextElementSibling && h.nextElementSibling.classList.contains('sub') ? h.nextElementSibling : null, tx = el('div', 'tagTexto');
      tag = el('div', 'tagTela'); h.before(tag); tx.append(h); if (sub) tx.append(sub);
      tag.append(caixa(TELAS[tela], 'tagFig'), tx); onde.append(caixa('prancheta', 'obLugar'));
    }
    const tx = tag.querySelector('.tagTexto'); let p = tx.querySelector('.sub');
    if (frase) { if (!p) { p = el('div', 'sub'); tx.append(p); } p.textContent = frase; }
    arrumar();
  }
  /* O objeto do lugar fica no alto, à direita, e some se encostar em qualquer coisa de clicar ou ler. */
  let vez = 0;
  function arrumar() { cancelAnimationFrame(vez); vez = requestAnimationFrame(colocar); colocar(); }
  function colocar() {
    const o = document.querySelector('.obLugar'), k = raiz.dataset.lugar;
    if (!o) return;
    o.hidden = !LUGARES[k];
    if (o.hidden) return;
    const i = o.firstChild, novo = 'objetos/' + LUGARES[k] + '.webp';
    if (i.getAttribute('src') !== novo) i.src = novo;
    const area = (o.closest('#pc') || o.closest('.miolo')), r = o.getBoundingClientRect();
    if (!area || !r.width) return;
    const bate = [...area.querySelectorAll('button,select,input,table,p,.tagTexto,a')].some(x => { if (o.contains(x)) return false; const q = x.getBoundingClientRect(); return q.width && q.left < r.right - 6 && q.right > r.left + 6 && q.top < r.bottom - 8 && q.bottom > r.top + 8; });
    o.style.visibility = bate ? 'hidden' : '';
  }
  addEventListener('resize', arrumar);
  if (document.body) cena(); else addEventListener('DOMContentLoaded', cena);
  addEventListener('DOMContentLoaded', cena);
  window.Pele = { caixa, produto, grupo, situacao, doProduto, doGrupo, cena, titulo, arrumar };
})();
