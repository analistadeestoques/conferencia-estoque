/* Conferência no computador (Conferir, Ajustar, Finalizar): usa o saldo e o login deste navegador e as contagens do Drive. Somente quantidades. */
(function () {
  'use strict';
  const C = window.Core, K = window.Comparar, Q = window.Conf, KEY = 'conferencia-estoque-v1';
  const $ = id => document.getElementById(id);
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
  const botao = (texto, acao, cls) => { const b = el('button', cls || '', texto); b.type = 'button'; b.onclick = acao; return b; };
  const ler = (k, v) => { try { return JSON.parse(localStorage.getItem(k)) || v; } catch (e) { return v; } };
  const hoje = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  const agora = () => new Date().toTimeString().slice(0, 8).replace(':', 'h').replace(':', '-');
  const dataBR = d => d.split('-').reverse().join('/');
  const msg = t => { $('msg').textContent = t; };
  const num = n => n === null || n === undefined ? '' : C.fmt(n);

  /* Versão no rodapé do menu (a primeira linha do histórico é a atual) e botão Sair. */
  const atualV = ((window.NOVIDADES || [])[0] || [])[0];
  if (atualV) $('ver').textContent = 'Versão ' + String(atualV).split('').join('.');
  $('sair').onclick = () => { try { sessionStorage.removeItem(KEY + '-sessao'); } catch (e) { /* sem sessão */ } location.href = './'; };
  let estado = null;
  try { estado = C.lerBackup(localStorage.getItem(KEY)); } catch (e) { /* sem dados */ }
  const servidor = ler(KEY + '-servidor', null);
  let sessao = ''; try { sessao = sessionStorage.getItem(KEY + '-sessao'); } catch (e) { /* sem sessão */ }
  /* Aparelho já ligado, só falta entrar: vai para a tela de entrada e volta para cá depois. */
  if (estado && servidor && (estado.usuarios || []).length && (sessao !== hoje() || !estado.usuario)) {
    let guardou = false;
    try { sessionStorage.setItem(KEY + '-voltar', 'tratamento.html' + location.search); guardou = true; } catch (e) { /* sem sessão: fica o aviso */ }
    if (guardou) return location.replace('./');
  }
  if (!estado || !servidor || sessao !== hoje() || !estado.usuario) {
    msg('Abra o app neste computador, conecte ao Google e entre com o seu login. Depois toque em Conferência.');
    for (const id of ['emp', 'data', 'buscar']) $(id).disabled = true;
    return;
  }
  /* Já entrou: nome e Sair aparecem mesmo sem permissão, para dar para trocar de usuário. */
  $('quem').textContent = estado.usuario;
  $('sair').hidden = false;
  if (!C.permitido(estado, estado.usuario, 'consulta')) {
    msg('A Conferência não está liberada para o seu usuário. Fale com o administrador.');
    for (const id of ['emp', 'data', 'buscar']) $(id).disabled = true;
    return;
  }
  /* "admin" = pode tratar: o administrador ou quem ele liberou. */
  const admin = !!estado.admin && C.permitido(estado, estado.usuario, 'tratamento'), auth = estado.pins[estado.usuario];
  const podeRecontar = C.permitido(estado, estado.usuario, 'recontagem');
  const podeEncerrar = admin;
  document.querySelectorAll('.adm').forEach(e => { e.hidden = !admin; });
  for (const id of ['recontar', 'encerrar', 'encerrarContagem']) $(id).hidden = !podeRecontar;

  /* Sem resposta no prazo, desiste: nenhuma tela fica esperando para sempre. */
  async function chamar(acao, dados, prazo) {
    const corta = new AbortController(), t = setTimeout(() => corta.abort(), prazo || 60000);
    let r;
    try { r = await (await fetch(servidor.url, { method: 'POST', body: JSON.stringify(Object.assign({ acao, chave: servidor.chave, auth }, dados)), signal: corta.signal })).json(); }
    catch (e) { throw Object.assign(new Error('Sem conexão com o Google. Tente de novo.'), { semResposta: true }); }
    finally { clearTimeout(t); }
    if (!r || !r.ok) throw new Error((r && r.erro) || 'O Google não respondeu como esperado.');
    return r;
  }

  /* tratamento.html?setores=1: tela Comparar setores (sem ID, usa as contagens da data). */
  const modoSetores = new URLSearchParams(location.search).has('setores');
  let base = null, atual = null, marcas = {}, pedido = null, comMarcas = true, aberto = '', vez = 0;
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

  /* ---------- passo 1: conferir ---------- */
  const DIFERENTE = l => ['falta', 'sobra', 'conflito'].includes(l.tipo) || K.etapa(l) === 'recontagem';
  const SITUACOES = [['dif', 'Diferenças', DIFERENTE], ['falta', 'Faltas', l => l.tipo === 'falta'], ['sobra', 'Sobras', l => l.tipo === 'sobra'],
    ['nao', 'Não contados', l => l.tipo === 'nao_contado'], ['recontagem', 'Em recontagem', l => K.etapa(l) === 'recontagem'],
    ['justificado', 'Justificados', l => K.etapa(l) === 'justificado'], ['ajustado', 'Ajustados', l => K.etapa(l) === 'ajustado'], ['todos', 'Todas', () => true]];
  /* Setor e grupo escolhidos no alto valem para Conferir e Ajustar. */
  const noLugar = l => (!$('fSetor').value || l.local === $('fSetor').value) && (!$('fGrupo').value || l.familia === $('fGrupo').value);
  function filtrados() {
    const q = C.norm($('fBusca').value), u = $('fQuem').value, sit = (SITUACOES.find(x => x[0] === $('fSit').value) || SITUACOES[0])[2];
    return atual.linhas.filter(l => noLugar(l) && sit(l) && (!u || l.quem.includes(u + ':')) && (!q || C.norm(l.nome + ' ' + l.cod).includes(q)));
  }
  function contarSelecao() {
    $('recontar').textContent = 'Pedir recontagem (' + selecionados.size + ')';
    $('recontar').disabled = !selecionados.size;
  }
  const resumir = (destino, partes) => $(destino).replaceChildren(...partes.map(([t, v, cls]) => {
    const e = el('span', '', t + ' '); e.append(el('strong', cls || '', String(v))); return e;
  }));

  /* Motivo e observação vêm só do aplicativo de contagem. Aqui ficam apenas as ações do computador. */
  function detalhe(l) {
    const tr = el('tr', 'abre'), td = el('td');
    td.colSpan = 9; tr.append(td);
    if (!admin) { td.append(el('small', '', 'Motivo e observação vêm do aplicativo de contagem.')); return tr; }
    const l2 = el('div', 'linha');
    const q = el('input'); q.inputMode = 'decimal'; q.placeholder = 'Nova quantidade'; q.setAttribute('aria-label', 'Quantidade corrigida');
    const porque = el('input'); porque.maxLength = 500; porque.placeholder = 'Por que corrigir'; porque.setAttribute('aria-label', 'Motivo da correção');
    l2.append(q, porque, botao('Corrigir quantidade', () => {
      const v = C.numsContagem(q.value);
      if (!v || v.length !== 1) return msg('Digite só a nova quantidade.');
      if (!porque.value.trim()) return msg('Escreva por que está corrigindo.');
      marcar([l], () => ({ obs: porque.value, corrigido: v[0] }), 'Quantidade corrigida. A contagem original foi mantida.');
    }));
    if (l.corrigido) l2.append(botao('Voltar à contagem original', () => marcar([l], () => ({ corrigido: null }), 'Voltou à contagem original.')));
    l2.append(botao(l.resolvido ? 'Desfazer resolvido' : 'Marcar como resolvido', () => marcar([l], () => ({ resolvido: !l.resolvido }), 'Feito.')));
    if (l.ajustado) l2.append(botao('Desfazer ajustado', () => marcar([l], () => ({ ajustado: false }), 'Marcação desfeita.')));
    td.append(l2);
    return tr;
  }

  const abrir = chave => { aberto = aberto === chave ? '' : chave; mostrarPendencias(); };
  /* Só leitura: o que o contador informou no aplicativo (motivo e observação do item). */
  function celMotivo(l) {
    const td = el('td'), motivos = l.motivos || [], obs = [l.obs && 'Contagem: ' + l.obs, l.obsConf && l.obsPor + ': ' + l.obsConf].filter(Boolean);
    if (!motivos.length && !obs.length) return td;
    const caixa = el('span', 'mot'), balao = el('span', 'balao');
    const rotulo = [motivos.length ? motivos.length + (motivos.length > 1 ? ' motivos' : ' motivo') : '', obs.length ? 'obs.' : ''].filter(Boolean).join(' · ');
    const b = botao('ⓘ ' + rotulo, () => {}, 'mini');
    b.setAttribute('aria-label', 'Motivo e observação de ' + l.nome);
    balao.setAttribute('role', 'tooltip');
    for (const x of motivos) balao.append(el('p', '', C.nomeMotivo(x.m) + ': ' + C.fmt(x.q)));
    if (motivos.length && l.motPor) balao.append(el('p', '', 'Informado por ' + l.motPor));
    for (const t of obs) balao.append(el('p', '', 'Obs. ' + t));
    caixa.append(b, balao); td.append(caixa);
    const resto = l.dif ? C.semMotivo(motivos, l.dif) : 0;
    if (motivos.length && resto) td.append(el('small', '', resto > 0 ? 'Sem motivo: ' + C.fmt(resto) : 'Motivos passam da diferença'));
    return td;
  }
  const nomeSituacao = l => (l.tipo === 'conflito' ? 'Conflito' : K.etapa(l) === 'divergente' ? K.ROTULO[l.tipo] : K.ETAPAS[K.etapa(l)])
    + (l.resolvido ? ' · resolvido' : '') + (l.recontado ? ' · recontado' : '');

  function mostrarPendencias() {
    const doLugar = atual.linhas.filter(noLugar), antes = $('fSit').value || 'dif';
    $('fSit').replaceChildren(...SITUACOES.map(([id, nome, f]) => { const o = el('option', '', nome + ' (' + doLugar.filter(f).length + ')'); o.value = id; return o; }));
    $('fSit').value = antes;
    const n = t => doLugar.filter(l => l.tipo === t).length;
    resumir('resumo', [['Faltas', n('falta'), 'f'], ['Sobras', n('sobra'), 's'], ['Não contados', n('nao_contado')], [dataBR(atual.data) + ' ·', atual.responsaveis.join(', ')]]);
    const ls = filtrados();
    for (const k of [...selecionados]) if (!ls.some(l => l.chave === k)) selecionados.delete(k);
    const todos = el('input'); todos.type = 'checkbox'; todos.setAttribute('aria-label', 'Marcar todos');
    todos.checked = !!ls.length && ls.every(l => selecionados.has(l.chave));
    todos.onchange = () => { for (const l of ls) if (todos.checked) selecionados.add(l.chave); else selecionados.delete(l.chave); mostrarPendencias(); };
    const linhas = [];
    for (const l of ls) {
      const tr = el('tr', K.etapa(l) === 'recontagem' ? 'falta' : l.tipo === 'falta' || l.tipo === 'sobra' ? l.tipo : '');
      const cel = (c, cls) => { const td = el('td', cls || ''); if (c instanceof Node) td.append(c); else td.textContent = c === undefined || c === null ? '' : String(c); tr.append(td); return td; };
      const sel = el('input'); sel.type = 'checkbox'; sel.checked = selecionados.has(l.chave); sel.setAttribute('aria-label', 'Selecionar ' + l.nome);
      sel.onchange = () => { if (sel.checked) selecionados.add(l.chave); else selecionados.delete(l.chave); contarSelecao(); };
      cel(sel); cel(l.cod);
      const nome = botao(l.nome, () => abrir(l.chave), 'nome');
      nome.setAttribute('aria-expanded', aberto === l.chave);
      const item = cel(nome);
      item.append(el('small', '', l.local + ' · ' + l.familia + (l.quem ? ' · ' + l.quem : '')));
      if (l.corrigido) item.append(el('small', '', 'Corrigido por ' + l.corPor + '. Original: ' + num(l.contado) + '. ' + l.corMotivo));
      cel(num(l.fisico), 'n'); cel(num(l.saldo), 'n'); cel(l.dif === null ? '' : C.sinal(l.dif), 'n').style.fontWeight = 700;
      cel(nomeSituacao(l));
      tr.append(celMotivo(l));
      const emRec = atual.linhas.filter(x => K.etapa(x) === 'recontagem');
      if (podeRecontar && K.etapa(l) === 'recontagem' && emRec.length === 1) {
        cel(botao('Cancelar recontagem', () => { if (confirm('Cancelar a recontagem de ' + l.nome + '? O item volta a valer com a contagem que existe agora.')) recontagem([], 'Recontagem de ' + l.nome + ' cancelada.'); }, 'mini'));
        linhas.push(tr); if (aberto === l.chave) linhas.push(detalhe(l)); continue;
      }
      const re = DIFERENTE(l) && K.etapa(l) !== 'recontagem' && podeRecontar;
      cel(re ? botao('Recontar', () => { if (confirm('Pedir recontagem de ' + l.nome + '? A contagem anterior é apagada nos aparelhos de contagem.')) recontagem([l.chave], 'Recontagem pedida.'); }, 'mini') : '');
      linhas.push(tr);
      if (aberto === l.chave) linhas.push(detalhe(l));
    }
    tabela('tPend', ['', 'Cód.', 'Produto', { n: 'Cont.' }, { n: 'Sist.' }, { n: 'Dif.' }, 'Situação', 'Motivo e observação', ''], linhas, 'Nenhum item nesta situação.');
    if (ls.length) $('tPend').querySelector('th').append(todos);
    contarSelecao();
  }

  /* ---------- passo 2: ajustar ---------- */
  const aAjustar = () => K.ajustes(atual).filter(noLugar);
  const jaAjustados = () => atual.linhas.filter(l => noLugar(l) && K.etapa(l) === 'ajustado');
  /* O OMIE IA só precisa do nome e da diferença. */
  const textoAjuste = ls => ls.map(l => l.nome + '  ' + C.sinal(l.dif)).join('\n');
  const noSismotel = () => C.sistemaDe($('emp').value) === 'Sismotel';
  function mostrarAjustes() {
    const falta = aAjustar(), feitos = jaAjustados(), ver = $('ajVer').value || 'falta';
    $('ajVer').replaceChildren(...[['falta', 'A ajustar (' + falta.length + ')'], ['feitos', 'Já ajustados (' + feitos.length + ')']].map(([v, t]) => { const o = el('option', '', t); o.value = v; return o; }));
    $('ajVer').value = ver;
    const fora = atual.linhas.filter(l => noLugar(l) && (K.etapa(l) === 'recontagem' || l.tipo === 'conflito'));
    $('ajFora').textContent = fora.length ? 'Ficam de fora (recontagem ou conflito): ' + fora.map(l => l.nome).join(', ') + '.' : '';
    const feito = ver === 'feitos';
    tabela('tAj', ['Feito', 'Setor', 'Produto', { n: 'Diferença' }], (feito ? feitos : falta).map(l => {
      const c = el('input'); c.type = 'checkbox'; c.checked = feito; c.disabled = !admin || !comMarcas; c.setAttribute('aria-label', 'Ajustado: ' + l.nome);
      c.onchange = () => marcar([l], () => ({ ajustado: c.checked }), l.nome + (c.checked ? ': marcado como ajustado.' : ': marcação desfeita.'));
      return [c, l.local, l.nome, difCel(l.dif)];
    }), feito ? 'Nada marcado como ajustado.' : 'Nenhum ajuste pendente.');
    /* Nos motéis (Sismotel) o ajuste é manual: não há o que copiar. */
    $('copia').hidden = $('copiar').hidden = !falta.length || noSismotel();
    $('copiaTxt').value = textoAjuste(falta);
    $('copiaTxt').rows = Math.min(12, Math.max(2, falta.length));
    $('ajTodos').hidden = !admin;
    $('ajTodos').disabled = !falta.length || !comMarcas;
  }
  $('ajVer').onchange = mostrarAjustes;
  $('copiar').onclick = async () => {
    const n = aAjustar().length;
    try { await navigator.clipboard.writeText($('copiaTxt').value); }
    catch (e) { $('copiaTxt').select(); if (!document.execCommand('copy')) return msg('Não consegui copiar. Selecione o texto da caixa e copie.'); }
    msg(n + ' item(ns) copiados. Cole no OMIE IA.');
  };
  $('ajTodos').onclick = () => {
    const ls = aAjustar();
    if (ls.length && confirm('Confirma que ' + ls.length + ' item(ns) já foram lançados no sistema?')) marcar(ls, () => ({ ajustado: true }), ls.length + ' item(ns) marcados como ajustados.');
  };

  const baixar = (nome, abas) => {
    const a = el('a'); a.href = URL.createObjectURL(new Blob([window.gerarXlsx(abas)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    a.download = nome; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  $('ajExcel').onclick = () => baixar('ajustes_' + pasta() + '_' + atual.data + '.xlsx', [{ nome: 'Ajustes', titulos: [0], larguras: [10, 36, 18, 10, 10, 10, 44],
    linhas: [['Código', 'Item', 'Setor', 'Sistema', 'Físico', 'Ajuste', 'Motivo'], ...aAjustar().map(l => [l.cod, l.nome, l.local, l.saldo, l.fisico, l.dif, C.textoMotivos(l.motivos)])] }]);

  /* ---------- setores ---------- */
  const setoresAB = () => $('sA').value && $('sB').value && $('sA').value !== $('sB').value
    ? K.setores(empresa(), atual, $('sA').value, $('sB').value).filter(l => l.nosDois && (!$('sDif').checked || [l.a, l.b].some(s => s.dif || s.conflito))) : [];
  /* Quando o saldo de cada grupo do setor foi informado neste computador (guardado em Informar saldo). */
  function saldoDoSetor(local) {
    const e = empresa(), dia = ler(KEY + '-saldo-em', {}), info = ler(KEY + '-saldo-em-info', {}), linhas = [];
    let velho = false;
    for (const g of Q.gruposDoLocal(e, local)) {
      const k = [e.id, local, g].join('|'), temSaldo = Q.itens(e, local, g).some(x => x.s.sys[x.it.id] !== undefined), d = dia[k], i = info[k];
      let t;
      if (!temSaldo) { t = 'sem saldo informado'; velho = true; }
      else if (!d) { t = 'data não registrada'; velho = true; }
      else { t = dataBR(d) + (i && i.dia === d && i.hora ? ' às ' + i.hora : '') + (i && i.dia === d && i.por ? ' · ' + i.por : ''); if (d !== $('data').value) velho = true; }
      linhas.push(Q.nomeGrupo(e, g) + ': ' + t);
    }
    return { linhas: linhas.length ? linhas : ['Sem itens neste setor.'], velho };
  }
  function cabSetor(local, cls) {
    const th = el('th', 'cab2 ' + cls), { linhas, velho } = saldoDoSetor(local), tip = el('span', 'tip', local + (velho ? ' ⚠' : ' ⓘ')), bal = el('span', 'bal' + (velho ? ' velho' : ''));
    th.colSpan = 3; tip.tabIndex = 0; bal.setAttribute('role', 'tooltip');
    bal.append(el('p', '', 'Saldo informado em:'));
    for (const t of linhas) bal.append(el('p', '', t));
    if (velho) bal.append(el('p', '', 'Confira se o saldo é o de ' + dataBR($('data').value) + '.'));
    tip.append(bal); th.append(tip); return th;
  }
  function mostrarSetores() {
    if (!$('sA').value || !$('sB').value) return $('tSet').replaceChildren(el('p', '', 'Esta empresa não tem setores para comparar.'));
    if ($('sA').value === $('sB').value) return $('tSet').replaceChildren(el('p', '', 'Escolha dois setores diferentes.'));
    const lado = s => [{ n: num(s.sistema) }, { n: s.conflito ? 'conflito' : s.contado === null ? 'não contado' : C.fmt(s.contado) }, difCel(s.dif)];
    const t = el('table'), h1 = el('tr'), h2 = el('tr'), linhas = setoresAB();
    for (const x of ['Código', 'Produto']) { const th = el('th', '', x); th.rowSpan = 2; h1.append(th); }
    h1.append(cabSetor($('sA').value, ''), cabSetor($('sB').value, 'b'));
    const ob = el('th', '', 'Observação'); ob.rowSpan = 2; h1.append(ob);
    for (let i = 0; i < 2; i++) for (const x of ['Sistema', 'Contado', 'Dif.']) h2.append(el('th', 'n', x));
    t.append(h1, h2);
    if (!linhas.length) { const tr = el('tr'), td = el('td', '', 'Nenhum produto em comum com contagem e saldo nos dois setores.'); td.colSpan = 7; tr.append(td); t.append(tr); }
    for (const l of linhas) {
      const tr = el('tr', l.transferencia ? 'transf' : '');
      const cel = (c, cls) => { const td = el('td', cls || ''); td.textContent = c; tr.append(td); };
      cel(l.cod); cel(l.nome);
      for (const s of [...lado(l.a), ...lado(l.b)]) cel(s.n, 'n ' + (s.cls || ''));
      const o = el('td'); if (l.transferencia) o.append(el('b', '', 'Possível transferência não lançada')); tr.append(o);
      t.append(tr);
    }
    $('tSet').replaceChildren(t);
  }
  $('sA').onchange = $('sB').onchange = $('sDif').onchange = mostrarSetores;
  $('sTroca').onclick = () => { const a = $('sA').value; $('sA').value = $('sB').value; $('sB').value = a; mostrarSetores(); };
  $('sExcel').onclick = () => $('sA').value && $('sB').value && $('sA').value !== $('sB').value && baixar('comparacao_setores_' + pasta() + '_' + atual.data + '.xlsx', K.planilhaSetores($('emp').value, atual.data, $('sA').value, $('sB').value, K.setores(empresa(), atual, $('sA').value, $('sB').value)));

  /* ---------- passo 3: concluir ---------- */
  function mostrarFim() {
    const n = e => atual.linhas.filter(l => K.etapa(l) === e).length, t = x => atual.linhas.filter(l => l.tipo === x).length;
    resumir('fResumo', [[dataBR(atual.data) + ' · itens', atual.resumo.total], ['Faltas', t('falta'), 'f'], ['Sobras', t('sobra'), 's'], ['Ajustados', n('ajustado')], ['A ajustar', K.ajustes(atual).length], ['Em recontagem', n('recontagem')]]);
    const avisos = [];
    if (K.ajustes(atual).length) avisos.push('Ainda há ajustes para lançar no sistema.');
    if (n('recontagem')) avisos.push(n('recontagem') + ' item(ns) em recontagem: a conferência só pode ser finalizada quando a recontagem voltar. Depois toque em Atualizar.');
    $('fAviso').textContent = avisos.join(' ');
    $('fNota').textContent = conf ? 'Finalizar encerra a conferência ' + Q.idTxt(conf.id) + ' e guarda no histórico as faltas e sobras dela.' + (conf.concluida ? ' Ela já foi finalizada: finalizar de novo substitui.' : '')
      : 'Finalizar guarda no histórico as faltas e sobras de todos os setores desta empresa nesta data. Finalizar de novo substitui.';
    $('guardar').disabled = !!n('recontagem');
  }
  $('excel').onclick = () => baixar('conferencia_' + pasta() + '_' + atual.data + (conf ? '_' + conf.id : '') + '.xlsx', K.planilha($('emp').value, atual));
  $('guardar').onclick = async () => {
    if (atual.linhas.some(l => K.etapa(l) === 'recontagem')) return mostrarFim();
    if (atual.data !== hoje() && !confirm('A comparação usa o saldo que está neste computador agora. Ele é o saldo de ' + dataBR(atual.data) + '?')) return;
    const falta = K.ajustes(atual).length;
    if (falta && !confirm(falta + ' item(ns) ainda não foram marcados como ajustados. Finalizar mesmo assim?')) return;
    if (conf && window.Faltas.temPlanilha($('emp').value, conf.local)) return abrirPlanilha();
    if (conf && window.Faltas.ehAlmox($('emp').value, conf.local)) return abrirAlmox();
    finalizar('');
  };
  async function finalizar(extra, antesDePerguntar) {
    let certo = false;
    $('guardar').disabled = true;
    try {
      const resultado = K.historico(atual);
      if (conf) {
        conferencias = (await chamar('concluirConferencia', { id: conf.id, resultado, diferencas: resultado.itens.length })).conferencias;
        conf = conferencias.find(c => c.id === conf.id) || conf;
        listarIds(); mostrarFim();
        msg('Conferência ' + Q.idTxt(conf.id) + ' finalizada e guardada no histórico.' + extra);
        certo = true;
        if (antesDePerguntar) await antesDePerguntar();
        perguntarProxima(extra);
      } else { await pedir('salvarComparacao', { resultado }); msg('Conferência finalizada e guardada no histórico.'); }
    } catch (e) { msg(e.message); }
    $('guardar').disabled = false;
    return certo;
  }

  /* Depois de finalizar: se há outra aberta na empresa, pergunta o que fazer, em vez de mudar sozinho. */
  function perguntarProxima(extra) {
    const abertas = doId().filter(c => !finalizada(c));
    if (!abertas.length) return;
    $('xTit').textContent = '✔ Conferência ' + Q.idTxt(conf.id) + ' finalizada';
    $('xExtra').textContent = extra.trim();
    $('xLista').replaceChildren(...abertas.map(c => {
      const caixa = el('div'), nome = Q.idTxt(c.id) + ' ' + c.local + ' · ' + Q.nomeGrupo(empresa(), c.grupo) + ' · ' + dataBR(c.data).slice(0, 5);
      caixa.className = 'prox';
      caixa.style.cssText = 'border:1px solid var(--bd);border-radius:10px;padding:10px;margin-bottom:8px';
      caixa.append(el('b', '', nome), el('div', 'nota', c.enviada ? 'Contagem recebida' : 'Aguardando contagem'));
      if (!c.enviada) return caixa;
      const botoes = el('div');
      botoes.style.cssText = 'display:flex;gap:6px;margin-top:6px';
      botoes.append(...[['Conferir', 'pend'], ['Ajustar', 'aj'], ['Finalizar', 'fim']].map(([texto, aba]) => {
        const b = botao(texto, () => { $('dProx').close(); abaAtual = passo = aba; verHist = false; escolher(c); buscar(); window.scrollTo(0, 0); });
        b.setAttribute('aria-label', texto + ' a conferência ' + Q.idTxt(c.id));
        b.style.cssText = 'flex:1;min-width:0;padding:8px 4px';
        return b;
      }));
      caixa.append(botoes);
      return caixa;
    }));
    $('dProx').showModal();
  }
  $('xFicar').onclick = () => $('dProx').close();

  /* ---------- planilha de faltas do mês: só grava depois da confirmação ---------- */
  const F = window.Faltas;
  let plano = null, idManual = '';
  const alvo = () => ({ arquivo: F.arquivo($('emp').value, conf.data), id: idManual, setor: conf.local, dia: Number(conf.data.slice(8)) });
  const lista = (titulo, nomes) => { const p = el('p', 'nota', titulo + ' ' + nomes.join(', ') + '.'); return p; };
  const qtd = (n, um, varios) => n + ' ' + (n === 1 ? um : varios);
  /* Faltas e sobras, com a quantidade ao lado, para conferir antes de gravar. */
  function mostrarDif(id, nota) {
    const dif = atual.linhas.filter(i => (i.tipo === 'falta' || i.tipo === 'sobra') && K.etapa(i) !== 'recontagem');
    $(id).replaceChildren(el('b', '', dif.length ? 'Itens com falta ou sobra' : 'Nenhum item com falta ou sobra.'), ...dif.map(i => {
      const d = el('div', 'linha entre'), q = el('b', '', (i.tipo === 'falta' ? 'Falta ' : 'Sobra ') + C.sinal(i.dif));
      d.style.cssText = 'padding:6px 0;border-bottom:1px solid var(--bd);flex-wrap:nowrap';
      q.style.cssText = 'white-space:nowrap;color:' + (i.tipo === 'falta' ? '#b00020' : '#1b6e3a');
      d.append(el('span', '', i.nome + nota(i)), q);
      return d;
    }));
  }
  function mostrarPlano() {
    const pares = ler(KEY + '-pares-faltas', {}), r = F.casar(atual.linhas, plano.linhas, pares), caixa = [];
    plano.casado = r;
    $('pNome').textContent = plano.nome;
    const faltas = r.gravar.filter(g => g.valor < 0).length, sobras = r.gravar.filter(g => g.valor > 0).length;
    $('pInfo').replaceChildren(el('div', '', 'Aba ' + plano.aba + ' · coluna do dia ' + alvo().dia),
      el('div', '', Q.nomeGrupo(empresa(), conf.grupo) + ' · ' + qtd(r.gravar.length, 'item', 'itens') + ' · ' + qtd(faltas, 'falta', 'faltas') + ' · ' + qtd(sobras, 'sobra', 'sobras')));
    mostrarDif('pDif', i => (r.semPar.some(x => x.item === i.nome) ? ' (não encontrado na planilha)' : ''));
    $('pAbrir').href = plano.url; $('pAbrir').hidden = false;
    for (const x of r.semPar) {
      const l = el('div'), abre = el('button'), painel = el('div'), topo = el('div'), busca = el('input'), nomesEl = el('div');
      const esc = (e, css) => { e.style.cssText = css; return e; };
      abre.type = 'button'; abre.className = 'escolhe'; abre.setAttribute('aria-expanded', 'false'); abre.setAttribute('aria-label', 'Escolha a linha da planilha para ' + x.item);
      abre.append(el('span', '', 'Escolha a linha da planilha'), el('span', '', '▾'));
      esc(abre, 'display:flex;justify-content:space-between;width:100%;margin-top:6px;border-radius:10px;font-weight:400;text-align:left');
      esc(painel, 'border:1px solid var(--bd);border-radius:10px;margin-top:4px;overflow:hidden'); painel.hidden = true;
      esc(topo, 'display:flex;align-items:center;gap:8px;padding:6px 10px;border-bottom:1px solid var(--bd)');
      busca.type = 'search'; busca.placeholder = 'Digite o item'; busca.autocomplete = 'off'; busca.setAttribute('aria-label', 'Filtrar a linha de ' + x.item);
      esc(busca, 'flex:1;min-width:0'); topo.append(el('span', '', '🔍'), busca);
      esc(nomesEl, 'max-height:220px;overflow:auto');
      const escolher = n => { pares[x.item] = n; localStorage.setItem(KEY + '-pares-faltas', JSON.stringify(pares)); mostrarPlano(); };
      const encher = () => {
        const nomes = F.filtrar(r.livres, busca.value);
        nomesEl.replaceChildren(...nomes.map(n => {
          const o = el('button', '', n); o.type = 'button'; o.className = 'opcao';
          esc(o, 'display:block;width:100%;border:0;border-radius:0;font-weight:400;text-align:left'); o.onclick = () => escolher(n); return o;
        }));
        if (!nomes.length) nomesEl.append(esc(el('div', 'nota', 'Nenhum item com esse nome'), 'padding:10px'));
      };
      const mostrar = sim => { painel.hidden = !sim; abre.setAttribute('aria-expanded', String(sim)); };
      abre.onclick = () => {
        mostrar(painel.hidden);
        if (painel.hidden) return;
        busca.value = ''; encher(); busca.focus(); painel.scrollIntoView({ block: 'nearest' });
      };
      busca.oninput = encher;
      /* Esc fecha só a lista, não a janela. */
      painel.onkeydown = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); mostrar(false); abre.focus(); } };
      painel.append(topo, nomesEl);
      l.style.marginBottom = '12px';
      l.append(el('div', '', x.item + ' (' + C.sinal(x.valor) + ') não encontrado:'), abre, painel); caixa.push(l);
    }
    if (r.fora.length) caixa.push(lista('Não serão gravados (sem contagem, sem saldo, conflito ou recontagem):', r.fora));
    if (r.trocados) caixa.push(el('p', 'nota', r.trocados + ' item(ns) já têm outro número neste dia e serão substituídos.'));
    $('pPend').replaceChildren(...caixa);
    $('pOk').textContent = r.trocados ? 'Substituir e gravar' : 'Confirmar e gravar';
    $('pOk').disabled = !r.gravar.length;
  }
  /* Aviso de virada: aparece na primeira gravação de um mês novo (neste computador). */
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  function avisarVirada(nome) {
    const antes = ler(KEY + '-faltas-ultima', {})[nome.split('_FALTAS_PDVS_')[1]];
    $('pVirada').hidden = !!idManual || !antes || antes === nome;
    if ($('pVirada').hidden) return;
    const mes = Number(nome.slice(0, 2)), ano = 2000 + Number(nome.slice(3, 5));
    const inicio = new Date(ano, mes - 2, 29), mesAntes = Number(antes.slice(0, 2));
    $('pVirada').replaceChildren(el('b', '', '🔔 O mês virou'), el('div', '', 'A partir de ' + dataBR([inicio.getFullYear(), String(inicio.getMonth() + 1).padStart(2, '0'), String(inicio.getDate()).padStart(2, '0')].join('-')).slice(0, 5)
      + ' você está preenchendo a planilha de ' + MESES[mes - 1] + '. A de ' + MESES[mesAntes - 1] + ' foi até 28/' + String(mesAntes).padStart(2, '0') + '.'));
  }
  async function procurar() {
    plano = null;
    const a = alvo();
    $('pNome').textContent = a.arquivo; $('pInfo').textContent = ''; $('pDif').replaceChildren(); $('pPend').replaceChildren(); $('pAbrir').hidden = true;
    $('pOk').disabled = true; $('pOk').textContent = 'Confirmar e gravar'; $('pMsg').textContent = 'Procurando a planilha…';
    try {
      const r = await chamar('planilhaFaltas', a);
      if (r.problema) return ($('pMsg').textContent = r.problema);
      plano = r; $('pMsg').textContent = '';
      avisarVirada(a.arquivo);
      mostrarPlano();
    } catch (e) { $('pMsg').textContent = e.message; }
  }
  function abrirPlanilha() {
    idManual = ''; $('pLink').value = ''; $('pLinkLinha').hidden = $('pVirada').hidden = true;
    semBarra('pMsg'); botoesDe('pOk').style.visibility = '';
    $('pTit').textContent = 'Finalizar conferência ' + Q.idTxt(conf.id) + ' · ' + dataBR(conf.data);
    $('dPla').showModal(); procurar();
  }
  $('pTrocar').onclick = e => { e.preventDefault(); if (gravando) return; $('pLinkLinha').hidden = false; $('pLink').focus(); };
  $('pUsar').onclick = () => {
    const id = F.idDoLink($('pLink').value);
    if (!id) return ($('pMsg').textContent = 'Esse não parece o link de uma planilha.');
    idManual = id; procurar();
  };
  $('pCancelar').onclick = () => $('dPla').close();
  $('pSem').onclick = () => { $('dPla').close(); finalizar(' Nada foi gravado na planilha.'); };
  /* Enquanto grava, nada na janela pode ser tocado nem fechado. */
  let gravando = false;
  function travar(sim) {
    gravando = sim;
    for (const id of ['pCancelar', 'pSem', 'pOk', 'pUsar']) $(id).disabled = sim;
    $('pPend').inert = sim;
  }
  /* Barra de etapas dentro da janela, acima dos botões. Mostra em que etapa está (o Google não informa porcentagem). */
  let relogio = 0;
  function barra(msgId, nomes, atual, texto, aviso, desde) {
    const m = $(msgId), id = msgId + 'Barra';
    clearInterval(relogio);
    let caixa = $(id);
    if (!caixa) { caixa = el('div'); caixa.id = id; caixa.style.marginTop = '12px'; m.before(caixa); }
    const trilho = el('div'); trilho.style.cssText = 'display:flex;gap:6px'; trilho.setAttribute('aria-hidden', 'true');
    trilho.append(...nomes.map((n, i) => {
      const e = el('div'), faixa = el('div'), nome = el('div', '', (i < atual ? '✔ ' : '') + n);
      e.style.flex = '1';
      faixa.style.cssText = 'height:6px;border-radius:3px;background:' + (i < atual ? '#1b6e3a' : i === atual ? (aviso ? '#b7791f' : '#172c4c') : '#d9dce1');
      nome.style.cssText = 'font-size:12px;margin-top:4px;font-weight:' + (i === atual ? 700 : 400) + ';opacity:' + (i <= atual ? 1 : .5);
      e.append(faixa, nome); return e;
    }));
    const linha = el('div'), fala = el('span', '', texto), tempo = el('span');
    linha.style.cssText = 'font-size:14px;margin-top:8px'; fala.setAttribute('role', 'status'); linha.append(fala, tempo);
    caixa.replaceChildren(trilho, linha);
    m.textContent = '';
    if (!desde) return;
    const contar = () => { tempo.textContent = ' ' + Math.round((Date.now() - desde) / 1000) + ' s'; };
    contar(); relogio = setInterval(contar, 1000);
  }
  function semBarra(msgId) { clearInterval(relogio); const c = $(msgId + 'Barra'); if (c) c.remove(); }
  const botoesDe = id => $(id).parentElement;
  /* Finaliza com a janela aberta; fecha sozinha depois de mostrar “Pronto”, antes de perguntar pela próxima. */
  async function concluirNaJanela(janela, msgId, nomes, feito, extra, soltar) {
    barra(msgId, nomes, 1, feito + ' Finalizando a conferência…');
    const fechar = () => { soltar(); semBarra(msgId); $(janela).close(); };
    const certo = await finalizar(extra, async () => {
      barra(msgId, nomes, 3, 'Conferência ' + Q.idTxt(conf.id) + ' finalizada.' + extra);
      botoesDe(janela === 'dPla' ? 'pOk' : 'aGerar').style.visibility = 'hidden';
      await new Promise(r => setTimeout(r, 1800));
      fechar();
    });
    if (!certo) { fechar(); msg(feito + ' Mas a conferência não foi finalizada: ' + $('msg').textContent + ' Finalize de novo.'); }
  }
  /* Esc não pode fechar a janela no meio. O foco sai do botão travado, por isso a escuta é na página. */
  const preso = () => ($('dPla').open && gravando) || ($('dAlm').open && $('aCancelar').disabled);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && preso()) e.preventDefault(); }, true);
  for (const id of ['dPla', 'dAlm']) $(id).addEventListener('cancel', e => { if (preso()) e.preventDefault(); });
  $('pOk').onclick = async () => {
    const r = plano.casado, faltam = r.semPar.length;
    if (faltam && !confirm(faltam + ' item(ns) não foram encontrados e ficarão sem gravar. Continuar?')) return;
    const a = alvo(), id = plano.id, nome = plano.nome, itens = r.gravar.map(x => ({ l: x.l, nome: x.nome, valor: x.valor }));
    const etapas = ['Gravar', 'Finalizar', 'Pronto'], desde = Date.now();
    const parar = texto => { travar(false); semBarra('pMsg'); $('pMsg').textContent = texto; };
    travar(true); barra('pMsg', etapas, 0, 'Gravando na planilha…', false, desde);
    let gravados;
    try { gravados = (await chamar('gravarFaltas', Object.assign({}, a, { id, itens }), 45000)).gravados; }
    catch (e) {
      if (!e.semResposta) return parar(e.message);
      barra('pMsg', ['Conferir', 'Finalizar', 'Pronto'], 0, 'O Google não respondeu. Conferindo a planilha…', true, desde);
      let linhas = null;
      try { linhas = (await chamar('planilhaFaltas', Object.assign({}, a, { id }), 30000)).linhas || null; } catch (x) { /* segue sem saber */ }
      if (!linhas || !F.gravou(linhas, itens)) {
        return parar(linhas ? 'O Google não respondeu e os números ainda não estão na planilha. Toque em gravar de novo.'
          : 'O Google não respondeu e não deu para conferir. Abra a planilha antes de continuar.');
      }
      gravados = itens.length;
    }
    const ultimas = ler(KEY + '-faltas-ultima', {});
    if (!idManual) ultimas[a.arquivo.split('_FALTAS_PDVS_')[1]] = a.arquivo;
    localStorage.setItem(KEY + '-faltas-ultima', JSON.stringify(ultimas));
    await concluirNaJanela('dPla', 'pMsg', etapas, gravados + ' item(ns) gravados.', ' ' + gravados + ' item(ns) gravados em ' + nome + '.', () => travar(false));
  };

  /* ---------- Almoxarifado: gerar uma planilha nova ---------- */
  function abrirAlmox() {
    const a = F.almox($('emp').value, conf.grupo, conf.data);
    $('aTit').textContent = 'Finalizar conferência ' + Q.idTxt(conf.id) + ' · ' + dataBR(conf.data);
    $('aSub').textContent = Q.nomeGrupo(empresa(), conf.grupo) + ' · ' + conf.local;
    $('aPasta').textContent = a.ano + '_ALMOXARIFADO / ' + a.mes;
    $('aNome').textContent = a.nome;
    $('aMsg').textContent = ''; $('aGerar').disabled = $('aSo').disabled = $('aCancelar').disabled = false;
    semBarra('aMsg'); botoesDe('aGerar').style.visibility = '';
    mostrarDif('aDif', () => '');
    $('dAlm').showModal();
  }
  $('aCancelar').onclick = () => $('dAlm').close();
  $('aSo').onclick = () => { $('dAlm').close(); finalizar(''); };
  $('aGerar').onclick = async () => {
    const etapas = ['Gerar', 'Finalizar', 'Pronto'];
    const soltar = () => { $('aSo').disabled = $('aCancelar').disabled = false; };
    $('aGerar').disabled = $('aSo').disabled = $('aCancelar').disabled = true;
    barra('aMsg', etapas, 0, 'Gerando a planilha…', false, Date.now());
    let g;
    try { g = await chamar('gerarPlanilhaAlmox', Object.assign(F.almox($('emp').value, conf.grupo, conf.data), { linhas: F.linhasAlmox(atual.linhas, C.textoMotivos) }), 90000); }
    catch (e) {
      semBarra('aMsg'); soltar(); $('aGerar').disabled = false;
      return ($('aMsg').textContent = e.semResposta ? 'O Google não respondeu. Veja na pasta se a planilha foi criada antes de gerar de novo.' : e.message);
    }
    await concluirNaJanela('dAlm', 'aMsg', etapas, 'Planilha criada.', ' Planilha ' + g.nome + ' criada na pasta do Almoxarifado.', soltar);
  };

  /* ---------- encerrar a contagem sem concluir, dizendo o motivo ---------- */
  const MOTIVOS_ENC = ['Não consegui contar', 'Contagem incompleta: faltaram itens', 'Saldo do sistema desatualizado'];
  $('encerrarContagem').onclick = () => {
    if (!atual && !(conf && !conf.concluida)) return;
    $('eMotivos').replaceChildren(...MOTIVOS_ENC.map(t => {
      const l = el('label', 'mot2'), r = el('input'); r.type = 'radio'; r.name = 'eMot'; r.value = t;
      l.append(r, el('span', '', t)); return l;
    }));
    $('eObs').value = ''; $('eMsg').textContent = '';
    $('eInfo').textContent = (conf ? 'Encerra a conferência ' + Q.idTxt(conf.id) : 'Encerra a contagem de ' + dataBR(atual.data)) + ' sem passar por Ajustar e Finalizar. Diga por que ela não foi concluída:';
    $('dEnc').showModal();
  };
  $('encerrarSem').onclick = () => $('encerrarContagem').onclick();
  $('eCancelar').onclick = () => $('dEnc').close();
  $('eOk').onclick = async () => {
    const marcado = document.querySelector('input[name=eMot]:checked');
    if (!marcado) return ($('eMsg').textContent = 'Escolha o motivo.');
    const motivo = marcado.value, observacao = $('eObs').value.trim();
    const encerramento = { motivo, observacao, por: estado.usuario, quando: hoje() + ' ' + agora() };
    $('eOk').disabled = true; $('eMsg').textContent = 'Encerrando…';
    try {
      const resultado = Object.assign(atual ? K.historico(atual) : { data: conf.data, itens: [] }, { encerramento });
      if (conf) {
        conferencias = (await chamar('concluirConferencia', { id: conf.id, resultado, diferencas: resultado.itens.length, encerrada: true, motivo, observacao })).conferencias;
        conf = conferencias.find(c => c.id === conf.id) || conf;
        listarIds(); mostrarFim();
        msg('Conferência ' + Q.idTxt(conf.id) + ' encerrada. Motivo: ' + motivo + '.');
      } else { await pedir('salvarComparacao', { resultado }); msg('Contagem encerrada. Motivo: ' + motivo + '.'); }
      $('dEnc').close();
    } catch (e) { $('eMsg').textContent = e.message; }
    $('eOk').disabled = false;
  };

  /* ---------- geral ---------- */
  let abaAtual = 'pend', passo = 'pend';
  function mostrarAba() {
    const ordem = ['pend', 'aj', 'fim'];
    for (const id of [...ordem, 'set']) $(id).hidden = id !== abaAtual;
    for (const b of $('passos').children) {
      b.classList.toggle('feito', ordem.indexOf(b.dataset.a) < ordem.indexOf(abaAtual));
      if (b.dataset.a === abaAtual) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
    }
    $('passos').hidden = abaAtual === 'set';
    $('fSetor').hidden = $('fGrupo').hidden = !atual || abaAtual === 'set' || abaAtual === 'fim';
    if (!atual) return;
    ({ pend: mostrarPendencias, aj: mostrarAjustes, set: mostrarSetores, fim: mostrarFim })[abaAtual]();
  }
  const ir = a => { msg(''); abaAtual = a; if (a !== 'set') passo = a; mostrarAba(); window.scrollTo(0, 0); };
  for (const b of $('passos').children) b.onclick = () => ir(b.dataset.a);
  document.querySelectorAll('[data-ir]').forEach(b => { b.onclick = () => ir(b.dataset.ir); });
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
  /* ---------- ID da conferência ---------- */
  let conferencias = [], conf = null;
  const doId = () => conferencias.filter(c => c.empresa === pasta()).sort((a, b) => b.id - a.id);
  const finalizada = c => !!c.concluida;
  const cancelada = c => !!(c.concluida && (c.encerrada || c.motivoEncerramento || c.motivo));
  /* Na lista do alto ficam só as abertas (e a que estiver sendo vista); as outras vão para o Histórico. */
  function listarIds() {
    const lista = doId().filter(c => !finalizada(c) || (conf && conf.id === c.id));
    $('fId').replaceChildren(...[['', 'Sem ID (por data)'], ...lista.map(c => [String(c.id), Q.idTxt(c.id) + ' ' + c.local + ' · ' + Q.nomeGrupo(empresa(), c.grupo) + ' ' + dataBR(c.data).slice(0, 5) + (finalizada(c) ? (cancelada(c) ? ' (encerrada)' : ' (concluída)') : '')])]
      .map(([v, t]) => { const o = el('option', '', t); o.value = v; return o; }));
    $('fId').value = conf && lista.some(c => c.id === conf.id) ? String(conf.id) : '';
    $('fId').hidden = !conferencias.length || modoSetores;
    listarHistorico();
  }
  let verHist = false;
  function listarHistorico() {
    const velhas = doId().filter(finalizada), mostrar = verHist && !!velhas.length;
    $('histBarra').hidden = modoSetores || !conferencias.length;
    $('histVazio').style.visibility = doId().some(c => !finalizada(c)) ? 'hidden' : '';
    $('bHist').hidden = !velhas.length;
    $('bHist').textContent = mostrar ? 'Ocultar histórico' : 'Histórico';
    $('bHist').setAttribute('aria-expanded', String(mostrar));
    $('hist').hidden = !mostrar;
    $('hist').closest('.miolo').classList.toggle('comHist', mostrar);
    if (!mostrar) return $('hist').replaceChildren();
    const t = el('table'), h = el('tr');
    for (const x of ['ID', 'Local', 'Grupo', 'Data', 'Situação', '']) h.append(el('th', '', x));
    t.append(h, ...velhas.map(c => {
      const tr = el('tr'), ver = el('button', 'mini', 'Ver'), sit = el('span', cancelada(c) ? 'pil cancelada' : 'pil', cancelada(c) ? 'Cancelada' : 'Concluída');
      ver.type = 'button'; ver.setAttribute('aria-label', 'Ver a conferência ' + Q.idTxt(c.id));
      ver.onclick = () => { verHist = false; escolher(c); buscar(); };
      const grupo = el('span', '', Q.nomeGrupo(empresa(), c.grupo));
      grupo.append(el('small', 'soCel', c.local));
      if (cancelada(c)) sit.title = 'Motivo: ' + (c.motivoEncerramento || c.motivo || '');
      for (const [v, cls] of [[Q.idTxt(c.id)], [c.local, 'quebra'], [grupo, 'quebra'], [dataBR(c.data).slice(0, 5)], [sit], [ver]]) {
        const td = el('td', cls || ''); td.append(v); tr.append(td);
      }
      return tr;
    }));
    $('hist').replaceChildren(t);
  }
  $('bHist').onclick = () => { verHist = !verHist; listarHistorico(); };
  function escolher(c) {
    conf = c || null;
    if (conf) $('data').value = conf.data;
    $('data').disabled = !!conf;
    listarIds();
  }
  /* Ao trocar de empresa: a conferência enviada mais nova que ainda está aberta. */
  const daVez = () => doId().find(c => c.enviada && !c.concluida) || null;

  async function buscar() {
    const data = $('data').value, v = ++vez;
    if (!data) return msg('Escolha a data.');
    $('encerrarSem').hidden = true;
    msg('Buscando…'); base = atual = null; aberto = ''; selecionados.clear(); $('corpo').hidden = true; $('corpo').inert = false; mostrarAba();
    const dias = conf ? Q.dias(conf.data, hoje()) : [data], emp = pasta(), memoria = Q.lerVisto(estado.usuario);
    /* O que foi visto antes aparece na hora, travado, até o Google responder. */
    const guardados = dias.map(d => memoria.contagens[emp + '|' + d]);
    let antigo = null;
    if (guardados.every(Boolean) && guardados.some(x => x.l.length)) {
      const r = montar(guardados.flatMap(x => x.l), memoria.pedidos[emp], data);
      if (r.enviadas) {
        antigo = new Date(Math.min(...guardados.map(x => x.quando))).toTimeString().slice(0, 5);
        pedido = memoria.pedidos[emp] || null;
        desenhar(r, memoria.marcas[emp + '|' + data] || {});
        $('corpo').inert = true; msg('Mostrando o último resultado. Atualizando…');
      }
    }
    try {
      /* Um pedido só traz o que o Google já tem pronto; o resto é buscado como antes. */
      const pedidos = [...dias.map(d => ({ acao: 'contagens', auth, empresa: emp, data: d })),
        { acao: 'lista', auth, versao: ler(KEY + '-lista', {}).versao || '' }, { acao: 'marcacoes', auth, empresa: emp, data }];
      const prontos = await Q.daMemoria((acao, d) => chamar(acao, d, 10000), pedidos);
      if (v !== vez) return;
      const consultar = (i, pedir2) => prontos[i] ? Promise.resolve(prontos[i]) : pedir2();
      /* As consultas saem juntas: cada ida ao Google demora, e em fila os tempos se somavam. */
      const porDia = {};
      const pContagens = (async () => {
        const todas = [];
        for (let i = 0; i < dias.length; i += 6) { /* no máximo 6 dias de uma vez */
          const rs = await Promise.all(dias.slice(i, i + 6).map((d, n) => consultar(i + n, () => chamar('contagens', { empresa: emp, data: d }))));
          rs.forEach((r, n) => {
            const l = r.arquivos.map(t => { try { return JSON.parse(t); } catch (e) { return null; } }).filter(Boolean);
            porDia[emp + '|' + dias[i + n]] = { quando: Date.now(), l };
            todas.push(...l);
          });
        }
        return todas;
      })();
      const pLista = consultar(dias.length, () => chamar('lista', { versao: pedidos[dias.length].versao }));
      const pMarcas = consultar(dias.length + 1, () => chamar('marcacoes', { empresa: emp, data })).catch(() => null);
      pLista.catch(() => {}); /* o erro é tratado no await abaixo */
      const contagens = await pContagens;
      if (v !== vez) return;
      /* Nada enviado na data: avisa já, sem esperar o resto. */
      if (!conf && !contagens.length) return esconder(), msg('Nenhuma contagem enviada em ' + dataBR(data) + ' para ' + $('emp').value + '.');
      const [lista, guardadas] = await Promise.all([pLista, pMarcas]);
      if (v !== vez) return;
      pedido = (lista.recontagens || {})[pasta()] || null;
      const r = montar(contagens, pedido, data);
      const nova = Q.lerVisto(estado.usuario);
      Object.assign(nova.contagens, porDia); nova.pedidos[emp] = pedido;
      if (guardadas) nova.marcas[emp + '|' + data] = guardadas.marcas || {};
      Q.guardarVisto(nova);
      $('corpo').inert = false;
      if (!r.enviadas) esconder();
      if (!r.enviadas && conf && !conf.concluida && podeEncerrar) $('encerrarSem').hidden = false;
      if (!r.enviadas) return msg(conf ? 'A contagem da conferência ' + Q.idTxt(conf.id) + ' ainda não chegou.' : 'Nenhuma contagem enviada em ' + dataBR(data) + ' para ' + $('emp').value + '.');
      comMarcas = !!guardadas;
      msg(comMarcas ? '' : 'Só consulta e recontagem: falta atualizar o script do Google para salvar observações, motivos e ajustes.');
      desenhar(r, (guardadas && guardadas.marcas) || {});
    } catch (e) { if (v === vez) msg(e.message + (antigo ? ' Mostrando o que foi visto às ' + antigo + '; toque em Atualizar (↻).' : '')); }
  }
  const montar = (contagens, ped, data) => conf ? Q.resultado(empresa(), conf, contagens, ped || null) : K.comparar(empresa(), contagens, { data, pedido: ped || null });
  const esconder = () => { base = atual = null; $('corpo').hidden = true; mostrarAba(); };
  function desenhar(r, m) {
      marcas = m; base = r;
      const unicos = k => [...new Set(r.linhas.map(l => l[k]).filter(Boolean))].sort().map(x => [x, x]);
      opcoes('fSetor', 'Todos os setores', unicos('local'));
      opcoes('fGrupo', 'Todos os grupos', unicos('familia'));
      opcoes('fQuem', 'Todos que contaram', r.responsaveis.map(x => [x, x]));
      const locais = C.locaisDe(empresa()), antesA = $('sA').value, antesB = $('sB').value;
      for (const id of ['sA', 'sB']) $(id).replaceChildren(...locais.map(l => el('option', '', l)));
      const padraoB = locais.find(l => C.norm(l) === 'bar da piscina') || locais.find(l => l !== C.ALMOX) || locais[0] || '';
      $('sA').value = locais.includes(antesA) ? antesA : (locais.includes(C.ALMOX) ? C.ALMOX : locais[0] || '');
      $('sB').value = locais.includes(antesB) ? antesB : padraoB;
      $('corpo').hidden = false;
      recalcular();
  }

  let ocupado = false;
  async function recontagem(itens, aviso) {
    if (ocupado) return;
    ocupado = true; for (const id of ['recontar', 'encerrar']) $(id).disabled = true;
    msg('Enviando…');
    try {
      const r = await pedir('recontagem', { data: base.data, quando: hoje() + ' ' + agora(), itens });
      pedido = r.pedido || null;
      for (const l of base.linhas) {
        if (!pedido || pedido.data !== base.data || !pedido.itens.includes(l.chave)) Object.assign(l, { pedidoEm: '', recontado: false });
        else if (itens.includes(l.chave)) Object.assign(l, { pedidoEm: (pedido.desde || {})[l.chave] || pedido.quando, recontado: false });
      }
      selecionados.clear(); recalcular();
      const faltam = base.linhas.filter(l => l.pedidoEm && !l.recontado).length;
      msg(!itens.length && faltam ? 'O Google ainda mostra ' + faltam + ' item(ns) em recontagem. Toque em Atualizar (↻) e tente de novo.' : aviso);
    } catch (e) { msg(e.message); }
    ocupado = false; for (const id of ['recontar', 'encerrar']) $(id).disabled = false; contarSelecao();
  }
  $('recontar').onclick = () => { if (confirm('Pedir recontagem de ' + selecionados.size + ' item(ns)? A contagem anterior deles é apagada nos aparelhos de contagem.')) recontagem([...selecionados], 'Recontagem pedida.'); };
  $('encerrar').onclick = () => { if (confirm('Encerrar todas as recontagens pedidas desta empresa?')) recontagem([], 'Recontagens encerradas.'); };

  const minhas = C.empresasVisiveis(estado, estado.usuario);
  $('emp').replaceChildren(...minhas.map(e => el('option', '', e.nome)));
  $('emp').value = (minhas.find(e => e.id === estado.sel.emp) || minhas[0]).nome;
  $('data').value = hoje();
  $('buscar').onclick = buscar;
  $('emp').onchange = () => { verHist = false; escolher(null); if (!modoSetores) escolher(daVez()); if (!conf) $('data').value = hoje(); buscar(); };
  $('data').onchange = buscar;
  $('fId').onchange = () => { escolher(conferencias.find(c => String(c.id) === $('fId').value)); buscar(); };
  for (const id of ['fSit', 'fQuem']) $(id).onchange = mostrarPendencias;
  for (const id of ['fSetor', 'fGrupo']) $(id).onchange = () => { selecionados.clear(); mostrarAba(); };
  $('fBusca').oninput = mostrarPendencias;
  /* A lupa abre o campo de busca; ao fechar, a busca é limpa e a lista volta inteira. */
  $('bLupa').onclick = () => {
    const abrir = $('fBusca').hidden;
    $('fBusca').hidden = !abrir; $('bLupa').setAttribute('aria-expanded', String(abrir));
    if (abrir) $('fBusca').focus(); else if ($('fBusca').value) { $('fBusca').value = ''; mostrarPendencias(); }
  };
  if (modoSetores) {
    abaAtual = 'set'; passo = 'set';
    $('titulo').textContent = 'Comparar setores'; document.title = 'Comparar setores — Conferência de Estoque';
    for (const id of ['sA', 'sB', 'sTroca']) $(id).hidden = false;
    $('navConf').removeAttribute('aria-current'); $('navSet').setAttribute('aria-current', 'page');
  }
  mostrarAba();
  (async () => {
    msg('Buscando…');
    /* Comparar setores não usa o ID: não busca a lista de conferências. */
    const pedidaId = new URLSearchParams(location.search).get('id');
    const abrir = () => {
      const pedida = conferencias.find(c => String(c.id) === pedidaId);
      if (pedida) { const e = Q.empresaDe(minhas, pedida.empresa); if (e) $('emp').value = e.nome; }
      if (modoSetores) escolher(null); else escolher(pedida && pasta() === pedida.empresa ? pedida : daVez());
      buscar();
    };
    const memoria = Q.lerVisto(estado.usuario);
    const lembrada = !modoSetores && memoria.conferencias;
    if (lembrada) { conferencias = lembrada; abrir(); }
    if (modoSetores) return abrir();
    try {
      const novas = (await chamar('conferencias')).conferencias;
      const antes = conf && JSON.stringify(conf), id = conf && conf.id;
      conferencias = novas;
      const m = Q.lerVisto(estado.usuario); m.conferencias = novas; Q.guardarVisto(m);
      if (!lembrada) return abrir();
      const igual = novas.find(c => c.id === id);
      if (!igual || JSON.stringify(igual) !== antes) abrir(); else { conf = igual; listarIds(); }
    } catch (e) { if (!lembrada) { conferencias = []; /* sem internet ou script antigo: segue por data */ abrir(); } }
  })();
})();
