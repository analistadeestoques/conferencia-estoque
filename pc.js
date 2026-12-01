/* Telas do computador: menu ao lado, Cadastros e Configurações. As demais ficam em pc-conf.js. O celular não usa este arquivo. */
(function () {
  'use strict';
  const A = window.App, C = window.Core;
  const $ = id => document.getElementById(id);
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
  const botao = (texto, acao, cls) => { const b = el('button', cls || '', texto); b.type = 'button'; b.onclick = acao; return b; };
  const largo = matchMedia('(min-width:1000px) and (pointer:fine)');
  const ROTAS = { '#contar': 'contar', '#cadastros': 'cad', '#config': 'config', '#saldo': 'saldo', '#requisicao': 'req' };

  const telas = {};
  /* "contar" é a tela de contagem de sempre; as outras ficam no lugar dela. */
  let pagina = 'inicio', grupo = '', busca = '', limite = 200;
  const marcados = new Set();
  const ativo = () => largo.matches && pagina !== 'contar';

  function ir(p) {
    pagina = p; marcados.clear(); limite = 200;
    const endereco = Object.keys(ROTAS).find(k => ROTAS[k] === p) || '';
    history.replaceState(null, '', location.pathname + location.search + endereco);
    pintar(); scrollTo(0, 0);
  }

  function filtro(rotulo, opcoes, valor, mudar) {
    const l = el('label', 'filtro', rotulo), s = el('select');
    s.replaceChildren(...opcoes.map(([v, t]) => { const o = el('option', '', t); o.value = v; return o; }));
    s.value = valor; s.onchange = () => mudar(s.value);
    l.append(s); return l;
  }

  /* ---------- Cadastros ---------- */
  function cadastros(raiz) {
    const e = A.emp(), l = A.loc(), todos = e.setores.flatMap(s => s.itens.map(it => ({ s, it })));
    /* As mesmas liberações do menu: o botão escondido lá fica escondido aqui. */
    const pode = id => !$(id).hidden && !$(id).closest('section').hidden;
    const edita = pode('mItensEd');
    const doLocal = todos.filter(x => C.localItem(x.it) === l);
    const grupos = C.gruposNoLocal(e, l);
    if (grupo && !grupos.some(g => g.nome === grupo)) grupo = '';
    const topo = el('div', 'topoPc');
    topo.append(el('h1', '', 'Cadastros'));
    topo.append(filtro('Empresa', A.empresas().map(x => [x.id, x.nome]), e.id, v => { grupo = ''; marcados.clear(); A.irPara(v, l); }));
    topo.append(filtro('Setor', C.locaisDe(e).map(x => [x, x + ' (' + todos.filter(t => C.localItem(t.it) === x).length + ')']), l, v => { grupo = ''; marcados.clear(); A.irPara(e.id, v); }));
    topo.append(filtro('Grupo', [['', 'Todos (' + doLocal.length + ')'], ...grupos.map(g => [g.nome, g.nome + ' (' + doLocal.filter(x => x.s === g).length + ')'])], grupo, v => { grupo = v; marcados.clear(); pintar(); }));
    const q = el('input', 'busca'); q.type = 'search'; q.id = 'pcBusca'; q.value = busca; q.placeholder = 'Buscar item ou código'; q.setAttribute('aria-label', 'Buscar item ou código');
    q.oninput = () => { busca = q.value; marcados.clear(); tabela(); };
    topo.append(q);
    if (pode('bItens')) topo.append(botao('+ Novo item', () => { A.irPara(e.id, l, (e.setores.find(s => s.nome === grupo) || {}).id); $('bItens').click(); }, 'botao p'));
    if (pode('mLocais')) topo.append(botao('+ Novo setor', () => { grupo = ''; A.novoSetorLocal(); }, 'botao'));
    if (pode('mSetores')) topo.append(botao('+ Novo grupo', () => A.novoNome('setores'), 'botao'));
    const caixa = el('div', 'caixa');
    function tabela() {
      const t = C.norm(busca);
      const achados = doLocal.filter(x => (!grupo || x.s.nome === grupo) && (!t || C.norm(x.it.nome + ' ' + x.it.cod).includes(t)))
        .sort((a, b) => a.it.nome.localeCompare(b.it.nome, 'pt-BR'));
      const lote = el('div', 'lote'), n = marcados.size;
      const agir = b => () => A.lote(b, [...marcados], l, grupo);
      if (n) lote.append(el('strong', '', n + (n === 1 ? ' marcado' : ' marcados')), botao('Mover', agir('iMover')), botao('Desativar', agir('iDesativar')), botao('Excluir do ' + l, agir('iExcluir'), 'x'));
      else lote.append(el('span', 'nota', achados.length + (achados.length === 1 ? ' item' : ' itens') + ' no setor ' + l));
      if (!achados.length) return caixa.replaceChildren(lote, el('p', 'nota', 'Nenhum item aqui.'));
      const tab = el('table', 'marca'), h = el('tr');
      const marcarTodos = el('input'); marcarTodos.type = 'checkbox'; marcarTodos.setAttribute('aria-label', 'Marcar todos');
      marcarTodos.checked = achados.every(x => marcados.has(x.it.id));
      marcarTodos.onchange = () => { marcados.clear(); if (marcarTodos.checked) achados.forEach(x => marcados.add(x.it.id)); tabela(); };
      const th0 = el('th'); if (edita) th0.append(marcarTodos);
      h.append(th0, ...['Item', 'Código', 'Unidade', 'Grupo', ''].map(c => el('th', '', c)));
      tab.append(h);
      for (const { s, it } of achados.slice(0, limite)) {
        const tr = el('tr'), c = el('input'); c.type = 'checkbox'; c.checked = marcados.has(it.id); c.setAttribute('aria-label', 'Marcar ' + it.nome);
        c.onchange = () => { if (c.checked) marcados.add(it.id); else marcados.delete(it.id); tabela(); };
        const td0 = el('td'), tdE = el('td');
        if (edita) { td0.append(c); tdE.append(botao('Editar', () => A.editarItem(it.id), 'liga')); }
        tr.append(td0, el('td', '', it.nome), el('td', '', it.cod || ''), el('td', '', it.un || ''), el('td', '', s.nome), tdE);
        tab.append(tr);
      }
      const nos = [lote, tab];
      if (achados.length > limite) nos.push(botao('Mostrar mais (' + (achados.length - limite) + ')', () => { limite += 200; tabela(); }, 'liga'));
      caixa.replaceChildren(...nos);
    }
    tabela();
    const links = el('div', 'links');
    const liga = (id, texto) => { if (pode(id)) links.append(botao(texto, () => $(id).click(), 'liga')); };
    liga('bExcel', 'Importar Excel do sistema');
    liga('bSaldo', 'Colar o saldo do sistema');
    liga('mLocais', 'Renomear ou excluir setores');
    liga('mSetores', 'Renomear ou excluir grupos');
    liga('mItensEd', 'Itens desativados');
    liga('mEmpresas', 'Gerenciar empresas');
    liga('mMotel', 'Importar planilha do motel');
    raiz.replaceChildren(topo, caixa, links);
  }

  /* ---------- Configurações ---------- */
  function configuracoes(raiz) {
    const topo = el('div', 'topoPc'); topo.append(el('h1', '', 'Configurações'));
    const colunas = el('div', 'colunas');
    const bloco = (titulo, linhas) => {
      const vis = linhas.filter(([id]) => !$(id).hidden && !($(id).closest('section') || {}).hidden);
      if (!vis.length) return '';
      const s = el('section', 'bloco'), c = el('div', 'caixa');
      s.append(el('h2', '', titulo), c);
      for (const [id, nome, texto, acao] of vis) {
        const lin = el('div', 'linhaCfg'), t = el('div');
        t.append(el('strong', '', nome), el('small', '', texto));
        const b = botao(acao, () => $(id).click(), 'botao');
        b.setAttribute('aria-label', acao + ': ' + nome);
        lin.append(t, b); c.append(lin);
      }
      return s;
    };
    const a = el('div'), b = el('div');
    a.append(bloco('PESSOAS E APARELHOS', [
      ['mSouAdm', 'Definir-me como administrador', 'Libera o cadastro de usuários', 'Definir'],
      ['mUsuarios', 'Usuários', 'Quem tem acesso, permissões e senha', 'Abrir'],
      ['mLink', 'Ligar um celular ou tablet', 'Envia o link de conexão', 'Enviar'],
      ['mLista', 'Enviar lista de itens', 'Os aparelhos recebem itens e saldo', 'Enviar'],
      ['mServ', 'Conexão com o Google', A.servidor() ? 'Este computador está conectado' : 'Servidor central das contagens', 'Abrir']]),
    bloco('AJUDA', [['mNov', 'Novidades', 'O que mudou em cada versão', 'Ver']]));
    b.append(bloco('SEGURANÇA DOS DADOS', [
      ['mBk', 'Baixar backup', 'Guarde o arquivo fora do computador', 'Baixar'],
      ['mRs', 'Restaurar backup', 'Substitui os dados deste computador', 'Restaurar']]),
    bloco('ZERAR (CUIDADO)', [
      ['mNova', 'Zerar um grupo', 'Apaga contagens, saldo e observações do grupo', 'Zerar'],
      ['mZerar', 'Zerar saldos da empresa', 'Baixa um backup antes', 'Zerar']]));
    colunas.append(a, b);
    raiz.replaceChildren(topo, colunas, el('p', 'nota', [$('mAdmTxt').textContent, document.querySelector('.versao').textContent].filter(Boolean).join(' · ')));
  }

  telas.cad = cadastros; telas.config = configuracoes;
  const MENU = { contar: 'inicio', saldo: 'inicio' };

  function pintar() {
    const ok = ativo() && A.identificado() && !!telas[pagina];
    document.body.toggleAttribute('data-pc', ativo());
    for (const b of document.querySelectorAll('#lado button[data-secao]')) {
      if (b.dataset.secao === (MENU[pagina] || pagina)) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    }
    $('pcQuem').textContent = A.identificado() ? A.usuario() : '';
    if (!ok) return $('pc').replaceChildren();
    A.ajustarMenu();
    /* Não perde o cursor de quem está buscando. */
    const buscando = document.activeElement && document.activeElement.id === 'pcBusca';
    telas[pagina]($('pc'));
    if (buscando && $('pcBusca')) $('pcBusca').focus();
  }

  let espera = 0;
  /* Quem está digitando numa tela do computador não é interrompido. */
  const escrevendo = () => { const a = document.activeElement; return !!a && $('pc').contains(a) && a.id !== 'pcBusca' && (a.tagName === 'TEXTAREA' || a.tagName === 'INPUT' && a.type !== 'checkbox'); };
  const depois = () => { clearTimeout(espera); espera = setTimeout(() => { if (!escrevendo()) pintar(); }, 30); };
  addEventListener('conf:mudou', depois);
  /* Janela fechada (usuários, conexão, itens...): a tela pode ter mudado. */
  document.querySelectorAll('dialog').forEach(d => d.addEventListener('close', depois));
  largo.addEventListener('change', depois);
  addEventListener('hashchange', () => { if (!location.hash.startsWith('#conectar=')) { pagina = ROTAS[location.hash] || 'inicio'; pintar(); } });
  for (const b of document.querySelectorAll('#lado button[data-secao]')) b.onclick = () => {
    const s = b.dataset.secao;
    if (s && !A.identificado()) return A.pedirUsuario();
    if (s !== 'conf') return ir(s);
    A.ajustarMenu();
    if (!$('mTrat').hidden) return $('mTrat').click();
    alert(A.servidor() ? 'A Conferência não está liberada para o seu usuário.' : 'Conecte ao Google em Configurações para usar a Conferência.');
  };
  $('pcTrocar').onclick = () => $('bTrocar').click();

  window.PC = { ativo, pintar, ir, telas, el, botao, filtro, depois, pagina: () => pagina, desk: () => largo.matches };
  pagina = ROTAS[location.hash] || 'inicio';
  pintar();
})();
