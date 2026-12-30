/* Telas do computador: menu ao lado, Cadastros e Configurações. As demais ficam em pc-conf.js. O celular não usa este arquivo. */
(function () {
  'use strict';
  const A = window.App, C = window.Core;
  const $ = id => document.getElementById(id);
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
  const botao = (texto, acao, cls) => { const b = el('button', cls || '', texto); b.type = 'button'; b.onclick = acao; return b; };
  const largo = matchMedia('(pointer:fine)');
  const ROTAS = { '#contar': 'contar', '#cadastros': 'cad', '#config': 'config', '#saldo': 'saldo', '#requisicao': 'req', '#ajuda': 'ajuda', '#sugestoes': 'sug', '#perdas': 'perdas' };

  const telas = {};
  /* "contar" é a tela de contagem de sempre; as outras ficam no lugar dela. */
  let pagina = 'inicio', grupo = '', busca = '', limite = 200, todosSet = true; /* todosSet: Itens e Grupo mostram a empresa inteira */
  /* Última aba visitada antes de "Sugestões ao DEV", para pré-selecionar o campo "Sobre qual aba". */
  let ultimaAba = 'inicio';
  /* Veio do menu da Conferência ou do Comparar setores (tratamento.html): pré-seleciona essa aba e limpa o endereço. */
  { const de = new URLSearchParams(location.search).get('de');
    if (de) { ultimaAba = de; history.replaceState(null, '', location.pathname + location.hash); } }
  const marcados = new Set();
  /* Feita a ação, a marca sai: senão a ação seguinte levava junto os itens da anterior (24/12/2026). */
  let desmarcar = false;
  const ativo = () => largo.matches && pagina !== 'contar';

  function ir(p) {
    if (pagina !== 'sug') ultimaAba = pagina;
    pagina = p; marcados.clear(); limite = 200;
    const endereco = Object.keys(ROTAS).find(k => ROTAS[k] === p) || '';
    history.replaceState(null, '', location.pathname + location.search + endereco);
    pintar(); scrollTo(0, 0);
  }

  function filtro(rotulo, opcoes, valor, mudar) {
    const l = el('label', 'filtro', rotulo), s = el('select');
    s.replaceChildren(...opcoes.map(([v, t]) => { const o = el('option', '', t); o.value = v; return o; }));
    s.value = valor; s.setAttribute('aria-label', rotulo); s.onchange = () => mudar(s.value);
    l.append(s); return l;
  }

  /* ---------- Cadastros ---------- */
  let passoCad = 3;
  const PASSOS = ['Empresa', 'Setor', 'Grupo', 'Itens'];
  const MATIZES = [210, 150, 28, 280, 350, 185, 55];
  /* Cada empresa tem a sua cor: quem cadastra vê na faixa se está na empresa certa. */
  function corDe(empresaId) {
    const i = Math.max(0, A.estado().empresas.findIndex(x => x.id === empresaId)), h = MATIZES[i % MATIZES.length];
    return 'background:hsl(' + h + ' 75% 90%);color:hsl(' + h + ' 70% 20%);border-color:hsl(' + h + ' 55% 60%)';
  }
  const corSuave = empresaId => {
    const i = Math.max(0, A.estado().empresas.findIndex(x => x.id === empresaId)), h = MATIZES[i % MATIZES.length];
    return 'background:hsl(' + h + ' 70% 94%)';
  };
  document.addEventListener('click', () => { const m = document.querySelector('#pc .menuCad'); if (m) m.hidden = true; });

  const plural = (n, um, varios) => n + ' ' + (n === 1 ? um : varios);
  function campo(rotulo, no) { const l = el('label', 'campoCad', rotulo); l.append(no); return l; }
  function seletor(opcoes, valor) {
    const s = el('select');
    s.replaceChildren(...opcoes.map(([v, t]) => { const o = el('option', '', t); o.value = v; return o; }));
    if (opcoes.some(([v]) => v === valor)) s.value = valor;
    return s;
  }

  /* Janela de cadastro: o destino aparece escrito, colorido e repetido no botão. */
  function novoCadastro(tipo) {
    const empresas = A.empresas(), atual = A.emp(), sel0 = A.estado().sel;
    const d = el('dialog', 'dNovoCad'), f = el('form'), erro = el('div', 'erroCad');
    erro.setAttribute('role', 'alert');
    const titulo = { empresa: 'Nova empresa', setor: 'Novo setor', grupo: 'Novo grupo', item: 'Novo item' }[tipo];
    const faixa = el('div', 'faixaDest');
    const nome = el('input'); nome.autocomplete = 'off'; nome.required = true;
    const cod = el('input'); cod.autocomplete = 'off';
    const un = el('select'); A.unidades(un, 'UN');
    const selEmp = seletor(empresas.map(x => [x.id, x.nome]), atual.id);
    const selLoc = el('select'), selGrp = el('select');
    /* Item: marca um ou mais setores e nasce em todos. */
    const caixaLoc = el('fieldset', 'setoresCad');
    const marcadosLoc = () => [...caixaLoc.querySelectorAll('input:checked')].map(x => x.value);
    let empLoc = '';
    const copia = el('input'); copia.type = 'checkbox';
    const copiaDe = seletor(empresas.map(x => [x.id, x.nome]), atual.id); copiaDe.disabled = true;
    copia.onchange = () => { copiaDe.disabled = !copia.checked; };
    const ok = el('button', 'btn p'); ok.type = 'submit';
    const cancela = botao('Cancelar', () => d.close(), 'btn');
    const empAtual = () => A.empresas().find(x => x.id === selEmp.value);
    function encher(s, opcoes, valor) {
      s.replaceChildren(...opcoes.map(([v, t]) => { const o = el('option', '', t); o.value = v; return o; }));
      if (opcoes.some(([v]) => v === valor)) s.value = valor;
    }
    function atualizar() {
      const e = empAtual();
      encher(selLoc, C.locaisDe(e).map(x => [x, x]), selLoc.value || A.loc());
      encher(selGrp, e.setores.map(x => [x.id, x.nome]), selGrp.value || (e.setores.find(x => x.nome === grupo) || {}).id || sel0.set);
      if (tipo === 'item' && empLoc !== e.id) {
        empLoc = e.id; const ls = C.locaisDe(e), jaLoc = e.id === atual.id && !todosSet ? A.loc() : C.ALMOX;
        caixaLoc.replaceChildren(el('legend', '', 'Setores'), ...ls.map(x => { const lb = el('label'), c = el('input'); c.type = 'checkbox'; c.value = x; c.checked = x === jaLoc; c.onchange = atualizar; lb.append(c, document.createTextNode(x)); return lb; }));
      }
      const nomeSetor = tipo === 'item' ? marcadosLoc().join(', ') || 'escolha o setor' : selLoc.value;
      const destino = tipo === 'setor' ? [e.nome] : [e.nome, nomeSetor].concat(tipo === 'item' && selGrp.value ? [(e.setores.find(x => x.id === selGrp.value) || {}).nome] : []);
      if (tipo === 'empresa') { faixa.hidden = true; ok.textContent = 'Criar empresa'; return; }
      faixa.hidden = false; faixa.style.cssText = corDe(e.id);
      faixa.replaceChildren(el('span', '', 'Cadastrando em'), el('strong', '', destino.join(' › ')));
      const cedo = tipo === 'setor' ? e.nome : e.nome + (tipo === 'grupo' || tipo === 'item' ? ' › ' + nomeSetor : '');
      if (tipo === 'item') { ok.textContent = 'Criar item'; return; }
      ok.textContent = 'Criar ' + { setor: 'setor', grupo: 'grupo', item: 'item' }[tipo] + ' em ' + cedo;
    }
    selEmp.onchange = () => { selLoc.value = ''; selGrp.value = ''; atualizar(); };
    selLoc.onchange = atualizar; selGrp.onchange = atualizar;
    f.append(el('h3', '', titulo), faixa);
    if (tipo !== 'empresa') f.append(campo('Empresa', selEmp));
    if (tipo === 'grupo') f.append(campo('Setor', selLoc));
    if (tipo === 'item') f.append(caixaLoc);
    if (tipo === 'item') f.append(campo('Grupo', selGrp));
    f.append(campo(tipo === 'item' ? 'Nome do item' : 'Nome', nome));
    if (tipo === 'item') f.append(campo('Código (opcional)', cod), campo('Unidade', un));
    if (tipo === 'empresa') {
      const l = el('label', 'marcaCad'); l.append(copia, document.createTextNode(' Copiar os grupos de outra empresa (sem setores e sem itens)'));
      f.append(l, campo('Copiar de', copiaDe));
    }
    /* Vários seguidos: a janela fica, com empresa, setores, grupo e unidade; só nome e código limpam. */
    let outro_ = false;
    const mais = botao('Criar e fazer outro', () => { outro_ = true; f.requestSubmit(ok); }, 'btn');
    ok.addEventListener('click', () => { outro_ = false; });
    const acoes = el('div', 'acoesCad'); acoes.append(cancela); if (tipo === 'item') acoes.append(mais); acoes.append(ok);
    f.append(erro, acoes);
    f.onsubmit = async ev => {
      ev.preventDefault(); if (ok.disabled) return; erro.textContent = ''; erro.classList.remove('bom');
      let r; const seguir = outro_; outro_ = false;
      if (tipo === 'empresa') r = A.cad.criarEmpresa(nome.value, copia.checked ? copiaDe.value : '');
      else if (tipo === 'setor') r = A.cad.criarSetor(selEmp.value, nome.value);
      else if (tipo === 'grupo') r = A.cad.criarGrupo(selEmp.value, selLoc.value, nome.value);
      else {
        const ls = marcadosLoc(); if (!ls.length) { erro.textContent = 'Marque pelo menos um setor.'; return; }
        const e = empAtual(), n = C.norm(nome.value.trim()), k = cod.value.trim() ? C.chaveCod(cod.value) : '';
        const outro = n && e.setores.filter(s => s.id !== selGrp.value)
          .map(s => ({ s, it: s.itens.find(i => ls.includes(C.localItem(i)) && (C.norm(i.nome) === n || (k && i.cod && C.chaveCod(i.cod) === k))) })).find(x => x.it);
        if (outro && !confirm('Já existe “' + outro.it.nome + '”' + (outro.it.cod ? ' (código ' + outro.it.cod + ')' : '') + ' no grupo ' + outro.s.nome + '.\n\nCriar mesmo assim no grupo escolhido?')) return;
        ok.disabled = mais.disabled = true;
        r = await A.cad.criarItem(selEmp.value, ls, selGrp.value, { nome: nome.value, cod: cod.value, un: un.value });
        ok.disabled = mais.disabled = false;
      }
      if (r && r.erro) { erro.textContent = r.erro; return; }
      if (seguir) { erro.classList.add('bom'); erro.textContent = '✓ ' + nome.value.trim() + ' criado.'; nome.value = cod.value = ''; nome.focus(); passoCad = 3; return; }
      d.close(); grupo = '';
      passoCad = { empresa: 0, setor: 1, grupo: 2, item: 3 }[tipo]; pintar();
      if (tipo === 'empresa' && confirm('Empresa criada. Quer adicionar o primeiro setor dela agora?')) novoCadastro('setor');
    };
    d.append(f); document.body.append(d);
    d.addEventListener('close', () => d.remove());
    atualizar(); d.showModal(); nome.focus();
  }

  /* Um só "Editar" por linha; a janela segue o molde da edição de item.
     rotulo: 'grupo' | 'setor' | 'empresa'; salvar(novoNome); excluidas: [[texto, fn, msg]] */
  function editarCad(rotulo, nome, salvar, excluidas) {
    const d = el('dialog'), f = el('form', 'fGrupo');
    const topo = el('div', 'topo'); topo.append(el('h3', '', 'Editar ' + rotulo));   /* o × vem do Cancelar (janelas.js) */
    const erro = el('div', 'erroCad'); erro.setAttribute('role', 'alert');
    const rot = el('label', '', 'Nome'), campo = el('input'); campo.value = nome; campo.autocomplete = 'off'; rot.append(campo);
    const l1 = el('div', 'row'), ok = el('button', 'p', 'Salvar'); ok.type = 'submit'; l1.append(ok, botao('Cancelar', () => d.close()));
    const l2 = el('div', 'row'); for (const [t, fn, msg] of excluidas) l2.append(botao(t, () => { if (msg) { d.close(); return A.cad.executar(fn, msg); } const r = fn(); if (r && r.erro) erro.textContent = r.erro; else d.close(); }, 'x'));
    f.append(rot, erro, l1); if (excluidas.length) f.append(l2);
    /* Recusado (nome em uso, setor com itens, conferência aberta): a janela fica aberta e diz por quê. */
    f.onsubmit = async ev => {
      ev.preventDefault(); const n = campo.value.trim(); erro.textContent = '';
      if (!n || n === nome) return d.close();
      ok.disabled = true; const r = await salvar(n); ok.disabled = false;
      if (r && r.erro) { erro.textContent = r.erro; return; }
      d.close();
    };
    d.append(topo, f); document.body.append(d); d.addEventListener('close', () => d.remove()); d.showModal(); campo.select();
  }
  const editarGrupo = (g, acoes) => editarCad('grupo', g.nome, n => A.cad.renomear(g.id, n),
    acoes.filter(a => a[0] !== 'Renomear').map(([t, fn]) => [t, fn, t === 'Excluir itens' ? 'Itens excluídos.' : 'Grupo excluído.']));

  function linhaCad(titulo, sub, acoes, cor) {
    const r = el('div', 'linhaCad');
    if (cor) { r.style.cssText = cor; r.classList.add('sombra'); }
    r.append(el('span', 'n', titulo), el('small', '', sub || ''));
    for (const [t, fn, cls] of acoes) r.append(botao(t, fn, 'btn peq' + (cls === 'x' ? ' x' : '')));
    return r;
  }

  /* ---------- Cadastros › Apartamentos (só motéis) ---------- */
  const ehMotel = e => /motel/i.test(e.nome) || !!(A.estado().motel || {})[C.nomeArq(e.nome)];
  let rasc = null; /* o que está sendo preenchido e ainda não foi salvo */
  document.addEventListener('click', ev => {
    const m = document.querySelector('#pc .menuGrupos');
    if (m && !m.hidden && !m.parentElement.contains(ev.target)) { m.hidden = true; if (rasc) rasc.aberto = false; }
  });
  function apartamentos(raiz, topoFixo) {
    const M = window.Motel, e = A.emp();
    if (!rasc || rasc.empresa !== e.id) {
      const c = M.cadastro(A.estado(), e);
      rasc = { empresa: e.id, aptos: String(c.aptos), grupos: new Set(c.grupos), quant: c.quant, aberto: false };
    }
    const topo = el('div', 'topoPc linha aptos');
    const aptos = el('input'); aptos.inputMode = 'numeric'; aptos.value = rasc.aptos; aptos.setAttribute('aria-label', 'Apartamentos');
    const numero = () => { const n = Number(rasc.aptos); return Number.isInteger(n) && n > 0 && n <= 500 ? n : 0; };
    const rot = el('label', 'filtro qtAptos', 'Apartamentos'); rot.append(aptos);

    const menu = el('div', 'menuGrupos'); menu.hidden = !rasc.aberto;
    for (const s of e.setores) {
      const l = el('label'), c = el('input'); c.type = 'checkbox'; c.checked = rasc.grupos.has(s.nome);
      c.onchange = () => { if (c.checked) rasc.grupos.add(s.nome); else rasc.grupos.delete(s.nome); desenhar(); };
      l.append(c, document.createTextNode(s.nome)); menu.append(l);
    }
    if (!e.setores.length) menu.append(el('p', 'nota', 'Nenhum grupo cadastrado.'));
    const funil = botao('', () => { menu.hidden = !menu.hidden; rasc.aberto = !menu.hidden; }, 'funilGrupos');
    funil.setAttribute('aria-label', 'Grupos do apartamento'); funil.title = 'Grupos do apartamento';
    funil.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 5h18l-7 8v6l-4-2v-4z"/></svg>';
    const caixaFunil = el('span', 'caixaFunil'); caixaFunil.append(funil, menu);

    const salvar = botao('Salvar', () => {
      if (!numero()) return alert('Informe o número de apartamentos.');
      const grupos = e.setores.map(s => s.nome).filter(n => rasc.grupos.has(n));
      const velho = (A.estado().motel || {})[C.nomeArq(e.nome)];
      if (velho && !velho.quant) {
        const novos = new Set(e.setores.flatMap(s => M.produtos(s)).map(p => p.cod));
        const saem = velho.itens.filter(i => !novos.has(i.cod)).length;
        if (saem && !confirm(saem + ' itens do cadastro antigo não estão no setor PDV e vão sair do cadastro dos apartamentos. Salvar mesmo assim?')) return;
      }
      const r = M.salvarCadastro(A.estado(), e.id, { aptos: numero(), grupos, quant: rasc.quant });
      A.salvar(); rasc = null; pintar();
      alert('Salvo: ' + r.noKit + (r.noKit === 1 ? ' item' : ' itens') + ' no apartamento. Vai sozinho para os celulares.');
    }, 'btn p');
    salvar.id = 'pcSalvarApto';
    topo.append(topoFixo, rot, caixaFunil, salvar);

    const caixa = el('div', 'caixa');
    function desenhar() {
      const marcadosG = e.setores.filter(s => rasc.grupos.has(s.nome));
      if (!marcadosG.length) return caixa.replaceChildren(el('p', 'nota', 'Toque no funil e marque os grupos que ficam no apartamento.'));
      const totais = [];
      const total = (td, cod) => { const q = Math.round(C.numSistema(String(rasc.quant[cod] || '')) || 0); td.textContent = q > 0 && numero() ? C.fmt(q * numero()) : '–'; };
      const tab = el('table', 'tab14'), h = el('tr'), thTotal = el('th');
      const titulo = () => { thTotal.textContent = numero() ? 'Total (' + plural(numero(), 'apartamento', 'apartamentos') + ')' : 'Total'; };
      titulo(); h.append(el('th', '', 'Cód.'), el('th', '', 'Item'), el('th', '', 'Por apartamento'), thTotal); tab.append(h);
      for (const s of marcadosG) {
        const faixa = el('tr', 'faixaGrupo'), td = el('td', '', s.nome); td.colSpan = 4; faixa.append(td); tab.append(faixa);
        const lista = M.produtos(s);
        if (!lista.length) { const tr = el('tr'), v = el('td', 'nota', 'Nenhum item deste grupo no setor PDV.'); v.colSpan = 4; tr.append(v); tab.append(tr); }
        for (const p of lista) {
          const tr = el('tr'), q = el('input', 'porApto'), t = el('td');
          q.inputMode = 'numeric'; q.value = rasc.quant[p.cod] || ''; q.setAttribute('aria-label', 'Por apartamento: ' + p.nome);
          q.oninput = () => { q.value = q.value.replace(/\D/g, ''); if (+q.value) rasc.quant[p.cod] = +q.value; else delete rasc.quant[p.cod]; total(t, p.cod); };
          const tq = el('td'); tq.append(q); total(t, p.cod); totais.push(() => total(t, p.cod));
          tr.append(el('td', '', p.cod === p.nome ? '' : p.cod), el('td', 'semi', p.nome), tq, t); tab.append(tr);
        }
      }
      aptos.oninput = () => { rasc.aptos = aptos.value.trim(); titulo(); totais.forEach(f => f()); };
      caixa.replaceChildren(tab);
    }
    aptos.oninput = () => { rasc.aptos = aptos.value.trim(); };
    desenhar();
    raiz.push(topo, caixa);
  }

  function cadastros(raiz) {
    if (desmarcar) { marcados.clear(); desmarcar = false; }
    const e = A.emp(), l = A.loc(), todos = e.setores.flatMap(s => s.itens.map(it => ({ s, it })));
    /* As mesmas liberações do menu: o botão escondido lá fica escondido aqui. */
    const pode = id => !$(id).hidden && !$(id).closest('section').hidden;
    const edita = pode('mItensEd');
    const doLocal = todos.filter(x => C.localItem(x.it) === l);
    const grupos = C.gruposNoLocal(e, l);
    if (grupo && !(todosSet ? e.setores : grupos).some(g => g.nome === grupo)) grupo = '';
    const titulo = () => {
      const h = el('h1', 'cadTitulo', 'Cadastros');
      window.PC.frase = passoCad === 3 ? 'Procure antes de criar: o item pode já estar em outro grupo.' : passoCad === 'req' ? 'Quanto cada lugar precisa ter.' : passoCad === 'ag' ? 'Conferências que se criam sozinhas.' : 'Empresas, setores, grupos e itens do estoque.';
      if (!A.podeEditar()) return h;
      const l = el('div', 'cadTopo'), s = el('span'); s.id = 'cadSit'; s.setAttribute('role', 'status'); A.pintarSituacao(s);
      l.append(h, s); return l;
    };
    const itensDe = (n, s) => n + (n === 1 ? ' item' : ' itens') + (s ? ' · ' + s : '');

    /* Barra dos passos + Novo cadastro */
    const barra = el('div', 'passos'), menu = el('div', 'menuCad');
    const comAptos = ehMotel(e) && A.podeVerResultado() && !A.soRecebe();
    if (passoCad === 4 && !comAptos) passoCad = 3;
    /* Requisição: o que cada lugar precisa ter, para quem tem essa marca. */
    const comReq = A.identificado() && A.pode('agenda');
    if (passoCad === 'req' && !comReq) passoCad = 3;
    /* Agendamentos: regras de geração automática de conferência, para quem tem essa marca. */
    const comAg = A.identificado() && A.pode('agenda');
    if (passoCad === 'ag' && !comAg) passoCad = 3;
    const passos = PASSOS.map((nome, i) => [i, nome]);
    if (comReq) passos.push(['req', 'Requisição']);
    if (comAptos) passos.push([4, 'Apartamentos']);
    if (comAg) passos.push(['ag', 'Agendamentos']);
    for (const [i, nome] of passos) {
      const b = botao('', () => { passoCad = i; marcados.clear(); pintar(); }, 'passo' + (i === passoCad ? ' on' : ''));
      b.append(document.createTextNode(nome));
      if (i === 4 || i === 'req' || i === 'ag') b.classList.add('largo');
      barra.append(b);
    }
    /* O botão cria o que a aba mostra. Colar lista e Importar Excel ficam nos três pontos, na aba Itens. */
    const novaReq = window.PC.novaRequisicao && window.PC.novaRequisicao();
    const novoAg = window.PC.novoAgendamento && window.PC.novoAgendamento();
    const criar = passoCad === 0 && pode('mEmpresas') ? ['+ Nova empresa', () => novoCadastro('empresa')]
      : passoCad === 1 && pode('mLocais') ? ['+ Novo setor', () => novoCadastro('setor')]
      : passoCad === 2 && pode('mSetores') ? ['+ Novo grupo', () => novoCadastro('grupo')]
      : passoCad === 3 && pode('bItens') ? ['+ Novo item', () => novoCadastro('item')]
      : passoCad === 'req' && novaReq ? ['+ Nova requisição', novaReq]
      : passoCad === 'ag' && novoAg ? ['+ Nova regra', novoAg] : null;
    const extras = [];
    if (passoCad === 3 && pode('bItens')) extras.push(['Colar lista de itens', 'em ' + e.nome + ' › ' + l, () => ir('itens')]);
    if (passoCad === 3 && pode('bExcel')) extras.push(['Importar Excel do sistema', '', () => $('bExcel').click()]);
    /* Quem não pode cadastrar fica sabendo por quê, em vez de procurar um botão que não aparece. */
    if (passoCad === 3 && !pode('bItens') && A.identificado() && A.servidor() && A.estado().admin && !A.podeEditar() && !A.pode('cadastrar'))
      extras.unshift(['Colar lista de itens', 'Só com a permissão “Cadastrar itens”', () => alert('O seu usuário não pode cadastrar itens. Peça ao administrador para marcar “Cadastrar itens” em Configurações › Usuários.')]);
    for (const [t, s, fn] of extras) {
      const it = el('button', 'itemCad'); it.type = 'button'; it.append(el('span', '', t)); if (s) it.append(el('small', '', s));
      it.onclick = () => { menu.hidden = true; fn(); }; menu.append(it);
    }
    if (criar || extras.length) {
      const caixaNovo = el('span', 'novoBox');
      if (criar) caixaNovo.append(botao(criar[0], criar[1], 'btn p novoCad'));
      if (extras.length) {
        const m3 = botao('⋮', ev => { ev.stopPropagation(); menu.hidden = !menu.hidden; }, 'btn maisCad'); m3.setAttribute('aria-label', 'Mais opções');
        menu.hidden = true; menu.onclick = ev => ev.stopPropagation(); caixaNovo.append(m3, menu);
      }
      barra.append(caixaNovo);
    }

    const filtroEmp = () => filtro('Empresa', A.empresas().map(x => [x.id, x.nome]), e.id, v => { grupo = ''; marcados.clear(); A.irPara(v, C.ALMOX); });
    /* Com um setor só, não há o que escolher: a empresa inteira é ele. */
    const locais = C.locaisDe(e), varios = locais.length > 1, tudoAqui = varios && todosSet;
    const verSetor = v => { marcados.clear(); todosSet = !v; if (v) A.irPara(e.id, v); else pintar(); };
    const filtroSetor = () => filtro('Setor', (varios ? [['', 'Todos os setores']] : []).concat(locais.map(x => [x, x])), tudoAqui ? '' : l, v => { grupo = ''; verSetor(v); });

    if (passoCad === 'req') {
      raiz.replaceChildren(titulo(), barra, ...(window.PC.cadRequisicao ? window.PC.cadRequisicao() : []));
      return;
    }

    if (passoCad === 'ag') {
      raiz.replaceChildren(titulo(), barra, ...(window.PC.cadAgendamentos ? window.PC.cadAgendamentos() : []));
      return;
    }

    if (passoCad === 4) {
      const motel = filtro('Empresa', A.empresas().filter(ehMotel).map(x => [x.id, x.nome]), e.id, v => { rasc = null; A.irPara(v, C.ALMOX); });
      const nos = []; apartamentos(nos, motel);
      raiz.replaceChildren(titulo(), barra, ...nos);
      return;
    }

    if (passoCad < 3) {
      const topo = el('div', 'topoPc linha');
      if (passoCad >= 1) topo.append(filtroEmp());
      if (passoCad >= 2) topo.append(filtroSetor());
      const lista = el('div', 'listaCad');
      if (passoCad === 0) {
        const linhas = A.cad.linhas('empresas');
        A.empresas().forEach((x, i) => {
          const acoes = pode('mEmpresas') ? linhas[i][1] : [];
          const sel = x.id === e.id;
          const r = linhaCad(x.nome, plural(C.locaisDe(x).length, 'setor', 'setores') + ' · ' + plural(x.setores.length, 'grupo', 'grupos'), []);
          if (acoes.length) r.append(botao('Editar', () => editarCad('empresa', x.nome, n => A.cad.renomearEmpresa(x.id, n), acoes.filter(a => a[0] === 'Excluir').map(([t, fn]) => [t, fn, 'Empresa excluída.'])), 'liga'));
          if (sel) r.classList.add('atual'); else r.querySelector('.n').onclick = () => { A.abrirEmpresa(x.id); };
          lista.append(r);
        });
      } else if (passoCad === 1) {
        for (const x of C.locaisDe(e)) {
          const n = todos.filter(t => C.localItem(t.it) === x).length;
          const fixo = x === C.ALMOX;
          const r = linhaCad(x, itensDe(n, fixo ? 'padrão da empresa' : ''), []);
          if (pode('mLocais') && !fixo) r.append(botao('Editar', () => editarCad('setor', x, nn => A.cad.renomearSetorPara(e.id, x, nn), [['Excluir setor', () => A.cad.excluirSetor(e.id, x)]]), 'liga'));
          if (x === l) r.classList.add('atual'); else r.querySelector('.n').onclick = () => { A.irPara(e.id, x); };
          lista.append(r);
        }
      } else {
        const linhas = A.cad.linhas('setores');
        e.setores.forEach((s, i) => {
          if (!tudoAqui && !grupos.includes(s)) return;
          const n = tudoAqui ? new Set(s.itens.map(it => C.chaveCod(it.cod) + '|' + C.norm(it.nome))).size : s.itens.filter(it => C.localItem(it) === l).length;
          /* Excluir é sempre de um setor; na visão da empresa inteira, só o grupo que não tem item nenhum. */
          const acoes = !pode('mSetores') ? [] : linhas[i][1].filter(a => !tudoAqui || a[0] === 'Renomear' || (a[0] === 'Excluir grupo' && !s.itens.length));
          const onde = tudoAqui && n ? ' · ' + locais.filter(x => s.itens.some(it => C.localItem(it) === x)).join(', ') : '';
          const r = linhaCad(s.nome, n ? itensDe(n) + onde : 'vazio', []);
          if (acoes.length) r.append(botao('Editar', () => editarGrupo(s, acoes), 'liga'));
          lista.append(r);
        });
        if (!lista.children.length) lista.append(el('p', 'nota', 'Nenhum grupo neste setor.'));
      }
      raiz.replaceChildren(titulo(), barra, ...(passoCad ? [topo] : []), lista);
      return;
    }

    const topo = el('div', 'topoPc linha');
    topo.append(filtroEmp(), filtroSetor());
    /* Uma linha por produto; na empresa inteira, ela junta as cópias de todos os setores. */
    const chaveP = x => C.chaveCod(x.it.cod) + '|' + C.norm(x.it.nome) + '|' + x.s.nome;
    const onde = new Map();
    for (const x of todos) { const k = chaveP(x); if (!onde.has(k)) onde.set(k, []); onde.get(k).push(x); }
    const linhas = tudoAqui ? [...onde.values()].map(v => Object.assign({ copias: v }, v[0])) : doLocal.map(x => Object.assign({ copias: [x] }, x));
    const gruposF = tudoAqui ? e.setores : grupos;
    topo.append(filtro('Grupo', [['', 'Todos (' + linhas.length + ')'], ...gruposF.map(g => [g.nome, g.nome + ' (' + linhas.filter(x => x.s === g).length + ')'])], grupo, v => { grupo = v; marcados.clear(); pintar(); }));
    const q = el('input', 'busca'); q.type = 'search'; q.id = 'pcBusca'; q.value = busca; q.placeholder = 'Buscar item ou código'; q.setAttribute('aria-label', 'Buscar item ou código');
    q.oninput = () => { busca = q.value; marcados.clear(); tabela(); };
    topo.append(q);
    if (pode('mItensEd')) topo.append(botao('Itens inativos', () => $('mItensEd').click(), 'btn peq'));
    const caixa = el('div', 'caixa');
    function tabela() {
      const t = C.norm(busca);
      const serve = x => !t || C.norm(x.it.nome + ' ' + x.it.cod).includes(t);
      const achados = linhas.filter(x => (!grupo || x.s.nome === grupo) && serve(x))
        .sort((a, b) => a.it.nome.localeCompare(b.it.nome, 'pt-BR'));
      const lote = el('div', 'lote'), marcadas = achados.filter(x => x.copias.every(c => marcados.has(c.it.id))).length;
      const agir = b => () => { desmarcar = true; A.lote(b, [...marcados], l, grupo); };
      if (marcados.size) {
        const n = marcados.size;
        lote.append(el('strong', '', plural(marcadas, 'marcado', 'marcados') + (n > marcadas ? ', em todos os setores (' + n + ' itens)' : '')), botao('Mover', agir('iMover')));
        if (!tudoAqui) lote.append(botao('Copiar', agir('iCopiar')));
        lote.append(botao('Desativar', agir('iDesativar')));
        if (!tudoAqui) lote.append(botao('Excluir do ' + l, agir('iExcluir'), 'x'));
      } else lote.append(el('span', 'nota', itensDe(achados.length) + (tudoAqui || !varios ? ' em ' + e.nome : ' no setor ' + l)));
      /* Buscou num setor e há mais fora dele: um toque mostra. */
      const fora = t && !tudoAqui && varios ? new Set(todos.filter(x => C.localItem(x.it) !== l && serve(x)).map(chaveP)).size : 0;
      if (fora) lote.append(botao('Ver em todos os setores', () => { grupo = ''; verSetor(''); }, 'liga'));
      if (!achados.length) return caixa.replaceChildren(lote, el('p', 'nota', 'Nenhum item aqui.'));
      const tab = el('table', 'marca'), h = el('tr');
      const marcarTodos = el('input'); marcarTodos.type = 'checkbox'; marcarTodos.setAttribute('aria-label', 'Marcar todos');
      marcarTodos.checked = achados.every(x => x.copias.every(c => marcados.has(c.it.id)));
      marcarTodos.onchange = () => { marcados.clear(); if (marcarTodos.checked) achados.forEach(x => x.copias.forEach(c => marcados.add(c.it.id))); tabela(); };
      const th0 = el('th'); if (edita) th0.append(marcarTodos);
      h.append(th0, ...['Código', 'Item', 'Unidade', 'Grupo'].concat(varios ? ['Setores'] : [], '').map(c => el('th', '', c)));
      tab.append(h);
      for (const { s, it, copias } of achados.slice(0, limite)) {
        const tr = el('tr'), c = el('input'); c.type = 'checkbox'; c.checked = copias.every(x => marcados.has(x.it.id)); c.setAttribute('aria-label', 'Marcar ' + it.nome);
        c.onchange = () => { for (const x of copias) if (c.checked) marcados.add(x.it.id); else marcados.delete(x.it.id); tabela(); };
        const td0 = el('td'), tdE = el('td');
        if (edita) { td0.append(c); const ed = botao('', () => A.editarItem(it.id), 'lapis'); ed.setAttribute('aria-label', 'Editar ' + it.nome); ed.title = 'Editar'; ed.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-4L16 5l3 3L8 19z"/></svg>'; tdE.append(ed); }
        tr.append(td0, el('td', '', it.cod || ''), window.Pele.produto(el('td', '', it.nome), it.nome, s.nome), el('td', '', it.un || ''), el('td', '', s.nome));
        if (varios) tr.append(el('td', 'setoresIt', locais.filter(x => onde.get(chaveP({ s, it })).some(y => C.localItem(y.it) === x)).join(', ')));
        tr.append(tdE);
        tab.append(tr);
      }
      const nos = [lote, tab];
      if (achados.length > limite) nos.push(botao('Mostrar mais (' + (achados.length - limite) + ')', () => { limite += 200; tabela(); }, 'liga'));
      caixa.replaceChildren(...nos);
    }
    tabela();
    raiz.replaceChildren(titulo(), barra, topo, caixa);
  }

  /* ---------- Configurações ---------- */
  /* Cada linha diz também o ESTADO da coisa, não só o que ela faz: foi não saber que ninguém era
     o dono da lista que travou os Cadastros em 23/12/2026 sem ninguém entender por quê. */
  function dataBRcurta(iso) {
    if (!iso) return '';
    const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso + 'T12:00:00' : iso);
    return isNaN(d) ? '' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }
  function faz(iso) {
    const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso + 'T12:00:00' : iso);
    if (isNaN(d)) return '';
    const dias = Math.floor((Date.now() - d.getTime()) / 86400000);
    return dias <= 0 ? 'hoje' : dias === 1 ? 'ontem' : 'há ' + dias + ' dias';
  }
  function estadoDaLinha(id) {
    const A2 = A;
    if (id === 'mUsuarios') return [(A2.quantosUsuarios() || 0) + (A2.quantosUsuarios() === 1 ? ' pessoa' : ' pessoas') +
      (A2.souAdmin() ? ' · você é o administrador' : A2.temAdmin() ? '' : ' · nenhum administrador definido'), 'mut'];
    if (id === 'mLista') {
      const i = A2.infoLista(), q = i.quando ? new Date(i.quando) : null;
      const quando = q && !isNaN(q) ? ' · ' + (faz(i.quando) === 'hoje' ? 'hoje às ' + q.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : faz(i.quando)) : '';
      return A2.pendente() ? ['Há mudança neste computador esperando para ser salva', 'at'] : ['Vai sozinha quando você muda um cadastro' + quando, ''];
    }
    if (id === 'mServ') return A.servidor() ? [A.servidor().url ? 'Conectado' : 'Não conectado — só faz falta para gravar nas planilhas', ''] : ['Não conectado — as contagens não saem daqui', 'at'];
    if (id === 'mSupa') {
      const S = window.Supa || {};
      if (S.ligado && S.ligado()) return ['Este computador entra pelo Supabase', ''];
      if (S.configurado && S.configurado()) return ['Conectado, com a chavinha desligada', 'at'];
      return ['', ''];
    }
    if (id === 'mBk') {
      const em = A.backupEm();
      return em ? ['Último baixado em ' + dataBRcurta(em) + ' · ' + faz(em), faz(em) === 'hoje' ? '' : 'at']
        : ['Nenhum backup baixado neste computador', 'at'];
    }
    if (id === 'mNov') {
      const n = (window.NOVIDADES || [])[0];
      return n ? ['Versão ' + String(n[0]).split('').join('.') + ', de ' + n[1], 'mut'] : ['', ''];
    }
    return ['', ''];
  }
  function linhaCfg(id, nome, texto, acao) {
    const lin = el('div', 'linhaCfg'), t = el('div');
    t.append(el('strong', '', nome), el('small', '', texto));
    const [est, cls] = estadoDaLinha(id);
    if (est) t.append(el('small', 'estCfg' + (cls ? ' ' + cls : ''), est));
    const b = botao(acao, () => $(id).click(), 'botao');
    b.setAttribute('aria-label', acao + ': ' + nome);
    lin.append(t, b);
    return lin;
  }
  function configuracoes(raiz) {
    const topo = el('div', 'topoPc'); topo.append(el('h1', '', 'Configurações')); window.PC.frase = 'Pessoas, aparelhos e segurança dos dados.';
    /* Cartão do aparelho: quem é este computador, com apelido que o usuário escolhe. Fica só
       aqui dentro — os outros aparelhos não veem este nome. */
    const cartao = el('div', 'cartaoApar');
    cartao.append(el('b', '', A.apelido() || 'Este computador'));
    cartao.append(botao(A.apelido() ? 'Renomear' : 'Dar um nome', () => {
      const n = prompt('Como você chama este computador? (só aparece aqui)', A.apelido() || '');
      if (n === null) return;
      A.renomearAparelho(n.trim()); pintar();
    }, 'botao peq'));
    if ($('mAdmTxt').textContent) cartao.append(el('span', 'pilCfg', $('mAdmTxt').textContent));
    cartao.append(el('span', 'pilCfg', document.querySelector('.versao').textContent));
    const colunas = el('div', 'colunas');
    const bloco = (titulo, linhas, perigo) => {
      const vis = linhas.filter(([id]) => !$(id).hidden && !($(id).closest('section') || {}).hidden);
      if (!vis.length) return '';
      const s2 = el('section', 'bloco');
      s2.append(el('h2', '', titulo));
      const dentro = vis.map(([id, nome, texto, acao]) => linhaCfg(id, nome, texto, acao));
      if (!perigo) { const c = el('div', 'caixa'); c.append(...dentro); s2.append(c); return s2; }
      /* Apagar contagens e saldos fica recolhido: não precisa estar à mão o dia inteiro. */
      const det = el('details', 'caixa perigoCfg'), res = el('summary');
      res.append(el('span', 'x', '⚠'), el('span', '', 'Apagar contagens e saldos'), el('span', 'mais', 'Mostrar'));
      det.append(res, ...dentro);
      det.ontoggle = () => { res.querySelector('.mais').textContent = det.open ? 'Esconder' : 'Mostrar'; };
      s2.append(det);
      return s2;
    };
    /* O que sumiu da contagem, para quem trata as diferenças entender o que houve. */
    const blocoRegistro = () => {
      const s2 = el('section', 'bloco'), c = el('div', 'caixa'), lin = el('div', 'linhaCfg'), t = el('div');
      t.append(el('strong', '', 'O que foi apagado'), el('small', '', 'Quantidades que saíram da contagem de ' + A.emp().nome + ': o que era, por quê, quem e em qual aparelho'));
      const b = botao('Ver', () => window.Registro.abrir(A.emp().nome), 'botao'); b.setAttribute('aria-label', 'Ver o que foi apagado');
      lin.append(t, b); c.append(lin); s2.append(el('h2', '', 'REGISTRO DA CONTAGEM'), c); return s2;
    };
    /* Cada pessoa cadastra a dela, administrador ou não. */
    const blocoOrdem = () => {
      const s2 = el('section', 'bloco'), c = el('div', 'caixa'), lin = el('div', 'linhaCfg'), t = el('div');
      t.append(el('strong', '', 'Ordem da prateleira'), el('small', '', 'Contar os itens na ordem do freezer ou da prateleira. Vale só para você, em qualquer aparelho'));
      const b = botao('Abrir', () => window.Ordem.abrir(A), 'botao'); b.setAttribute('aria-label', 'Abrir a ordem da prateleira');
      lin.append(t, b); c.append(lin); s2.append(el('h2', '', 'MINHA CONTAGEM'), c); return s2;
    };
    const a = el('div'), b = el('div');
    a.append(bloco('PESSOAS E APARELHOS', [
      ['mSouAdm', 'Definir-me como administrador', 'Libera o cadastro de usuários', 'Definir'],
      ['mUsuarios', 'Usuários', 'Quem tem acesso, permissões e senha', 'Abrir'],
      ['mLink', 'Conectar um aparelho', 'QR Code ou link para celular, tablet ou computador', 'Conectar'],
      ['mLista', 'Enviar lista de itens', 'Os aparelhos recebem itens e saldo', 'Enviar'],
      ['mServ', 'Conexão com o Google', 'Servidor central das contagens', 'Abrir'],
      ['mSupa', 'Conexão com o Supabase', 'Banco novo: endereço, chave e a chavinha do login', 'Abrir']]));
    b.append(bloco('SEGURANÇA DOS DADOS', [
      ['mBk', 'Baixar backup', 'Guarde o arquivo fora do computador', 'Baixar'],
      ['mRs', 'Restaurar backup', 'Substitui os dados deste computador', 'Restaurar']]),
    blocoOrdem(), blocoRegistro(),
    bloco('AJUDA', [['mNov', 'Novidades', 'O que mudou em cada versão', 'Ver']]),
    bloco('ZERAR DADOS', [
      ['mNova', 'Zerar um grupo', 'Apaga contagens, saldo e observações do grupo', 'Zerar'],
      ['mZerar', 'Zerar saldos da empresa', 'Baixa um backup antes', 'Zerar']], true));
    colunas.append(a, b);
    raiz.replaceChildren(topo, cartao, colunas);
  }

  telas.cad = cadastros; telas.config = configuracoes;
  const MENU = { contar: 'inicio', saldo: 'inicio', itens: 'cad' };

  /* “Contar aqui”: os itens de uma conferência, com Voltar e Finalizar sempre à vista. */
  let contando = null, enviada = false;
  function contarAqui(c) {
    if (!A.contarAqui(c)) return;
    contando = c; enviada = false; ir('contar');
  }
  function barraContagem() {
    const ligada = largo.matches && pagina === 'contar' && !!contando && A.identificado();
    let b = $('contaPc');
    document.body.toggleAttribute('data-contando', ligada);
    if (!ligada) {
      if (b) b.remove();
      if (contando && pagina !== 'contar') { contando = null; A.pararDeContar(); }
      return;
    }
    if (b) return;
    const e = A.empresas().find(x => C.nomeArq(x.nome) === contando.empresa) || A.emp();
    b = el('div'); b.id = 'contaPc';
    const t = el('div'), sub = el('div', 'sub', contando.local + ' · ' + e.nome + ' · ' + contando.data.split('-').reverse().join('/') + ' · ');
    const and = el('span'); and.id = 'cpAnd'; sub.append(and);
    t.append(el('h1', '', window.Conf.idTxt(contando.id) + ' · ' + window.Conf.nomeGrupo(e, contando.grupo)), sub);
    const acoes = el('div', 'cpAcoes');
    acoes.append(botao('Voltar', () => ir('inicio'), 'cpBt'), botao('Finalizar contagem', () => A.finalizar(), 'cpBt p'));
    b.append(t, acoes);
    document.querySelector('main').before(b);
    and.textContent = ($('stat').textContent.split(' · ')[0]);
  }
  addEventListener('conf:finalizada', () => { enviada = true; });
  $('dFim').addEventListener('close', () => { if (enviada && contando) { enviada = false; ir('inicio'); if (window.PC.atualizar) window.PC.atualizar(); } });

  function pintar() {
    if (pagina === 'contar' && largo.matches && !contando) pagina = 'inicio';
    /* Endereço guardado de uma tela que a pessoa não abre: vai para o Início. */
    if (!A.podeTela(MENU[pagina] || pagina)) pagina = 'inicio';
    barraContagem();
    const ok = ativo() && A.identificado() && !!telas[pagina];
    document.body.toggleAttribute('data-pc', ativo());
    for (const b of document.querySelectorAll('#lado button[data-secao]')) {
      if (b.dataset.secao === (MENU[pagina] || pagina)) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
      b.hidden = !A.podeTela(b.dataset.secao);
    }
    $('pcQuem').textContent = A.identificado() ? A.usuario() : '';
    if (!ok) return $('pc').replaceChildren();
    A.ajustarMenu();
    /* Não perde o cursor de quem está buscando. */
    const buscando = document.activeElement && document.activeElement.id === 'pcBusca';
    window.PC.frase = '';
    telas[pagina]($('pc'));
    window.Pele.titulo($('pc'), pagina, window.PC.frase);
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
    if (s !== 'conf' && s !== 'comp') return ir(s);
    A.ajustarMenu();
    if (!$('mTrat').hidden) return s === 'comp' ? void (location.href = 'tratamento.html?setores=1') : $('mTrat').click();
    alert(A.servidor() ? 'A Conferência não está liberada para o seu usuário.' : 'Conecte ao Google em Configurações para usar a Conferência.');
  };
  $('pcTrocar').onclick = () => A.sair();

  const verCadRequisicao = () => { passoCad = 'req'; ir('cad'); };
  window.PC = { ativo, pintar, ir, contarAqui, verCadRequisicao, telas, el, botao, filtro, depois, pagina: () => pagina, ultimaAba: () => ultimaAba, desk: () => largo.matches };
  pagina = ROTAS[location.hash] || 'inicio';
  pintar();
})();
