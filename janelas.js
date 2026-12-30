/* O padrão das janelas (24/12/2026): toda janela que abre ganha o topo azul, com ícone, título e ×, sem cada tela
   precisar montar o seu. O × faz o que o botão Cancelar ou Fechar da janela já fazia, e esse botão some.
   Vale nas duas páginas (index.html e tratamento.html). O desenho está em janelas.css. */
(function () {
  'use strict';
  const ICONES = { lista: 'M8 5h8v3H8zM6 6H5v15h14V6h-1M9 13h6M9 17h4', enviar: 'M4 12l16-8-6 16-3-7z', estrela: 'M12 4l2.5 5 5.5.8-4 3.9 1 5.5-5-2.6-5 2.6 1-5.5-4-3.9 5.5-.8z',
    sino: 'M6 17V11a6 6 0 0 1 12 0v6l1.5 2h-15zM10 21h4', mover: 'M4 12h16M14 6l6 6-6 6', calendario: 'M5 6h14v14H5zM5 10h14M9 3v4M15 3v4', pessoa: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20c1-4 4-6 8-6s7 2 8 6',
    lapis: 'M4 20l1-4L16 5l3 3L8 19z', nuvem: 'M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 9a4.5 4.5 0 0 0 1 9z', planilha: 'M4 5h16v14H4zM4 10h16M10 5v14', paleta: 'M12 4a8 8 0 1 0 0 16c1.500 0 1.500-1.200 1-2s0-2 1.500-2H17a3 3 0 0 0 3-3c0-5-3.600-9-8-9zM8 10h.01M12 8h.01M16 10h.01', ajuda: 'M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2M12 18h.01', menu: 'M4 7h16M4 12h16M4 17h16', alerta: 'M12 4l9 16H3zM12 10v4M12 17h.01' };
  ICONES.elo = 'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1';
  const QUAL = { dNova: 'lista', dApar: 'paleta', dFim: 'enviar', dNov: 'estrela', dMover: 'mover', dTirar: 'mover', dCopiar: 'mover', dAdm: 'pessoa', dServ: 'nuvem', dSb: 'nuvem', dItens: 'lapis', dImp: 'planilha', dAjuda: 'ajuda', dMenu: 'menu',
    dPla: 'planilha', dAlm: 'planilha', dMot: 'planilha', dRel: 'planilha', dRelDia: 'calendario', dProx: 'lista', dEnc: 'alerta', dMRes: 'planilha' };
  /* Entrada, aviso de versão, tela cheia de comparação e foto têm desenho próprio. */
  const FORA = '#dUser,#dVersao,#dComp,.dFoto,[data-sem-topo]';
  const X = 'M6 6l12 12M18 6L6 18';
  const svg = d => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>';
  const fecha = b => b.hasAttribute('data-fechar') || /^(Cancelar|Fechar|Ficar nesta)$/.test(b.textContent.trim());

  function montar(d) {
    if (d.classList.contains('janela') || d.matches(FORA)) return;
    const titulo = d.querySelector('h3');
    if (!titulo) return;
    d.classList.add('janela');
    let topo = titulo.closest('.topo');
    if (!topo || topo.parentNode !== d) { const novo = document.createElement('div'); novo.className = 'topo'; novo.append(...(topo ? [...topo.childNodes] : [titulo])); if (topo) topo.remove(); topo = novo; d.prepend(topo); }
    if (!d.hasAttribute('aria-labelledby')) { if (!titulo.id) titulo.id = 'tJ' + Math.random().toString(36).slice(2, 8); d.setAttribute('aria-labelledby', titulo.id); }
    const ic = document.createElement('span');
    ic.className = 'iconeJ'; ic.innerHTML = svg(ICONES[d.dataset.icone] || ICONES[QUAL[d.id]] || ICONES.lista);
    titulo.before(ic);
    /* A janela que já tem o seu × continua com ele. */
    if (!topo.querySelector('.ic[aria-label="Fechar"],.ic[aria-label="Voltar"]')) {
      const x = document.createElement('button');
      x.type = 'button'; x.className = 'xJ'; x.title = 'Fechar'; x.setAttribute('aria-label', 'Fechar'); x.innerHTML = svg(X);
      const velho = [...d.querySelectorAll('button')].filter(fecha).pop();
      if (velho) velho.classList.add('foraJ');
      /* Botão desligado (gravando na planilha) continua sem fechar. */
      x.onclick = () => velho && velho.isConnected ? velho.click() : d.close();
      topo.append(x);
    }
    /* Os botões do pé ocupam a largura; o principal fica com a cor. */
    const p = [...d.querySelectorAll('button.p')].pop(), pe = p && p.parentNode;
    if (pe && pe !== d && pe !== topo && pe.tagName !== 'FORM' && [...pe.children].every(c => c.tagName === 'BUTTON')) pe.classList.add('peJ');
    /* A conexão com o banco tem textos longos: continua com caixinhas. */
    if (d.id !== 'dSb') d.querySelectorAll('fieldset,.diasSemana').forEach(f => { if (!f.querySelector('input:not([type=checkbox]),select,textarea')) f.classList.add('marcasJ'); });
  }

  /* Lista de escolha curta vira botões. O <select> continua ali, escondido, e é ele que o resto do app lê e muda. */
  function emBotoes(s) {
    if (!s || s.dataset.botoes) return;
    s.dataset.botoes = '1';
    const cx = document.createElement('div'); cx.className = 'botoesJ'; cx.setAttribute('role', 'group');
    const nome = s.getAttribute('aria-label') || (s.parentNode.firstChild.nodeType === 3 ? s.parentNode.firstChild.textContent.trim() : '');
    if (nome) cx.setAttribute('aria-label', nome);
    const pintar = () => {
      const muitos = s.options.length > 14 || s.disabled;
      s.hidden = !muitos; cx.hidden = muitos;
      if (muitos) return;
      cx.replaceChildren(...[...s.options].map(o => {
        const b = document.createElement('button'); b.type = 'button'; b.textContent = o.textContent; b.setAttribute('aria-pressed', o.value === s.value);
        /* Dentro de um <label>, o toque chegaria também ao campo escondido. */
        b.onclick = e => { e.preventDefault(); if (o.value === s.value) return; s.value = o.value; s.dispatchEvent(new Event('change', { bubbles: true })); pintar(); };
        return b;
      }));
    };
    s.after(cx);
    new MutationObserver(pintar).observe(s, { childList: true, attributes: true, attributeFilter: ['disabled'] });
    pintar();
    return pintar;
  }

  const abrir = HTMLDialogElement.prototype.showModal;
  HTMLDialogElement.prototype.showModal = function () {
    try { montar(this); this.querySelectorAll('select[data-em-botoes]').forEach(s => { s.pintarBotoes = s.pintarBotoes || emBotoes(s); if (s.pintarBotoes) s.pintarBotoes(); }); } catch (e) { console.error(e); /* a janela abre mesmo sem o topo */ }
    return abrir.apply(this, arguments);
  };
  window.Janelas = { montar, emBotoes };
})();
