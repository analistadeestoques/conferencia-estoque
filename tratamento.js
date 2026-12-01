/* Tratamento no computador: usa o saldo e o login deste navegador e as contagens do Drive. Somente quantidades. */
(function () {
  'use strict';
  const C = window.Core, K = window.Comparar, KEY = 'conferencia-estoque-v1';
  const $ = id => document.getElementById(id);
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
  const botao = (texto, acao, cls) => { const b = el('button', cls || '', texto); b.type = 'button'; b.onclick = acao; return b; };
  const ler = (k, v) => { try { return JSON.parse(localStorage.getItem(k)) || v; } catch (e) { return v; } };
  const hoje = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  const agora = () => new Date().toTimeString().slice(0, 8).replace(':', 'h').replace(':', '-');
  const dataBR = d => d.split('-').reverse().join('/');
  const msg = t => { $('msg').textContent = t; };
  const num = n => n === null || n === undefined ? '' : C.fmt(n);

  let estado = null;
  try { estado = C.lerBackup(localStorage.getItem(KEY)); } catch (e) { /* sem dados */ }
  const servidor = ler(KEY + '-servidor', null);
  let sessao = ''; try { sessao = sessionStorage.getItem(KEY + '-sessao'); } catch (e) { /* sem sessão */ }
  if (!estado || !servidor || sessao !== hoje() || !estado.usuario) {
    msg('Abra o app neste computador, conecte ao Google e entre com o seu login. Depois use Menu → Tratamento.');
    for (const id of ['emp', 'data', 'buscar']) $(id).disabled = true;
    return;
  }
  if (!C.permitido(estado, estado.usuario, 'consulta')) {
    msg('O Tratamento não está liberado para o seu usuário. Fale com o administrador.');
    for (const id of ['emp', 'data', 'buscar']) $(id).disabled = true;
    return;
  }
  /* "admin" = pode tratar: o administrador ou quem ele liberou. */
  const admin = !!estado.admin && C.permitido(estado, estado.usuario, 'tratamento'), auth = estado.pins[estado.usuario];
  const podeRecontar = C.permitido(estado, estado.usuario, 'recontagem');
  $('quem').textContent = estado.usuario + (estado.usuario === estado.admin ? ' (administrador)' : '');
  document.querySelectorAll('.adm').forEach(e => { e.hidden = !admin; });
  for (const id of ['recontar', 'encerrar']) $(id).hidden = !podeRecontar;

  async function chamar(acao, dados) {
    let r;
    try { r = await (await fetch(servidor.url, { method: 'POST', body: JSON.stringify(Object.assign({ acao, chave: servidor.chave, auth }, dados)) })).json(); }
    catch (e) { throw new Error('Sem conexão com o Google. Tente de novo.'); }
    if (!r || !r.ok) throw new Error((r && r.erro) || 'O Google não respondeu como esperado.');
    return r;
  }

  let base = null, atual = null, marcas = {}, pedido = null, comMarcas = true, etapaSel = 'divergente', aberto = '', vez = 0, mesDados = null;
  const selecionados = new Set();
  const empresa = () => estado.empresas.find(e => e.nome === $('emp').value);
  const pasta = () => C.nomeArq($('emp').value);
  const pedir = (acao, dados) => chamar(acao, Object.assign({ empresa: pasta() }, dados));

  function tabela(destino, cabecalho, linhas, vazio) {
    if (!linhas.length) { const p = el('p', '', vazio || 'Nada para mostrar.'); p.style.padding = '0 12px'; return $(destino).replaceChildren(p); }
    const t = el('table'), h = el('tr');
    cabecalho.forEach(c => h.append(el('th', typeof c === 'object' ? 'n' : '', typeof c === 'object' ? c.n : c)));
    t.append(h);
    for (const l of linhas) {
      if (l instanceof Node) { t.append(l); continue; }
      const tr = el('tr');
      for (const c of l) {
        if (c instanceof Node && c.tagName === 'TD') tr.append(c);
        else if (c instanceof Node) { const td = el('td'); td.append(c); tr.append(td); }
        else if (c && typeof c === 'object') tr.append(el('td', 'n ' + (c.cls || ''), c.n));
        else tr.append(el('td', '', c === undefined || c === null ? '' : String(c)));
      }
      t.append(tr);
    }
    $(destino).replaceChildren(t);
  }
  const difCel = d => ({ n: d === null ? '' : C.sinal(d), cls: d < 0 ? 'falta' : d > 0 ? 'sobra' : '' });

  /* ---------- pendências ---------- */
  const CARTOES = [['divergente', 'Divergentes'], ['recontagem', 'Em recontagem'], ['justificado', 'Justificados'], ['ajustado', 'Ajustados'], ['nao', 'Não contados'], ['todos', 'Todos']];
  function filtrados() {
    const q = C.norm($('fBusca').value), s = $('fSetor').value, g = $('fGrupo').value, m = $('fMot').value, u = $('fQuem').value;
    return atual.linhas.filter(l => (etapaSel === 'todos' || K.etapa(l) === etapaSel)
      && (!s || l.local === s) && (!g || l.familia === g)
      && (!m || (m === '-' ? ['falta', 'sobra'].includes(l.tipo) && !(l.motivos || []).length : (l.motivos || []).some(x => x.m === m)))
      && (!u || l.quem.includes(u + ':')) && (!q || C.norm(l.nome + ' ' + l.cod).includes(q)));
  }
  function contarSelecao() {
    $('recontar').textContent = 'Pedir recontagem (' + selecionados.size + ')';
    $('ajustar').textContent = 'Marcar como ajustado (' + selecionados.size + ')';
    for (const id of ['recontar', 'ajustar', 'loteMot']) $(id).disabled = !selecionados.size || (id !== 'recontar' && !comMarcas);
  }

  function detalhe(l) {
    const tr = el('tr', 'abre'), td = el('td');
    td.colSpan = 11; tr.append(td);
    const obs = el('input'); obs.value = l.obsConf; obs.maxLength = 500; obs.placeholder = 'Observação'; obs.style.width = '100%'; obs.setAttribute('aria-label', 'Observação');
    const l1 = el('div', 'linha');
    l1.append(botao('Salvar observação', () => marcar([l], () => ({ obs: obs.value }), 'Observação salva.')));
    td.append(obs, l1);
    if (!admin) return tr;
    const dif = l.dif, campos = [];
    if (dif) {
      const caixa = el('div', 'mots');
      for (const [m, nome] of C.motivosPara(dif)) {
        const lab = el('label'), i = el('input'), x = (l.motivos || []).find(v => v.m === m);
        i.inputMode = 'decimal'; if (x) i.value = C.fmt(x.q);
        lab.append(nome, i); caixa.append(lab); campos.push([m, i]);
      }
      td.append(caixa);
    }
    const l2 = el('div', 'linha');
    if (dif) l2.append(botao('Salvar motivos', () => {
      const lista = [];
      for (const [m, i] of campos) if (i.value.trim()) { const v = C.numsContagem(i.value); if (!v || v.length !== 1 || !(v[0] >= 0)) return msg('Use só números nos motivos.'); if (v[0]) lista.push({ m, q: v[0] }); }
      if (C.semMotivo(lista, dif) < 0) return msg('Os motivos somam mais que a diferença.');
      marcar([l], () => ({ motivos: lista }), 'Motivos salvos.');
    }, 'p'));
    const q = el('input'); q.inputMode = 'decimal'; q.placeholder = 'Nova quantidade'; q.setAttribute('aria-label', 'Quantidade corrigida');
    l2.append(q, botao('Corrigir quantidade', () => {
      const v = C.numsContagem(q.value);
      if (!v || v.length !== 1) return msg('Digite só a nova quantidade.');
      if (!obs.value.trim()) return msg('Escreva na observação o motivo da correção.');
      marcar([l], () => ({ obs: obs.value, corrigido: v[0] }), 'Quantidade corrigida. A contagem original foi mantida.');
    }));
    if (l.corrigido) l2.append(botao('Voltar à contagem original', () => marcar([l], () => ({ corrigido: null }), 'Voltou à contagem original.')));
    l2.append(botao(l.resolvido ? 'Desfazer resolvido' : 'Marcar como resolvido', () => marcar([l], () => ({ resolvido: !l.resolvido }), 'Feito.')));
    if (l.ajustado) l2.append(botao('Desfazer ajustado', () => marcar([l], () => ({ ajustado: false }), 'Marcação desfeita.')));
    td.append(l2);
    return tr;
  }

  function mostrarPendencias() {
    $('cartoes').replaceChildren(...CARTOES.map(([id, nome]) => {
      const b = botao('', () => { etapaSel = id; selecionados.clear(); aberto = ''; mostrarPendencias(); }, 'cartao' + (id === etapaSel ? ' sel' : ''));
      b.setAttribute('aria-pressed', id === etapaSel);
      b.append(el('b', '', atual.linhas.filter(l => id === 'todos' || K.etapa(l) === id).length), document.createTextNode(nome));
      return b;
    }));
    const ls = filtrados();
    for (const k of [...selecionados]) if (!ls.some(l => l.chave === k)) selecionados.delete(k);
    const todos = el('input'); todos.type = 'checkbox'; todos.setAttribute('aria-label', 'Marcar todos');
    todos.checked = !!ls.length && ls.every(l => selecionados.has(l.chave));
    todos.onchange = () => { for (const l of ls) if (todos.checked) selecionados.add(l.chave); else selecionados.delete(l.chave); mostrarPendencias(); };
    const linhas = [];
    for (const l of ls) {
      const sel = el('input'); sel.type = 'checkbox'; sel.checked = selecionados.has(l.chave); sel.setAttribute('aria-label', 'Selecionar ' + l.nome);
      sel.onchange = () => { if (sel.checked) selecionados.add(l.chave); else selecionados.delete(l.chave); contarSelecao(); };
      const item = el('td'), nome = botao(l.nome, () => { aberto = aberto === l.chave ? '' : l.chave; mostrarPendencias(); }, 'nome');
      nome.setAttribute('aria-expanded', aberto === l.chave);
      item.append(nome);
      if (l.obs) item.append(el('small', '', 'Obs. da contagem: ' + l.obs));
      if (l.obsConf) item.append(el('small', '', 'Obs. (' + l.obsPor + '): ' + l.obsConf));
      if (l.corrigido) item.append(el('small', '', 'Corrigido por ' + l.corPor + '. Original: ' + num(l.contado) + '. ' + l.corMotivo));
      const resto = l.dif ? C.semMotivo(l.motivos, l.dif) : 0;
      const mot = el('td', '', C.textoMotivos(l.motivos));
      if ((l.motivos || []).length) mot.append(el('small', '', 'Informado por ' + l.motPor));
      if (l.dif && resto) mot.append(el('small', '', resto > 0 ? 'Sem motivo: ' + C.fmt(resto) : 'Motivos passam da diferença'));
      linhas.push([sel, l.cod, item, l.local, l.familia, { n: num(l.saldo) }, { n: num(l.fisico) }, difCel(l.dif), mot,
        l.tipo === 'conflito' ? 'Conflito' : K.ETAPAS[K.etapa(l)] + (l.resolvido ? ' · resolvido' : '') + (l.recontado ? ' · recontado' : ''), l.quem]);
      if (aberto === l.chave) linhas.push(detalhe(l));
    }
    tabela('tPend', ['', 'Código', 'Item', 'Setor', 'Grupo', { n: 'Sistema' }, { n: 'Físico' }, { n: 'Diferença' }, 'Motivo', 'Etapa', 'Contado por'], linhas, 'Nenhum item nesta etapa com esses filtros.');
    if (ls.length) { const th = $('tPend').querySelector('th'); th.append(todos); }
    contarSelecao();
  }

  /* ---------- ajustes ---------- */
  function mostrarAjustes() {
    tabela('tAj', ['Feito', 'Código', 'Item', 'Setor', { n: 'Sistema' }, { n: 'Físico' }, { n: 'Ajuste' }, 'Motivo'], K.ajustes(atual).map(l => {
      const c = el('input'); c.type = 'checkbox'; c.disabled = !admin || !comMarcas; c.setAttribute('aria-label', 'Ajustado: ' + l.nome);
      c.onchange = () => marcar([l], () => ({ ajustado: true }), l.nome + ': marcado como ajustado.');
      return [c, l.cod, l.nome, l.local, { n: num(l.saldo) }, { n: num(l.fisico) }, difCel(l.dif), C.textoMotivos(l.motivos) || 'sem motivo'];
    }), 'Nenhum ajuste pendente.');
  }
  const baixar = (nome, abas) => {
    const a = el('a'); a.href = URL.createObjectURL(new Blob([window.gerarXlsx(abas)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    a.download = nome; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  $('ajExcel').onclick = () => baixar('ajustes_' + pasta() + '_' + atual.data + '.xlsx', [{ nome: 'Ajustes', titulos: [0], larguras: [10, 36, 18, 10, 10, 10, 44],
    linhas: [['Código', 'Item', 'Setor', 'Sistema', 'Físico', 'Ajuste', 'Motivo'], ...K.ajustes(atual).map(l => [l.cod, l.nome, l.local, l.saldo, l.fisico, l.dif, C.textoMotivos(l.motivos)])] }]);

  /* ---------- setores ---------- */
  const setoresB = () => $('sB').value ? K.setores(empresa(), atual, C.ALMOX, $('sB').value).filter(l => l.nosDois && (!$('sDif').checked || [l.a, l.b].some(s => s.dif || s.conflito))) : [];
  function mostrarSetores() {
    const lado = s => [{ n: num(s.sistema) }, { n: s.conflito ? 'conflito' : s.contado === null ? 'não contado' : C.fmt(s.contado) }, difCel(s.dif)];
    const b = $('sB').value || 'outro setor';
    tabela('tSet', ['Código', 'Produto', { n: 'Almox. sistema' }, { n: 'contado' }, { n: 'dif.' }, { n: b + ' sistema' }, { n: 'contado' }, { n: 'dif.' }, 'Observação'],
      setoresB().map(l => [l.cod, l.nome, ...lado(l.a), ...lado(l.b), l.transferencia ? 'Possível transferência não lançada' : '']), 'Nenhum produto para comparar.');
  }
  $('sB').onchange = $('sDif').onchange = mostrarSetores;
  $('sExcel').onclick = () => $('sB').value && baixar('comparacao_setores_' + pasta() + '_' + atual.data + '.xlsx', K.planilhaSetores($('emp').value, atual.data, C.ALMOX, $('sB').value, K.setores(empresa(), atual, C.ALMOX, $('sB').value)));

  /* ---------- fechamento e indicadores ---------- */
  function mostrarFechamento() {
    const n = e => atual.linhas.filter(l => K.etapa(l) === e).length;
    $('fResumo').textContent = dataBR(atual.data) + ' · ' + atual.resumo.total + ' itens · OK ' + atual.resumo.ok + ' · faltas ' + atual.resumo.falta + ' · sobras ' + atual.resumo.sobra
      + ' · ainda divergentes ' + n('divergente') + ' · em recontagem ' + n('recontagem') + ' · justificados ' + n('justificado') + ' · ajustados ' + n('ajustado');
  }
  $('excel').onclick = () => baixar('conferencia_' + pasta() + '_' + atual.data + '.xlsx', K.planilha($('emp').value, atual));
  $('guardar').onclick = async () => {
    if (atual.data !== hoje() && !confirm('A comparação usa o saldo que está neste computador agora. Ele é o saldo de ' + dataBR(atual.data) + '?')) return;
    const abertos = atual.linhas.filter(l => K.etapa(l) === 'recontagem').length;
    if (abertos && !confirm(abertos + ' item(ns) ainda em recontagem entram com o número anterior. Guardar mesmo assim?')) return;
    try { await pedir('salvarComparacao', { resultado: K.historico(atual) }); mesDados = null; msg('Guardado no histórico. Guardar de novo a mesma data substitui.'); }
    catch (e) { msg(e.message); }
  };
  const doMes = () => mesDados.resultados.filter(r => String(r.data).startsWith(mesDados.mes)).sort((a, b) => a.data.localeCompare(b.data));
  const linhasMes = () => doMes().map(r => {
    const f = r.itens.filter(i => i.dif < 0), s = r.itens.filter(i => i.dif > 0);
    return [dataBR(r.data), f.length, s.length, r.itens.filter(i => (i.mot || []).length).length, r.itens.filter(i => i.aj).length];
  });
  const CAB_MES = ['Data', 'Itens com falta', 'Itens com sobra', 'Com motivo', 'Ajustados'];
  async function carregarMes() {
    const mes = $('mes').value;
    if (!mes) return false;
    if (!mesDados || mesDados.mes !== mes || mesDados.pasta !== pasta()) {
      const p = pasta(), r = await pedir('comparacoes', { ano: mes.slice(0, 4) });
      mesDados = { mes, pasta: p, resultados: r.resultados };
    }
    return true;
  }
  $('verMes').onclick = async () => {
    try {
      if (!await carregarMes()) return msg('Escolha o mês.');
      msg(''); $('tMes').hidden = false; $('mesExcel').hidden = !doMes().length;
      tabela('tMes', CAB_MES, linhasMes(), 'Nada guardado neste mês.');
    } catch (e) { msg(e.message); }
  };
  $('mesExcel').onclick = () => baixar('fechamento_' + mesDados.pasta + '_' + mesDados.mes + '.xlsx', [
    { nome: 'Por dia', titulos: [0], larguras: [14, 16, 16, 14, 12], linhas: [CAB_MES, ...linhasMes()] },
    { nome: 'Diferenças', titulos: [0], larguras: [12, 10, 36, 18, 20, 12, 44, 10], linhas: [['Data', 'Código', 'Item', 'Setor', 'Grupo', 'Diferença', 'Motivo', 'Ajustado'],
      ...doMes().flatMap(r => r.itens.map(i => [dataBR(r.data), i.cod, i.nome, i.local, i.familia, i.dif, C.textoMotivos(i.mot), i.aj ? 'Sim' : '']))] }]);

  /* Indicadores: dias guardados do mês; contam ocorrências, porque as unidades são diferentes. */
  async function mostrarIndicadores() {
    $('iFonte').textContent = 'Buscando…';
    try {
      $('mes').value = $('mes').value || atual.data.slice(0, 7);
      await carregarMes();
    } catch (e) { $('iFonte').textContent = e.message; return; }
    const dias = doMes(), itens = dias.flatMap(r => r.itens);
    $('iFonte').textContent = 'Mês ' + dataBR(mesDados.mes) + ' · ' + dias.length + ' dia(s) guardado(s) no histórico. O mês é o escolhido em Fechamento.';
    const motivos = C.MOTIVOS.map(([m, nome]) => [nome, itens.filter(i => (i.mot || []).some(x => x.m === m)).length]);
    motivos.push(['Sem motivo informado', itens.filter(i => !(i.mot || []).length).length]);
    tabela('iMot', ['Motivo', { n: 'Ocorrências' }], itens.length ? motivos.sort((a, b) => b[1] - a[1]).map(([a, b]) => [a, { n: b }]) : []);
    tabela('iItens', ['Item', 'Setor', { n: 'Vezes que faltou' }, { n: 'Quantidade' }], K.ranking(dias, mesDados.mes).slice(0, 20).map(i => [i.nome, i.local, { n: i.vezes }, { n: C.fmt(i.quantidade) }]));
    const setores = [...new Set(itens.map(i => i.local))].map(s => [s, dias.filter(r => r.itens.some(i => i.local === s)).length, itens.filter(i => i.local === s).length]);
    tabela('iSet', ['Setor', { n: 'Dias com diferença' }, { n: 'Ocorrências' }], setores.sort((a, b) => b[2] - a[2]).map(([a, b, c]) => [a, { n: b }, { n: c }]));
  }

  /* ---------- geral ---------- */
  let abaAtual = 'pend';
  function mostrarAba() {
    for (const b of $('abas').children) { b.classList.toggle('p', b.dataset.a === abaAtual); $(b.dataset.a).hidden = b.dataset.a !== abaAtual; }
    if (!atual) return;
    ({ pend: mostrarPendencias, aj: mostrarAjustes, set: mostrarSetores, fec: mostrarFechamento, ind: mostrarIndicadores })[abaAtual]();
  }
  for (const b of $('abas').children) b.onclick = () => { abaAtual = b.dataset.a; mostrarAba(); };
  const recalcular = () => { atual = K.aplicarMarcas(base, marcas); mostrarAba(); };

  async function marcar(linhas, campos, aviso) {
    const v = vez; let feitos = 0;
    msg('Salvando…');
    try {
      for (const l of linhas) {
        const r = await pedir('marcar', { data: base.data, item: l.chave, campos: campos(l), quando: hoje() + ' ' + agora() });
        if (v !== vez) return;
        marcas = r.marcas; feitos++;
      }
      recalcular(); msg(aviso);
    } catch (e) { if (v === vez) { recalcular(); msg((feitos ? feitos + ' salvo(s). ' : '') + e.message); } }
  }

  function opcoes(id, titulo, valores) {
    const antes = $(id).value;
    $(id).replaceChildren(...[['', titulo], ...valores].map(([v, t]) => { const o = el('option', '', t); o.value = v; return o; }));
    $(id).value = valores.some(x => x[0] === antes) ? antes : '';
  }
  async function buscar() {
    const data = $('data').value, v = ++vez;
    if (!data) return msg('Escolha a data.');
    msg('Buscando…'); base = atual = null; mesDados = null; aberto = ''; selecionados.clear(); $('corpo').hidden = true;
    try {
      const contagens = (await pedir('contagens', { data })).arquivos.map(t => { try { return JSON.parse(t); } catch (e) { return null; } }).filter(Boolean);
      const lista = await chamar('lista', { versao: ler(KEY + '-lista', {}).versao || '' });
      let guardadas = null;
      try { guardadas = await pedir('marcacoes', { data }); } catch (e) { guardadas = null; }
      if (v !== vez) return;
      pedido = (lista.recontagens || {})[pasta()] || null;
      const r = K.comparar(empresa(), contagens, { data, pedido });
      if (!r.enviadas) return msg('Nenhuma contagem enviada em ' + dataBR(data) + ' para ' + $('emp').value + '.');
      comMarcas = !!guardadas; marcas = (guardadas && guardadas.marcas) || {}; base = r;
      msg(comMarcas ? '' : 'Só consulta e recontagem: falta atualizar o script do Google para salvar observações, motivos e ajustes.');
      const unicos = k => [...new Set(r.linhas.map(l => l[k]).filter(Boolean))].sort().map(x => [x, x]);
      opcoes('fSetor', 'Todos os setores', unicos('local'));
      opcoes('fGrupo', 'Todos os grupos', unicos('familia'));
      opcoes('fQuem', 'Todos que contaram', r.responsaveis.map(x => [x, x]));
      const outros = C.locaisDe(empresa()).filter(l => l !== C.ALMOX);
      $('sB').replaceChildren(...outros.map(l => el('option', '', l)));
      $('sB').value = outros.find(l => C.norm(l) === 'bar da piscina') || outros[0] || '';
      $('corpo').hidden = false;
      $('mes').value = data.slice(0, 7); $('tMes').hidden = true; $('mesExcel').hidden = true;
      recalcular();
    } catch (e) { if (v === vez) msg(e.message); }
  }

  async function recontagem(itens, aviso) {
    try {
      const r = await pedir('recontagem', { data: base.data, quando: hoje() + ' ' + agora(), itens });
      pedido = r.pedido || null;
      for (const l of base.linhas) {
        if (!pedido) Object.assign(l, { pedidoEm: '', recontado: false });
        else if (itens.includes(l.chave)) Object.assign(l, { pedidoEm: (pedido.desde || {})[l.chave] || pedido.quando, recontado: false });
      }
      selecionados.clear(); recalcular(); msg(aviso);
    } catch (e) { msg(e.message); }
  }
  $('recontar').onclick = () => { if (confirm('Pedir recontagem de ' + selecionados.size + ' item(ns)? A contagem anterior deles é apagada nos aparelhos de contagem.')) recontagem([...selecionados], 'Recontagem pedida.'); };
  $('encerrar').onclick = () => { if (confirm('Encerrar todas as recontagens pedidas desta empresa?')) recontagem([], 'Recontagens encerradas.'); };
  $('ajustar').onclick = () => {
    const ls = K.ajustes(atual).filter(l => selecionados.has(l.chave));
    if (!ls.length) return msg('Os selecionados não têm ajuste pendente.');
    if (confirm('Confirma que ' + ls.length + ' item(ns) já foram lançados no sistema?')) { selecionados.clear(); marcar(ls, () => ({ ajustado: true }), ls.length + ' item(ns) marcados como ajustados.'); }
  };
  $('loteMot').onchange = () => {
    const m = $('loteMot').value; $('loteMot').value = '';
    if (!m) return;
    const ls = atual.linhas.filter(l => selecionados.has(l.chave) && C.motivosPara(l.dif).some(x => x[0] === m));
    if (!ls.length) return msg('Esse motivo não se aplica aos selecionados.');
    if (confirm('Lançar a diferença inteira de ' + ls.length + ' item(ns) como “' + C.nomeMotivo(m) + '”? Substitui o motivo atual.'))
      marcar(ls, l => ({ motivos: [{ m, q: Math.abs(l.dif) }] }), 'Motivo aplicado em ' + ls.length + ' item(ns).');
  };

  $('emp').replaceChildren(...estado.empresas.map(e => el('option', '', e.nome)));
  $('emp').value = (estado.empresas.find(e => e.id === estado.sel.emp) || estado.empresas[0]).nome;
  $('data').value = hoje();
  opcoes('fMot', 'Todos os motivos', [['-', 'Sem motivo'], ...C.MOTIVOS]);
  opcoes('loteMot', 'Aplicar motivo aos selecionados…', C.MOTIVOS);
  $('buscar').onclick = buscar;
  $('emp').onchange = buscar;
  $('data').onchange = buscar;
  $('verMes').disabled = false;
  for (const id of ['fSetor', 'fGrupo', 'fMot', 'fQuem']) $(id).onchange = mostrarPendencias;
  $('fBusca').oninput = mostrarPendencias;
  mostrarAba();
  buscar();
})();
