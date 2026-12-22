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

  /* Status das sugestões, na ordem do processo, com a cor de cada um (paleta do projeto). */
  const STATUS = [
    ['Recebida', '#0072B2'],
    ['Em análise', '#B8860B'],
    ['Em desenvolvimento', '#CC79A7'],
    ['Concluída', '#009E73'],
    ['Não será feita', '#6b6b6b']
  ];
  const corStatus = st => (STATUS.find(x => x[0] === st) || STATUS[0])[1];
  let filtroStatus = '';

  /* Administrador (quem desenvolve): vê as sugestões numeradas, muda o status e escreve o retorno. */
  function listaAdmin(raiz, topo) {
    const A = window.App;
    const nota = el('p', 'nota', 'Mude o status de uma sugestão na própria linha. A numeração segue a ordem de chegada e nunca muda.');
    const msg = el('p', 'nota', '');
    msg.setAttribute('role', 'status');
    const resumo = el('div', 'resumoSug');
    const tabela = el('table', 'tabelaSug');
    const cab = el('tr');
    ['Nº', 'Quando', 'Usuário', 'Aba', 'Sugestão', 'Status', 'Retorno do DEV'].forEach(t => cab.append(el('th', '', t)));
    tabela.append(el('thead'), el('tbody'));
    tabela.querySelector('thead').append(cab);
    raiz.replaceChildren(topo, nota, resumo, msg, tabela);

    if (!A.servidor()) { msg.className = 'erroCad'; msg.textContent = 'Conecte este computador ao Google em Configurações para ver as sugestões.'; return; }
    msg.textContent = 'Carregando sugestões…';
    let itens = [];
    const salvar = async (s, dados, aviso) => {
      aviso.textContent = 'Salvando…';
      try { await A.chamar('statusSugestao', Object.assign({ auth: A.auth(), numero: s.numero }, dados)); Object.assign(s, dados); aviso.textContent = 'Salvo'; pintarResumo(); }
      catch (err) { aviso.textContent = err.message; }
    };
    function pintarResumo() {
      const chip = (rotulo, valor, cor, n) => {
        const b = el('button', 'chipSug' + (filtroStatus === valor ? ' on' : ''));
        b.type = 'button';
        if (cor) { const d = el('span', 'dotSug'); d.style.background = cor; b.append(d); }
        b.append(rotulo + ' ', el('b', '', String(n)));
        b.onclick = () => { filtroStatus = valor; pintarResumo(); pintarLinhas(); };
        return b;
      };
      resumo.replaceChildren(chip('Todas', '', '', itens.length),
        ...STATUS.map(([st, cor]) => chip(st, st, cor, itens.filter(s => (s.status || 'Recebida') === st).length)));
    }
    function pintarLinhas() {
      const corpo = tabela.querySelector('tbody');
      const vis = itens.filter(s => !filtroStatus || (s.status || 'Recebida') === filtroStatus);
      corpo.replaceChildren(...vis.map(s => {
        const linha = el('tr');
        const aviso = el('small', 'avisoSug', '');
        const tdSt = el('td');
        if (s.numero) {
          const sel = el('select', 'pilSug');
          sel.setAttribute('aria-label', 'Status da sugestão nº ' + s.numero);
          sel.replaceChildren(...STATUS.map(([st]) => { const o = el('option', '', st); o.value = st; return o; }));
          sel.value = s.status || 'Recebida';
          sel.style.background = corStatus(sel.value);
          sel.onchange = () => { sel.style.background = corStatus(sel.value); salvar(s, { status: sel.value }, aviso); };
          tdSt.append(sel, aviso);
        } else tdSt.textContent = '—';
        /* Retorno do DEV fechado (só leitura); o lápis abre para editar, com Salvar e Cancelar. */
        const tdRet = el('td', 'retSug');
        if (s.numero) {
          const fechado = () => {
            const txt = el('span', s.retorno ? 'retTxt' : 'retTxt vazio', s.retorno || 'Sem retorno');
            const lapis = el('button', 'lapisSug', '✎');
            lapis.type = 'button'; lapis.title = 'Editar retorno';
            lapis.setAttribute('aria-label', 'Editar retorno do DEV da sugestão nº ' + s.numero);
            lapis.onclick = aberto;
            tdRet.replaceChildren(txt, lapis);
          };
          const aberto = () => {
            const ret = el('textarea');
            ret.rows = 3; ret.maxLength = 2000; ret.value = s.retorno || '';
            ret.setAttribute('aria-label', 'Retorno do DEV da sugestão nº ' + s.numero);
            const ok = el('button', 'btn p', 'Salvar'), nao = el('button', 'btn', 'Cancelar');
            ok.type = nao.type = 'button';
            nao.onclick = fechado;
            ok.onclick = async () => { ok.disabled = nao.disabled = true; await salvar(s, { retorno: ret.value.trim() }, aviso); fechado(); };
            const bts = el('div', 'retBts'); bts.append(ok, nao);
            tdRet.replaceChildren(ret, bts);
            ret.focus();
          };
          fechado();
        }
        linha.append(el('td', 'numSug', s.numero ? '#' + s.numero : '—'), el('td', '', s.quando), el('td', '', s.usuario), el('td', '', s.aba), el('td', 'textoSug', s.texto), tdSt, tdRet);
        return linha;
      }));
      msg.textContent = itens.length ? (vis.length ? '' : 'Nenhuma sugestão com esse status.') : 'Nenhuma sugestão recebida ainda.';
    }
    A.chamar('sugestoes', { auth: A.auth() }).then(r => {
      itens = r.sugestoes || [];
      if (itens.length && !itens[0].numero) { nota.className = 'erroCad'; nota.textContent = 'Falta atualizar o script do Google (Sugestoes.gs) para numerar e mudar o status.'; }
      pintarResumo(); pintarLinhas();
    }).catch(err => { msg.className = 'erroCad'; msg.textContent = err.message; });
  }

  /* Equipe: a lista das sugestões que a própria pessoa já mandou, só para ler.
     O status e o Retorno do DEV são escritos pelo administrador, na lista dele. */
  function minhasSugestoes() {
    const A = window.App;
    const caixa = el('section', 'minhasSug');
    const titulo = el('h2', 'guiaTitulo', 'Minhas sugestões');
    const nota = el('p', 'nota', 'As que você já mandou, da mais nova para a mais antiga. O status e o retorno são escritos por quem desenvolve o app.');
    const msg = el('p', 'nota', '');
    msg.setAttribute('role', 'status');
    const tabela = el('table', 'tabelaSug');
    const cab = el('tr');
    ['Nº', 'Quando', 'Aba', 'Sugestão', 'Status', 'Retorno do DEV'].forEach(t => cab.append(el('th', '', t)));
    const cabeca = el('thead'); cabeca.append(cab);
    const corpo = el('tbody');
    tabela.append(cabeca, corpo);
    tabela.hidden = true;
    caixa.append(titulo, nota, msg, tabela);

    const pintar = itens => {
      corpo.replaceChildren(...itens.map(s => {
        const linha = el('tr');
        const pil = el('span', 'pilVer', s.status || 'Recebida');
        pil.style.background = corStatus(s.status || 'Recebida');
        const tdSt = el('td'); tdSt.append(pil);
        const tdRet = el('td', 'retSug');
        tdRet.append(el('span', s.retorno ? 'retTxt' : 'retTxt vazio', s.retorno || 'Sem retorno ainda'));
        linha.append(el('td', 'numSug', s.numero ? '#' + s.numero : '—'), el('td', '', s.quando || ''),
          el('td', '', s.aba || ''), el('td', 'textoSug', s.texto || ''), tdSt, tdRet);
        return linha;
      }));
      tabela.hidden = !itens.length;
    };

    caixa.recarregar = async () => {
      if (!A.servidor()) { msg.textContent = 'Conecte este computador ao Google em Configurações para ver as suas sugestões.'; tabela.hidden = true; return; }
      msg.textContent = 'Carregando as suas sugestões…';
      try {
        const r = await A.chamar('sugestoes', { auth: A.auth() });
        const minhas = (r.sugestoes || []).filter(s => s && s.usuario === A.usuario())
          .sort((a, b) => (Number(b.numero) || 0) - (Number(a.numero) || 0));
        pintar(minhas);
        msg.textContent = minhas.length ? '' : 'Você ainda não mandou nenhuma sugestão.';
      } catch (err) {
        /* Servidor que só responde ao administrador não é erro de quem está usando: aviso discreto e sem tabela. */
        tabela.hidden = true;
        msg.textContent = 'Não foi possível mostrar as suas sugestões agora.';
      }
    };
    return caixa;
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
        const r = await A.chamar('sugestao', { auth: A.auth(), aba: selAba.value, abaTexto: (ABAS.find(x => x[0] === selAba.value) || [])[1] || '', texto: valor });
        texto.value = '';
        msg.className = 'okSug'; msg.textContent = r && r.numero ? 'Sugestão nº ' + r.numero + ' enviada, com status “Recebida”. Obrigado!' : 'Sugestão enviada. Obrigado!';
        lista.recarregar();
      } catch (err) {
        msg.className = 'erroCad'; msg.textContent = err.message;
      }
      enviar.disabled = false;
    };

    const lista = minhasSugestoes();
    raiz.replaceChildren(topo, intro, form, lista);
    lista.recarregar();
  };
})();
