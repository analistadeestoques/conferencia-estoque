/* Conferência no computador (Conferir, Ajustar, Finalizar): usa o saldo e o login deste navegador e as contagens do Drive. Somente quantidades. */
(function () {
  'use strict';
  const C = window.Core, K = window.Comparar, Q = window.Conf, M = window.Motel, KEY = 'conferencia-estoque-v1';
  const $ = id => document.getElementById(id);
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
  const botao = (texto, acao, cls) => { const b = el('button', cls || '', texto); b.type = 'button'; b.onclick = acao; return b; };
  const ler = (k, v) => { try { return JSON.parse(localStorage.getItem(k)) || v; } catch (e) { return v; } };
  const hoje = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  const agora = () => new Date().toTimeString().slice(0, 8).replace(':', 'h').replace(':', '-');
  const dataBR = d => d.split('-').reverse().join('/');
  const msg = t => { $('msg').textContent = t; if (t === 'Buscando…' && window.Espera) window.Espera($('msg')); };
  const num = n => n === null || n === undefined ? '' : C.fmt(n);

  /* Versão no rodapé do menu (a primeira linha do histórico é a atual) e botão Sair. */
  const atualV = ((window.NOVIDADES || [])[0] || [])[0];
  if (atualV) $('ver').textContent = 'Versão ' + String(atualV).split('').join('.');
  $('sair').onclick = () => { try { sessionStorage.removeItem(KEY + '-sessao'); } catch (e) { /* sem sessão */ } location.href = './'; };
  let estado = null;
  try { estado = C.lerBackup(localStorage.getItem(KEY)); } catch (e) { /* sem dados */ }
  /* Com as pessoas no banco, o aparelho pode não ter Google nenhum: só as planilhas precisam dele. */
  const pessoasNoBanco = () => !!(window.Virada && window.Virada.pessoasNoBanco());
  const servidor = ler(KEY + '-servidor', null) || (pessoasNoBanco() ? { url: '', chave: '' } : null);
  let sessao = ''; try { sessao = sessionStorage.getItem(KEY + '-sessao'); } catch (e) { /* sem sessão */ }
  /* Aparelho já ligado, só falta entrar: vai para a tela de entrada e volta para cá depois. */
  if (estado && servidor && (estado.usuarios || []).length && (sessao !== hoje() || !estado.usuario)) {
    let guardou = false;
    try { sessionStorage.setItem(KEY + '-voltar', 'tratamento.html' + location.search); guardou = true; } catch (e) { /* sem sessão: fica o aviso */ }
    if (guardou) return location.replace('./');
  }
  if (!estado || !servidor || sessao !== hoje() || !estado.usuario) {
    msg('Abra o app neste computador, conecte ao Google e entre com o seu login. Depois toque em Conferência.');
    for (const id of ['emp', 'data', 'buscar', 'relDia']) $(id).disabled = true;
    return;
  }
  /* Já entrou: nome e Sair aparecem mesmo sem permissão, para dar para trocar de usuário. */
  $('quem').textContent = estado.usuario;
  /* Para a janela Aparência, que aqui não tem o app.js. */
  window.QuemSou = () => ({ usuario: estado.usuario, empresas: C.empresasVisiveis(estado).map(e => e.nome), telas: [['', 'Início'], ['conf', 'Conferência'], ['req', 'Requisição']].filter(v => !v[0] || C.podeTela(estado, estado.usuario, v[0])) });
  $('sair').hidden = false;
  /* O mesmo menu do Início: tela que a pessoa não abre não aparece. */
  for (const b of document.querySelectorAll('#lado button[data-para]')) {
    const t = b.id === 'navConf' || b.id === 'navSet' ? 'conf' : { './#requisicao': 'req', './#perdas': 'perdas', './#cadastros': 'cad' }[b.dataset.para];
    b.hidden = !!t && !C.podeTela(estado, estado.usuario, t);
  }
  if (!C.permitido(estado, estado.usuario, 'ver')) {
    msg('A Conferência não está liberada para o seu usuário. Fale com o administrador.');
    for (const id of ['emp', 'data', 'buscar', 'relDia']) $(id).disabled = true;
    return;
  }
  /* "admin" = pode ajustar: o administrador ou quem ele liberou. Finalizar é outra marca. */
  const admin = !!estado.admin && C.permitido(estado, estado.usuario, 'ajustar'), podeFinalizar = !!estado.admin && C.permitido(estado, estado.usuario, 'finalizar'),
    auth = (estado.chaves || {})[estado.usuario] || estado.pins[estado.usuario];
  const podeRecontar = C.permitido(estado, estado.usuario, 'recontagem');
  const podeEncerrar = podeFinalizar || (!!estado.admin && C.permitido(estado, estado.usuario, 'criar'));
  $('encerrarContagem').hidden = !podeEncerrar;
  $('tPend').classList.toggle('semMarcar', !podeRecontar); /* as caixinhas só servem para pedir recontagem */
  for (const id of ['recontar', 'encerrar']) $(id).hidden = !podeRecontar;
  /* Só os passos que a pessoa faz. Quem só vê fica no Conferir, sem barra de passos. */
  for (const [a, sim] of [['aj', admin], ['fim', podeFinalizar]]) for (const b of document.querySelectorAll('#passos [data-a="' + a + '"], [data-ir="' + a + '"]')) b.hidden = !sim;
  $('passos').hidden = !admin && !podeFinalizar;

  /* Sem resposta no prazo, desiste: nenhuma tela fica esperando para sempre.
     O abort() do fetch deveria bastar sozinho, mas já se viu na prática (motel, 07/12) a tela
     passar do prazo e nunca sair de "Gravando": por segurança, uma segunda contagem (prazo + 2s)
     também desiste, mesmo que o fetch/abort não tenha resolvido ainda. */
  /* A VIRADA (22/12/2026): a mesma porta do app.js, aqui no Tratamento. A
     ação que o banco já faz não vai mais ao Google. */
  async function chamar(acao, dados, prazo) {
    if (window.Virada && window.Virada.cuidaDe(acao)) {
      return window.Virada.acao(acao, dados, () => chamarGoogle(acao, dados, prazo));
    }
    return chamarGoogle(acao, dados, prazo);
  }
  async function chamarGoogle(acao, dados, prazo) {
    if (!servidor.url) throw new Error('Para mexer nas planilhas, conecte este computador ao Google em Configurações.');
    /* O script pergunta ao banco quem é a pessoa (Correcoes.gs): vai o passe, e não a senha embaralhada. */
    if (pessoasNoBanco()) {
      const t = await window.Supa.token();
      if (!t) throw new Error('Sem acesso ao banco. Saia e entre de novo no app.');
      dados = Object.assign({}, dados, { auth: 'sb:' + t });
    }
    const limite = prazo || 60000, corta = new AbortController(), t = setTimeout(() => corta.abort(), limite);
    const pedido = fetch(servidor.url, { method: 'POST', body: JSON.stringify(Object.assign({ acao, chave: servidor.chave, auth }, dados)), signal: corta.signal }).then(resp => resp.json());
    pedido.catch(() => { /* se o seguro vencer primeiro, o erro do pedido original não precisa aparecer de novo */ });
    const seguro = new Promise((_, rej) => setTimeout(() => rej(new Error('prazo esgotado')), limite + 2000));
    let r;
    try { r = await Promise.race([pedido, seguro]); }
    catch (e) { throw Object.assign(new Error('Sem conexão com o Google. Tente de novo.'), { semResposta: true }); }
    finally { clearTimeout(t); }
    if (!r || !r.ok) throw new Error((r && r.erro) || 'O Google não respondeu como esperado.');
    return r;
  }
  /* Etapa 7: a lista de conferências pode vir do banco, com a chavinha
     "Ler as conferências do banco". Em qualquer dúvida o banco.js devolve
     nada e a tela pede ao Google, como sempre. Gravar (criar, concluir,
     excluir) continua indo so ao Google, que é quem dá o número. */
  /* 23/12/2026: sendo o banco o original, o Google deixa de ser plano B —
     a planilha dele parou em 22/12, e cair para ela faz a conferência de
     hoje sumir da lista e dá "não está no banco" ao concluir. */
  const noBanco = acao => { try { return !!(window.Virada && window.Virada.cuidaDe(acao)); } catch (e) { return false; } };
  async function listaConferencias(prazo) {
    const original = noBanco('criarConferencia');
    if (window.Banco) {
      try { const r = await window.Banco.lerConferencias(); if (r) return r; } catch (e) { if (original) throw e; /* senão, vale o Google */ }
    }
    if (original) throw new Error('Não consegui ler as conferências do banco agora.');
    return (await chamar('conferencias', {}, prazo)).conferencias;
  }
  /* Depois da virada o banco é o original: não se escreve a cópia por cima dele. */
  const copiarConf = l => { try { if (window.Banco && l && !noBanco('criarConferencia')) window.Banco.espelharConferencias(l, true).catch(() => {}); } catch (e) { /* nunca atrapalha */ } };
  /* Etapa 9: as marcacoes e os resultados guardados tambem podem vir do
     banco. Com a chavinha `tratamento` ligada, ele e o unico lugar (ler e
     gravar); a planilha de faltas continua sendo do Google. */
  async function marcacoesDe(emp, data) {
    if (noBanco('marcacoes')) return (await chamar('marcacoes', { empresa: emp, data })).marcas || {};
    if (window.Banco) {
      try { const r = await window.Banco.lerMarcacoes(emp, data); if (r) return r; } catch (e) { /* vale o Google */ }
    }
    const r = await chamar('marcacoes', { empresa: emp, data });
    try { if (window.Banco) window.Banco.espelharMarcacoes(emp, data, r.marcas || {}).catch(() => {}); } catch (e) { /* nunca atrapalha */ }
    return r.marcas || {};
  }
  async function resultadosDe(emp, ano, prazo) {
    if (noBanco('comparacoes')) return (await chamar('comparacoes', { empresa: emp, ano: ano }, prazo)).resultados || [];
    if (window.Banco) {
      try { const r = await window.Banco.lerResultados(emp, ano); if (r) return r; } catch (e) { /* vale o Google */ }
    }
    const r = await chamar('comparacoes', { empresa: emp, ano: ano }, prazo);
    try { if (window.Banco) window.Banco.espelharResultados(emp, r.resultados || []).catch(() => {}); } catch (e) { /* nunca atrapalha */ }
    return r.resultados || [];
  }
  /* O Relatorio por dia e so leitura: pode vir do banco, com a prova do
     banco.js. A tela principal e a comparacao continuam no Google (ver
     notas.md: a tela principal usa `soDia`, que eu nao sei reproduzir sem
     ler o script do Google, e a comparacao PRECISA do Google para comparar). */
  async function contagensDoDiaTrat(emp, data) {
    const doGoogle = async () => (await chamar('contagens', { empresa: emp, data })).arquivos
      .map(t => { try { return JSON.parse(t); } catch (x) { return null; } }).filter(Boolean);
    /* Com a virada ligada, `chamar('contagens')` já é o banco. */
    if (window.Virada && window.Virada.cuidaDe('contagens')) return doGoogle();
    if (!window.Banco || !window.Banco.contagensDoDia) return doGoogle();
    return window.Banco.contagensDoDia(emp, data, doGoogle);
  }

  /* tratamento.html?setores=1: tela Comparar setores (sem ID, usa as contagens da data). */
  const modoSetores = new URLSearchParams(location.search).has('setores');
  let base = null, atual = null, lidas = [], marcas = {}, pedido = null, comMarcas = true, aberto = '', vez = 0;
  const selecionados = new Set();
  /* Saldo guardado de cada conferência (id → saldo do dia dela). Sem ID, valem os da data da tela. */
  let saldos = {};
  const guardado = c => c ? saldos[c.id] || null : null;
  const empresaBase = () => estado.empresas.find(e => e.nome === $('emp').value);
  const doDia = () => Object.values(saldos).filter(g => g && g.data === $('data').value);
  const empresa = () => conf ? Q.comSaldoGuardado(empresaBase(), [guardado(conf)])
    : Q.comSaldoGuardado(empresaBase(), doDia(), false);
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

  /* Verdadeiro quando a conferência da linha já foi concluída (com ID escolhido, é a própria;
     sem ID, por data, procura entre as conferências que casam com o setor/grupo da linha). */
  const finalizadaDaLinha = l => conf ? finalizada(conf)
    : !!doId().find(c => c.data === atual.data && c.local === l.local && Q.casa(l.familia, c.grupo) && finalizada(c));

  /* Motivo e observação vêm só do aplicativo de contagem. Aqui ficam apenas as ações do computador. */
  function detalhe(l) {
    const tr = el('tr', 'abre'), td = el('td');
    td.colSpan = nColunas(); tr.append(td);
    if (!admin) { td.append(el('small', '', 'Motivo e observação vêm do aplicativo de contagem.')); return tr; }
    if (finalizadaDaLinha(l)) { td.append(el('small', '', 'Esta conferência já foi concluída: não é possível corrigir, resolver ou ajustar aqui.')); return tr; }
    const l2 = el('div', 'linha');
    const q = el('input'); q.inputMode = 'decimal'; q.placeholder = 'Nova quantidade'; q.setAttribute('aria-label', 'Quantidade corrigida');
    const porque = el('input'); porque.maxLength = 500; porque.placeholder = 'Por que corrigir'; porque.setAttribute('aria-label', 'Motivo da correção');
    l2.append(q, porque, botao('Corrigir quantidade', () => {
      const v = C.numsContagem(q.value);
      if (!v || v.length !== 1) return msg('Digite só a nova quantidade.');
      if (C.duvidaMilhar(q.value).length) return msg('Escreva sem ponto: ' + q.value.trim().replace('.', '') + ', ou com vírgula: ' + q.value.trim().replace('.', ',') + '.');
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
    /* Solto na janela: dentro da tabela, que rola, o balão saía cortado quando havia poucas linhas. */
    const abrirBalao = () => {
      /* Com letra maior, a página usa zoom, e a posição do balão é contada dentro dele. */
      const z = b.currentCSSZoom || 1, r = b.getBoundingClientRect();
      Object.assign(balao.style, { position: 'fixed', right: Math.max(8, innerWidth - r.left + 8) / z + 'px', top: '0px' });
      balao.style.top = Math.max(8, Math.min(r.top - 10, innerHeight - balao.offsetHeight * z - 8)) / z + 'px';
    };
    caixa.addEventListener('mouseenter', abrirBalao); caixa.addEventListener('focusin', abrirBalao);
    const resto = l.dif ? C.semMotivo(motivos, l.dif) : 0;
    if (motivos.length && resto) td.append(el('small', '', resto > 0 ? 'Sem motivo: ' + C.fmt(resto) : 'Motivos passam da diferença'));
    return td;
  }
  const nomeSituacao = l => (l.tipo === 'conflito' ? 'Conflito' : K.etapa(l) === 'divergente' ? K.ROTULO[l.tipo] : K.ETAPAS[K.etapa(l)])
    + (l.resolvido ? ' · resolvido' : '') + (l.recontado ? ' · recontado' : '');

  /* Dois produtos do mesmo setor com o mesmo código: o computador não tem como separar um do outro.
     Nos motéis isso também tira o produto da soma dos apartamentos, que é feita por código. */
  function avisoRepetidos() {
    const por = new Map();
    for (const l of atual.linhas) {
      if (!l.cod) continue;
      const k = l.local + '|' + C.chaveCod(l.cod);
      if (!por.has(k)) por.set(k, { cod: l.cod, local: l.local, nomes: [] });
      const g = por.get(k);
      if (!g.nomes.some(n => C.norm(n) === C.norm(l.nome))) g.nomes.push(l.nome);
    }
    const repetidos = [...por.values()].filter(g => g.nomes.length > 1)
      .map(g => g.nomes.join(' e ') + ' (código ' + g.cod + (g.local ? ', ' + g.local : '') + ')');
    if (!repetidos.length) return '';
    return 'Código repetido no cadastro: ' + repetidos.join('; ') + '. Enquanto estiverem assim, o computador não separa um do outro'
      + ' e, nos motéis, a quantidade dos apartamentos não entra nesses produtos. Arrume o cadastro antes de finalizar.';
  }

  /* Colunas que a pessoa escolheu esconder, neste computador. Código, produto, diferença e o botão aparecem sempre. */
  const COLUNAS = [['cont', 'Cont.'], ['sist', 'Sist.'], ['sit', 'Situação'], ['quem', 'Quem contou'], ['mot', 'Motivo e observação']], KCOL = KEY + '-colunas';
  const mostra = id => !ler(KCOL, []).includes(id);
  const nColunas = () => 5 + COLUNAS.filter(c => mostra(c[0])).length;
  $('colLista').replaceChildren(...COLUNAS.map(([id, nome]) => {
    const l = el('label'), x = el('input'); x.type = 'checkbox'; x.checked = mostra(id);
    x.onchange = () => { localStorage.setItem(KCOL, JSON.stringify(ler(KCOL, []).filter(c => c !== id).concat(x.checked ? [] : [id]))); if (atual) mostrarPendencias(); };
    l.append(x, nome); return l;
  }));
  document.addEventListener('click', e => { if (!e.target.closest('#colunas')) $('colunas').open = false; });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') $('colunas').open = false; });

  /* Lanches e Refeições dos motéis: o que vence primeiro vem primeiro. */
  function mostrarValidades() {
    const l = K.validades(conf ? Q.daConferencia(conf, lidas) : lidas.filter(c => c && c.data === atual.data)).filter(v => !$('fSetor').value || v.local === $('fSetor').value);
    $('validades').hidden = !l.length;
    if (!l.length) return;
    tabela('validades', ['Cód.', 'Produto', { n: 'Qtd.' }, 'Validade', ''], l.map(v => {
      const [texto, cls] = K.prazo(v.d, hoje()), td = el('td', cls, texto);
      return [v.cod, v.nome, { n: v.q === null ? '' : C.fmt(v.q) }, dataBR(v.d), td];
    }));
    $('validades').prepend(el('h3', '', 'Validades'));
  }

  function mostrarPendencias() {
    const doLugar = atual.linhas.filter(noLugar), antes = $('fSit').value || 'dif';
    $('fSit').replaceChildren(...SITUACOES.map(([id, nome, f]) => { const o = el('option', '', nome + ' (' + doLugar.filter(f).length + ')'); o.value = id; return o; }));
    $('fSit').value = antes;
    const n = t => doLugar.filter(l => l.tipo === t).length;
    mostrarSaldoDe();
    $('aptosFora').textContent = avisoAptos(); $('aptosFora').hidden = !aptosFora.length;
    const repetidos = avisoRepetidos();
    $('codRepetido').textContent = repetidos; $('codRepetido').hidden = !repetidos;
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
      const nome = botao(l.nome, () => abrir(l.chave), 'nome'), figura = window.Pele.caixa(window.Pele.doProduto(l.nome, l.familia), 'fig');
      nome.setAttribute('aria-expanded', aberto === l.chave);
      const item = cel(nome);
      item.classList.add('comItem'); item.prepend(figura);
      item.append(el('small', '', l.local + ' · ' + l.familia));
      /* Quanto foi contado em cada ponto; com mais de um aparelho, diz de quem é. */
      for (const p of l.pontos || []) item.append(el('small', '', (l.pontos.length > 1 ? p.quem + ': ' : '') + p.pt.map(([n, q]) => n + ' = ' + C.fmt(q)).join(' · ')));
      if (l.corrigido) item.append(el('small', '', 'Corrigido por ' + l.corPor + '. Original: ' + num(l.contado) + '. ' + l.corMotivo));
      if (mostra('cont')) cel(num(l.fisico), 'n');
      if (mostra('sist')) cel(num(l.saldo), 'n');
      cel(l.dif === null ? '' : C.sinal(l.dif), 'n').style.fontWeight = 700;
      if (mostra('sit')) cel(nomeSituacao(l));
      if (mostra('quem')) cel(l.quem);
      if (mostra('mot')) tr.append(celMotivo(l));
      if (podeRecontar && K.etapa(l) === 'recontagem') {
        cel(botao('Cancelar recontagem', () => { if (confirm('Cancelar a recontagem de ' + l.nome + '? O item volta a valer com a contagem que existe agora.')) recontagem([], 'Recontagem de ' + l.nome + ' cancelada.', [l.chave]); }, 'mini'));
        linhas.push(tr); if (aberto === l.chave) linhas.push(detalhe(l)); continue;
      }
      const re = DIFERENTE(l) && K.etapa(l) !== 'recontagem' && podeRecontar;
      cel(re ? botao('Recontar', () => { if (confirm('Pedir recontagem de ' + l.nome + '? A contagem anterior é apagada nos aparelhos de contagem.')) recontagem([l.chave], 'Recontagem pedida.'); }, 'mini') : '');
      linhas.push(tr);
      if (aberto === l.chave) linhas.push(detalhe(l));
    }
    const cab = (id, x) => mostra(id) ? [x] : [];
    tabela('tPend', ['', 'Cód.', 'Produto', ...cab('cont', { n: 'Cont.' }), ...cab('sist', { n: 'Sist.' }), { n: 'Dif.' }, ...cab('sit', 'Situação'), ...cab('quem', 'Quem contou'), ...cab('mot', 'Motivo e observação'), ''], linhas, 'Nenhum item nesta situação.');
    if (ls.length) $('tPend').querySelector('th').append(todos);
    mostrarValidades();
    contarSelecao();
  }

  /* Conferência com saldo guardado: diz de que dia ele é e permite trocar, de propósito, pelo de agora. */
  function mostrarSaldoDe() {
    /* Sem ID a tela mistura dias e grupos: diz de onde veio o saldo, em vez de deixar o número sem explicação. */
    if (!conf) {
      const l = doDia();
      $('saldoDe').hidden = !l.length;
      $('saldoAgora').hidden = true;
      if (l.length) $('saldoDeTxt').textContent = 'Sem ID: ' + (l.length === 1 ? 'o grupo com conferência deste dia usa o saldo guardado dele' : 'os ' + l.length + ' grupos com conferência deste dia usam o saldo guardado deles')
        + '; o resto usa o saldo de agora.';
      return;
    }
    const g = guardado(conf);
    $('saldoDe').hidden = !g;
    if (!g) return;
    $('saldoDeTxt').textContent = 'Saldo guardado do dia ' + dataBR(g.data) + (g.trocado ? ', trocado em ' + new Date(g.quando).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '') + '. O saldo novo do sistema não muda esta conferência.';
    $('saldoAgora').hidden = !admin || finalizada(conf);
  }
  $('saldoAgora').onclick = async () => {
    const c = conf, v = vez;
    if (!c || !confirm('Trocar o saldo guardado da conferência ' + Q.idTxt(c.id) + ', do dia ' + dataBR(c.data) + ', pelo saldo que o sistema tem agora?\n\nAs faltas e sobras serão recalculadas. Use só se o saldo do dia estava errado.')) return;
    $('saldoAgora').disabled = true; msg('Trocando o saldo…');
    try {
      await chamar('atualizarSaldoConferencia', { id: c.id });
      if (v === vez) { await buscar(); msg('Saldo trocado pelo atual.'); }
    } catch (e) { if (v === vez) msg(e.message); }
    $('saldoAgora').disabled = false;
  };

  /* ---------- passo 2: ajustar ---------- */
  const aAjustar = () => K.ajustes(atual).filter(noLugar);
  const jaAjustados = () => atual.linhas.filter(l => noLugar(l) && K.etapa(l) === 'ajustado');
  /* O OMIE IA só precisa do nome e da diferença. */
  const textoAjuste = ls => ls.map(l => l.nome + '  ' + C.sinal(l.dif)).join('\n');
  /* Toque no código copia, para colar na busca do sistema. */
  function copiarCod(cod) {
    const b = botao(cod, async () => {
      try { await navigator.clipboard.writeText(cod); } catch (e) { return msg('Não consegui copiar o código ' + cod + '.'); }
      b.textContent = 'Copiado'; setTimeout(() => { b.textContent = cod; }, 1000);
    }, 'mini cod');
    b.title = 'Copiar o código'; b.setAttribute('aria-label', 'Copiar o código ' + cod);
    return b;
  }
  const noSismotel = () => C.sistemaDe($('emp').value) === 'Sismotel';
  function mostrarAjustes() {
    const falta = aAjustar(), feitos = jaAjustados(), ver = $('ajVer').value || 'falta';
    $('ajVer').replaceChildren(...[['falta', 'A ajustar (' + falta.length + ')'], ['feitos', 'Já ajustados (' + feitos.length + ')']].map(([v, t]) => { const o = el('option', '', t); o.value = v; return o; }));
    $('ajVer').value = ver;
    const fora = atual.linhas.filter(l => noLugar(l) && (K.etapa(l) === 'recontagem' || l.tipo === 'conflito'));
    $('ajFora').textContent = fora.length ? 'Ficam de fora (recontagem ou conflito): ' + fora.map(l => l.nome).join(', ') + '.' : '';
    const feito = ver === 'feitos';
    tabela('tAj', ['Feito', 'Código', 'Setor', 'Produto', { n: 'Diferença' }], (feito ? feitos : falta).map(l => {
      const c = el('input'); c.type = 'checkbox'; c.checked = feito; c.disabled = !admin || !comMarcas || finalizadaDaLinha(l); c.setAttribute('aria-label', 'Ajustado: ' + l.nome);
      c.onchange = () => marcar([l], () => ({ ajustado: c.checked }), l.nome + (c.checked ? ': marcado como ajustado.' : ': marcação desfeita.'));
      return [c, l.cod ? copiarCod(l.cod) : '', l.local, l.nome, difCel(l.dif)];
    }), feito ? 'Nada marcado como ajustado.' : 'Nenhum ajuste pendente.');
    /* Nos motéis (Sismotel) o ajuste é manual: não há o que copiar. */
    $('copia').hidden = $('copiar').hidden = !falta.length || noSismotel();
    $('copiaTxt').value = textoAjuste(falta);
    $('copiaTxt').rows = Math.min(12, Math.max(2, falta.length));
    $('ajTodos').hidden = !admin;
    $('ajTodos').disabled = !falta.length || !comMarcas || falta.some(finalizadaDaLinha);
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
    const avisos = avisoAptos() ? [avisoAptos()] : [];
    if (K.ajustes(atual).length) avisos.push('Ainda há ajustes para lançar no sistema.');
    if (n('recontagem')) avisos.push(n('recontagem') + ' item(ns) em recontagem: a conferência só pode ser finalizada quando a recontagem voltar. Depois toque em Atualizar.');
    $('fAviso').textContent = avisos.join(' ');
    $('fNota').textContent = conf ? 'Finalizar encerra a conferência ' + Q.idTxt(conf.id) + ' e guarda no histórico as faltas e sobras dela.' + (conf.concluida ? ' Ela já foi finalizada: finalizar de novo substitui.' : '')
      : 'Finalizar reconhece as contagens desta data. Nos PDVs, grava na planilha de faltas depois da sua confirmação e encerra as conferências.';
    $('guardar').disabled = !!n('recontagem');
  }
  $('excel').onclick = () => baixar('conferencia_' + pasta() + '_' + atual.data + (conf ? '_' + conf.id : '') + '.xlsx', K.planilha($('emp').value, atual));
  /* Tela simples de faltas e sobras, só para mostrar (print/WhatsApp): sem botões nem edição dentro da lista. */
  const diferencas = linhas => linhas.filter(l => (l.tipo === 'falta' || l.tipo === 'sobra') && K.etapa(l) !== 'recontagem').map(l => ({ nome: l.nome, tipo: l.tipo, dif: l.dif }));
  $('relatorio').onclick = () => window.Relatorio.abrir({ titulo: 'Relatório de diferenças', arquivo: 'relatorio_' + pasta() + '_' + atual.data + (conf ? '_' + conf.id : ''),
    sub: $('emp').value + (conf ? ' · ' + conf.local + ' · ' + Q.nomeGrupo(empresa(), conf.grupo) : '') + ' · ' + dataBR(atual.data), secoes: [{ itens: diferencas(atual.linhas) }] });

  /* ---------- relatório por dia, empresa e setores ---------- */
  const empRel = () => C.empresasVisiveis(estado, estado.usuario).find(e => e.nome === $('rdEmp').value);
  function setoresRel() {
    $('rdSetores').replaceChildren(...C.locaisDe(empRel()).map(n => {
      const l = el('label', 'mot2'), x = el('input'); x.type = 'checkbox'; x.value = n; x.checked = !conf || conf.local === n || $('rdEmp').value !== $('emp').value;
      l.append(x, el('span', '', n)); return l;
    }));
  }
  $('relDia').onclick = () => {
    $('rdEmp').replaceChildren(...C.empresasVisiveis(estado, estado.usuario).map(e => el('option', '', e.nome)));
    $('rdEmp').value = $('emp').value; $('rdData').value = $('data').value || hoje(); $('rdData').max = hoje(); $('rdData').min = new Date(Date.now() - 90 * 864e5).toISOString().slice(0, 10); /* o servidor lista 90 dias */
    $('rdMsg').textContent = ''; $('rdGerar').disabled = false; setoresRel(); $('dRelDia').showModal();
  };
  $('rdEmp').onchange = setoresRel;

  /* ---------- Etapa 5: banco x planilha ---------- */
  let ultimasContagens = null;
  const temBanco = () => !!(window.Supa && window.Supa.gravaContagens());
  function mostrarBotaoBanco() { $('bBanco').hidden = !temBanco() || !podeFinalizar; }
  mostrarBotaoBanco();
  $('bBanco').onclick = () => {
    $('bcEmp').replaceChildren(...C.empresasVisiveis(estado, estado.usuario).map(e => el('option', '', e.nome)));
    $('bcEmp').value = $('emp').value;
    $('bcData').value = $('data').value || hoje(); $('bcData').max = hoje();
    $('bcMsg').textContent = ''; $('bcCorpo').replaceChildren();
    $('dBanco').showModal();
  };
  $('bcFechar').onclick = () => $('dBanco').close();
  $('bcIr').onclick = async () => {
    const e = C.empresasVisiveis(estado, estado.usuario).find(x => x.nome === $('bcEmp').value);
    const emp = C.nomeArq(e.nome), data = $('bcData').value;
    if (!data) return ($('bcMsg').textContent = 'Escolha o dia.');
    $('bcIr').disabled = true; $('bcCorpo').replaceChildren();
    $('bcMsg').textContent = 'Buscando as contagens do dia…';
    try {
      const guardadas = ultimasContagens && ultimasContagens.emp === emp && ultimasContagens.data === data ? ultimasContagens.l : null;
      const contagens = guardadas || (await chamar('contagens', { empresa: emp, data })).arquivos
        .map(t => { try { return JSON.parse(t); } catch (x) { return null; } }).filter(Boolean);
      $('bcMsg').textContent = 'Copiando para o banco…';
      const g = await window.Banco.espelhar(emp, data, contagens);
      $('bcMsg').textContent = 'Comparando…';
      const r = await window.Banco.comparar(emp, data, contagens);
      desenharBanco(g, r, data);
    } catch (x) {
      $('bcMsg').textContent = 'Não deu para comparar: ' + x.message + ' (a planilha não foi afetada).';
    }
    $('bcIr').disabled = false;
  };
  function desenharBanco(g, r, data) {
    const corpo = $('bcCorpo'), lin = (t, v, cor) => {
      const d = el('div', 'relL'); d.append(el('span', '', t), el('b', '', String(v)));
      if (cor) d.style.color = cor; return d;
    };
    const nadaParaComparar = !r.iguais && !r.diferentes.length && !r.soNoGoogle.length && !r.soNoBanco.length;
    const tudoIgual = !nadaParaComparar && !r.diferentes.length && !r.soNoGoogle.length && !r.soNoBanco.length && !g.erros.length;
    corpo.replaceChildren();
    corpo.append(el('p', 'nota', dataBR(data) + ' · ' + (g.desligado ? 'a cópia não foi feita' : g.conferencias + ' conferência(s), ' + g.gravadas + ' linha(s) copiadas')));
    if (g.desligado) corpo.append(el('p', 'nota', !window.Supa.gravaContagens()
      ? 'A gravação no Supabase está desligada neste computador (Configurações › Conexão com o Supabase).'
      : 'Este computador não está logado no Supabase. Ligue também a chavinha do login e entre de novo.'));
    const veio = window.Banco.comoVeio && window.Banco.comoVeio();
    if (veio) corpo.append(el('p', 'nota', 'Último saldo guardado desta tela veio ' + (veio.de === 'banco' ? 'do banco' : 'do Google') + ', em ' + (veio.ms / 1000).toFixed(1) + 's.'));
    corpo.append(lin('Itens iguais nos dois lados', r.iguais, tudoIgual ? 'var(--tx-ok)' : ''));
    if (r.diferentes.length) corpo.append(lin('Quantidade diferente', r.diferentes.length, 'var(--erro)'));
    if (r.soNoGoogle.length) corpo.append(lin('Só na planilha', r.soNoGoogle.length, 'var(--erro)'));
    if (r.soNoBanco.length) corpo.append(lin('Só no banco', r.soNoBanco.length, 'var(--erro)'));
    if (r.semId || g.semId) corpo.append(lin('Contagens sem ID (fora da comparação)', Math.max(r.semId, g.semId)));
    if (g.semItem.length) corpo.append(lin('Itens que não existem no banco', g.semItem.length, 'var(--tx-sobra)'));
    for (const d of r.diferentes.slice(0, 20)) corpo.append(el('p', 'nota', '#' + d.conf + ' · ' + d.nome + ': planilha ' + d.planilha + ' · banco ' + d.banco));
    for (const d of r.soNoGoogle.slice(0, 20)) corpo.append(el('p', 'nota', '#' + d.conf + ' · ' + d.nome + ': ' + d.motivo));
    for (const n of g.semItem.slice(0, 20)) corpo.append(el('p', 'nota', 'sem par no banco: ' + n));
    for (const x of (g.erros || []).concat(r.erros || []).slice(0, 10)) corpo.append(el('p', 'nota', '⚠ ' + x));
    const falhou = (g.erros || []).concat(r.erros || []).some(x => /não respondeu|entre de novo|permission|JWT/i.test(x));
    $('bcMsg').textContent = g.desligado ? 'Não deu para copiar, então não há o que comparar.'
      : falhou ? 'O banco não respondeu: nada foi copiado nem comparado. A planilha continua valendo.'
      : nadaParaComparar ? 'Nenhuma contagem com conferência neste dia: não há o que comparar.'
      : tudoIgual ? '✔ Os dois lados estão iguais.' : 'Há diferenças. A planilha continua valendo.';
  }
  $('rdCancelar').onclick = () => $('dRelDia').close();
  /* Uma seção por conferência. Com o saldo do dia guardado, ou ainda aberta: calcula. Finalizada antes disso existir: usa o resultado gravado ao finalizar. */
  async function montarRelDia(e, data, locais) {
    const emp = C.nomeArq(e.nome), nomeDe = c => c.local + ' · ' + Q.nomeGrupo(e, c.grupo);
    const doDia = (await listaConferencias()).filter(c => c.empresa === emp && c.data === data && locais.includes(c.local)).sort((a, b) => b.id - a.id);
    const valem = doDia.filter(c => !cancelada(c)), notas = [], secoes = [];
    if (!valem.length) throw new Error('Nenhuma conferência ' + (doDia.length ? 'válida (só canceladas) ' : '') + 'em ' + dataBR(data) + ' nos setores marcados.');
    const [contagensDoRel, lst, sal, marcas] = await Promise.all([contagensDoDiaTrat(emp, data), chamar('lista', { versao: ler(KEY + '-lista', {}).versao || '' }),
      chamar('saldosGuardados', { empresa: emp, datas: [data] }), marcacoesDe(emp, data)]);
    const mar = { marcas: marcas };
    const contagens = contagensDoRel, ped = (lst.recontagens || {})[emp] || null;
    let gravados = null, aptos = [];
    const feitas = new Set(), sem = [], vazias = [], recont = [], conflito = [], saldoDeAgora = [];
    for (const c of valem) {
      const k = c.local + '|' + c.grupo, g = (sal.saldos || {})[c.id] || null;
      if (feitas.has(k)) continue;
      let itens;
      if (c.concluida && !g) {
        if (!gravados) gravados = await resultadosDe(emp, data.slice(0, 4), 90000);
        const r = gravados.find(x => x.conferencia === c.id);
        if (!r) { sem.push([k, Q.idTxt(c.id) + ' ' + nomeDe(c) + ' (resultado não encontrado)']); continue; }
        itens = r.itens.map(i => ({ nome: i.nome, tipo: i.dif < 0 ? 'falta' : 'sobra', dif: i.dif }));
      } else {
        const comAptos = M.somarNoPdv(Q.comSaldoGuardado(e, [g]), (estado.motel || {})[emp], c, contagens, Q.casa), r = Q.resultado(e, c, comAptos, ped, g);
        const semConf = (comAptos.find(x => x && x.tipo === 'apartamentos') || {}).naoConferidos || [];
        if (semConf.length) aptos = semConf;
        if (!r.enviadas) { sem.push([k, Q.idTxt(c.id) + ' ' + nomeDe(c)]); continue; }
        const linhas = K.aplicarMarcas(r, mar.marcas || {}).linhas;
        itens = diferencas(linhas);
        recont.push(...linhas.filter(l => K.etapa(l) === 'recontagem').map(l => l.nome));
        conflito.push(...linhas.filter(l => l.tipo === 'conflito' && K.etapa(l) !== 'recontagem').map(l => l.nome));
        if (!g && data !== hoje()) saldoDeAgora.push(nomeDe(c));
      }
      feitas.add(k);
      if (itens.length) secoes.push({ titulo: nomeDe(c), itens }); else vazias.push(nomeDe(c));
    }
    const faltam = sem.filter(x => !feitas.has(x[0])).map(x => x[1]), abertas = valem.filter(c => !c.concluida && feitas.has(c.local + '|' + c.grupo)).length;
    secoes.sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR'));
    for (const [t, l] of [['Sem diferença: ', vazias], ['Sem contagem: ', faltam], ['Em recontagem, fora do relatório: ', recont], ['Apartamentos não conferidos (pode aparecer falta no PDV): ', aptos.map(String)], ['Contagens em conflito, fora do relatório: ', conflito], ['Calculado com o saldo de agora, porque o do dia não foi guardado: ', saldoDeAgora]]) if (l.length) notas.push(t + l.sort((a, b) => a.localeCompare(b, 'pt-BR')).join(', ') + '.');
    if (abertas) notas.push('Há conferência ainda não finalizada: os números podem mudar.');
    return { titulo: 'Relatório de diferenças', arquivo: 'relatorio_' + emp + '_' + data, sub: e.nome + ' · ' + locais.join(' e ') + ' · ' + dataBR(data), secoes, notas };
  }
  $('rdGerar').onclick = async () => {
    const locais = [...$('rdSetores').querySelectorAll('input:checked')].map(x => x.value), data = $('rdData').value;
    if (!data) return ($('rdMsg').textContent = 'Escolha a data.');
    if (!locais.length) return ($('rdMsg').textContent = 'Marque pelo menos um setor.');
    $('rdGerar').disabled = true; $('rdMsg').textContent = 'Montando o relatório…';
    try {
      const d = await montarRelDia(empRel(), data, locais);
      if (!$('dRelDia').open) return;
      $('dRelDia').close(); window.Relatorio.abrir(d);
    } catch (e) { $('rdMsg').textContent = e.message; }
    finally { $('rdGerar').disabled = false; }
  };
  $('guardar').onclick = async () => {
    if (atual.linhas.some(l => K.etapa(l) === 'recontagem')) return mostrarFim();
    if (atual.data !== hoje() && !guardado(conf) && !confirm('A comparação usa o saldo que está neste computador agora. Ele é o saldo de ' + dataBR(atual.data) + '?')) return;
    const falta = K.ajustes(atual).length;
    /* Já finalizada, voltando só para gravar na planilha: a pergunta não cabe. */
    if (falta && !finalizada(conf || {}) && !confirm(falta + ' item(ns) ainda não foram marcados como ajustados. Finalizar mesmo assim?')) return;
    if (!finalizada(conf || {}) && !await perguntarMotivos()) return;
    if (!conf) return reconhecer();
    if (window.Faltas.temPlanilha($('emp').value, conf.local)) return abrirPlanilha([{ c: conf, linhas: atual.linhas, quem: atual.responsaveis, marcada: true }]);
    if (window.Faltas.ehAlmox($('emp').value, conf.local)) return abrirAlmox();
    if (window.Faltas.ehMotel($('emp').value)) return abrirMotelBloco(conf.local === C.ALMOX ? 'almox' : 'pdv');
    finalizar('');
  };
  /* "Por que faltou?" (24/12/2026): em dezembro, 282 de 289 faltas ficaram sem motivo e a tela Perdas não tinha o que mostrar.
     Pergunta só das maiores, uma por vez, com um toque. Pular é livre; fechar no × desiste de finalizar.
     Devolve false só quando a pessoa desistiu. */
  const QUANTAS_FALTAS = 5;
  const ICONE_MOTIVO = { perda: 'M8 3h8l-1 7a3 3 0 0 1-6 0zM12 13v7M8 20h8', vencido: 'M5 6h14v14H5zM5 10h14M10 13l4 4M14 13l-4 4', consumo: 'M5 9h11v5a5 5 0 0 1-11 0zM16 10h2a2 2 0 0 1 0 5h-2',
    transf: 'M4 9h14M14 5l4 4-4 4M20 16H6M10 12l-4 4 4 4', lanc: 'M4 20l1-4L16 5l3 3L8 19z', congelada: 'M12 3v18M4 7l16 10M20 7L4 17', choca: 'M9 3h6v4l2 4v10H7V11l2-4z', nid: 'M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2M12 18h.01' };
  function perguntarMotivos() {
    const faltas = atual.linhas.filter(l => l.tipo === 'falta' && K.etapa(l) !== 'recontagem' && C.semMotivo(l.motivos, l.dif) > 0)
      .sort((a, b) => a.dif - b.dif).slice(0, QUANTAS_FALTAS);
    if (!faltas.length) return Promise.resolve(true);
    return new Promise(responder => {
      const d = el('dialog', 'dMotivo'), passos = el('div', 'passosJ'), corpo = el('div'), aviso = el('p', 'nota'), pular = botao('Pular', () => andar(), 'pularJ');
      let n = 0;
      d.dataset.icone = 'lista'; aviso.setAttribute('role', 'status');
      const sair = certo => { if (d.open) d.close(); d.remove(); responder(certo); };
      d.addEventListener('close', () => sair(false));
      d.addEventListener('cancel', e => { e.preventDefault(); if (!pular.disabled) sair(false); });
      const andar = () => { if (++n >= faltas.length) return sair(true); desenhar(); };
      const travar = sim => d.querySelectorAll('button').forEach(b => { b.disabled = sim; });
      function desenhar() {
        const l = faltas[n], topo = el('div', 'faltaJ'), grade = el('div', 'gradeJ');
        aviso.textContent = '';
        passos.replaceChildren(...faltas.map((_, i) => el('i', i <= n ? 'on' : '')));
        passos.setAttribute('aria-label', 'Falta ' + (n + 1) + ' de ' + faltas.length);
        topo.append(el('strong', '', C.sinal(l.dif)), el('b', '', l.nome));
        grade.append(...C.motivosPara(l.dif).map(([m, nome]) => {
          const b = botao('', async () => {
            const resto = C.semMotivo(l.motivos, l.dif), lista = (l.motivos || []).map(x => Object.assign({}, x)), ja = lista.find(x => x.m === m);
            if (ja) ja.q = C.arred(ja.q + resto); else lista.push({ m, q: resto });
            b.classList.add('on'); travar(true); aviso.textContent = 'Salvando…';
            try {
              const r = await pedir('marcar', { data: base.data, item: l.chave, campos: { motivos: lista }, quando: hoje() + ' ' + agora() });
              marcas = r.marcas; recalcular(); travar(false); andar();
            } catch (e) { b.classList.remove('on'); travar(false); aviso.textContent = 'O motivo não foi salvo. ' + e.message + ' Tente de novo ou pule.'; }
          });
          b.innerHTML = '<span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + ICONE_MOTIVO[m] + '"/></svg></span>';
          b.append(nome); return b;
        }));
        corpo.replaceChildren(topo, grade);
      }
      passos.setAttribute('role', 'img');
      const desistir = botao('Cancelar', () => sair(false));   /* vira o × (janelas.js) */
      d.append(el('h3', '', 'Por que faltou?'), passos, corpo, aviso, pular, desistir);
      desenhar(); document.body.append(d); d.showModal();
    });
  }
  /* Sem ID: descobre de quais conferências abertas são as contagens da tela. */
  async function reconhecer() {
    const v = vez, data = atual.data;
    $('guardar').disabled = true; msg('Reconhecendo as contagens…');
    let novas;
    try { novas = await listaConferencias(30000); }
    catch (e) { $('guardar').disabled = false; return msg(e.message + ' Nada foi finalizado.'); }
    $('guardar').disabled = false;
    if (v !== vez || !atual) return;
    msg('');
    conferencias = novas; listarIds();
    const achadas = doId().filter(c => !finalizada(c) && c.data === data && Q.daConferencia(c, lidas).length)
      .map(c => { const r = K.aplicarMarcas(Q.resultado(empresaBase(), c, somadas(lidas, [c]), pedido, guardado(c)), marcas); return { c, linhas: r.linhas, quem: r.responsaveis }; }).filter(x => x.linhas.length);
    if (!achadas.length) return finalizar(' Nada foi gravado na planilha.');
    /* Motel: a planilha é uma só, com um bloco por setor. O lote vai para a janela do motel. */
    if (F.ehMotel($('emp').value)) return abrirMotelLote(achadas, data);
    /* Duas contagens do mesmo grupo no mesmo setor: só a mais nova vem marcada (a lista já vem da mais nova). */
    const vistos = new Set();
    const lote = achadas.filter(x => F.temPlanilha($('emp').value, x.c.local)).map(x => {
      const k = x.c.local + '|' + x.c.grupo, marcada = !vistos.has(k) && !x.linhas.some(l => K.etapa(l) === 'recontagem');
      vistos.add(k);
      return Object.assign(x, { marcada });
    });
    const fora = achadas.filter(x => !F.temPlanilha($('emp').value, x.c.local)).map(x => Q.idTxt(x.c.id) + ' ' + x.c.local);
    if (!lote.length) return msg('Para finalizar, escolha o número na lista do alto: ' + fora.join(', ') + '.');
    abrirPlanilha(lote, fora);
  }
  /* "Tudo certo" (30/12/2026): só quando TODOS os itens foram contados e bateram. Item sem contagem, sem saldo, em conflito ou em
     recontagem não conta como certo, nem conferência de motel com apartamento por conferir. Diferença já ajustada também não. */
  const tudoBateu = linhas => !!linhas.length && !aptosFora.length && linhas.every(l => l.tipo === 'ok' && K.etapa(l) !== 'recontagem');
  const fraseCerto = n => 'Tudo certo: ' + (n === 1 ? 'o item bateu' : 'os ' + n + ' itens bateram') + ' com o sistema.';
  function festejar(n) {
    const desenhar = pai => {
      const cena = el('div'), t = el('div', 'txCerto', fraseCerto(n)); pai.replaceChildren(cena, t);
      try { window.Certo(cena, $('emp').value, n); } catch (e) { cena.remove(); /* enfeite: a frase basta */ }
    };
    /* Com a janela das outras conferências aberta, a cena vai no alto dela; senão, num cartão no canto que some sozinho. */
    if ($('dProx').open) return desenhar($('xFesta'));
    const velho = $('tudoCerto'); if (velho) velho.remove();
    const d = el('div'); d.id = 'tudoCerto'; d.setAttribute('popover', 'manual'); d.setAttribute('role', 'status');
    if (!d.showPopover) return;
    document.body.append(d); d.showPopover(); desenhar(d);
    const sair = () => { d.classList.add('sai'); setTimeout(() => d.remove(), 260); };
    d.onclick = sair; setTimeout(sair, 6500);
  }
  $('dProx').addEventListener('close', () => $('xFesta').replaceChildren());
  let concluidasAgora = [];
  /* planilha: { nome } quando foi gravada, false quando a pessoa finalizou sem gravar; sem nada, não há planilha para este setor. */
  async function finalizar(extra, antesDePerguntar, planilha) {
    let certo = false;
    $('guardar').disabled = true;
    try {
      const resultado = K.historico(atual), bateu = tudoBateu(atual.linhas) && atual.linhas.length;
      if (conf) {
        conferencias = (await chamar('concluirConferencia', { id: conf.id, resultado, diferencas: resultado.itens.length, planilha, contou: atual.responsaveis })).conferencias; copiarConf(conferencias);
        conf = conferencias.find(c => c.id === conf.id) || conf;
        listarIds(); mostrarFim();
        msg('Conferência ' + Q.idTxt(conf.id) + ' finalizada e guardada no histórico.' + extra);
        certo = true;
        if (antesDePerguntar) await antesDePerguntar();
        perguntarProxima(extra);
        if (bateu) festejar(bateu);
      } else { await pedir('salvarComparacao', { resultado }); msg('Conferência finalizada e guardada no histórico.' + extra); }
    } catch (e) { msg(e.message); }
    $('guardar').disabled = false;
    return certo;
  }

  /* Depois de finalizar: se há outra aberta na empresa, pergunta o que fazer, em vez de mudar sozinho. */
  function perguntarProxima(extra, titulo) {
    const abertas = doId().filter(c => !finalizada(c));
    if (!abertas.length) return;
    $('xTit').textContent = titulo ? '✔ Conferências finalizadas' : '✔ Conferência ' + Q.idTxt(conf.id) + ' finalizada';
    $('xExtra').textContent = (titulo || extra).trim();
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
  /* lote: conferências na janela [{ c, linhas, marcada }]. planos: a aba de cada setor delas. */
  /* "Este item do app é esta linha da planilha": vale para todos pelo banco (tabela linhas_planilha). Neste computador fica
     uma cópia, separada por planilha; a lista antiga, sem separação, ainda vale onde o banco não tiver resposta. */
  const KLIN = KEY + '-linhas-planilha', qualPlanilha = () => F.arquivo($('emp').value, '2026-01-01').split('_FALTAS_PDVS_')[1];
  const linhasSalvas = () => ler(KLIN, {})[qualPlanilha()] || {};
  const guardarLinhas = l => localStorage.setItem(KLIN, JSON.stringify(Object.assign({}, ler(KLIN, {}), { [qualPlanilha()]: l })));
  const paresDaqui = () => Object.assign({}, ler(KEY + '-pares-faltas', {}), Object.fromEntries(Object.entries(linhasSalvas()).map(([k, v]) => [k, v.linha])));
  async function buscarLinhas() {
    if (!noBanco('marcacoes')) return;
    const p = qualPlanilha();
    try {
      const l = await window.Supa.rest('/linhas_planilha?select=item,linha,por,quando&limit=2000&planilha=eq.' + p);
      if (p === qualPlanilha()) guardarLinhas(Object.fromEntries((l || []).map(x => [x.item, { linha: x.linha, por: x.por, quando: x.quando }])));
    } catch (e) { /* vale a cópia deste computador */ }
  }
  function mandarLinhas(pares) {
    if (!noBanco('marcacoes') || !pares.length) return;
    const p = qualPlanilha();
    window.Supa.rest('/linhas_planilha?on_conflict=planilha,item', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(pares.map(([item, v]) => ({ planilha: p, item, linha: v.linha, por: v.por, quando: v.quando }))) }).catch(() => { /* fica neste computador */ });
  }
  function escolherLinha(item, linha) {
    const v = { linha, por: estado.usuario, quando: new Date().toISOString() };
    guardarLinhas(Object.assign({}, linhasSalvas(), { [item]: v })); mandarLinhas([[item, v]]);
  }
  function soltarLinha(item) {
    const l = Object.assign({}, linhasSalvas()), antigas = ler(KEY + '-pares-faltas', {}); delete l[item]; delete antigas[item];
    guardarLinhas(l); localStorage.setItem(KEY + '-pares-faltas', JSON.stringify(antigas));
    if (noBanco('marcacoes')) window.Supa.rest('/linhas_planilha?planilha=eq.' + qualPlanilha() + '&item=eq.' + encodeURIComponent(item), { method: 'DELETE', headers: { Prefer: 'return=minimal' } }).catch(() => {});
  }
  let planos = null, lote = [], deFora = [], semId = false, idManual = '', busca = 0;
  const alvo = c => ({ arquivo: F.arquivo($('emp').value, c.data), id: idManual, setor: F.setorPlanilha($('emp').value, c.local), dia: Number(c.data.slice(8)) });
  const marcadas = () => lote.filter(x => x.marcada);
  const lista = (titulo, nomes) => { const p = el('p', 'nota', titulo + ' ' + nomes.join(', ') + '.'); return p; };
  const qtd = (n, um, varios) => n + ' ' + (n === 1 ? um : varios);
  /* Faltas e sobras, com a quantidade ao lado, para conferir antes de gravar. */
  function mostrarDif(id, nota, linhas) {
    const dif = (linhas || atual.linhas).filter(i => (i.tipo === 'falta' || i.tipo === 'sobra') && K.etapa(i) !== 'recontagem');
    $(id).replaceChildren(el('b', '', dif.length ? 'Itens com falta ou sobra' : 'Nenhum item com falta ou sobra.'), ...dif.map(i => {
      const d = el('div', 'linha entre'), q = el('b', '', (i.tipo === 'falta' ? 'Falta ' : 'Sobra ') + C.sinal(i.dif));
      d.style.cssText = 'padding:6px 0;border-bottom:1px solid var(--bd);flex-wrap:nowrap';
      q.style.cssText = 'white-space:nowrap;color:' + (i.tipo === 'falta' ? 'var(--tx-falta)' : 'var(--tx-sobra)');
      d.append(el('span', '', i.nome + nota(i)), q);
      return d;
    }));
  }
  /* Sem ID: as contagens reconhecidas, para marcar quais finalizar. */
  function mostrarLote() {
    $('pLote').replaceChildren();
    if (!semId) return;
    $('pLote').append(el('b', '', 'Contagens reconhecidas'), ...lote.map(x => {
      const l = el('label'), cx = el('input'), texto = el('span'), n = t => x.linhas.filter(i => i.tipo === t && K.etapa(i) !== 'recontagem').length;
      const itens = x.linhas.filter(i => ['ok', 'falta', 'sobra'].includes(i.tipo) && K.etapa(i) !== 'recontagem').length;
      const rec = x.linhas.some(i => K.etapa(i) === 'recontagem'), varios = new Set(lote.map(y => y.c.local)).size > 1;
      l.style.cssText = 'display:flex;gap:10px;align-items:center;padding:8px 0;border-bottom:1px solid var(--bd)';
      cx.type = 'checkbox'; cx.checked = x.marcada; cx.disabled = rec || gravando;
      cx.onchange = () => { x.marcada = cx.checked; mostrarPlano(); };
      texto.append(el('div', '', Q.idTxt(x.c.id) + ' ' + Q.nomeGrupo(empresa(), x.c.grupo) + (varios ? ' · ' + x.c.local : '')),
        el('div', 'nota', rec ? 'Em recontagem: ainda não pode finalizar' : qtd(itens, 'item', 'itens') + ' · ' + qtd(n('falta'), 'falta', 'faltas') + ' · ' + qtd(n('sobra'), 'sobra', 'sobras')));
      l.append(cx, texto);
      return l;
    }));
    if (deFora.length) $('pLote').append(el('p', 'nota', 'Sem planilha de faltas, finalize pelo número: ' + deFora.join(', ') + '.'));
  }
  function mostrarPlano() {
    mostrarLote();
    $('pSem').disabled = !marcadas().length;
    if (!planos) return;
    const pares = paresDaqui(), caixa = [];
    for (const p of planos) {
      p.linhasApp = marcadas().filter(x => x.c.local === p.setor).flatMap(x => x.linhas);
      p.casado = F.casar(p.linhasApp, p.linhas, pares);
    }
    const emUso = planos.filter(p => p.linhasApp.length), juntar = k => emUso.flatMap(p => p.casado[k]);
    const gravar = juntar('gravar'), semPar = emUso.flatMap(p => p.casado.semPar.map(x => Object.assign({ livres: p.casado.livres }, x)));
    const fora = juntar('fora'), trocados = emUso.reduce((s, p) => s + p.casado.trocados, 0);
    $('pNome').textContent = planos[0].nome;
    const faltas = gravar.filter(g => g.valor < 0).length, sobras = gravar.filter(g => g.valor > 0).length;
    $('pInfo').replaceChildren(...(emUso.length ? emUso : planos).map(p => el('div', '', 'Aba ' + p.aba + ' · coluna do dia ' + p.dia)));
    if (!semId) $('pInfo').append(el('div', '', Q.nomeGrupo(empresa(), lote[0].c.grupo) + ' · ' + qtd(gravar.length, 'item', 'itens') + ' · ' + qtd(faltas, 'falta', 'faltas') + ' · ' + qtd(sobras, 'sobra', 'sobras')));
    mostrarDif('pDif', i => (semPar.some(x => x.item === i.nome) ? ' (não encontrado na planilha)' : ''), marcadas().flatMap(x => x.linhas));
    $('pAbrir').href = planos[0].url; $('pAbrir').hidden = false;
    /* Linhas que a pessoa escolheu antes: dá para desfazer e escolher outra. */
    const escolhidas = gravar.filter(g => g.escolha);
    if (escolhidas.length) {
      const d = el('details'), s = el('summary', '', 'Linhas escolhidas (' + escolhidas.length + ')');
      s.style.cursor = 'pointer'; d.style.marginBottom = '12px'; d.open = abertas;
      d.ontoggle = () => { abertas = d.open; };
      d.append(s, ...escolhidas.map(g => {
        const l = el('div', 'linha entre'), b = botao('Trocar', () => { soltarLinha(g.item); mostrarPlano(); }), dono = linhasSalvas()[g.item];
        l.style.cssText = 'padding:6px 0;border-bottom:1px solid var(--bd);flex-wrap:nowrap';
        b.setAttribute('aria-label', 'Trocar a linha de ' + g.item);
        const t = el('span', '', g.item + ' → ' + g.nome);
        if (dono && dono.por) t.append(el('small', 'nota', ' Escolhido por ' + dono.por + ' em ' + dataBR(dono.quando.slice(0, 10)).slice(0, 5)));
        l.append(t, b);
        return l;
      }));
      caixa.push(d);
    }
    for (const x of semPar) {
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
      const escolher = n => { escolherLinha(x.item, n); mostrarPlano(); };
      const encher = () => {
        const nomes = F.filtrar(x.livres, busca.value);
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
    const zerados = juntar('zerados');
    if (zerados.length) caixa.push(lista('Sem contagem e com saldo 0 no sistema, vão como 0:', zerados));
    if (fora.length) caixa.push(lista('Não serão gravados (sem contagem, sem saldo, conflito ou recontagem):', fora));
    if (trocados) caixa.push(el('p', 'nota', trocados + ' item(ns) já têm outro número neste dia e serão substituídos.'));
    $('pPend').replaceChildren(...caixa);
    $('pOk').textContent = trocados ? 'Substituir e gravar' : 'Confirmar e gravar';
    $('pOk').disabled = !gravar.length;
  }
  let abertas = false;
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
    const v = ++busca, c0 = lote[0].c, nomeArquivo = alvo(c0).arquivo;
    planos = null;
    $('pNome').textContent = nomeArquivo; $('pInfo').textContent = ''; $('pDif').replaceChildren(); $('pPend').replaceChildren(); $('pAbrir').hidden = true;
    $('pOk').disabled = true; $('pOk').textContent = 'Confirmar e gravar'; $('pMsg').textContent = 'Procurando a planilha…';
    mostrarPlano();
    try {
      const novos = [];
      await buscarLinhas();
      if (v !== busca) return;
      for (const setor of [...new Set(lote.map(x => x.c.local))]) {
        const c = lote.find(x => x.c.local === setor).c, r = await chamar('planilhaFaltas', alvo(c));
        if (v !== busca) return;
        if (r.problema) return ($('pMsg').textContent = r.problema);
        novos.push(Object.assign(r, { setor, c, dia: alvo(c).dia }));
      }
      planos = novos; $('pMsg').textContent = '';
      avisarVirada(nomeArquivo);
      mostrarPlano();
    } catch (e) { if (v === busca) $('pMsg').textContent = e.message; }
  }
  function abrirPlanilha(novoLote, fora) {
    lote = novoLote; deFora = fora || []; semId = !conf; abertas = false;
    idManual = ''; $('pLink').value = ''; $('pLinkLinha').hidden = $('pVirada').hidden = true;
    semBarra('pMsg'); botoesDe('pOk').style.visibility = '';
    $('pTit').textContent = (semId ? 'Finalizar conferências' : 'Finalizar conferência ' + Q.idTxt(conf.id)) + ' · ' + dataBR(lote[0].c.data);
    $('dPla').showModal(); procurar();
  }
  $('pTrocar').onclick = e => { e.preventDefault(); if (gravando) return; $('pLinkLinha').hidden = false; $('pLink').focus(); };
  $('pUsar').onclick = () => {
    const id = F.idDoLink($('pLink').value);
    if (!id) return ($('pMsg').textContent = 'Esse não parece o link de uma planilha.');
    idManual = id; procurar();
  };
  $('pCancelar').onclick = () => $('dPla').close();
  /* Finalizar sem gravar deixa a planilha sem os números: diz isso antes e a conferência fica pendente no Início. */
  function semGravar(linhas, ids, podeGravar) {
    return new Promise(responder => {
      const d = el('dialog'), n = linhas.filter(l => (l.tipo === 'falta' || l.tipo === 'sobra') && K.etapa(l) !== 'recontagem').length, uma = ids.length === 1;
      const sair = v => { d.close(); d.remove(); responder(v); }, pe = el('div', 'linha');
      d.addEventListener('close', () => { d.remove(); responder(null); });
      pe.style.cssText = 'justify-content:flex-end;margin-top:14px';
      pe.append(botao('Cancelar', () => sair(null)), botao('Finalizar sem gravar', () => sair('sem')), ...(podeGravar ? [botao('Gravar e finalizar', () => sair('gravar'), 'p')] : []));
      d.append(el('h3', '', 'Finalizar ' + (uma ? 'a ' + ids[0] : ids.join(', ')) + ' sem gravar na planilha?'),
        el('p', '', (n ? qtd(n, 'diferença ficará', 'diferenças ficarão') + ' só no app. ' : 'A planilha ficará sem os números deste dia. ')
          + (uma ? 'Ela vai aparecer' : 'Elas vão aparecer') + ' no Início, em “não está na planilha”, até você gravar.'), pe);
      document.body.append(d); d.showModal();
    });
  }
  $('pSem').onclick = async () => {
    const r = await semGravar(marcadas().flatMap(x => x.linhas), marcadas().map(x => Q.idTxt(x.c.id)), !$('pOk').disabled);
    if (r === 'gravar') return $('pOk').click();
    if (!r) return;
    $('dPla').close();
    if (!semId) return finalizar(' Nada foi gravado na planilha.', null, false);
    const feitas = [];
    try {
      for (const x of marcadas()) { await concluirId(x, false); feitas.push(Q.idTxt(x.c.id)); }
      depoisDoLote(feitas, ' Nada foi gravado na planilha.');
    } catch (e) { mostrarFim(); msg((feitas.length ? 'Finalizada(s): ' + feitas.join(', ') + '. ' : '') + e.message + ' Finalize de novo o que faltou.'); }
  };
  async function concluirId(x, planilha) {
    const resultado = K.historico({ data: x.c.data, linhas: x.linhas });
    conferencias = (await chamar('concluirConferencia', { id: x.c.id, resultado, diferencas: resultado.itens.length, planilha, contou: x.quem })).conferencias; copiarConf(conferencias);
    concluidasAgora.push({ id: Q.idTxt(x.c.id), linhas: x.linhas });
  }
  function depoisDoLote(feitas, extra) {
    listarIds(); mostrarFim();
    const texto = 'Finalizada(s): ' + feitas.join(', ') + '.' + extra;
    msg(texto);
    const linhas = concluidasAgora.filter(x => feitas.includes(x.id)).flatMap(x => x.linhas); concluidasAgora = [];
    if (doId().some(c => !finalizada(c))) perguntarProxima(extra, texto);
    if (tudoBateu(linhas)) festejar(linhas.length);
  }
  /* Enquanto grava, nada na janela pode ser tocado nem fechado. */
  let gravando = false;
  function travar(sim) {
    gravando = sim;
    for (const id of ['pCancelar', 'pSem', 'pOk', 'pUsar']) $(id).disabled = sim;
    $('pPend').inert = $('pLote').inert = sim;
  }
  /* Barra de etapas dentro da janela, acima dos botões. Mostra em que etapa está (o Google não informa porcentagem). */
  let relogio = 0;
  function barra(msgId, nomes, atual, texto, aviso, desde) {
    const m = $(msgId), id = msgId + 'Barra';
    clearInterval(relogio);
    let caixa = $(id);
    if (!caixa) { caixa = el('div'); caixa.id = id; caixa.style.marginTop = '12px'; m.before(caixa); }
    /* Gravar na planilha demora: o analista caminha até a última etapa (mundo.js). A mesma cena segue de uma etapa para outra. */
    let cena = caixa.querySelector('.mEspera');
    if (atual < nomes.length && !cena && window.Caminhada) { cena = el('div'); caixa.append(cena); try { window.Caminhada(cena, document.documentElement.dataset.lugar); } catch (e) { cena = null; } }
    if (atual >= nomes.length) cena = null;
    const trilho = el('div'); trilho.style.cssText = 'display:flex;gap:6px'; trilho.setAttribute('aria-hidden', 'true');
    trilho.append(...nomes.map((n, i) => {
      const e = el('div'), faixa = el('div'), nome = el('div', '', (i < atual ? '✔ ' : '') + n);
      e.style.flex = '1';
      faixa.style.cssText = 'height:6px;border-radius:3px;background:' + (i < atual ? 'var(--tx-ok)' : i === atual ? (aviso ? 'var(--tx-sobra)' : 'var(--ac)') : 'var(--bd)');
      nome.style.cssText = 'font-size:12px;margin-top:4px;font-weight:' + (i === atual ? 700 : 400) + ';opacity:' + (i <= atual ? 1 : .5);
      e.append(faixa, nome); return e;
    }));
    const linha = el('div'), fala = el('span', '', texto), tempo = el('span');
    linha.style.cssText = 'font-size:14px;margin-top:8px'; fala.setAttribute('role', 'status'); linha.append(fala, tempo);
    for (const x of [...caixa.children]) if (x !== cena) x.remove();
    if (cena) cena.before(trilho, linha); else caixa.append(trilho, linha);
    m.textContent = '';
    if (!desde) return;
    const contar = () => { tempo.textContent = ' ' + Math.round((Date.now() - desde) / 1000) + ' s'; };
    contar(); relogio = setInterval(contar, 1000);
  }
  function semBarra(msgId) { clearInterval(relogio); const c = $(msgId + 'Barra'); if (c) c.remove(); }
  const botoesDe = id => $(id).parentElement;
  /* Finaliza com a janela aberta; fecha sozinha depois de mostrar “Pronto”, antes de perguntar pela próxima. */
  async function concluirNaJanela(janela, msgId, nomes, feito, extra, soltar, okId, nomePlanilha) {
    barra(msgId, nomes, 1, feito + ' Finalizando a conferência…');
    const fechar = () => { soltar(); semBarra(msgId); $(janela).close(); };
    const certo = await finalizar(extra, async () => {
      barra(msgId, nomes, 3, 'Conferência ' + Q.idTxt(conf.id) + ' finalizada.' + extra);
      botoesDe(okId || (janela === 'dPla' ? 'pOk' : 'aGerar')).style.visibility = 'hidden';
      await new Promise(r => setTimeout(r, 1800));
      fechar();
    }, { nome: nomePlanilha });
    if (!certo) { fechar(); msg(feito + ' Mas a conferência não foi finalizada: ' + $('msg').textContent + ' Finalize de novo.'); }
  }
  /* Esc não pode fechar a janela no meio. O foco sai do botão travado, por isso a escuta é na página. */
  const preso = () => ($('dPla').open && gravando) || ($('dAlm').open && $('aCancelar').disabled) || ($('dMot').open && $('mCancelar').disabled);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && preso()) e.preventDefault(); }, true);
  for (const id of ['dPla', 'dAlm', 'dMot']) $(id).addEventListener('cancel', e => { if (preso()) e.preventDefault(); });
  /* Grava um setor. Sem resposta, confere na planilha. Devolve quantos gravou; erro com a mensagem para a pessoa. */
  async function gravarSetor(p, itens, etapas) {
    const a = alvo(p.c), id = p.id;
    try { return (await chamar('gravarFaltas', Object.assign({}, a, { id, itens }), 45000)).gravados; }
    catch (e) {
      if (!e.semResposta) throw e;
      barra('pMsg', ['Conferir', 'Finalizar', 'Pronto'], 0, 'O Google não respondeu. Conferindo a planilha…', true, Date.now());
      let linhas = null;
      try { linhas = (await chamar('planilhaFaltas', Object.assign({}, a, { id }), 30000)).linhas || null; } catch (x) { /* segue sem saber */ }
      if (!linhas || !F.gravou(linhas, itens)) {
        throw new Error(linhas ? 'O Google não respondeu e os números ainda não estão na planilha. Toque em gravar de novo.'
          : 'O Google não respondeu e não deu para conferir. Abra a planilha antes de continuar.');
      }
      barra('pMsg', etapas, 0, 'Gravado.', false, Date.now());
      return itens.length;
    }
  }
  $('pOk').onclick = async () => {
    const emUso = planos.filter(p => p.casado.gravar.length), faltam = planos.reduce((s, p) => s + p.casado.semPar.length, 0);
    if (faltam && !confirm(faltam + ' item(ns) não foram encontrados e ficarão sem gravar. Continuar?')) return;
    const escolhidas = marcadas(), arquivo = alvo(lote[0].c).arquivo, nome = planos[0].nome;
    const etapas = ['Gravar', 'Finalizar', 'Pronto'];
    travar(true); barra('pMsg', etapas, 0, 'Gravando na planilha…', false, Date.now());
    let gravados = 0;
    try {
      for (const p of emUso) gravados += await gravarSetor(p, p.casado.gravar.map(x => ({ l: x.l, nome: x.nome, valor: x.valor })), etapas);
    } catch (e) { travar(false); semBarra('pMsg'); return ($('pMsg').textContent = e.message); }
    /* As escolhas antigas, que só este computador conhecia, sobem na primeira gravação em que são usadas. */
    for (const g of emUso.flatMap(p => p.casado.gravar)) if (g.escolha && !linhasSalvas()[g.item]) escolherLinha(g.item, g.nome);
    const ultimas = ler(KEY + '-faltas-ultima', {});
    if (!idManual) ultimas[arquivo.split('_FALTAS_PDVS_')[1]] = arquivo;
    localStorage.setItem(KEY + '-faltas-ultima', JSON.stringify(ultimas));
    const extra = ' ' + gravados + ' item(ns) gravados em ' + nome + '.';
    if (!semId) return concluirNaJanela('dPla', 'pMsg', etapas, gravados + ' item(ns) gravados.', extra, () => travar(false), '', nome);
    barra('pMsg', etapas, 1, gravados + ' item(ns) gravados. Finalizando…');
    const feitas = [];
    try { for (const x of escolhidas) { await concluirId(x, { nome }); feitas.push(Q.idTxt(x.c.id)); } }
    catch (e) {
      travar(false); semBarra('pMsg'); $('dPla').close(); mostrarFim();
      return msg(gravados + ' item(ns) gravados. ' + (feitas.length ? 'Finalizada(s): ' + feitas.join(', ') + '. ' : '') + 'Faltou finalizar: ' + e.message + ' Finalize de novo.');
    }
    barra('pMsg', etapas, 3, 'Finalizada(s): ' + feitas.join(', ') + '.' + extra);
    botoesDe('pOk').style.visibility = 'hidden';
    await new Promise(r => setTimeout(r, 1800));
    travar(false); semBarra('pMsg'); $('dPla').close();
    depoisDoLote(feitas, extra);
  };

  /* ---------- Almoxarifado: gerar uma planilha nova ---------- */
  function abrirAlmox() {
    const a = F.almox($('emp').value, conf.grupo, conf.data, !!conf.ciclico);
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
  $('aSo').onclick = async () => {
    const r = await semGravar(atual.linhas, [Q.idTxt(conf.id)], !$('aGerar').disabled);
    if (r === 'gravar') return $('aGerar').click();
    if (r) { $('dAlm').close(); finalizar(' A planilha não foi criada.', null, false); }
  };
  $('aGerar').onclick = async () => {
    const etapas = ['Gerar', 'Finalizar', 'Pronto'];
    const soltar = () => { $('aSo').disabled = $('aCancelar').disabled = false; };
    $('aGerar').disabled = $('aSo').disabled = $('aCancelar').disabled = true;
    barra('aMsg', etapas, 0, 'Gerando a planilha…', false, Date.now());
    let g;
    try { g = await chamar('gerarPlanilhaAlmox', Object.assign(F.almox($('emp').value, conf.grupo, conf.data, !!conf.ciclico), { linhas: F.linhasAlmox(atual.linhas, C.textoMotivos) }), 90000); }
    catch (e) {
      semBarra('aMsg'); soltar(); $('aGerar').disabled = false;
      return ($('aMsg').textContent = e.semResposta ? 'O Google não respondeu. Veja na pasta se a planilha foi criada antes de gerar de novo.' : e.message);
    }
    await concluirNaJanela('dAlm', 'aMsg', etapas, 'Planilha criada.', ' Planilha ' + g.nome + ' criada na pasta do Almoxarifado.', soltar, '', g.nome);
  };

  /* ---------- Motéis: grava Sistema/Contado/Diferença na planilha única do motel ---------- */
  /* Sem contagem, em conflito ou em recontagem não vai para a planilha; no PDV, também sem saldo. Antes virava falta falsa. */
  const itensMotel = bloco => atual.linhas.filter(i => i.cod && typeof i.fisico === 'number' && (bloco === 'almox' || typeof i.saldo === 'number') && K.etapa(i) !== 'recontagem');
  function abrirMotelBloco(bloco) {
    loteMotel = null; $('mLote').hidden = $('mFora').hidden = true;
    $('mTit').textContent = 'Finalizar conferência ' + Q.idTxt(conf.id) + ' · ' + dataBR(conf.data);
    $('mSub').textContent = Q.nomeGrupo(empresa(), conf.grupo) + ' · ' + conf.local;
    const vao = new Set(itensMotel(bloco)), ficam = atual.linhas.filter(i => !vao.has(i)).map(i => i.nome);
    $('mMsg').textContent = ficam.length ? 'Não serão gravados (sem código, sem contagem, sem saldo, conflito ou recontagem): ' + ficam.join(', ') + '.' : '';
    $('mSo').disabled = $('mCancelar').disabled = false; $('mGravar').disabled = !vao.size;
    semBarra('mMsg'); botoesDe('mGravar').style.visibility = '';
    mostrarDif('mDif', () => '');
    $('dMot').dataset.bloco = bloco;
    $('dMot').showModal();
  }
  /* ---------- Motel sem ID: as conferências do dia num lote só, um bloco da planilha por setor ---------- */
  let loteMotel = null;
  const NOME_BLOCO = { pdv: 'PDV', almox: C.ALMOX };
  const blocoDe = c => C.norm(c.local) === C.norm(C.ALMOX) ? 'almox' : 'pdv';
  /* Por que uma linha não vai para a planilha; vazio = vai. Mesma regra de itensMotel, dita em palavras. */
  const foraDaPlanilha = (i, bloco) => !i.cod ? 'sem código'
    : K.etapa(i) === 'recontagem' ? 'em recontagem'
    : i.tipo === 'conflito' ? 'contagens diferentes entre aparelhos'
    : typeof i.fisico !== 'number' ? 'sem contagem'
    : bloco !== 'almox' && typeof i.saldo !== 'number' ? 'sem saldo' : '';
  const marcadasMotel = bloco => !loteMotel ? [] : loteMotel.itens.filter(x => x.marcada && (!bloco || x.bloco === bloco));
  const linhasMotel = bloco => marcadasMotel(bloco).flatMap(x => x.linhas).filter(i => !foraDaPlanilha(i, bloco));
  const blocosMotel = () => ['pdv', 'almox'].filter(b => loteMotel.itens.some(x => x.bloco === b));

  function abrirMotelLote(achadas, data) {
    loteMotel = { data, itens: achadas.map(x => {
      const trava = x.linhas.some(i => K.etapa(i) === 'recontagem');
      return Object.assign({}, x, { bloco: blocoDe(x.c), trava, marcada: !trava });
    }) };
    $('mTit').textContent = 'Finalizar conferências · ' + $('emp').value;
    $('mSub').textContent = dataBR(data) + ' · ' + qtd(loteMotel.itens.length, 'conferência aberta', 'conferências abertas');
    $('mLote').hidden = false;
    $('mSo').disabled = $('mCancelar').disabled = false;
    semBarra('mMsg'); $('mMsg').textContent = ''; botoesDe('mGravar').style.visibility = '';
    pintarMotelLote();
    $('dMot').showModal();
  }
  function pintarMotelLote() {
    $('mLote').replaceChildren(...blocosMotel().map(b => {
      const cx = el('div'), tit = el('div');
      cx.style.cssText = 'border:1px solid var(--bd);border-radius:10px;margin-bottom:10px;overflow:hidden';
      tit.style.cssText = 'padding:8px 12px;background:var(--bg);font-weight:700;display:flex;gap:8px;align-items:center';
      const quantos = el('small', 'nota', qtd(linhasMotel(b).length, 'produto para a planilha', 'produtos para a planilha'));
      quantos.style.marginLeft = 'auto';
      tit.append(el('span', '', NOME_BLOCO[b]), quantos);
      cx.append(tit);
      for (const x of loteMotel.itens.filter(y => y.bloco === b)) {
        const l = el('label'), c = el('input'), t = el('span');
        l.style.cssText = 'display:flex;gap:10px;align-items:center;padding:8px 12px;border-top:1px solid var(--bd)';
        c.type = 'checkbox'; c.checked = x.marcada; c.disabled = x.trava || gravando;
        c.onchange = () => { x.marcada = c.checked; pintarMotelLote(); };
        t.append(el('div', '', Q.idTxt(x.c.id) + ' ' + Q.nomeGrupo(empresa(), x.c.grupo)),
          el('div', 'nota', x.trava ? 'Em recontagem: ainda não pode finalizar'
            : qtd(x.linhas.filter(i => !foraDaPlanilha(i, b)).length, 'produto para a planilha', 'produtos para a planilha')));
        l.append(c, t);
        cx.append(l);
      }
      return cx;
    }));
    /* Quem fica de fora, com o motivo: ninguém deve descobrir isso depois, olhando a planilha. */
    const fora = [];
    for (const x of loteMotel.itens) {
      if (!x.marcada) { fora.push(Q.idTxt(x.c.id) + ' ' + Q.nomeGrupo(empresa(), x.c.grupo) + (x.trava ? ' (em recontagem)' : ' (desmarcada)')); continue; }
      for (const i of x.linhas) { const m = foraDaPlanilha(i, x.bloco); if (m) fora.push(i.nome + ' (' + m + ')'); }
    }
    $('mFora').hidden = !fora.length;
    $('mFora').textContent = fora.length ? 'Ficam de fora: ' + fora.join('; ') + '.' : '';
    mostrarDif('mDif', () => '', marcadasMotel().flatMap(x => x.linhas));
    $('mGravar').disabled = gravando || !blocosMotel().some(b => linhasMotel(b).length);
  }
  /* Conclui no Google as conferências marcadas, uma a uma, e diz quais foram. */
  async function concluirLoteMotel(extra, planilha) {
    const feitas = [];
    try { for (const x of marcadasMotel()) { await concluirId(x, planilha); feitas.push(Q.idTxt(x.c.id)); } }
    catch (e) {
      mostrarFim();
      return msg((feitas.length ? 'Finalizada(s): ' + feitas.join(', ') + '. ' : '') + e.message + ' Finalize de novo o que faltou.');
    }
    loteMotel = null;
    depoisDoLote(feitas, extra);
  }
  async function gravarLoteMotel() {
    const etapas = ['Gravar', 'Finalizar', 'Pronto'], desde = Date.now();
    const soltar = () => { $('mSo').disabled = $('mCancelar').disabled = false; };
    const parar = texto => { soltar(); $('mGravar').disabled = false; semBarra('mMsg'); $('mMsg').textContent = texto; };
    $('mGravar').disabled = $('mSo').disabled = $('mCancelar').disabled = true;
    let gravados = 0;
    const naoEncontrados = [], jaForam = [];
    for (const b of blocosMotel()) {
      const itens = linhasMotel(b).map(i => ({ cod: i.cod, nome: i.nome, sistema: i.saldo, contado: i.fisico }));
      if (!itens.length) continue;
      barra('mMsg', etapas, 0, 'Gravando ' + NOME_BLOCO[b] + ' na planilha…', false, desde);
      const dados = { empresa: $('emp').value, bloco: b, dia: dataBR(loteMotel.data), itens };
      const antes = jaForam.length ? ' O bloco ' + jaForam.join(' e ') + ' já foi gravado; gravar de novo regrava o mesmo dia.' : '';
      let g;
      try { g = await chamar('gravarMotelBloco', dados, 45000); }
      catch (e) {
        if (!e.semResposta) return parar(e.message + antes);
        /* Sem resposta no prazo: confere direto na planilha antes de dizer que deu erro. */
        barra('mMsg', ['Conferir', 'Finalizar', 'Pronto'], 0, 'O Google não respondeu. Conferindo a planilha…', true, desde);
        let r = null;
        try { r = await chamar('planilhaMotelBloco', { empresa: dados.empresa, bloco: b, dia: dados.dia }, 30000); } catch (x) { /* segue sem saber */ }
        if (!r || !r.existe || !motelGravou(r.valores, itens)) {
          return parar((r && r.existe ? 'O Google não respondeu e os números do ' + NOME_BLOCO[b] + ' ainda não estão todos na planilha. Toque em gravar de novo.'
            : 'O Google não respondeu e não deu para conferir. Abra a planilha antes de continuar.') + antes);
        }
        g = { gravados: itens.length, naoEncontrados: [] };
      }
      gravados += g.gravados; naoEncontrados.push(...g.naoEncontrados); jaForam.push(NOME_BLOCO[b]);
    }
    barra('mMsg', etapas, 1, 'Finalizando as conferências…', false, desde);
    $('dMot').close();
    await concluirLoteMotel(' ' + gravados + ' item(ns) gravados na planilha do motel.'
      + (naoEncontrados.length ? ' Não encontrados: ' + naoEncontrados.join(', ') + '.' : ''), { nome: 'planilha do motel' });
  }

  $('mCancelar').onclick = () => { loteMotel = null; $('dMot').close(); };
  $('mSo').onclick = async () => {
    const l = loteMotel ? marcadasMotel() : null;
    if (l && !l.length) return ($('mMsg').textContent = 'Marque pelo menos uma conferência.');
    const r = await semGravar(l ? l.flatMap(x => x.linhas) : atual.linhas, l ? l.map(x => Q.idTxt(x.c.id)) : [Q.idTxt(conf.id)], !$('mGravar').disabled);
    if (r === 'gravar') return $('mGravar').click();
    if (!r) return;
    $('dMot').close();
    if (l) return concluirLoteMotel(' Nada foi gravado na planilha.', false);
    finalizar(' Nada foi gravado na planilha.', null, false);
  };
  /* Bate o que foi enviado contra o que está de fato na planilha (mesmo item, mesmo valor contado). */
  function motelGravou(valores, itens) {
    if (!valores) return false;
    return itens.every(it => {
      const v = valores[it.cod];
      return v !== undefined && v !== '' && Number(String(v).replace(',', '.')) === it.contado;
    });
  }
  $('mGravar').onclick = async () => {
    if (loteMotel) return gravarLoteMotel();
    const etapas = ['Gravar', 'Finalizar', 'Pronto'], bloco = $('dMot').dataset.bloco, desde = Date.now();
    const soltar = () => { $('mSo').disabled = $('mCancelar').disabled = false; };
    const parar = texto => { soltar(); $('mGravar').disabled = false; semBarra('mMsg'); $('mMsg').textContent = texto; };
    $('mGravar').disabled = $('mSo').disabled = $('mCancelar').disabled = true;
    barra('mMsg', etapas, 0, 'Gravando na planilha…', false, desde);
    const itens = itensMotel(bloco).map(i => ({ cod: i.cod, nome: i.nome, sistema: i.saldo, contado: i.fisico }));
    const dados = { empresa: $('emp').value, bloco, dia: dataBR(conf.data), itens };
    let g;
    try { g = await chamar('gravarMotelBloco', dados, 45000); }
    catch (e) {
      if (!e.semResposta) return parar(e.message);
      /* Sem resposta no prazo: confere direto na planilha antes de dizer que deu erro (a gravação pode ter ido). */
      barra('mMsg', ['Conferir', 'Finalizar', 'Pronto'], 0, 'O Google não respondeu. Conferindo a planilha…', true, desde);
      let r = null;
      try { r = await chamar('planilhaMotelBloco', { empresa: dados.empresa, bloco, dia: dados.dia }, 30000); } catch (x) { /* segue sem saber */ }
      if (!r || !r.existe || !motelGravou(r.valores, itens)) {
        return parar(r && r.existe ? 'O Google não respondeu e os números ainda não estão todos na planilha. Toque em gravar de novo.'
          : 'O Google não respondeu e não deu para conferir. Abra a planilha antes de continuar.');
      }
      g = { gravados: itens.length, naoEncontrados: [] };
      barra('mMsg', etapas, 0, 'Gravado.', false, desde);
    }
    const extra = ' ' + g.gravados + ' item(ns) gravados na planilha do motel.' + (g.naoEncontrados.length ? ' Não encontrados: ' + g.naoEncontrados.join(', ') + '.' : '');
    await concluirNaJanela('dMot', 'mMsg', etapas, g.gravados + ' item(ns) gravados.', extra, soltar, 'mGravar', 'planilha do motel');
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
        conferencias = (await chamar('concluirConferencia', { id: conf.id, resultado, diferencas: resultado.itens.length, encerrada: true, motivo, observacao })).conferencias; copiarConf(conferencias);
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
  /* A etiqueta do título, com o que falta fazer. */
  function dizerTitulo() {
    const n = t => atual.linhas.filter(l => l.tipo === t && K.etapa(l) !== 'recontagem').length, qtdDe = (q, um, mais) => q + ' ' + (q === 1 ? um : mais);
    let frase = 'Escolha uma conferência para ver o resultado.';
    if (modoSetores) frase = 'O mesmo item em dois setores, lado a lado.';
    else if (conf && conf.concluida) frase = 'Conferência concluída.';
    else if (atual) { const f = n('falta'), s = n('sobra'); frase = f || s ? [f && qtdDe(f, 'falta', 'faltas'), s && qtdDe(s, 'sobra', 'sobras')].filter(Boolean).join(' e ') + '.' + (f ? ' Comece pelas faltas.' : '') : 'Nenhuma diferença. Pode finalizar.'; }
    window.Pele.titulo(document.querySelector('.miolo'), modoSetores ? 'comp' : 'conf', frase);
  }
  function mostrarAba() {
    const ordem = ['pend', 'aj', 'fim'];
    for (const id of [...ordem, 'set']) $(id).hidden = id !== abaAtual;
    for (const b of $('passos').children) {
      b.classList.toggle('feito', ordem.indexOf(b.dataset.a) < ordem.indexOf(abaAtual));
      if (b.dataset.a === abaAtual) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
    }
    $('passos').hidden = abaAtual === 'set' || (!admin && !podeFinalizar);
    dizerTitulo();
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
    $('fId').replaceChildren(...[['', 'Sem ID (por data)'], ...lista.map(c => [String(c.id), Q.idTxt(c.id) + ' ' + c.local + ' · ' + Q.nomeGrupo(empresa(), c.grupo) + (c.ciclico ? ' (cíclico)' : '') + ' ' + dataBR(c.data).slice(0, 5) + (finalizada(c) ? (cancelada(c) ? ' (encerrada)' : ' (concluída)') : '')])]
      .map(([v, t]) => { const o = el('option', '', t); o.value = v; return o; }));
    $('fId').value = conf && lista.some(c => c.id === conf.id) ? String(conf.id) : '';
    $('fId').hidden = !conferencias.length || modoSetores;
    listarHistorico();
  }
  let verHist = false;
  /* Faltas e sobras de cada conferência, do resultado guardado: { empresa|ano: { id: [faltas, sobras] } }. */
  const contagemHist = {};
  async function buscarHist() {
    const emp = pasta(), anos = [...new Set(doId().filter(finalizada).map(c => c.data.slice(0, 4)))];
    for (const ano of anos) {
      const k = emp + '|' + ano;
      if (contagemHist[k]) continue;
      contagemHist[k] = {};
      try { for (const r of await resultadosDe(emp, ano)) if (r.conferencia) contagemHist[k][r.conferencia] = [r.itens.filter(i => i.dif < 0).length, r.itens.filter(i => i.dif > 0).length]; }
      catch (e) { delete contagemHist[k]; return; }
    }
    if (verHist && emp === pasta()) listarHistorico();
  }
  const difsDe = c => {
    const i = c.resultado && Array.isArray(c.resultado.itens) ? c.resultado.itens : null;
    return i ? [i.filter(x => x.dif < 0).length, i.filter(x => x.dif > 0).length] : (contagemHist[c.empresa + '|' + c.data.slice(0, 4)] || {})[c.id] || null;
  };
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
    for (const x of ['ID', 'Local', 'Grupo', 'Data', 'Quem contou', 'Faltas', 'Sobras', 'Situação', '']) h.append(el('th', x === 'Faltas' || x === 'Sobras' ? 'n' : '', x));
    t.append(h, ...velhas.map(c => {
      const tr = el('tr'), ver = el('button', 'mini', 'Ver'), sit = el('span', cancelada(c) ? 'pil cancelada' : 'pil', cancelada(c) ? 'Cancelada' : 'Concluída');
      ver.type = 'button'; ver.setAttribute('aria-label', 'Ver a conferência ' + Q.idTxt(c.id));
      ver.onclick = () => { verHist = false; escolher(c); buscar(); };
      const grupo = el('span', '', Q.nomeGrupo(empresa(), c.grupo) + (c.ciclico ? ' · cíclico, ' + (c.itens || []).length + ' itens' : ''));
      grupo.append(el('small', 'soCel', c.local));
      if (cancelada(c)) sit.title = 'Motivo: ' + (c.motivoEncerramento || c.motivo || '');
      const d = cancelada(c) ? null : difsDe(c), so = !d && !cancelada(c) && c.diferencas ? c.diferencas + ' no total' : '';
      for (const [v, cls] of [[Q.idTxt(c.id)], [c.local, 'quebra'], [grupo, 'quebra'], [dataBR(c.data).slice(0, 5)], [(c.contou || []).join(', ') || c.responsavel || '—', 'quebra'],
        [d ? String(d[0]) : so, 'n' + (d && d[0] ? ' falta' : '')], [d ? String(d[1]) : '', 'n' + (d && d[1] ? ' sobra' : '')], [sit], [ver]]) {
        const td = el('td', cls || ''); td.append(v); tr.append(td);
      }
      return tr;
    }));
    $('hist').replaceChildren(t);
  }
  $('bHist').onclick = () => { verHist = !verHist; listarHistorico(); if (verHist) buscarHist(); };
  function escolher(c) {
    conf = c || null;
    if (conf) $('data').value = conf.data;
    $('data').disabled = !!conf;
    listarIds();
  }
  let gravarJa = (p => p.get('gravar') ? p.get('id') : '')(new URLSearchParams(location.search));
  /* Ao trocar de empresa: a conferência enviada mais nova que ainda está aberta. */
  const daVez = () => doId().find(c => c.enviada && !c.concluida) || null;

  async function buscar() {
    const data = $('data').value, v = ++vez;
    window.Aparencia.empresa($('emp').value);
    if (!data) return msg('Escolha a data.');
    $('encerrarSem').hidden = true;
    msg('Buscando…'); base = atual = null; lidas = []; saldos = {}; aberto = ''; selecionados.clear(); $('corpo').hidden = true; $('corpo').inert = false; mostrarAba();
    const dias = conf ? Q.dias(conf.data, hoje()) : [data], emp = pasta(), memoria = Q.lerVisto(estado.usuario);
    /* O que foi visto antes aparece na hora, travado, até o Google responder. */
    const guardados = dias.map(d => memoria.contagens[emp + '|' + d]);
    let antigo = null;
    if (guardados.every(Boolean) && guardados.some(x => x.l.length)) {
      saldos = memoria.saldos || {};
      const r = montar(guardados.flatMap(x => x.l), memoria.pedidos[emp], data);
      if (r.enviadas) {
        antigo = new Date(Math.min(...guardados.map(x => x.quando))).toTimeString().slice(0, 5);
        pedido = memoria.pedidos[emp] || null;
        desenhar(r, memoria.marcas[emp + '|' + data] || {});
        $('corpo').inert = true; msg('Mostrando o último resultado. Atualizando…');
      }
    }
    try {
      /* Um pedido só traz o que o Google já tem pronto; o resto é buscado como antes.
         O pedido junto é AO GOOGLE (`memoria` não está nos grupos da virada),
         então só entra nele o que ainda é do Google. Era aqui o defeito de
         23/12: a planilha respondia "nenhuma contagem" para o dia de hoje e a
         tela acreditava, dizendo que a contagem não tinha chegado — quando ela
         estava no banco o tempo todo. */
      const pedidos = [...dias.map(d => Object.assign({ acao: 'contagens', auth, empresa: emp, data: d }, conf ? { soDia: true } : {})),
        { acao: 'lista', auth, versao: ler(KEY + '-lista', {}).versao || '' }, { acao: 'marcacoes', auth, empresa: emp, data }];
      const aoGoogle = pedidos.map(p => !noBanco(p.acao));
      const vindos = aoGoogle.some(Boolean)
        ? await Q.daMemoria((acao, d) => chamar(acao, d, 10000), pedidos.filter((p, i) => aoGoogle[i])) : [];
      let n = 0;
      const prontos = aoGoogle.map(vale => vale ? vindos[n++] : null);
      if (v !== vez) return;
      const consultar = (i, pedir2) => prontos[i] ? Promise.resolve(prontos[i]) : pedir2();
      /* As consultas saem juntas: cada ida ao Google demora, e em fila os tempos se somavam. */
      const porDia = {};
      const pContagens = (async () => {
        const todas = [];
        for (let i = 0; i < dias.length; i += 6) { /* no máximo 6 dias de uma vez */
          const rs = await Promise.all(dias.slice(i, i + 6).map((d, n) => consultar(i + n, () => chamar('contagens', Object.assign({ empresa: emp, data: d }, conf ? { soDia: true } : {})))));
          rs.forEach((r, n) => {
            const l = r.arquivos.map(t => { try { return JSON.parse(t); } catch (e) { return null; } }).filter(Boolean);
            porDia[emp + '|' + dias[i + n]] = { quando: Date.now(), l };
            todas.push(...l);
          });
        }
        return todas;
      })();
      const pLista = consultar(dias.length, () => chamar('lista', { versao: pedidos[dias.length].versao }));
      /* Script antigo não conhece este pedido: segue com o saldo deste computador, como antes. */
      /* Saldo congelado das conferências. Com a chavinha ligada, vem do
         banco; qualquer dúvida (banco mudo, vazio ou item que não casa),
         vem do Google, como sempre. E o que vem do Google é copiado para o
         banco, para a próxima busca já encontrar lá. */
      const pedirSaldosAoGoogle = () => {
        const t0 = Date.now();
        return chamar('saldosGuardados', { empresa: emp, datas: [data] }, 20000).then(r => {
          if (window.Banco) window.Banco.marcarGoogle(Date.now() - t0);
          const s = r.saldos || {};
          if (window.Banco && window.Supa && window.Supa.gravaContagens()) window.Banco.espelharGuardados(emp, s).catch(() => {});
          return s;
        }, e => /desconhecid/i.test(e.message) ? {} : Promise.reject(e));
      };
      const pSaldos = noBanco('saldosGuardados') ? chamar('saldosGuardados', { empresa: emp, datas: [data] }, 20000).then(r => r.saldos || {})
        : (window.Banco ? window.Banco.lerGuardados(emp, data).catch(() => null) : Promise.resolve(null))
        .then(x => x || pedirSaldosAoGoogle());
      pSaldos.catch(() => {});
      /* Lido antes da chamada: se o passe cair no meio dela, o erro continua sendo do banco. */
      const marcasDoBanco = noBanco('marcacoes');
      const pMarcas = consultar(dias.length + 1, () => marcacoesDe(emp, data).then(marcas => ({ marcas: marcas })))
        /* Marcações do banco não podem sumir da tela: o erro sobe até o fim de `buscar`. */
        .catch(e => { if (marcasDoBanco) throw e; return null; });
      pMarcas.catch(() => {}); /* o erro é tratado no await abaixo */
      pLista.catch(() => {}); /* o erro é tratado no await abaixo */
      const contagens = await pContagens;
      if (v !== vez) return;
      /* Etapa 5: o computador copia para o banco o que acabou de receber.
         Em segundo plano e sem reclamar: a planilha é que vale. */
      ultimasContagens = { emp, data, l: contagens };
      if (window.Banco && window.Supa && window.Supa.gravaContagens() && C.permitido(estado, estado.usuario, 'contar')) {
        window.Banco.espelhar(emp, data, contagens).catch(() => {});
      }
      /* Nada enviado na data: avisa já, sem esperar o resto. */
      if (!conf && !contagens.length) return esconder(), msg('Nenhuma contagem enviada em ' + dataBR(data) + ' para ' + $('emp').value + '.');
      const [lista, guardadas, saldosNovos] = await Promise.all([pLista, pMarcas, pSaldos]);
      if (v !== vez) return;
      saldos = saldosNovos;
      pedido = (lista.recontagens || {})[pasta()] || null;
      const r = montar(contagens, pedido, data);
      lidas = contagens;
      const nova = Q.lerVisto(estado.usuario);
      Object.assign(nova.contagens, porDia); nova.pedidos[emp] = pedido; nova.saldos = saldos;
      if (guardadas) nova.marcas[emp + '|' + data] = guardadas.marcas || {};
      Q.guardarVisto(nova);
      $('corpo').inert = false;
      if (!r.enviadas) esconder();
      if (!r.enviadas && conf && !conf.concluida && podeEncerrar) $('encerrarSem').hidden = false;
      if (!r.enviadas) return msg(conf ? 'A contagem da conferência ' + Q.idTxt(conf.id) + ' ainda não chegou.' : 'Nenhuma contagem enviada em ' + dataBR(data) + ' para ' + $('emp').value + '.');
      comMarcas = !!guardadas;
      msg(comMarcas ? '' : 'Só consulta e recontagem: falta atualizar o script do Google para salvar observações, motivos e ajustes.');
      desenhar(r, (guardadas && guardadas.marcas) || {});
      /* Veio de "Gravar agora", no Início: vai direto para a janela da planilha. */
      if (gravarJa && podeFinalizar && conf && String(conf.id) === gravarJa) { gravarJa = ''; ir('fim'); if (!$('guardar').disabled) $('guardar').click(); }
    } catch (e) { if (v === vez) msg(e.message + (antigo ? ' Mostrando o que foi visto às ' + antigo + '; toque em Atualizar (↻).' : '')); }
  }
  let aptosFora = [];
  /* Sem ID a tela não tem uma conferência para somar, mas as do dia existem: a soma dos apartamentos
     vale para cada uma delas, senão o PDV do motel apareceria só com o que o celular contou. */
  const confsDoDia = () => conferencias.filter(c => c && c.empresa === pasta() && c.data === $('data').value);
  const somadas = (contagens, confs) => {
    const m = (estado.motel || {})[pasta()];
    let l = contagens;
    for (const c of confs) l = M.somarNoPdv(empresa(), m, c, l, Q.casa);
    aptosFora = (l.find(c => c && c.tipo === 'apartamentos') || {}).naoConferidos || [];
    return l;
  };
  const avisoAptos = () => aptosFora.length ? 'Apartamentos não conferidos (' + aptosFora.length + '): ' + aptosFora.join(', ') + '. O PDV não inclui os produtos deles, por isso pode aparecer falta.' : '';
  const montar = (contagens, ped, data) => (aptosFora = [], conf)
    ? Q.resultado(empresa(), conf, somadas(contagens, [conf]), ped || null)
    : K.comparar(empresa(), somadas(contagens, confsDoDia()), { data, pedido: ped || null });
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
  async function recontagem(itens, aviso, remover) {
    if (ocupado) return;
    ocupado = true; for (const id of ['recontar', 'encerrar']) $(id).disabled = true;
    msg('Enviando…');
    try {
      const r = await pedir('recontagem', { data: base.data, quando: hoje() + ' ' + agora(), itens, remover });
      pedido = r.pedido || null;
      const doDia = K.pedidoDoDia(pedido, base.data);
      for (const l of base.linhas) {
        if (!doDia || !doDia.itens.includes(l.chave)) Object.assign(l, { pedidoEm: '', recontado: false });
        else if (itens.includes(l.chave)) Object.assign(l, { pedidoEm: (pedido.desde || {})[l.chave] || pedido.quando, recontado: false });
      }
      selecionados.clear(); recalcular();
      const faltam = base.linhas.filter(l => l.pedidoEm && !l.recontado).length;
      msg(!itens.length && !remover && faltam ? 'O Google ainda mostra ' + faltam + ' item(ns) em recontagem. Toque em Atualizar (↻) e tente de novo.' : aviso);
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
    $('relDia').hidden = true;
    $('navConf').removeAttribute('aria-current'); $('navSet').setAttribute('aria-current', 'page'); $('navSug').dataset.para = './?de=comp#sugestoes';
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
      const novas = await listaConferencias();
      const antes = conf && JSON.stringify(conf), id = conf && conf.id;
      conferencias = novas;
      const m = Q.lerVisto(estado.usuario); m.conferencias = novas; Q.guardarVisto(m);
      if (!lembrada) return abrir();
      const igual = novas.find(c => c.id === id);
      if (!igual || JSON.stringify(igual) !== antes) abrir(); else { conf = igual; listarIds(); }
    } catch (e) { if (!lembrada) { conferencias = []; /* sem internet ou script antigo: segue por data */ abrir(); } }
  })();
})();
