/* Conferir contagens (qualquer usuário): junta as contagens, compara, pede recontagem, gera Excel e histórico. */
(function () {
  'use strict';
  const A = window.App, K = window.Comparar, C = window.Core;
  const $ = id => document.getElementById(id);
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
  const num = n => n === null ? '' : C.fmt(n);
  let semMarcas = false, atual = null, base = null, marcas = {}, filtro = 'div', aberto = '', empresaNome = '', pedido = 0;
  const empresa = () => A.empresas().find(e => e.nome === empresaNome) || A.emp();
  const msg = t => { $('cMsg').textContent = t; if (t === 'Buscando…' && window.Espera) window.Espera($('cMsg')); };
  const pasta = () => C.nomeArq(empresaNome);
  const pedir = (acao, dados) => A.chamar(acao, Object.assign({ auth: A.auth(), empresa: pasta() }, dados));
  const falhou = e => msg(e.semRede ? 'Sem internet. Tente de novo com conexão.' : e.message);

  function tabela(cabecalho, linhas) {
    const t = el('table'), h = el('tr');
    cabecalho.forEach(c => h.append(el('th', '', c)));
    t.append(h);
    for (const l of linhas) {
      const tr = el('tr', l.classe || '');
      l.celulas.forEach(c => tr.append(el('td', typeof c === 'object' ? 'n' : '', typeof c === 'object' ? c.n : c)));
      t.append(tr);
    }
    $('cTabela').replaceChildren(t);
  }
  const n = x => ({ n: x });

  /* ---------- lista da conferência ---------- */
  const FILTROS = [['div', 'Divergências', l => ['falta', 'sobra', 'conflito'].includes(l.tipo)], ['falta', 'Faltas', l => l.tipo === 'falta'],
    ['sobra', 'Sobras', l => l.tipo === 'sobra'], ['nao', 'Não contados', l => l.tipo === 'nao_contado'], ['todos', 'Todos', () => true]];
  const selecionados = new Set();
  /* No celular: só empresa, setor e grupo, sempre com a data de hoje. O tratamento é feito no computador. */
  const noCelular = () => matchMedia('(pointer: coarse)').matches;
  const ORDEM = { falta: 0, sobra: 0, conflito: 0, ok: 1, sem_saldo: 1, nao_contado: 2 };
  function preencherGrupos() {
    const antes = $('cGru').value, setor = $('cLoc').value;
    const nomes = empresa().setores.filter(s => s.itens.some(i => !setor || C.localItem(i) === setor)).map(s => s.nome);
    $('cGru').replaceChildren(...[['', 'Todos os grupos'], ...nomes.map(g => [g, g])].map(([v, t]) => { const o = el('option', '', t); o.value = v; return o; }));
    $('cGru').value = nomes.includes(antes) ? antes : '';
  }
  function preencherLocais() {
    const antes = $('cLoc').value || (A.estado().sel || {}).loc, locais = C.locaisDe(empresa());
    $('cLoc').replaceChildren(...[['', 'Todos os setores'], ...locais.map(l => [l, l])].map(([v, t]) => { const o = el('option', '', t); o.value = v; return o; }));
    $('cLoc').value = locais.includes(antes) ? antes : '';
    preencherGrupos();
  }
  const SITUACOES = [['', 'Todas', () => true], ['div', 'Divergências', l => ['falta', 'sobra', 'conflito'].includes(l.tipo)],
    ['falta', 'Faltas', l => l.tipo === 'falta'], ['sobra', 'Sobras', l => l.tipo === 'sobra'], ['ok', 'OK', l => l.tipo === 'ok'],
    ['nao', 'Não contados', l => l.tipo === 'nao_contado']];
  const doSetorEGrupo = () => atual.linhas.filter(l => (!$('cLoc').value || l.local === $('cLoc').value) && (!$('cGru').value || l.familia === $('cGru').value));
  /* A quantidade ao lado de cada situação acompanha o setor e o grupo escolhidos. */
  function preencherSituacoes() {
    const antes = $('cSit').value, base = atual ? doSetorEGrupo() : [];
    $('cSit').replaceChildren(...SITUACOES.map(([v, t, f]) => { const o = el('option', '', atual ? t + ' (' + base.filter(f).length + ')' : t); o.value = v; return o; }));
    $('cSit').value = antes;
  }
  const visiveis = () => {
    if (noCelular()) return doSetorEGrupo().filter(SITUACOES.find(x => x[0] === $('cSit').value)[2]).sort((a, b) => ORDEM[a.tipo] - ORDEM[b.tipo]);
    const f = FILTROS.find(x => x[0] === filtro)[2], q = C.norm($('cBusca').value);
    return atual.linhas.filter(l => f(l) && (!q || C.norm(l.nome + ' ' + l.cod + ' ' + l.familia + ' ' + l.local).includes(q)));
  };
  function contarSelecao() {
    $('cRecontar').textContent = 'Recontar selecionados (' + selecionados.size + ')';
    const v = atual ? visiveis() : [];
    $('cMarcarTodos').checked = !!v.length && v.every(l => selecionados.has(l.chave));
  }
  const botao = (texto, acao, classe) => { const b = el('button', classe || '', texto); b.type = 'button'; b.onclick = acao; return b; };

  const recontarEste = l => A.pode('recontagem') ? [botao('Recontar este item', () => pedirRecontagem([l.chave]))] : [];

  function detalhe(l) {
    const caixa = el('div', 'det'), obs = el('input', 'obs'), linha = el('div', 'row'), admin = A.pode('ajustar');
    obs.type = 'text'; obs.maxLength = 500; obs.value = l.obsConf; obs.placeholder = 'Observação da conferência';
    obs.setAttribute('aria-label', 'Observação de ' + l.nome);
    const salvarObs = () => marcar(l, { obs: obs.value }, 'Observação salva.');
    if (!admin) { linha.append(...recontarEste(l)); caixa.append(linha); return caixa; }
    if (noCelular()) {
      /* Sem a parte de observações no script, sobra só a recontagem. */
      if (!semMarcas) { obs.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); salvarObs(); } }; linha.append(botao('Salvar observação', salvarObs)); caixa.append(obs); }
      linha.append(...recontarEste(l));
      caixa.append(linha);
      return caixa;
    }
    obs.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); salvarObs(); } };
    linha.append(botao('Salvar observação', salvarObs), ...recontarEste(l));
    caixa.append(obs, linha);
    if (admin) {
      const adm = el('div', 'row'), q = el('input', 'qtd');
      q.type = 'text'; q.inputMode = 'decimal'; q.placeholder = 'Nova quantidade'; q.setAttribute('aria-label', 'Quantidade corrigida de ' + l.nome);
      if (l.corrigido) q.value = C.fmt(l.fisico);
      adm.append(q, botao('Corrigir quantidade', () => {
        const v = C.numsContagem(q.value);
        if (!v || v.length !== 1) return msg('Digite só a nova quantidade.');
        if (!obs.value.trim()) return msg('Escreva na observação o motivo da correção.');
        marcar(l, { obs: obs.value, corrigido: v[0] }, 'Quantidade corrigida. A contagem original foi mantida.');
      }));
      if (l.corrigido) adm.append(botao('Voltar à contagem original', () => marcar(l, { corrigido: null }, 'Voltou à contagem original.')));
      adm.append(botao(l.resolvido ? 'Desfazer resolvido' : 'Marcar como resolvido', () => marcar(l, l.resolvido ? { resolvido: false } : { obs: obs.value, resolvido: true }, l.resolvido ? 'Marcação desfeita.' : 'Marcado como resolvido.')));
      caixa.append(adm);
    }
    return caixa;
  }

  /* Lista simples do celular: código, produto, contado, sistema, diferença e situação. */
  function listaCelular(ls) {
    const t = el('table', 'simples'), h = el('tr');
    ['Cód.', 'Produto', 'Cont.', 'Sist.', 'Dif.', 'Situação'].forEach(c => h.append(el('th', '', c)));
    t.append(h);
    for (const l of ls) {
      const tr = el('tr', 'cl ' + l.tipo), prod = el('td', 'prodc'), nome = el('button', 'nome', l.nome);
      nome.type = 'button'; nome.setAttribute('aria-expanded', aberto === l.chave);
      prod.append(nome);
      if (l.pedidoEm && !l.recontado) prod.append(el('small', '', 'Recontagem pedida'));
      tr.append(el('td', '', l.cod), prod, el('td', 'n', num(l.fisico)), el('td', 'n', num(l.saldo)),
        el('td', 'n', l.dif === null ? '' : C.sinal(l.dif)), el('td', 'sit', K.ROTULO[l.tipo]));
      tr.onclick = () => { aberto = aberto === l.chave ? '' : l.chave; mostrar(); };
      t.append(tr);
      if (aberto === l.chave) {
        const d = el('tr', 'abre'), td = el('td');
        td.colSpan = 6; td.append(detalhe(l)); d.append(td); t.append(d);
      }
    }
    $('cTabela').replaceChildren(t);
  }

  function mostrar() {
    if (!atual) return;
    for (const b of $('cFiltros').children) {
      b.classList.toggle('p', b.dataset.f === filtro);
      b.textContent = b.dataset.nome + ' ' + atual.linhas.filter(FILTROS.find(x => x[0] === b.dataset.f)[2]).length;
    }
    if (noCelular()) preencherSituacoes();
    const ls = visiveis();
    contarSelecao();
    if (!ls.length && noCelular()) return $('cTabela').replaceChildren(el('p', '', 'Nenhum item nesta situação.'));
    if (!ls.length) return $('cTabela').replaceChildren(el('p', '', filtro === 'div' && !$('cBusca').value ? 'Nenhuma divergência nos itens contados.' : 'Nenhum item neste filtro.'));
    if (noCelular()) return listaCelular(ls);
    const t = el('table', 'conf'), h = el('tr');
    ['', 'Item', 'Sistema', 'Físico', 'Diferença', 'Situação', 'Contado por'].forEach(c => h.append(el('th', '', c)));
    t.append(h);
    for (const l of ls) {
      const tr = el('tr', 'cl ' + l.tipo + (l.resolvido ? ' resolvido' : ''));
      const sel = el('td', 'sel'), caixa = el('input');
      caixa.type = 'checkbox'; caixa.checked = selecionados.has(l.chave); caixa.setAttribute('aria-label', 'Selecionar ' + l.nome);
      caixa.onchange = () => { if (caixa.checked) selecionados.add(l.chave); else selecionados.delete(l.chave); contarSelecao(); };
      sel.onclick = e => e.stopPropagation();
      sel.append(caixa);
      const item = el('td', 'item'), nome = el('button', 'nome', l.nome);
      nome.type = 'button'; nome.setAttribute('aria-expanded', aberto === l.chave);
      item.append(nome, el('small', '', l.familia + ' / ' + l.local));
      if (l.obs) item.append(el('small', '', 'Obs. da contagem: ' + l.obs));
      if (l.obsConf) item.append(el('small', '', 'Obs. da conferência (' + l.obsPor + '): ' + l.obsConf));
      if (l.corrigido) item.append(el('small', '', 'Corrigido por ' + l.corPor + '. Contagem original: ' + (l.contado === null ? 'sem valor' : C.fmt(l.contado)) + '. Motivo: ' + l.corMotivo));
      const cel = (rotulo, texto, classe) => { const td = el('td', classe || 'n', texto); td.dataset.r = rotulo; return td; };
      const marca = K.marcacao(l);
      tr.append(sel, item, cel('Sistema', num(l.saldo)), cel('Físico', num(l.fisico)), cel('Diferença', l.dif === null ? '' : C.sinal(l.dif)),
        cel('Situação', K.ROTULO[l.tipo] + (marca ? ' · ' + marca : ''), 'sit'), cel('Contado por', l.quem, 'quemc'));
      tr.onclick = () => { aberto = aberto === l.chave ? '' : l.chave; mostrar(); };
      t.append(tr);
      if (aberto === l.chave) {
        const d = el('tr', 'abre'), td = el('td');
        td.colSpan = 7; td.append(detalhe(l)); d.append(td); t.append(d);
      }
    }
    $('cTabela').replaceChildren(t);
  }

  function resumir() {
    const s = atual.resumo;
    $('cResumo').textContent = 'Contado por ' + atual.responsaveis.join(', ') + ' · ' + s.total + ' itens · OK ' + s.ok + ' · faltas ' + s.falta + ' · sobras ' + s.sobra
      + ' · conflitos ' + s.conflito + ' · não contados ' + s.nao_contado + (s.sem_saldo ? ' · sem saldo ' + s.sem_saldo : '') + (atual.fora.length ? ' · fora do cadastro ' + atual.fora.length : '');
  }
  function recalcular() { atual = K.aplicarMarcas(base, marcas); resumir(); mostrar(); mostrarSetores(); }

  /* ---------- comparação de setores ---------- */
  const SFILTROS = [['dois', 'Nos dois setores', l => l.nosDois], ['dif', 'Com diferença', l => [l.a, l.b].some(s => s && (s.dif || s.conflito))],
    ['transf', 'Possível transferência', l => l.transferencia], ['todos', 'Todos', () => true]];
  let sfiltro = 'dois';
  function preencherSetores() {
    const antes = $('sB').value, outros = C.locaisDe(empresa()).filter(l => l !== C.ALMOX);
    $('sA').textContent = C.ALMOX;
    $('sB').replaceChildren(...outros.map(l => el('option', '', l)));
    $('sB').value = outros.includes(antes) ? antes : outros.find(l => C.norm(l) === 'bar da piscina') || outros[0] || '';
  }
  const comparados = () => atual && $('sB').value ? K.setores(empresa(), atual, C.ALMOX, $('sB').value) : [];
  function celulas(tr, s) {
    const nova = (texto, classe) => { const td = el('td', classe || '', texto); tr.append(td); return td; };
    if (!s) { nova('não tem', 'vaz corte').colSpan = 3; return; }
    nova(num(s.sistema), 'corte');
    if (s.contado === null) nova(s.conflito ? 'conflito' : 'não contado', 'vaz'); else nova(C.fmt(s.contado));
    nova(s.dif === null ? '' : C.sinal(s.dif), s.dif < 0 ? 'falta' : s.dif > 0 ? 'sobra' : '');
  }
  function mostrarSetores() {
    const todos = comparados();
    $('sCorpo').hidden = $('sExcel').hidden = !todos.length;
    if (!atual) return $('sTabela').replaceChildren(el('p', '', 'Toque em “Buscar contagens” para comparar.'));
    if (!$('sB').value) return $('sTabela').replaceChildren(el('p', '', 'Esta empresa só tem o Almoxarifado cadastrado.'));
    for (const b of $('sFiltros').children) {
      b.classList.toggle('p', b.dataset.f === sfiltro);
      b.textContent = b.dataset.nome + ' ' + todos.filter(SFILTROS.find(x => x[0] === b.dataset.f)[2]).length;
    }
    const q = C.norm($('sBusca').value), f = SFILTROS.find(x => x[0] === sfiltro)[2];
    const ls = todos.filter(l => f(l) && (!q || C.norm(l.nome + ' ' + l.cod).includes(q)));
    if (!ls.length) return $('sTabela').replaceChildren(el('p', '', 'Nenhum produto neste filtro.'));
    const t = el('table', 'setores'), h1 = el('tr'), h2 = el('tr');
    const th = (linha, texto, classe, colunas, linhas) => { const c = el('th', classe, texto); c.colSpan = colunas || 1; c.rowSpan = linhas || 1; linha.append(c); };
    th(h1, 'Código', '', 1, 2); th(h1, 'Produto', 'prodc', 1, 2); th(h1, C.ALMOX, 'grupo corte', 3); th(h1, $('sB').value, 'grupo g2 corte', 3);
    for (let i = 0; i < 2; i++) { th(h2, 'Sistema', 'corte'); th(h2, 'Contado'); th(h2, 'Diferença'); }
    t.append(h1, h2);
    for (const l of ls) {
      const tr = el('tr'), prod = el('td', 'prodc', l.nome);
      if (l.transferencia) prod.append(el('small', '', 'Possível transferência não lançada'));
      tr.append(el('td', '', l.cod), prod);
      celulas(tr, l.a); celulas(tr, l.b);
      t.append(tr);
    }
    $('sTabela').replaceChildren(t);
  }
  function aba(setoresAtiva) {
    $('dComp').classList.toggle('vset', setoresAtiva);
    $('vSet').hidden = !setoresAtiva;
    for (const [id, ativa] of [['cAbaConf', !setoresAtiva], ['cAbaSet', setoresAtiva]]) { $(id).classList.toggle('p', ativa); $(id).setAttribute('aria-pressed', ativa); }
    if (setoresAtiva) mostrarSetores();
  }

  async function marcar(l, campos, aviso) {
    const vez = pedido;
    msg('Salvando…');
    try {
      const r = await pedir('marcar', { data: base.data, item: l.chave, campos, quando: A.hoje() + ' ' + A.agora() });
      if (vez !== pedido) return;
      marcas = r.marcas; recalcular(); msg(aviso);
    } catch (e) { if (vez === pedido) falhou(e); }
  }

  async function buscar() {
    if (noCelular()) $('cData').value = A.hoje();
    const data = $('cData').value;
    if (!data) return msg('Escolha a data.');
    const vez = ++pedido;
    msg('Buscando…'); atual = base = null; $('cAcoes').hidden = true; $('cResumo').textContent = ''; $('cTabela').replaceChildren(); mostrarSetores();
    try {
      const resposta = await pedir('contagens', { data });
      const contagens = resposta.arquivos.map(t => { try { return JSON.parse(t); } catch (e) { return null; } }).filter(Boolean);
      const lista = await A.chamar('lista', { versao: A.infoLista().versao || '' });
      /* Script antigo ainda não guarda observações: a conferência funciona sem elas.
         Lido antes da chamada: se o passe cair no meio dela, o erro continua sendo do banco. */
      const marcasDoBanco = !!(window.Virada && window.Virada.cuidaDe('marcacoes'));
      /* Marcações do banco não podem virar "nada ajustado": o erro sobe e aparece na tela. */
      const guardadas = await pedir('marcacoes', { data }).catch(e => { if (marcasDoBanco || e.semRede) throw e; return null; });
      if (vez !== pedido) return; /* a pessoa já trocou de empresa ou de data */
      const r = K.comparar(empresa(), contagens, { data, pedido: (lista.recontagens || {})[pasta()] });
      if (!r.enviadas) return msg('Nenhuma contagem enviada ' + (noCelular() ? 'hoje' : 'nesta data') + ' para ' + empresaNome + '. Confira se o aparelho usou “Enviar para o computador” e não ficou pendente.');
      base = r; marcas = (guardadas && guardadas.marcas) || {};
      semMarcas = !guardadas;
      msg(guardadas || noCelular() ? '' : 'Observações e correções ainda não estão disponíveis: falta atualizar o script do Google.');
      $('cAcoes').hidden = false;
      recalcular();
    } catch (e) { if (vez === pedido) falhou(e); }
  }

  function limpar() { pedido++; atual = base = null; aberto = ''; selecionados.clear(); msg(''); $('cResumo').textContent = ''; $('cAcoes').hidden = true; $('cTabela').replaceChildren(); preencherSetores(); mostrarSetores(); }
  function escolherEmpresa(nome) {
    empresaNome = nome; $('cEmp').value = nome;
    $('cTitulo').textContent = 'Conferir contagens' + (noCelular() ? '' : ' — ' + nome);
    limpar();
    preencherLocais();
    preencherSituacoes();
  }
  function abrir(aviso) {
    $('cEmp').replaceChildren(...A.empresas().map(e => el('option', '', e.nome)));
    $('cSit').value = '';
    escolherEmpresa(A.emp().nome);
    filtro = 'div'; $('cBusca').value = ''; sfiltro = 'dois'; $('sBusca').value = ''; aba(false);
    $('cImp').textContent = aviso || '';
    for (const id of ['cRecontar', 'cEncerrar']) $(id).hidden = !A.pode('recontagem');
    $('cGuardar').hidden = !A.pode('finalizar');
    $('cData').value = A.hoje(); $('cMes').value = A.hoje().slice(0, 7);
    $('dComp').classList.toggle('cel', noCelular());
    $('dComp').showModal();
  }
  window.Conferir = { abrirEBuscar: aviso => { abrir(aviso); buscar(); } };
  $('mComp').onclick = () => {
    if (!A.identificado()) return;
    $('dMenu').close();
    abrir('');
    if (noCelular()) buscar();
  };
  $('cBuscar').onclick = buscar;
  $('cAtualizar').onclick = buscar;
  $('cFechar').onclick = () => $('dComp').close();
  $('cLoc').onchange = () => { preencherGrupos(); aberto = ''; mostrar(); };
  $('cGru').onchange = () => { aberto = ''; mostrar(); };
  $('cSit').onchange = () => { aberto = ''; mostrar(); };
  $('cAbaConf').onclick = () => aba(false);
  $('cAbaSet').onclick = () => aba(true);
  $('sB').onchange = mostrarSetores;
  $('sBusca').oninput = mostrarSetores;
  $('sFiltros').replaceChildren(...SFILTROS.map(([id, nome]) => { const b = botao(nome, () => { sfiltro = id; mostrarSetores(); }); b.dataset.f = id; b.dataset.nome = nome; return b; }));
  $('sExcel').onclick = () => atual && A.baixar('comparacao_setores_' + pasta() + '_' + atual.data + '.xlsx',
    window.gerarXlsx(K.planilhaSetores(empresaNome, atual.data, C.ALMOX, $('sB').value, comparados())),
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  $('cEmp').onchange = () => { escolherEmpresa($('cEmp').value); $('cImp').textContent = ''; buscar(); };
  $('cData').onchange = limpar;
  $('cFiltros').replaceChildren(...FILTROS.map(([id, nome]) => { const b = botao(nome, () => { filtro = id; aberto = ''; mostrar(); }); b.dataset.f = id; b.dataset.nome = nome; return b; }));
  $('cBusca').oninput = mostrar;
  $('cMarcarTodos').onchange = () => {
    if (!atual) return;
    for (const l of visiveis()) if ($('cMarcarTodos').checked) selecionados.add(l.chave); else selecionados.delete(l.chave);
    mostrar();
  };

  $('cExcel').onclick = () => atual && A.baixar('conferencia_' + pasta() + '_' + atual.data + '.xlsx', window.gerarXlsx(K.planilha(empresaNome, atual)),
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');

  async function recontagem(itens) {
    try {
      const quando = A.hoje() + ' ' + A.agora();
      const r = await pedir('recontagem', { data: base.data, quando, itens });
      const todas = Object.assign({}, A.infoLista().recontagens);
      if (r.pedido) todas[pasta()] = r.pedido; else delete todas[pasta()];
      /* No computador, só anota. Nos outros aparelhos a sincronização apaga a contagem antiga, inclusive neste. */
      if (A.infoLista().origem || !r.pedido) { A.gravarInfo({ recontagens: todas }); A.avisos(); }
      else await A.sincronizar();
      for (const l of base.linhas) {
        if (!r.pedido) Object.assign(l, { pedidoEm: '', recontado: false });
        else if (itens.includes(l.chave)) Object.assign(l, { pedidoEm: quando, recontado: false });
      }
      return true;
    } catch (e) { falhou(e); return false; }
  }
  async function pedirRecontagem(itens) {
    if (!atual) return;
    if (!itens.length) return msg('Marque os itens que quer recontar.');
    if (!A.infoLista().origem && !A.infoLista().versao) return msg('Antes, envie a lista de itens do computador (Menu → Enviar lista de itens).');
    if (!confirm('Pedir recontagem de ' + itens.length + (itens.length === 1 ? ' item' : ' itens') + '? Nos aparelhos de contagem, a contagem anterior só ' + (itens.length === 1 ? 'dele' : 'deles') + ' é apagada.')) return;
    if (!await recontagem(itens)) return;
    itens.forEach(k => selecionados.delete(k));
    recalcular();
    msg('Recontagem pedida. Os aparelhos recebem ao abrir o app com internet. Depois, busque as contagens de novo.');
  }
  $('cRecontar').onclick = () => pedirRecontagem([...selecionados]);
  $('cEncerrar').onclick = async () => {
    if (atual && confirm('Encerrar todas as recontagens pedidas desta empresa?') && await recontagem([])) { recalcular(); msg('Recontagem encerrada.'); }
  };

  $('cGuardar').onclick = async () => {
    if (!atual) return;
    if (atual.data !== A.hoje() && !confirm('A comparação usa o saldo que está neste aparelho agora. Ele é o saldo de ' + atual.data.split('-').reverse().join('/') + '?')) return;
    try { await pedir('salvarComparacao', { resultado: K.historico(atual) }); msg('Guardado no histórico. Guardar de novo a mesma data substitui.'); }
    catch (e) { falhou(e); }
  };

  $('cRanking').onclick = async () => {
    const mes = $('cMes').value;
    if (!mes) return msg('Escolha o mês.');
    msg('Buscando…');
    try {
      const r = await pedir('comparacoes', { ano: mes.slice(0, 4) });
      const itens = K.ranking(r.resultados, mes);
      atual = base = null; $('cAcoes').hidden = true; mostrarSetores();
      $('cResumo').textContent = 'Faltas guardadas em ' + mes.split('-').reverse().join('/') + ' · ' + itens.length + ' itens';
      msg('');
      if (!itens.length) return $('cTabela').replaceChildren(el('p', '', 'Nada guardado neste mês. Use “Guardar no histórico” depois de conferir.'));
      tabela(['Item', 'Família / local', 'Vezes que faltou', 'Quantidade'], itens.map(i => ({ celulas: [i.nome, i.familia + ' / ' + i.local, n(String(i.vezes)), n(C.fmt(i.quantidade))] })));
    } catch (e) { falhou(e); }
  };
})();
