/* Conferência no computador (Conferir, Ajustar, Concluir): usa o saldo e o login deste navegador e as contagens do Drive. Somente quantidades. */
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

  let estado = null;
  try { estado = C.lerBackup(localStorage.getItem(KEY)); } catch (e) { /* sem dados */ }
  const servidor = ler(KEY + '-servidor', null);
  let sessao = ''; try { sessao = sessionStorage.getItem(KEY + '-sessao'); } catch (e) { /* sem sessão */ }
  if (!estado || !servidor || sessao !== hoje() || !estado.usuario) {
    msg('Abra o app neste computador, conecte ao Google e entre com o seu login. Depois toque em Conferência.');
    for (const id of ['emp', 'data', 'buscar']) $(id).disabled = true;
    return;
  }
  if (!C.permitido(estado, estado.usuario, 'consulta')) {
    msg('A Conferência não está liberada para o seu usuário. Fale com o administrador.');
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
    $('loteMot').disabled = !selecionados.size || !comMarcas;
  }
  const resumir = (destino, partes) => $(destino).replaceChildren(...partes.map(([t, v, cls]) => {
    const e = el('span', '', t + ' '); e.append(el('strong', cls || '', String(v))); return e;
  }));

  function detalhe(l) {
    const tr = el('tr', 'abre'), td = el('td');
    td.colSpan = 9; tr.append(td);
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

  const abrir = chave => { aberto = aberto === chave ? '' : chave; mostrarPendencias(); };
  function celMotivo(l) {
    const td = el('td'), motivos = l.motivos || [], obs = [l.obs && 'Contagem: ' + l.obs, l.obsConf && l.obsPor + ': ' + l.obsConf].filter(Boolean);
    const resto = l.dif ? C.semMotivo(motivos, l.dif) : 0;
    let b;
    if (!motivos.length && !obs.length) {
      if (!l.dif) return td;
      b = botao(admin ? '+ Informar motivo' : '+ Observação', () => abrir(l.chave), 'mini informar');
      td.append(b);
    } else {
      const caixa = el('span', 'mot'), balao = el('span', 'balao');
      const rotulo = [motivos.length ? motivos.length + (motivos.length > 1 ? ' motivos' : ' motivo') : '', obs.length ? 'obs.' : ''].filter(Boolean).join(' · ');
      b = botao('ⓘ ' + rotulo, () => abrir(l.chave), 'mini');
      balao.setAttribute('role', 'tooltip');
      for (const x of motivos) balao.append(el('p', '', C.nomeMotivo(x.m) + ': ' + C.fmt(x.q)));
      if (motivos.length) balao.append(el('p', '', 'Informado por ' + l.motPor));
      for (const t of obs) balao.append(el('p', '', 'Obs. ' + t));
      caixa.append(b, balao); td.append(caixa);
      if (l.dif && resto) td.append(el('small', '', resto > 0 ? 'Sem motivo: ' + C.fmt(resto) : 'Motivos passam da diferença'));
    }
    b.setAttribute('aria-label', 'Motivo e observação de ' + l.nome);
    b.setAttribute('aria-expanded', aberto === l.chave);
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
    $('copia').hidden = $('copiar').hidden = !falta.length;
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
  const setoresB = () => $('sB').value ? K.setores(empresa(), atual, C.ALMOX, $('sB').value).filter(l => l.nosDois && (!$('sDif').checked || [l.a, l.b].some(s => s.dif || s.conflito))) : [];
  function mostrarSetores() {
    const lado = s => [{ n: num(s.sistema) }, { n: s.conflito ? 'conflito' : s.contado === null ? 'não contado' : C.fmt(s.contado) }, difCel(s.dif)];
    const b = $('sB').value || 'outro setor';
    tabela('tSet', ['Código', 'Produto', { n: 'Almox. sistema' }, { n: 'contado' }, { n: 'dif.' }, { n: b + ' sistema' }, { n: 'contado' }, { n: 'dif.' }, 'Observação'],
      setoresB().map(l => [l.cod, l.nome, ...lado(l.a), ...lado(l.b), l.transferencia ? 'Possível transferência não lançada' : '']), 'Nenhum produto para comparar.');
  }
  $('sB').onchange = $('sDif').onchange = mostrarSetores;
  $('sExcel').onclick = () => $('sB').value && baixar('comparacao_setores_' + pasta() + '_' + atual.data + '.xlsx', K.planilhaSetores($('emp').value, atual.data, C.ALMOX, $('sB').value, K.setores(empresa(), atual, C.ALMOX, $('sB').value)));

  /* ---------- passo 3: concluir ---------- */
  function mostrarFim() {
    const n = e => atual.linhas.filter(l => K.etapa(l) === e).length, t = x => atual.linhas.filter(l => l.tipo === x).length;
    resumir('fResumo', [[dataBR(atual.data) + ' · itens', atual.resumo.total], ['Faltas', t('falta'), 'f'], ['Sobras', t('sobra'), 's'], ['Ajustados', n('ajustado')], ['A ajustar', K.ajustes(atual).length], ['Em recontagem', n('recontagem')]]);
    const avisos = [];
    if (K.ajustes(atual).length) avisos.push('Ainda há ajustes para lançar no sistema.');
    if (n('recontagem')) avisos.push(n('recontagem') + ' item(ns) em recontagem: a conferência só conclui quando a recontagem voltar. Depois toque em Atualizar.');
    $('fAviso').textContent = avisos.join(' ');
    $('fNota').textContent = conf ? 'Concluir encerra a conferência ' + Q.idTxt(conf.id) + ' e guarda no histórico as faltas e sobras dela.' + (conf.concluida ? ' Ela já foi concluída: concluir de novo substitui.' : '')
      : 'Concluir guarda no histórico as faltas e sobras de todos os setores desta empresa nesta data. Concluir de novo substitui.';
    $('guardar').disabled = !!n('recontagem');
  }
  $('excel').onclick = () => baixar('conferencia_' + pasta() + '_' + atual.data + (conf ? '_' + conf.id : '') + '.xlsx', K.planilha($('emp').value, atual));
  $('guardar').onclick = async () => {
    if (atual.linhas.some(l => K.etapa(l) === 'recontagem')) return mostrarFim();
    if (atual.data !== hoje() && !confirm('A comparação usa o saldo que está neste computador agora. Ele é o saldo de ' + dataBR(atual.data) + '?')) return;
    const falta = K.ajustes(atual).length;
    if (falta && !confirm(falta + ' item(ns) ainda não foram marcados como ajustados. Concluir mesmo assim?')) return;
    $('guardar').disabled = true;
    try {
      const resultado = K.historico(atual);
      if (conf) {
        conferencias = (await chamar('concluirConferencia', { id: conf.id, resultado, diferencas: resultado.itens.length })).conferencias;
        conf = conferencias.find(c => c.id === conf.id) || conf;
        listarIds(); mostrarFim();
        msg('Conferência ' + Q.idTxt(conf.id) + ' concluída e guardada no histórico.');
      } else { await pedir('salvarComparacao', { resultado }); msg('Conferência concluída e guardada no histórico.'); }
    } catch (e) { msg(e.message); }
    $('guardar').disabled = false;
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
    $('bSetores').textContent = abaAtual === 'set' ? '← Voltar à conferência' : 'Comparar setores';
    $('bSetores').setAttribute('aria-pressed', abaAtual === 'set');
    $('bSetores').hidden = !atual || !!conf;
    if (!atual) return;
    ({ pend: mostrarPendencias, aj: mostrarAjustes, set: mostrarSetores, fim: mostrarFim })[abaAtual]();
  }
  const ir = a => { msg(''); abaAtual = a; if (a !== 'set') passo = a; mostrarAba(); window.scrollTo(0, 0); };
  for (const b of $('passos').children) b.onclick = () => ir(b.dataset.a);
  document.querySelectorAll('[data-ir]').forEach(b => { b.onclick = () => ir(b.dataset.ir); });
  $('bSetores').onclick = () => ir(abaAtual === 'set' ? passo : 'set');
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
  function listarIds() {
    const lista = doId();
    $('fId').replaceChildren(...[['', 'Sem ID (por data)'], ...lista.map(c => [String(c.id), Q.idTxt(c.id) + ' ' + c.local + ' · ' + Q.nomeGrupo(empresa(), c.grupo) + ' ' + dataBR(c.data).slice(0, 5) + (c.concluida ? ' (concluída)' : '')])]
      .map(([v, t]) => { const o = el('option', '', t); o.value = v; return o; }));
    $('fId').value = conf && lista.some(c => c.id === conf.id) ? String(conf.id) : '';
    $('fId').hidden = !conferencias.length;
  }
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
    msg('Buscando…'); base = atual = null; aberto = ''; selecionados.clear(); $('corpo').hidden = true; mostrarAba();
    try {
      const contagens = [];
      for (const d of conf ? Q.dias(conf.data, hoje()) : [data]) {
        contagens.push(...(await pedir('contagens', { data: d })).arquivos.map(t => { try { return JSON.parse(t); } catch (e) { return null; } }).filter(Boolean));
      }
      const lista = await chamar('lista', { versao: ler(KEY + '-lista', {}).versao || '' });
      let guardadas = null;
      try { guardadas = await pedir('marcacoes', { data }); } catch (e) { guardadas = null; }
      if (v !== vez) return;
      pedido = (lista.recontagens || {})[pasta()] || null;
      const r = conf ? Q.resultado(empresa(), conf, contagens, pedido) : K.comparar(empresa(), contagens, { data, pedido });
      if (!r.enviadas) return msg(conf ? 'A contagem da conferência ' + Q.idTxt(conf.id) + ' ainda não chegou.' : 'Nenhuma contagem enviada em ' + dataBR(data) + ' para ' + $('emp').value + '.');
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
  opcoes('loteMot', 'Aplicar motivo aos selecionados…', C.MOTIVOS);
  $('buscar').onclick = buscar;
  $('emp').onchange = () => { escolher(null); escolher(daVez()); if (!conf) $('data').value = hoje(); buscar(); };
  $('data').onchange = buscar;
  $('fId').onchange = () => { escolher(conferencias.find(c => String(c.id) === $('fId').value)); buscar(); };
  for (const id of ['fSit', 'fQuem']) $(id).onchange = mostrarPendencias;
  for (const id of ['fSetor', 'fGrupo']) $(id).onchange = () => { selecionados.clear(); mostrarAba(); };
  $('fBusca').oninput = mostrarPendencias;
  mostrarAba();
  (async () => {
    msg('Buscando…');
    try { conferencias = (await chamar('conferencias')).conferencias; } catch (e) { conferencias = []; /* sem internet ou script antigo: segue por data */ }
    const pedida = conferencias.find(c => String(c.id) === new URLSearchParams(location.search).get('id'));
    if (pedida) { const e = Q.empresaDe(estado.empresas, pedida.empresa); if (e) $('emp').value = e.nome; }
    escolher(pedida && pasta() === pedida.empresa ? pedida : daVez());
    buscar();
  })();
})();
