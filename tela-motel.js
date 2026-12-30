/* Telas da conferência por apartamento. */
(function () {
  'use strict';
  const A = window.App, C = window.Core, M = window.Motel;
  const $ = id => document.getElementById(id);
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
  const botao = (txt, cls, fazer) => { const b = el('button', cls, txt); b.type = 'button'; b.onclick = fazer; return b; };
  const num = M.numero, noCelular = () => matchMedia('(pointer: coarse)').matches;
  const motel = () => (A.estado().motel || {})[M.chave(A.emp())];
  const dia = d => d.split('-').reverse().join('/');
  let aberto = null, rascunho = {}; /* aberto: apartamento marcando o que falta, ou null (a lista) */

  /* ---------- importar a planilha ---------- */
  $('mMotel').onclick = () => { $('dMenu').close(); $('oFile').value = ''; $('oFile').click(); };
  $('oFile').onchange = async () => {
    const f = $('oFile').files[0];
    if (!f) return;
    try {
      const p = M.lerPlanilha(await window.lerXlsx(await f.arrayBuffer()));
      const alvo = A.estado().empresas.find(e => C.norm(e.nome) === C.norm(p.titulo)) || A.emp();
      if (!confirm('Importar para “' + alvo.nome + '”?\n\n' + p.aptos + ' apartamentos\n' + p.itens.length + ' produtos, ' + p.itens.filter(i => i.kit).length + ' no kit do apartamento')) return;
      const r = M.aplicarPlanilha(A.estado(), alvo.id, p);
      A.abrirEmpresa(alvo.id);
      alert('Pronto. “' + r.empresa + '” tem agora o botão “Conferir apartamentos”.');
    } catch (e) { alert('Não foi possível importar. ' + e.message); }
  };

  /* ---------- conferência ---------- */
  const conf = () => motel().conf;
  function comecar() { const m = motel(); m.conf = M.novaConf(''); aberto = null; A.salvar(); }
  function marcar(n, dif, pulado) {
    const c = conf();
    if (!c.data) c.data = A.hoje();
    M.marcar(motel(), c, n, dif, A.usuario(), A.hoje() + ' ' + A.agora(), pulado);
    delete c.enviada;
    A.salvar();
  }
  function abrirApto(n) {
    aberto = n;
    const a = n !== null && conf().apt[n];
    rascunho = a ? Object.assign({}, a.dif) : {};
    desenhar();
    window.scrollTo(0, 0);
  }
  /* Volta para a lista sem perder o ponto da rolagem. */
  function voltar() { const onde = rolagem; abrirApto(null); window.scrollTo(0, onde); }
  let rolagem = 0;
  /* Os apartamentos abrem embaixo do topo, no lugar da lista de itens. O topo continua (com a caixa de
     trocar conferência); só saem dele os controles da lista de itens (busca, filtros, progresso). */
  function mostrarTela(mostra) {
    document.body.classList.toggle('comAptos', mostra);
    $('lista').hidden = mostra;
    $('dMotel').hidden = !mostra;
    if (A.pintarTopo) A.pintarTopo();
    if (mostra) window.scrollTo(0, 0);
  }
  const fechar = () => { if (!$('dMotel').hidden) { $('oMsg').textContent = ''; mostrarTela(false); } };
  const oQueMudou = (m, a) => Object.entries(a.dif).map(([cod, d]) => (d < 0 ? 'falta ' + -d : 'sobra ' + d) + ' ' + ((m.itens.find(i => i.cod === cod) || {}).nome || cod)).join(', ');
  function desenhar() {
    const m = motel(), c = conf(), feitos = M.marcados(m, c), lista = aberto === null;
    const pulados = Object.values(c.apt).filter(a => a.pulado).length;
    $('oTitulo').textContent = lista ? 'Apartamentos' : 'Apto ' + num(aberto);
    $('oStat').textContent = lista ? A.emp().nome + ' · PDV · ' + feitos + ' de ' + m.aptos + (pulados ? ' · ' + pulados + (pulados === 1 ? ' não conferido' : ' não conferidos') : '') + (c.enviada ? ' · enviada' : '') + (c.data && c.data !== A.hoje() ? ' · iniciada em ' + dia(c.data) : '')
      : 'Marque o que está faltando (−) ou sobrando (+)';
    $('oAptos').hidden = !lista; $('oPainel').hidden = lista;
    $('oFim').hidden = !lista; $('oFim').disabled = feitos < m.aptos;
    $('oFim').textContent = noCelular() ? 'Enviar para o computador' : 'Finalizar conferência';
    $('oRes').hidden = !lista || noCelular() || !A.podeVerResultado();
    $('oNova').hidden = !lista || (noCelular() && !(c.data && c.data !== A.hoje()));
    $('oAptos').replaceChildren(...(lista ? Array.from({ length: m.aptos }, (_, i) => {
      const n = i + 1, a = c.apt[n], pul = !!a && !!a.pulado, inc = !!a && !pul && Object.keys(a.dif).length > 0;
      const lin = el('div', 'apto'), nome = el('span', '', 'Apto ' + num(n));
      if (inc) nome.append(el('small', '', oQueMudou(m, a)));
      const ok = botao('✔ OK', a && !inc && !pul ? 'ok' : '', () => { marcar(n, {}); desenhar(); });
      const falta = botao('Incompleto', inc ? 'inc' : '', () => { rolagem = window.scrollY; abrirApto(n); });
      const nao = botao('Não conferido', 'naoconf' + (pul ? ' pul' : ''), () => { marcar(n, {}, true); desenhar(); });
      nao.setAttribute('aria-pressed', pul); nao.setAttribute('aria-label', 'Apartamento ' + num(n) + ' não conferido');
      ok.setAttribute('aria-pressed', !!a && !inc && !pul); falta.setAttribute('aria-pressed', inc);
      ok.setAttribute('aria-label', 'Apartamento ' + num(n) + ' completo');
      falta.setAttribute('aria-label', 'Apartamento ' + num(n) + ' incompleto');
      lin.append(nome, ok, falta, nao);
      return lin;
    }) : []));
    if (lista) return $('oPainel').replaceChildren();
    const n = aberto;
    $('oPainel').replaceChildren(cartao(m.itens.filter(i => i.kit).map(it => {
      const lin = el('div', 'lin'), v = el('b', 'dif');
      const pintar = () => { const d = rascunho[it.cod] || 0; v.textContent = d > 0 ? '+' + d : String(d); lin.classList.toggle('mudou', d !== 0); };
      const mais = s => { rascunho[it.cod] = Math.max(-it.kit, (rascunho[it.cod] || 0) + s); pintar(); };
      const nome = el('span', '', it.nome); nome.append(el('small', '', 'padrão ' + it.kit));
      const menos = botao('−', 'passo', () => mais(-1)), soma = botao('+', 'passo', () => mais(1));
      menos.setAttribute('aria-label', 'Falta ' + it.nome); soma.setAttribute('aria-label', 'Sobra ' + it.nome);
      lin.append(nome, menos, v, soma); pintar();
      return lin;
    })), botao('Salvar', 'p grande', () => {
      if (!Object.values(rascunho).some(Boolean)) { $('oMsg').textContent = 'Marque o que está faltando, ou volte e toque em OK.'; return; }
      $('oMsg').textContent = ''; marcar(n, rascunho); voltar();
    }));
  }
  function cartao(linhas) { const d = el('div', 'cartao'); d.append(...linhas); return d; }
  /* Dentro de um apartamento, volta para a lista; na lista, sai da tela de apartamentos. */
  $('oVoltar').onclick = () => { $('oMsg').textContent = ''; if (aberto !== null) voltar(); else mostrarTela(false); };

  /* Chamada daqui (botão de dentro da tela de apartamentos, quando houver) e da lista de conferências aguardando. */
  function abrir() {
    if (!A.identificado()) return A.pedirUsuario();
    /* Conferência de outro dia já enviada: começa uma nova. */
    const c = conf();
    if (c.data && c.data !== A.hoje() && (c.enviada || !M.marcados(motel(), c) || confirm('A conferência dos apartamentos de ' + dia(c.data) + ' ficou sem enviar (' + M.marcados(motel(), c) + ' de ' + motel().aptos + ' marcados).\n\nOK: começar a de hoje do zero.\nCancelar: continuar a de ' + dia(c.data) + '.'))) comecar();
    $('oMsg').textContent = '';
    mostrarTela(true);
    abrirApto(null);
  }
  window.TelaMotel = { abrir, fechar, resultado: data => abrirResultado(data) };
  $('oNova').onclick = () => {
    if (!confirm('Começar uma nova conferência? As marcações atuais saem deste aparelho.' + (conf().enviada ? '' : ' Elas AINDA NÃO foram enviadas.'))) return;
    comecar(); $('oMsg').textContent = ''; abrirApto(null);
  };
  /* Janela do envio (30/12/2026): as mesmas cenas da contagem, do mundo.js. Só comemora quando a conferência chegou de verdade;
     recusa fica com o aviso na tela, sem cena. guardada: a que espera a internet com a janela ainda aberta. */
  let guardada = null, sumir = 0;
  const NA_FILA = 'Sem internet: ficou PENDENTE e será enviada quando a conexão voltar, com o app aberto.';
  const cenaDe = fazer => { try { return fazer(); } catch (e) { return null; /* enfeite: o aviso basta */ } };
  function dizer(texto, bom) { $('apMsg').textContent = texto; $('apMsg').classList.toggle('bom', bom); }
  function comemorar(cena, texto, n) { if (cena) cena.foi(n, 'apto', 'aptos'); dizer(texto, true); sumir = setTimeout(() => { if ($('dApEnv').open) $('dApEnv').close(); }, 6000); }
  $('dApEnv').addEventListener('close', () => { clearTimeout(sumir); guardada = null; $('apCena').className = ''; $('apCena').replaceChildren(); });
  addEventListener('fila:mudou', ev => {
    if (!guardada || !$('dApEnv').open || ev.detail.includes(guardada.id)) return;
    const g = guardada, texto = '✔ A internet voltou e a conferência dos apartamentos foi enviada.'; guardada = null;
    comemorar(cenaDe(() => window.Envio($('apCena'), g.empresa)), texto, g.n); $('oMsg').textContent = texto;
  });
  $('oFim').onclick = async () => {
    const m = motel(), c = conf();
    if (M.marcados(m, c) < m.aptos) return;
    if (!A.servidor()) { alert('Primeiro conecte este aparelho ao Google.'); return; }
    const pacote = M.pacote(A.emp(), m, c, { data: c.data, hora: A.agora(), usuario: A.usuario(), aparelho: A.idAparelho() });
    $('oMsg').textContent = 'Enviando…'; $('oFim').disabled = true;
    const janela = $('dApEnv'), empresa = A.emp().nome, n = M.marcados(m, c);
    $('apOnde').textContent = empresa + ' · Apartamentos · ' + A.usuario(); dizer('Enviando…', true); janela.showModal();
    const cena = cenaDe(() => window.Envio($('apCena'), empresa));
    let texto;
    try {
      const erro = await A.enviarPacote(pacote);
      texto = !erro ? '✔ Conferência dos apartamentos enviada.' : erro.semRede ? NA_FILA : 'Ficou PENDENTE. O Google recusou: ' + erro.message;
      c.enviada = A.agora(); A.salvar();
      if (!janela.open) { /* a pessoa já fechou: fica o aviso na tela */ }
      else if (!erro) comemorar(cena, texto, n);
      else if (erro.semRede) { guardada = { id: pacote.id, n, empresa }; dizer(texto, false); cenaDe(() => window.SemRede($('apCena'), empresa, noCelular())); }
      else janela.close();
    } catch (e) { texto = 'Sem espaço no aparelho. Envie os pendentes antes.'; if (janela.open) janela.close(); }
    desenhar(); $('oMsg').textContent = texto;
  };

  /* ---------- resultado (administrador) ---------- */
  let resultado = null, juntada = null, vez = 0;
  function tabela(cab, linhas) {
    const t = el('table'), h = el('tr');
    cab.forEach(c => h.append(el('th', '', c)));
    t.append(h);
    for (const l of linhas) {
      const tr = el('tr', l.classe || '');
      l.c.forEach((v, i) => tr.append(el('td', i && typeof v === 'number' ? 'n' : '', v === null ? '' : typeof v === 'number' ? C.fmt(v) : v)));
      t.append(tr);
    }
    const d = el('div', 'tab'); d.append(t); return d;
  }
  function mostrarResultado() {
    const m = motel(), r = resultado = M.totais(m, juntada, m.sismotel);
    $('rResumo').textContent = r.marcados + ' de ' + m.aptos + ' apartamentos · ' + r.incompletos + (r.incompletos === 1 ? ' incompleto' : ' incompletos') + ' · unidades faltando nos apartamentos: ' + C.fmt(r.faltaAptos)
      + (juntada.semCozinha ? ' · ATENÇÃO: sem contagem da Cozinha nesta data' : '')
      + (Object.keys(m.sismotel).length ? ' · contra o Sismotel: ' + r.faltas + ' com falta, ' + r.sobras + ' com sobra' : ' · cole o Sismotel para comparar');
    $('rTabelas').replaceChildren(
      el('h4', '', 'Por apartamento'),
      r.porApto.length ? tabela(['Apto', 'Produto', 'Diferença', 'Conferido por'], r.porApto.map(p => ({ classe: p.dif < 0 ? 'falta' : 'sobra', c: [num(p.apto), p.nome, p.dif, p.quem] })))
        : el('p', '', 'Nenhum apartamento com diferença.'),
      el('h4', '', 'Por produto'),
      tabela(['Produto', 'Apartamentos', 'Cozinha', 'PDV', 'Sismotel', 'Diferença'], r.linhas.map(l => ({ classe: l.dif < 0 ? 'falta' : l.dif > 0 ? 'sobra' : '',
        c: [l.nome, l.aptos, l.coz, l.pdv, l.sismotel, l.dif] }))));
  }
  async function buscar() {
    const data = $('rData').value, m = motel(), agoraVez = ++vez, envios = [], contagens = [];
    if (!data) return;
    $('rMsg').textContent = A.servidor() ? 'Buscando…' : '';
    if (A.servidor()) {
      try {
        const r = await A.chamar('contagens', { auth: A.auth(), empresa: M.chave(A.emp()), data });
        for (const t of r.arquivos) { try { const x = JSON.parse(t); (x.tipo === 'motel' ? envios : contagens).push(x); } catch (e) { /* arquivo ilegível */ } }
        $('rMsg').textContent = '';
      } catch (e) { $('rMsg').textContent = 'Sem acesso ao Drive: mostrando só o que está neste aparelho. ' + e.message; }
    }
    if (agoraVez !== vez) return;
    if (m.conf.data === data) envios.push(Object.assign({ tipo: 'motel' }, m.conf));
    juntada = M.juntar(envios, data);
    const coz = M.cozinhaDe(contagens, data);
    if (coz) juntada.coz = Object.fromEntries(m.itens.map(i => [i.cod, coz[C.chaveCod(i.cod)]]).filter(x => x[1] !== undefined));
    juntada.semCozinha = !coz && !Object.keys(juntada.coz).length;
    if (!Object.keys(juntada.apt).length) { resultado = null; $('rTabelas').replaceChildren(); $('rResumo').textContent = 'Nenhuma conferência de apartamentos nesta data.'; return; }
    mostrarResultado();
  }
  /* Também chamado da Início do computador (linha Apartamentos › Resultado), com o dia escolhido lá. */
  function abrirResultado(data) {
    const m = motel();
    $('rTitulo').textContent = 'Resultado — ' + A.emp().nome;
    $('rData').value = data || m.conf.data || A.hoje();
    $('rSis').value = Object.entries(m.sismotel).map(([k, v]) => k + '\t' + C.fmt(v)).join('\n');
    $('rMsg').textContent = ''; resultado = null; $('rTabelas').replaceChildren(); $('rResumo').textContent = '';
    $('dMRes').showModal();
    buscar();
  }
  $('oRes').onclick = () => abrirResultado();
  $('rData').onchange = buscar;
  $('rAplicar').onclick = () => {
    const l = M.lerSismotel($('rSis').value);
    motel().sismotel = l.saldos; A.salvar();
    if (resultado) mostrarResultado();
    const cods = new Set(motel().itens.map(i => i.cod)), fora = Object.keys(l.saldos).filter(k => !cods.has(k));
    $('rMsg').textContent = Object.keys(l.saldos).length - fora.length + ' produtos com saldo.' + (fora.length ? ' Códigos que não são deste motel: ' + fora.join(', ') + '.' : '') + (l.ruins.length ? ' Linhas não lidas: ' + l.ruins.length + '.' : '');
  };
  $('rExcel').onclick = () => resultado && A.baixar('apartamentos_' + M.chave(A.emp()) + '_' + juntada.data + '.xlsx',
    window.gerarXlsx(M.planilha(A.emp().nome, motel(), resultado, juntada.data)), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  $('rGravar').onclick = async () => {
    if (!resultado) return;
    const itens = resultado.linhas.filter(l => l.sismotel !== null).map(l => ({ cod: l.cod, nome: l.nome, sistema: l.sismotel, contado: l.pdv }));
    if (!itens.length) { $('rMsg').textContent = 'Cole o Sismotel antes de gravar.'; return; }
    $('rGravar').disabled = true; $('rMsg').textContent = 'Gravando na planilha…';
    try {
      const g = await A.chamar('gravarMotelBloco', { auth: A.auth(), empresa: A.emp().nome, bloco: 'pdv', dia: dia(juntada.data), itens });
      $('rMsg').textContent = g.gravados + ' item(ns) gravados na planilha do motel.' + (g.naoEncontrados.length ? ' Não encontrados: ' + g.naoEncontrados.join(', ') + '.' : '');
    } catch (e) { $('rMsg').textContent = e.message; }
    $('rGravar').disabled = false;
  };
})();
