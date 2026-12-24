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
    ['perdas', 'Perdas'],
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

  /* ---- Foto da tela (sugestão nº 20) ----
     A imagem vai para o espaço "sugestoes" do Supabase, nunca para a planilha do Google: não cabe
     lá e são dados da operação. Por isso o campo só aparece onde o aparelho já usa o banco novo. */
  const podeFoto = () => !!(window.Supa && window.Supa.passe() && window.Virada && window.Virada.cuidaDe('sugestao'));

  /* Print de celular tem 1 a 3 MB; encolher antes evita envio travado no 4G. */
  function encolher(arq) {
    return new Promise((pronto, falhou) => {
      const img = new Image(), url = URL.createObjectURL(arq);
      img.onload = () => {
        const max = 1080, e = Math.min(1, max / Math.max(img.width, img.height));
        const cv = document.createElement('canvas');
        cv.width = Math.round(img.width * e); cv.height = Math.round(img.height * e);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(url);
        cv.toBlob(b => b ? pronto(b) : falhou(new Error('Não consegui preparar a imagem.')), 'image/jpeg', 0.72);
      };
      img.onerror = () => { URL.revokeObjectURL(url); falhou(new Error('Não consegui ler essa imagem.')); };
      img.src = url;
    });
  }

  /* O espaço é privado: o link para ver vence em uma hora e é pedido na hora do clique. */
  function verFoto(caminho) {
    const b = el('button', 'liga fotoSug', '🖼 ver foto');
    b.type = 'button';
    b.onclick = async () => {
      b.disabled = true; const antes = b.textContent; b.textContent = 'abrindo…';
      try {
        const url = await window.Supa.linkFoto(caminho);
        const d = el('dialog', 'dFoto'), img = el('img'), fechar = el('button', 'btn', 'Fechar');
        img.src = url; img.alt = 'Foto da tela enviada com a sugestão';
        fechar.type = 'button'; fechar.onclick = () => d.close();
        d.addEventListener('close', () => d.remove());
        d.addEventListener('click', ev => { if (ev.target === d) d.close(); });
        d.append(img, fechar); document.body.append(d); d.showModal();
      } catch (e) { alert('Não consegui abrir a foto: ' + e.message); }
      b.disabled = false; b.textContent = antes;
    };
    return b;
  }

  /* ---- Uma ficha por sugestão ----
     Antes era uma tabela. O "Retorno do DEV", que costuma ser longo, ficava espremido numa coluna
     estreita: cada linha virava uma torre de texto com meia tela vazia ao lado. Agora cada sugestão
     é uma ficha de largura inteira — cabeçalho, o texto, e o retorno num bloco abaixo, encurtado em
     três linhas com "ver tudo". A barra colorida da esquerda mostra o status de longe. */
  function blocoRetorno(s, editavel, salvar, aviso) {
    const caixa = el('div', 'retSug');
    const cab = el('div', 'retCab', 'Retorno do DEV');
    const lapis = el('button', 'lapisSug', '✎');
    lapis.type = 'button'; lapis.title = 'Editar retorno';
    lapis.setAttribute('aria-label', 'Editar retorno do DEV da sugestão nº ' + s.numero);
    if (editavel) cab.append(lapis);
    const fechado = () => {
      lapis.hidden = false;
      const txt = el('div', s.retorno ? 'retTxt' : 'retTxt semRet', s.retorno || (editavel ? 'Sem retorno' : 'Sem retorno ainda'));
      const mais = el('button', 'maisSug', 'ver tudo');
      mais.type = 'button';
      mais.onclick = () => { mais.textContent = txt.classList.toggle('aberto') ? 'ver menos' : 'ver tudo'; };
      caixa.replaceChildren(cab, txt, mais);
      /* O "ver tudo" só faz sentido quando o texto não coube nas três linhas. */
      requestAnimationFrame(() => { if (txt.scrollHeight <= txt.clientHeight + 2) mais.remove(); });
    };
    const aberto = () => {
      lapis.hidden = true;
      const ret = el('textarea');
      ret.rows = 4; ret.maxLength = 2000; ret.value = s.retorno || '';
      ret.setAttribute('aria-label', 'Retorno do DEV da sugestão nº ' + s.numero);
      const ok = el('button', 'btn p', 'Salvar'), nao = el('button', 'btn', 'Cancelar');
      ok.type = nao.type = 'button';
      nao.onclick = fechado;
      ok.onclick = async () => { ok.disabled = nao.disabled = true; await salvar({ retorno: ret.value.trim() }, aviso); fechado(); };
      const bts = el('div', 'retBts'); bts.append(ok, nao, aviso);
      caixa.replaceChildren(cab, ret, bts);
      ret.focus();
    };
    lapis.onclick = aberto;
    fechado();
    return caixa;
  }

  /* Monta a ficha inteira. admin: muda o status na própria ficha e escreve o retorno. */
  function ficha(s, admin, salvar) {
    const art = el('article', 'fichaSug');
    const st = s.status || 'Recebida';
    art.style.borderLeftColor = corStatus(st);
    const aviso = el('small', 'avisoSug', '');
    const cab = el('div', 'cabSug');
    cab.append(el('span', 'numSug', s.numero ? '#' + s.numero : '—'));
    if (s.aba) cab.append(el('span', 'abaSug', s.aba));
    cab.append(el('span', 'metaSug', [admin ? s.usuario : '', s.quando].filter(Boolean).join(' · ')));
    if (admin && s.numero) {
      const sel = el('select', 'pilSug');
      sel.setAttribute('aria-label', 'Status da sugestão nº ' + s.numero);
      sel.replaceChildren(...STATUS.map(([t]) => { const o = el('option', '', t); o.value = t; return o; }));
      sel.value = st;
      sel.style.background = corStatus(sel.value);
      sel.onchange = () => { sel.style.background = corStatus(sel.value); art.style.borderLeftColor = corStatus(sel.value); salvar({ status: sel.value }, aviso); };
      cab.append(sel, aviso);
    } else {
      const pil = el('span', 'pilVer', st);
      pil.style.background = corStatus(st);
      cab.append(pil);
    }
    const texto = el('p', 'textoSug', s.texto || '');
    art.append(cab, texto);
    if (s.foto && window.Supa && window.Supa.linkFoto) art.append(verFoto(s.foto));
    if (s.numero || !admin) art.append(blocoRetorno(s, admin && !!s.numero, salvar, aviso));
    return art;
  }

  /* Administrador (quem desenvolve): vê as sugestões numeradas, muda o status e escreve o retorno. */
  function listaAdmin(raiz, topo) {
    const A = window.App;
    const nota = el('p', 'nota', 'Mude o status de uma sugestão na própria ficha. A numeração segue a ordem de chegada e nunca muda.');
    const msg = el('p', 'nota', '');
    msg.setAttribute('role', 'status');
    const resumo = el('div', 'resumoSug');
    const lista = el('div', 'listaSug');
    raiz.replaceChildren(topo, nota, resumo, msg, lista);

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
      const vis = itens.filter(s => !filtroStatus || (s.status || 'Recebida') === filtroStatus);
      lista.replaceChildren(...vis.map(s => ficha(s, true, (dados, aviso) => salvar(s, dados, aviso))));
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
    const lista = el('div', 'listaSug');
    caixa.append(titulo, nota, msg, lista);

    /* Mesmas fichas da lista do administrador, só para ler: sem trocar status e sem o lápis. */
    const pintar = itens => lista.replaceChildren(...itens.map(s => ficha(s, false)));

    caixa.recarregar = async () => {
      if (!A.servidor()) { msg.textContent = 'Conecte este computador ao Google em Configurações para ver as suas sugestões.'; lista.replaceChildren(); return; }
      msg.textContent = 'Carregando as suas sugestões…';
      try {
        const r = await A.chamar('sugestoes', { auth: A.auth() });
        const minhas = (r.sugestoes || []).filter(s => s && s.usuario === A.usuario())
          .sort((a, b) => (Number(b.numero) || 0) - (Number(a.numero) || 0));
        pintar(minhas);
        msg.textContent = minhas.length ? '' : 'Você ainda não mandou nenhuma sugestão.';
      } catch (err) {
        /* Servidor que só responde ao administrador não é erro de quem está usando: aviso discreto e sem tabela. */
        lista.replaceChildren();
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
    const intro = el('p', 'nota', 'Viu algo que podia ficar melhor numa tela, tem uma ideia, ou algo deu errado? Escreva aqui — vai direto para quem desenvolve o app.');

    const form = el('form', 'sugForm');

    /* Sugestão nº 20: o mesmo formulário serve para relatar problema. O que muda é o rótulo,
       a ficha técnica que vai junto (versão, aparelho, navegador) e o campo da foto. */
    const rotuloTipo = el('label', 'campoCad', 'O que você quer mandar?');
    const selTipo = el('select');
    selTipo.replaceChildren(...[['sugestao', 'Uma ideia ou sugestão'], ['problema', 'Um problema no app']]
      .map(([v, t]) => { const o = el('option', '', t); o.value = v; return o; }));
    rotuloTipo.append(selTipo);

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

    /* Foto da tela: só aparece em "problema", e só onde o aparelho já usa o banco novo —
       a imagem vai para o Supabase, nunca para a planilha do Google. */
    const rotuloFoto = el('label', 'campoCad', 'Foto da tela (opcional)');
    const arqFoto = el('input'); arqFoto.type = 'file'; arqFoto.accept = 'image/*';
    const avisoFoto = el('small', 'nota', 'Tire o print no aparelho e escolha aqui. Mando encolhida, para não travar na internet do salão.');
    rotuloFoto.append(arqFoto, avisoFoto);
    const semFoto = el('p', 'nota', 'Para anexar a foto, este aparelho precisa estar no banco novo (Configurações › Conectar ao Supabase). Sem ela, o relato vai do mesmo jeito.');

    const msg = el('p', 'nota', '');
    msg.setAttribute('role', 'status');
    const enviar = el('button', 'btn p', 'Enviar sugestão');
    enviar.type = 'submit';
    const acoes = el('div', 'acoesSug');
    acoes.append(enviar);

    /* Versão, sistema e navegador vão junto no relato de problema: costuma ajudar mais que o print. */
    const fichaTecnica = () => {
      const v = ((document.querySelector('.versao') || {}).textContent || '').trim();
      const ua = navigator.userAgent;
      const sis = /Android/.test(ua) ? 'Android' : /iPhone|iPad|iPod/.test(ua) ? 'iPhone ou iPad' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'Mac' : '';
      const nav = (ua.match(/(Edg|Chrome|Firefox|Safari)\/[\d.]+/) || [''])[0].replace('Edg', 'Edge');
      return '— ' + [v, sis, nav].filter(Boolean).join(' · ');
    };
    function trocarTipo() {
      const problema = selTipo.value === 'problema';
      rotuloTexto.firstChild.textContent = problema ? 'O que aconteceu?' : 'O que você sugere?';
      texto.placeholder = problema ? 'Conte o que você fez, o que esperava e o que apareceu…' : 'Descreva a sugestão ou a ideia que você teve…';
      rotuloAba.firstChild.textContent = problema ? 'Em qual aba aconteceu?' : 'Sobre qual aba é a sugestão?';
      enviar.textContent = problema ? 'Enviar o problema' : 'Enviar sugestão';
      rotuloFoto.hidden = !problema || !podeFoto();
      semFoto.hidden = !problema || podeFoto();
      if (!problema) arqFoto.value = '';
    }
    selTipo.onchange = trocarTipo;

    form.append(rotuloTipo, rotuloAba, rotuloTexto, rotuloFoto, semFoto, msg, acoes);
    trocarTipo();

    form.onsubmit = async e => {
      e.preventDefault();
      const valor = texto.value.trim();
      if (!valor) { msg.className = 'erroCad'; msg.textContent = 'Escreva a sugestão antes de enviar.'; return texto.focus(); }
      if (!A.servidor()) { msg.className = 'erroCad'; msg.textContent = 'Conecte este computador ao Google em Configurações antes de enviar.'; return; }
      enviar.disabled = true;
      msg.className = 'nota'; msg.textContent = 'Enviando…';
      try {
        const problema = selTipo.value === 'problema';
        let foto = '';
        if (problema && arqFoto.files && arqFoto.files[0] && podeFoto()) {
          msg.textContent = 'Preparando a foto…';
          const b = await encolher(arqFoto.files[0]);
          foto = 'fotos/' + new Date().toISOString().slice(0, 7) + '/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.jpg';
          msg.textContent = 'Enviando a foto…';
          await window.Supa.subirFoto(foto, b);
        }
        msg.textContent = 'Enviando…';
        const corpo = (problema ? '[Problema] ' + valor + '\n\n' + fichaTecnica() : valor);
        const r = await A.chamar('sugestao', { auth: A.auth(), aba: selAba.value, abaTexto: (ABAS.find(x => x[0] === selAba.value) || [])[1] || '', texto: corpo, foto: foto });
        texto.value = ''; arqFoto.value = '';
        msg.className = 'okSug'; msg.textContent = r && r.numero ? 'Enviado com o nº ' + r.numero + ', com status “Recebida”. Obrigado!' : 'Enviado. Obrigado!';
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
