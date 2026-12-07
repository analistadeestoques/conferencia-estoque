/* Tela "Sugestões ao DEV" (computador). Qualquer usuário identificado pode mandar uma sugestão sobre
   qualquer aba do app; o texto vai para o script do Google, que grava numa planilha própria.
   Veja o trecho do script em claude/script-google-sugestoes.md (no Projeto). */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };

  /* Mapeia a página atual (ou a última visitada) para a opção já selecionada no campo "Sobre qual aba". */
  const MAPA_PAGINA = { contar: 'inicio', saldo: 'inicio', itens: 'cad' };
  const ABAS = [
    ['inicio', 'Início'],
    ['cad', 'Cadastros'],
    ['req', 'Requisição'],
    ['conf', 'Conferência (Conferir, Ajustar, Finalizar)'],
    ['comp', 'Comparar setores'],
    ['config', 'Configurações'],
    ['ajuda', 'Ajuda'],
    ['celular', 'Celular ou tablet (tela de contagem)'],
    ['geral', 'Aplicativo em geral']
  ];

  /* Administrador (quem desenvolve): vê as sugestões recebidas, sem formulário. */
  function listaAdmin(raiz, topo) {
    const A = window.App;
    const msg = el('p', 'nota', '');
    msg.setAttribute('role', 'status');
    const tabela = el('table', 'tabelaSug');
    const cab = el('tr');
    ['Quando', 'Usuário', 'Aba', 'Sugestão'].forEach(t => cab.append(el('th', '', t)));
    tabela.append(el('thead'), el('tbody'));
    tabela.querySelector('thead').append(cab);
    raiz.replaceChildren(topo, msg, tabela);

    if (!A.servidor()) { msg.className = 'erroCad'; msg.textContent = 'Conecte este computador ao Google em Configurações para ver as sugestões.'; return; }
    msg.textContent = 'Carregando sugestões…';
    A.chamar('sugestoes', { auth: A.auth() }).then(r => {
      const itens = r.sugestoes || [];
      msg.textContent = itens.length ? '' : 'Nenhuma sugestão recebida ainda.';
      const corpo = tabela.querySelector('tbody');
      itens.forEach(s => {
        const linha = el('tr');
        linha.append(el('td', '', s.quando), el('td', '', s.usuario), el('td', '', s.aba), el('td', 'textoSug', s.texto));
        corpo.append(linha);
      });
    }).catch(err => { msg.className = 'erroCad'; msg.textContent = err.message; });
  }

  if (window.PC) window.PC.telas.sug = raiz => {
    const A = window.App, P = window.PC;
    const topo = el('div', 'topoPc');
    topo.append(el('h1', '', 'Sugestões ao DEV'));
    if (A.souAdmin()) return listaAdmin(raiz, topo);
    const intro = el('p', 'nota', 'Viu algo que podia ficar melhor numa tela, ou tem uma ideia? Escreva aqui — a sugestão vai direto para quem desenvolve o app.');

    const form = el('form', 'sugForm');

    const rotuloAba = el('label', 'campoCad', 'Sobre qual aba é a sugestão?');
    const selAba = el('select');
    selAba.replaceChildren(...ABAS.map(([v, t]) => { const o = el('option', '', t); o.value = v; return o; }));
    const atual = MAPA_PAGINA[P.pagina()] || P.pagina();
    const aba = MAPA_PAGINA[P.ultimaAba()] || P.ultimaAba();
    const pre = ABAS.some(([v]) => v === atual) ? atual : (ABAS.some(([v]) => v === aba) ? aba : 'geral');
    selAba.value = pre;
    rotuloAba.append(selAba);

    const rotuloTexto = el('label', 'campoCad', 'O que você sugere?');
    const texto = el('textarea');
    texto.placeholder = 'Descreva a sugestão, o problema que você viu ou a ideia que teve…';
    texto.setAttribute('aria-label', 'Sugestão');
    texto.maxLength = 2000;
    rotuloTexto.append(texto);

    const msg = el('p', 'nota', '');
    msg.setAttribute('role', 'status');
    const enviar = el('button', 'btn p', 'Enviar sugestão');
    enviar.type = 'submit';
    const acoes = el('div', 'acoesSug');
    acoes.append(enviar);

    form.append(rotuloAba, rotuloTexto, msg, acoes);

    form.onsubmit = async e => {
      e.preventDefault();
      const valor = texto.value.trim();
      if (!valor) { msg.className = 'erroCad'; msg.textContent = 'Escreva a sugestão antes de enviar.'; return texto.focus(); }
      if (!A.servidor()) { msg.className = 'erroCad'; msg.textContent = 'Conecte este computador ao Google em Configurações antes de enviar.'; return; }
      enviar.disabled = true;
      msg.className = 'nota'; msg.textContent = 'Enviando…';
      try {
        await A.chamar('sugestao', { auth: A.auth(), aba: selAba.value, abaTexto: (ABAS.find(x => x[0] === selAba.value) || [])[1] || '', texto: valor });
        texto.value = '';
        msg.className = 'okSug'; msg.textContent = 'Sugestão enviada. Obrigado!';
      } catch (err) {
        msg.className = 'erroCad'; msg.textContent = err.message;
      }
      enviar.disabled = false;
    };

    raiz.replaceChildren(topo, intro, form);
  };
})();
