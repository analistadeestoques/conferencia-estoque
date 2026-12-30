(function () {
  'use strict';
  const C = window.Core, K = window.Comparar, Q = window.Conf, M = window.Motel, KEY = 'conferencia-estoque-v1';
  const SB = window.Supa, R = window.Registro;
  const $ = id => document.getElementById(id);
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
  const aviso = t => { $('aviso').textContent = t; $('aviso').style.display = t ? 'block' : 'none'; };

  /* O último texto que esta janela leu ou gravou: serve para notar que outra janela gravou depois (ver relerSeMudou). */
  let gravado = null, relerSeMudou = () => {};
  let estado, bloqueado = false, esperaLista = 0, agendarLista = () => {};
  try {
    const bruto = localStorage.getItem(KEY);
    estado = bruto ? C.lerBackup(bruto) : C.estadoInicial();
    gravado = bruto;
  } catch (e) {
    /* Não sobrescreve dados que não conseguimos ler. */
    bloqueado = true; estado = C.estadoInicial();
    aviso('Não consegui ler os dados salvos. Nada será gravado. Restaure um backup no Menu.');
  }
  function salvar() {
    if (bloqueado) return;
    try { const t = JSON.stringify(estado); localStorage.setItem(KEY, t); gravado = t; }
    catch (e) { aviso('ATENÇÃO: o tablet não conseguiu salvar. Baixe um backup agora (Menu).'); }
    R.conferir(estado);
    agendarLista();
  }
  function converter() {
    const antes = JSON.stringify(estado);
    const familias = C.reorganizarPorFamilia(estado), empresas = C.separarEmpresas(estado), setores = C.ajustarSetores(estado), unidades = C.limparUnidades(estado), valores = C.tirarValores(estado), nomes = C.renomearFamilias(estado);
    if (!familias && !empresas && !setores) { if (unidades || valores || nomes) salvar(); return; }
    /* Guarda uma cópia da organização anterior antes de gravar a nova. */
    try { localStorage.setItem(KEY + '-antes-familias', antes); } catch (e) { /* sem espaço: segue */ }
  }
  R.adotar(estado);
  if (!bloqueado) converter();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist();

  /* Só as empresas liberadas para quem entrou. */
  const minhas = () => C.empresasVisiveis(estado, identificado() ? estado.usuario : '');
  const emp = () => { const l = minhas(); return l.find(e => e.id === estado.sel.emp) || l[0]; };
  /* Setor escolhido (o Almoxarifado é o padrão) e o grupo aberto nele. */
  const loc = () => C.locaisDe(emp()).includes(estado.sel.loc) ? estado.sel.loc : C.ALMOX;
  const grupos = () => C.gruposNoLocal(emp(), loc());
  const setor = () => { const g = grupos(); return g.find(s => s.id === estado.sel.set) || g[0] || emp().setores[0]; };
  /* O grupo aberto, só com os itens do setor escolhido. */
  /* Inventário cíclico: só os itens daquela conferência. */
  const soDa = nome => { const c = confDe(emp(), loc(), nome); return c && Array.isArray(c.itens) ? new Set(c.itens) : null; };
  const noLocal = () => { const s = setor(), so = soDa(s.nome); return Object.assign({}, s, { local: loc(), itens: s.itens.filter(i => C.localItem(i) === loc() && (!so || so.has(K.chave(i)))) }); };
  const hoje = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  /* Motel: "Conferir apartamentos" vale no dia em que o computador liberou (Início › linha Apartamentos ›
     Liberar para o celular). A liberação chega aos celulares junto com a lista de itens. */
  const aptoLiberadoDe = nomeArq => !!(estado.motel && estado.motel[nomeArq] && estado.motel[nomeArq].liberado === hoje());

  function opcoes(sel, lista, valor) {
    sel.replaceChildren(...lista.map(([v, t]) => { const o = el('option', '', t); o.value = v; return o; }));
    sel.value = valor;
  }
  function tudo() {
    const e = emp(), l = loc(), s = setor(), g = grupos();
    estado.sel = { emp: e.id, set: s.id, loc: l };
    s.data = hoje();
    opcoes($('emp'), minhas().map(x => [x.id, x.nome]), e.id);
    opcoes($('loc'), C.locaisDe(e).map(x => [x, x]), l);
    opcoes($('set'), g.length ? g.map(x => [x.id, x.nome]) : [['', 'Nenhum grupo']], g.length ? s.id : '');
    /* A contagem cega saiu do app: desliga onde tinha ficado marcada (inclusive vinda de backup). */
    for (const e of estado.empresas) for (const x of e.setores) x.cego = false;
    window.Aparencia.empresa(e.nome);
    cabecalho();
    if (s.cego && $('filtro').value === 'div') $('filtro').value = '';
    $('filtro').querySelector('[value=div]').disabled = s.cego;
    lista();
    dispatchEvent(new Event('conf:mudou'));
  }

  /* Contagens de hoje enviadas por outros aparelhos: só para mostrar, nunca entram na contagem deste. */
  let recebidas = { emp: '', data: '', quando: 0, mapa: new Map() }, recebendo = false, pintores = [], avisoConf = null;
  /* Bar da piscina: o mesmo item é contado em três pontos. As quantidades preenchidas continuam em cont (que é o que se soma e envia);
     estado.pontos só guarda de qual ponto veio cada uma. */
  const PONTOS = ['Restaurante', 'Bar piscina', 'Bar molhado'];
  const temPontos = it => C.norm(C.localItem(it)).includes('piscina');
  /* Um lançamento por número digitado, em cada ponto. null = contagem feita sem os pontos (anterior à versão 52):
     aparece como antes, para nada sumir. */
  const somaDe = l => C.arred(l.reduce((a, b) => a + b, 0));
  function pontosDe(s, it) {
    if (!temPontos(it)) return null;
    const cont = s.cont[it.id] || [];
    /* A versão 52 guardava um número (ou vazio) por ponto. */
    const p = ((estado.pontos || {})[it.id] || []).map(v => Array.isArray(v) ? v.slice() : v === null ? [] : [v]);
    if (p.length === 3 && JSON.stringify(p.flat()) === JSON.stringify(cont)) return p;
    return cont.length ? null : [[], [], []];
  }
  /* Pontos que cada grupo usa (0 Restaurante, 1 Bar piscina, 2 Bar molhado). Grupo fora da tabela usa os três. */
  function pontosDoGrupo(nome) {
    const g = C.norm(nome);
    if (/^cervejas?$|^doses?$/.test(g)) return [1, 2];
    if (/^paletitas?$|^sobremesas?$|^di pietra$|^vinhos? e espumantes?$/.test(g)) return [1];
    return [0, 1, 2];
  }
  /* Um ponto fora da tabela só aparece se já tiver quantidade, para nada ser somado sem estar à vista. */
  const pontosVisiveis = (s, p) => [0, 1, 2].filter(k => pontosDoGrupo(s.nome).includes(k) || p[k].length);
  const emBranco = (s, it) => {
    const p = pontosDe(s, it);
    return !!p && p.some(l => l.length) && pontosDoGrupo(s.nome).some(k => !p[k].length);
  };

  function situacao(s, it) {
    const x = C.situacao(s, it);
    if (x.fisico !== null || aRecontar(it) || soConfere() || recebidas.emp !== emp().id || recebidas.data !== hoje()) return x;
    const r = recebidas.mapa.get(K.chave(it));
    if (!r) return x;
    if (r.tipo === 'conflito') return Object.assign(x, { recebida: r });
    const dif = x.saldo === null ? null : C.arred(r.fisico - x.saldo);
    return { tipo: dif === null ? 'sem_saldo' : dif === 0 ? 'ok' : dif > 0 ? 'sobra' : 'falta', fisico: r.fisico, saldo: x.saldo, dif, recebida: r };
  }
  /* Etapa 8: as contagens do dia podem vir do banco. A regra de quando
     confiar nele mora no banco.js (`contagensDoDia`), para esta tela e a do
     Tratamento se comportarem igual: so le do banco depois de os dois lados
     baterem, reprova o dia inteiro na primeira diferenca, e com a chavinha
     desligada nem pergunta. */
  async function contagensDoDia(empresaChave, data) {
    const doGoogle = async () => {
      const t = Date.now();
      const r = await chamar('contagens', { auth: auth_(), empresa: empresaChave, data });
      if (window.Banco && window.Banco.marcarContagemGoogle) window.Banco.marcarContagemGoogle(Date.now() - t);
      return r.arquivos.map(t2 => { try { return JSON.parse(t2); } catch (x) { return null; } }).filter(Boolean);
    };
    /* Com a virada ligada, `chamar('contagens')` já é o banco (com a ponte
       do que chegou pelo Google): a prova dos dois lados perde a razão de
       ser e só faria a mesma leitura duas vezes. */
    if (window.Virada && window.Virada.cuidaDe('contagens')) return doGoogle();
    if (!window.Banco || !window.Banco.contagensDoDia) return doGoogle();
    return window.Banco.contagensDoDia(empresaChave, data, doGoogle);
  }
  async function receber(agoraMesmo) {
    if (recebendo || !identificado() || !servidor() || soConfere() || !navigator.onLine) return;
    const e = emp(), data = hoje();
    if (!agoraMesmo && recebidas.emp === e.id && recebidas.data === data && Date.now() - recebidas.quando < 60000) return;
    recebendo = true;
    let mapa = recebidas.emp === e.id && recebidas.data === data ? recebidas.mapa : new Map();
    try {
      const contagens = await contagensDoDia(C.nomeArq(e.nome), data);
      const lidas = K.comparar(e, contagens, { data, pedido: (infoLista().recontagens || {})[C.nomeArq(e.nome)] }).linhas;
      mapa = new Map(lidas.filter(l => l.fisico !== null || l.tipo === 'conflito').map(l => [l.chave, l]));
    } catch (x) { /* sem internet ou sem permissão: tenta de novo depois */ }
    const mudou = JSON.stringify([...mapa]) !== JSON.stringify([...recebidas.mapa]) || recebidas.emp !== e.id;
    recebidas = { emp: e.id, data, quando: Date.now(), mapa };
    recebendo = false;
    if (!mudou || emp().id !== e.id) return;
    /* Atualiza os números sem tirar o cursor de quem está digitando. */
    if ($('filtro').value && !digitando() && !(document.activeElement && document.activeElement.closest('.it'))) lista();
    else { pintores.forEach(p => p()); status(); }
  }
  setInterval(() => { if (document.visibilityState === 'visible') receber(); }, 3000);
  function status() {
    const itens = noLocal().itens, r = { total: itens.length, contados: 0, falta: 0, sobra: 0 };
    for (const it of itens) { const x = situacao(setor(), it); if (x.tipo !== 'nao_contado') r.contados++; if (x.tipo === 'falta' || x.tipo === 'sobra') r[x.tipo]++; }
    $('stat').textContent = r.contados + ' de ' + r.total + ' contados' + (setor().cego ? '' : ' · faltas: ' + r.falta + ' · sobras: ' + r.sobra);
    if ($('cpAnd')) $('cpAnd').textContent = r.contados + ' de ' + r.total + ' contados';
    /* Com o funil fechado, a linha de resumo diz o que está na tela. Fica aqui para não repetir o texto. */
    const visao = { div: 'Divergências', recont: 'Recontagem', nao_contado: 'Não contados' }[$('filtro').value];
    if (visao) $('stat').textContent += ' · mostrando: ' + visao;
    marcarAbas();
  }
  const visiveis = () => [...document.querySelectorAll('.it .valor')];

  /* Item aguardando recontagem não recebe de volta a contagem antiga de outro aparelho. */
  const aRecontar = it => (!infoLista().origem || !!contandoAqui) && pedidas().includes(K.chave(it));

  let tempoDesfazer = 0;
  function oferecerDesfazer(texto, voltar) {
    clearTimeout(tempoDesfazer);
    $('desfBt').hidden = !voltar;
    $('desfTxt').textContent = texto;
    $('desfazer').hidden = false;
    $('desfBt').onclick = () => { $('desfazer').hidden = true; voltar(); };
    tempoDesfazer = setTimeout(() => { $('desfazer').hidden = true; }, voltar ? 8000 : 3500);
  }

  function gravarMotivos(id, l) {
    if (l.length) (estado.motivos || (estado.motivos = {}))[id] = { data: hoje(), l };
    else if (estado.motivos) delete estado.motivos[id];
    salvar();
  }
  function abrirMotivos(it, dif, depois) {
    const atuais = new Map(C.motivosDe(estado, it.id, hoje()).map(x => [x.m, x.q])), campos = [];
    const ler = () => campos.map(([m, i]) => ({ m, q: C.numsContagem(i.value) })).filter(x => x.q).map(x => ({ m: x.m, q: C.arred(x.q.reduce((a, b) => a + b, 0)) })).filter(x => x.q > 0);
    const conta = () => {
      const r = C.semMotivo(ler(), dif);
      $('motResto').textContent = r > 0 ? 'Sem motivo: ' + C.fmt(r) : r < 0 ? 'Passou ' + C.fmt(-r) + ' da diferença' : 'Diferença toda explicada';
      $('motResto').className = r < 0 ? 'erro' : '';
      $('motOk').disabled = r < 0;
    };
    $('motItem').textContent = (it.cod ? it.cod + ' · ' : '') + it.nome;
    $('motDif').textContent = (dif < 0 ? 'Falta de ' : 'Sobra de ') + C.fmt(Math.abs(dif)) + (it.un ? ' ' + it.un : '');
    $('motLista').replaceChildren(...C.motivosPara(dif).map(([m, nome]) => {
      const lin = el('div', 'mot'), b = el('button', '', nome), i = el('input');
      b.type = 'button'; i.inputMode = 'decimal'; i.autocomplete = 'off'; i.placeholder = 'qtd.'; i.setAttribute('aria-label', 'Quantidade: ' + nome);
      if (atuais.has(m)) i.value = C.fmt(atuais.get(m));
      /* Um toque no motivo: leva o que ainda está sem explicação. */
      b.onclick = () => { const r = C.semMotivo(ler(), dif); if (r > 0) i.value = C.fmt(C.arred((ler().find(x => x.m === m) || { q: 0 }).q + r)); conta(); };
      i.oninput = conta;
      lin.append(b, i); campos.push([m, i]);
      return lin;
    }));
    $('motOk').onclick = () => { gravarMotivos(it.id, ler()); $('dMot').close(); depois(); };
    conta();
    $('dMot').showModal();
  }

  function fecharMenus() {
    for (const m of document.querySelectorAll('.menuit')) m.hidden = true;
    for (const b of document.querySelectorAll('.icone')) b.setAttribute('aria-expanded', 'false');
  }
  document.addEventListener('click', e => { if (!e.target.closest('.menuit, .icone')) fecharMenus(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') fecharMenus(); });

  async function pedirRecontagemItem(it) {
    if (!servidor()) return alert('Conecte este aparelho ao Google para pedir recontagem. Você pode apagar a quantidade e contar de novo.');
    if (!confirm('Pedir recontagem de “' + it.nome + '”?\n\nA contagem atual deste item é apagada nos aparelhos de contagem. Para o primeiro número ficar registrado, finalize a contagem antes.')) return;
    try {
      const quando = hoje() + ' ' + agora();
      const r = await chamar('recontagem', { auth: auth_(), empresa: C.nomeArq(emp().nome), data: hoje(), quando, itens: [K.chave(it)] });
      const todas = Object.assign({}, infoLista().recontagens);
      if (r.pedido) todas[C.nomeArq(emp().nome)] = r.pedido;
      if (infoLista().origem) { gravarInfo({ recontagens: todas }); avisos(); lista(); }
      else await sincronizarLista();
    } catch (e) { alert(e.semRede ? 'Sem internet. Peça a recontagem quando a conexão voltar.' : e.message); }
  }

  /* Contar, Não contados, Divergências e Recontagem (no funil do topo): usam o mesmo filtro de situação. */
  function marcarAbas() {
    const f = $('filtro').value, itens = noLocal().itens, s = setor(), rec = recontando();
    const n = { '': itens.length, nao_contado: itens.filter(it => situacao(s, it).tipo === 'nao_contado').length, div: itens.filter(it => ['falta', 'sobra'].includes(situacao(s, it).tipo)).length,
      recont: itens.filter(i => (rec || pedidas()).includes(K.chave(i))).length };
    for (const b of $('abas').children) {
      const v = b.dataset.f, ativa = v === f;
      b.classList.toggle('p', ativa); b.setAttribute('aria-pressed', ativa);
      b.textContent = b.dataset.nome + (v === '' || (v === 'div' && s.cego) ? '' : ' ' + n[v]);
      if (v === 'div') b.disabled = s.cego;
    }
    /* Com o menu fechado: o funil avisa recontagem pendente (bolinha) e filtro ligado (cor). */
    const visao = { div: 'Divergências', recont: 'Recontagem', nao_contado: 'Não contados' }[f];
    $('bFiltros').classList.toggle('ativo', !!visao || !!s.cego);
    $('bFiltros').classList.toggle('pendente', n.recont > 0);
    $('bFiltros').setAttribute('aria-label', 'Filtros e enviar para o computador' + (n.recont ? ' — ' + n.recont + ' para recontar' : ''));
    pintarTopo(n);
  }

  /* Topo do celular: caixa do local, barra de andamento e a faixa que sobra quando o topo se recolhe. */
  function pintarTopo(n) {
    const grupo = grupos().length ? setor().nome : 'Nenhum grupo', onde = loc() + ' · ' + grupo;
    const conf = confDe(emp(), loc(), setor().nome);
    $('fxEmp').textContent = (conf ? Q.idTxt(conf.id) + ' · ' : '') + emp().nome;
    $('fxLoc').textContent = onde;
    /* Recontando, o andamento e o ✔ de enviar valem só para os itens pedidos. */
    const rec = recontando(), total = rec ? rec.length : n[''], faltam = rec ? noLocal().itens.filter(i => rec.includes(K.chave(i)) && situacao(setor(), i).tipo === 'nao_contado').length : n.nao_contado;
    const feitos = total - faltam, largura = (total ? 100 * feitos / total : 0) + '%';
    const visao = { div: 'Divergências', recont: 'Recontagem', nao_contado: 'Não contados' }[$('filtro').value];
    $('progBarra').style.width = $('fxBarra').style.width = largura;
    /* A barra já mostra o andamento; ao lado dela fica só quantos faltam, que some quando acaba. */
    $('progN').textContent = visao || '';
    $('bFalta').hidden = !faltam; $('bFalta').firstChild.textContent = faltam;
    $('bFalta').setAttribute('aria-label', (faltam === 1 ? 'Falta 1 item' : 'Faltam ' + faltam + ' itens') + ': ir ao próximo sem contagem');
    $('prog').setAttribute('aria-label', feitos + ' de ' + total + ' contados. Ocultar ou mostrar o topo');
    $('fxN').textContent = feitos + '/' + total + (visao ? ' · ' + visao : '');
    $('fxRec').hidden = !n.recont;
    $('bPronto').hidden = !(total && !faltam);
    pintarConf();
    $('bRecont').hidden = !n.recont;
    $('bRecont').setAttribute('aria-pressed', $('filtro').value === 'recont');
    if (!n.recont && $('filtro').value === 'recont') { $('filtro').value = ''; lista(); }
    $('bRecontN').textContent = n.recont;
    $('bRecont').setAttribute('aria-label', 'Recontagem pedida: ' + n.recont + (n.recont === 1 ? ' item' : ' itens'));
  }

  /* "1.500" pode ser mil e quinhentos ou um e meio: pergunta em vez de adivinhar. */
  function lerDigitado(texto) {
    for (const x of C.duvidaMilhar(texto)) if (confirm('Você digitou ' + x + '.\n\nOK: ' + x.replace('.', '') + ' (sem casas decimais)\nCancelar: ' + x.replace('.', ',').replace(/0+$/, '').replace(/,$/, '') + ' (com vírgula)')) texto = texto.replace(x, x.replace('.', ''));
    return C.numsContagem(texto);
  }
  function linha(it) {
    let s = setor();
    /* A lista de itens pode chegar de novo com esta linha (ou a janela dela) aberta, e aí o grupo passa a ser
       outro objeto: sem isto, o que se gravasse iria para a cópia velha e sumiria. */
    const vivo = () => { s = emp().setores.find(x => x.itens.some(i => i.id === it.id)) || s; };
    const d = el('div'), nm = el('div', 'nm'), titulo = el('div', 'titulo');
    if (it.cod) titulo.append(el('span', 'cod', it.cod));
    titulo.append(el('span', 'desc', it.nome));
    if (it.un) titulo.append(el('span', 'un', it.un));
    nm.append(titulo);
    const cont = el('div', 'cont'), ent = el('div', 'ent'), inp = el('input', 'valor');
    inp.dataset.id = it.id; inp.inputMode = 'decimal'; inp.placeholder = 'quantidade'; inp.autocomplete = 'off'; inp.enterKeyHint = 'enter';
    ent.append(inp); cont.append(ent);
    const fis = el('div', 'num fisico'), sal = el('div', 'num saldo'), dif = el('div', 'num dif');
    const obs = el('input', 'obs'); obs.placeholder = 'Observação'; obs.value = s.obs[it.id] || '';
    obs.addEventListener('input', () => { if (obs.value) s.obs[it.id] = obs.value; else delete s.obs[it.id]; salvar(); });
    const de = el('small', 'de');
    let janela = null; /* aberta: lançamentos do Físico */
    /* O campo de observação só aparece enquanto é escrito. */
    const bObs = el('button'), bMot = el('button'), bRec = el('button', '', 'Pedir recontagem');
    /* Motivo, recontagem e observação ficam nos três pontinhos, para o item ocupar pouco espaço. */
    const bIco = el('button', 'icone'), menu = el('div', 'menuit');
    bIco.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" class="tresP"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>';
    bIco.setAttribute('aria-haspopup', 'true'); bIco.setAttribute('aria-expanded', 'false'); menu.hidden = true;
    for (const b of [bIco, bObs, bMot, bRec]) b.type = 'button';
    obs.hidden = true;
    bIco.onclick = () => { const abrir = menu.hidden; fecharMenus(); menu.hidden = !abrir; bIco.setAttribute('aria-expanded', String(abrir)); if (abrir) menu.scrollIntoView({ block: 'nearest' }); };
    bObs.onclick = () => { fecharMenus(); obs.hidden = false; obs.focus(); };
    obs.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); obs.blur(); } });
    obs.addEventListener('blur', () => { obs.hidden = true; pintar(); });
    bMot.onclick = () => { fecharMenus(); abrirMotivos(it, situacao(s, it).dif, () => pintar()); };
    bRec.onclick = () => { fecharMenus(); pedirRecontagemItem(it); };
    menu.append(bMot, bRec, bObs); ent.append(bIco, menu); /* ao lado do campo, para o título usar a largura toda */
    const pIni = pontosDe(s, it);
    const campos = pIni ? pontosVisiveis(s, pIni).map(k => {
      const nome = PONTOS[k];
      const rot = el('label'), c = el('input', 'valor ponto');
      c.dataset.id = it.id; c.inputMode = 'decimal'; c.autocomplete = 'off'; c.enterKeyHint = 'enter'; c.setAttribute('aria-label', nome + ' — ' + it.nome);
      c.addEventListener('input', () => c.setCustomValidity(''));
      c.addEventListener('keydown', e => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        gravarPonto(k); /* o cursor continua no mesmo campo, esperando outra quantidade */
      });
      c.addEventListener('change', () => gravarPonto(k));
      const caixa = el('div', 'ponto-cx');
      rot.append(el('span', '', nome), c);
      /* O que já foi lançado neste lugar fica FORA da caixa: dentro dela parecia valor digitado que não saía. */
      const ja = el('small', 'conta'); ja.hidden = true;
      caixa.append(rot, ja);
      return { k, rot: caixa, c, ja };
    }) : null;
    if (campos) {
      /* Três campos no lugar do "quantidade +"; o ícone de ações vai para o lado do nome. */
      const pts = el('div', 'pts');
      pts.append(...campos.map(x => x.rot));
      pts.style.gridTemplateColumns = 'repeat(' + campos.length + ',minmax(0,1fr))';
      cont.replaceChildren(pts);
      nm.classList.add('compontos'); nm.append(bIco, menu);
      fis.classList.add('soma');
    }
    /* Validade: aparece depois de contar, só em Lanches e Refeições dos motéis. */
    const comVal = K.temValidade(emp(), s, it), val = el('div', 'validade');
    val.hidden = true;
    d.append(nm, cont, ...(comVal ? [val] : []), fis, sal, dif, obs, de);
    const fig = window.Pele.caixa(window.Pele.doProduto(it.nome, s.nome), 'figIt'); d.append(fig);
    function gravarValidades(l) {
      vivo();
      const t = estado.validades || (estado.validades = {});
      if (l.length) t[it.id] = l; else delete t[it.id];
      salvar();
    }
    function pintarValidade() {
      if (!comVal) return;
      val.hidden = !(s.cont[it.id] || []).some(q => q > 0);
      if (val.hidden || val.contains(document.activeElement)) return;
      const l = ((estado.validades || {})[it.id] || []).map(v => Object.assign({}, v));
      if (!l.length) l.push({ d: '', q: null });
      const redesenhar = () => { if (document.activeElement) document.activeElement.blur(); pintarValidade(); };
      const linhas = l.map((v, n) => {
        const lin = el('div', 'valLin'), rot = el('label', '', l.length > 1 ? '' : 'Validade'), dt = el('input');
        dt.type = 'date'; dt.value = v.d || ''; dt.setAttribute('aria-label', 'Validade de ' + it.nome + (l.length > 1 ? ' — ' + (n + 1) : ''));
        dt.onchange = () => { v.d = dt.value; gravarValidades(l.filter(x => x.d || x.q)); if (l.length === 1) redesenhar(); };
        rot.append(dt); lin.append(rot);
        if (l.length > 1) {
          const q = el('input'), x = el('button', '', '✕');
          q.inputMode = 'decimal'; q.placeholder = 'qtd.'; q.value = Number.isFinite(v.q) ? C.fmt(v.q) : ''; q.setAttribute('aria-label', 'Quantidade com esta validade');
          q.onchange = () => { const nv = C.numsContagem(q.value); v.q = nv && nv.length ? somaDe(nv) : null; gravarValidades(l.filter(y => y.d || y.q)); };
          x.type = 'button'; x.setAttribute('aria-label', 'Tirar esta validade');
          x.onclick = () => { l.splice(n, 1); if (l.length === 1) l[0].q = null; gravarValidades(l.filter(y => y.d || y.q)); redesenhar(); };
          lin.append(q, x);
        }
        return lin;
      });
      const mais = el('button', 'valMais', '+ Outra validade');
      mais.type = 'button'; mais.onclick = () => { l.push({ d: '', q: null }); estado.validades = Object.assign({}, estado.validades, { [it.id]: l }); redesenhar(); };
      val.replaceChildren(...(l.length > 1 ? [el('small', '', 'Validades')] : []), ...linhas, ...(l[0].d ? [mais] : []));
    }

    function nomeado() {
      const nomes = s.resp ? s.resp.split(', ') : [];
      if (estado.usuario && !nomes.includes(estado.usuario)) s.resp = nomes.concat(estado.usuario).join(', ');
    }
    function guardar(p) {
      vivo();
      const todos = p.flat();
      if (todos.length) { s.cont[it.id] = todos; (estado.pontos || (estado.pontos = {}))[it.id] = p; }
      else { delete s.cont[it.id]; if (estado.pontos) delete estado.pontos[it.id]; if (estado.motivos) delete estado.motivos[it.id]; if (estado.validades) delete estado.validades[it.id]; }
    }
    /* O que for digitado soma ao que o ponto já tem. */
    function gravarPonto(k) {
      vivo();
      const c = campos.find(x => x.k === k).c, p = pontosDe(s, it);
      if (!p) return false;
      if (!c.value.trim()) return true;
      const v = lerDigitado(c.value);
      if (!v) { c.setCustomValidity('Use só números'); c.reportValidity(); c.select(); return false; }
      p[k] = p[k].concat(v); c.value = '';
      guardar(p); nomeado(); salvar(); pintar(); status(); window.Aparencia.tocar(); return true;
    }
    function apagarLancamento(k, j) {
      vivo();
      const p = pontosDe(s, it), v = p[k][j];
      if (!confirm('Deseja realmente remover a quantidade ' + C.fmt(v) + ' (' + PONTOS[k] + ') de ' + it.nome + '?')) return;
      const antes = pontosDe(s, it), motivos = (estado.motivos || {})[it.id];
      p[k].splice(j, 1);
      R.porque('Apagado na tela'); guardar(p); salvar(); pintar(); status();
      oferecerDesfazer('Quantidade ' + C.fmt(v) + ' removida de ' + it.nome, () => {
        R.porque(null); guardar(antes); if (motivos) (estado.motivos || (estado.motivos = {}))[it.id] = motivos;
        salvar(); lista();
      });
    }
    function apagarParcela(j) {
      vivo();
      const v = (s.cont[it.id] || [])[j];
      if (v === undefined) return;
      if (!confirm('Deseja realmente remover a quantidade ' + C.fmt(v) + ' de ' + it.nome + '?')) return;
      const antes = s.cont[it.id].slice(), motivos = (estado.motivos || {})[it.id];
      s.cont[it.id].splice(j, 1);
      if (!s.cont[it.id].length) { delete s.cont[it.id]; if (estado.motivos) delete estado.motivos[it.id]; if (estado.validades) delete estado.validades[it.id]; }
      R.porque('Apagado na tela'); salvar(); pintar(); status();
      oferecerDesfazer('Quantidade ' + C.fmt(v) + ' removida de ' + it.nome, () => {
        R.porque(null); vivo(); s.cont[it.id] = antes; if (motivos) (estado.motivos || (estado.motivos = {}))[it.id] = motivos;
        salvar(); lista();
      });
    }
    /* Toque no Físico: quanto foi lançado e onde. É também onde se apaga um lançamento errado. */
    function abrirFisico() {
      if (janela) return;
      const d = el('dialog', 'dFisico'), p = campos ? pontosDe(s, it) : null;
      const grupos = p ? [0, 1, 2].filter(k => p[k].length).map(k => ({ onde: PONTOS[k], l: p[k], apagar: j => apagarLancamento(k, j) }))
        : [{ onde: C.localItem(it), l: s.cont[it.id] || [], apagar: apagarParcela }];
      const fechar = () => { d.close(); };
      d.addEventListener('close', () => { d.remove(); janela = null; });
      d.addEventListener('click', e => { if (e.target === d) fechar(); });
      /* Fechar é o ✕ na linha da descrição. */
      const cab = el('div', 'fisCab'), ok = el('button', 'fisFechar', '✕');
      ok.type = 'button'; ok.onclick = fechar; ok.setAttribute('aria-label', 'Fechar');
      cab.append(el('h3', '', (it.cod ? it.cod + ' · ' : '') + it.nome), ok);
      d.append(cab);
      /* Lista: uma linha por lançamento (lugar, quantidade, apagar). */
      for (const g of grupos) d.append(...g.l.map((v, j) => {
        const lin = el('div', 'fisLin'), x = el('button', '', '✕');
        x.type = 'button'; x.setAttribute('aria-label', 'Apagar ' + C.fmt(v) + ' de ' + g.onde);
        /* Fecha antes, para o Desfazer ficar ao alcance. */
        x.onclick = () => { fechar(); g.apagar(j); };
        lin.append(el('span', '', g.onde), el('b', '', C.fmt(v)), x);
        return lin;
      }));
      const total = el('div', 'fisLin fisTotal'); total.append(el('span', '', 'Total'), el('b', '', C.fmt(somaDe(s.cont[it.id] || []))), el('i'));
      d.append(total);
      document.body.append(d); janela = d; d.showModal();
    }
    function pintarFisico(x) {
      num(fis, 'Físico', x.fisico === null ? '–' : C.fmt(x.fisico));
      if (!(s.cont[it.id] || []).length) return;
      const b = el('button', 'verFis', C.fmt(x.fisico));
      b.type = 'button'; b.setAttribute('aria-haspopup', 'dialog');
      b.setAttribute('aria-label', 'Físico ' + C.fmt(x.fisico) + ': ver os lançamentos de ' + it.nome);
      b.onclick = abrirFisico;
      fis.replaceChildren(el('small', '', 'Físico'), b);
    }
    /* Total dentro de cada campo. */
    function pintarPontos() {
      const p = pontosDe(s, it) || [[], [], []];
      campos.forEach(({ k, c, ja }) => {
        const l = p[k], total = l.length ? C.fmt(somaDe(l)) : '';
        /* A caixa fica sempre em branco depois do Enter, para a próxima quantidade. */
        c.placeholder = '';
        ja.hidden = !l.length;
        ja.textContent = l.length ? 'já lançado: ' + total : '';
        c.setAttribute('aria-label', PONTOS[k] + ' — ' + it.nome + (l.length ? ' — já lançado ' + total : ''));
      });
    }

    function num(box, rotulo, v) { box.replaceChildren(el('small', '', rotulo), document.createTextNode(v)); }
    /* Situação da última pintura, para animar só quando ela muda de verdade. */
    let tipoAnterior = null;
    function animarMudanca(tipo) {
      /* Modo cego esconde saldo e diferença: acender a cor entregaria o que não se deve ver. */
      if (s.cego) return (tipoAnterior = null);
      const antes = tipoAnterior;
      tipoAnterior = tipo;
      if (antes === null || antes === tipo || tipo === 'sem_saldo') return;
      const marca = (e, cls, ms) => { if (!e) return; e.classList.remove(cls); void e.offsetWidth; e.classList.add(cls); setTimeout(() => e.classList.remove(cls), ms); };
      marca(d.querySelector('input:focus, input.tecCampo'), 'acende-' + tipo, 900);
      marca(dif, 'troca', 350);
      if (tipo !== 'ok') return;
      marca(d, 'selo', 700);
      const v = el('span', 'visto');
      v.innerHTML = '<svg viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="27"/><path d="M18 31l8 8 16-17"/></svg>';
      d.append(v);
      setTimeout(() => v.remove(), 1500);
    }
    function pintar() {
      const x = situacao(s, it), r = x.recebida;
      /* Só o que pede decisão ocupa espaço no cartão: contagens diferentes entre aparelhos. */
      de.hidden = !(r && r.tipo === 'conflito');
      if (!de.hidden) de.textContent = 'Contagens diferentes: ' + r.quem + (r.obs ? ' · ' + r.obs : '');
      const contado = !!(s.cont[it.id] || []).length;
      pintarValidade();
      d.className = 'it' + (s.cego ? ' cego' : ' ' + x.tipo);
      const semVer = s.cego;
      num(sal, 'Sistema', x.saldo === null || semVer ? '–' : C.fmt(x.saldo));
      num(dif, x.dif === null || semVer ? 'Diferença' : C.ROTULO[x.tipo], x.dif === null || semVer ? '–' : C.sinal(x.dif));
      /* Motivo e recontagem: só para diferença contada neste aparelho. */
      const difere = !semVer && contado && (x.tipo === 'falta' || x.tipo === 'sobra');
      bMot.hidden = !difere; bRec.hidden = !difere || !pode('recontagem');
      if (difere) {
        const m = C.motivosDe(estado, it.id, hoje()), resto = C.semMotivo(m, x.dif);
        bMot.textContent = !m.length ? 'Informar motivo' : (resto < 0 ? 'Revisar motivo' : C.textoMotivos(m) + (resto > 0 ? ' · sem motivo: ' + C.fmt(resto) : ''));
        bMot.classList.toggle('falta-motivo', !m.length || resto !== 0);
      }
      bObs.textContent = obs.value ? 'Observação: ' + obs.value : 'Observação';
      const pendente = difere && bMot.classList.contains('falta-motivo');
      const estadoIco = pendente ? 'Falta informar o motivo' : difere ? 'Motivo informado' : obs.value ? 'Com observação' : '';
      bIco.className = 'icone' + (pendente ? ' pendente' : difere ? ' feito' : obs.value ? ' nota' : '');
      bIco.title = estadoIco || 'Ações do item';
      bIco.setAttribute('aria-label', 'Ações de ' + it.nome + (estadoIco ? ' — ' + estadoIco : ''));
      if (campos) {
        pintarPontos();
        pintarFisico(x);
        animarMudanca(x.tipo);
        return;
      }
      pintarFisico(x);
      animarMudanca(x.tipo);
    }
    function somar() {
      if (!inp.value.trim()) return true;
      const v = lerDigitado(inp.value);
      if (!v) { inp.setCustomValidity('Use só números'); inp.reportValidity(); inp.select(); return false; }
      s.cont[it.id] = (s.cont[it.id] || []).concat(v); inp.value = '';
      nomeado(); salvar(); pintar(); status(); window.Aparencia.tocar(); return true;
    }
    inp.addEventListener('input', () => inp.setCustomValidity(''));
    inp.addEventListener('keydown', e => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      somar(); /* o cursor continua no mesmo campo, esperando outra quantidade */
    });
    /* Valor digitado e não confirmado também conta ao sair do campo. */
    inp.addEventListener('change', somar);
    pintar();
    pintores.push(pintar);
    return d;
  }

  /* Código, descrição e unidade em uma linha: diminui a letra só do item que não cabe (mínimo 11px; abaixo disso quebra, para não cortar o nome). */
  function ajustarTitulos() {
    const l = [...document.querySelectorAll('#lista .titulo')];
    for (const t of l) { t.style.fontSize = ''; t.classList.remove('quebra'); }
    const medidas = l.map(t => [t, t.clientWidth, t.scrollWidth, parseFloat(getComputedStyle(t).fontSize)]);
    const longos = medidas.filter(([, cabe, tem]) => cabe && tem > cabe);
    for (const [t, cabe, tem, base] of longos) t.style.fontSize = Math.max(11, Math.floor(base * cabe / tem * 2) / 2) + 'px';
    for (const [t] of longos) {
      let px = parseFloat(t.style.fontSize);
      while (px > 11 && t.scrollWidth > t.clientWidth) t.style.fontSize = (px -= .5) + 'px';
      if (t.scrollWidth > t.clientWidth) t.classList.add('quebra');
    }
  }
  addEventListener('resize', ajustarTitulos);

  /* Celular conectado, sem conferência a contar ou recontar: no lugar dos itens, o robô. Uma enviada, aberta para rever, mostra os itens. */
  const semContagem = () => toque() && identificado() && !!servidor() && !pedidas().length
    && (infoLista().aMao !== hoje() || !recebidasConf().length) && !recebidasConf().some(c => !situacaoConf(c).enviada);

  /* Conferência já enviada que a pessoa abriu de propósito, para rever. */
  let revendo = null;
  /* Celular: item só aparece depois que a conferência é aceita. Recontagem pedida sem conferência continua abrindo direto. */
  function faltaAceitar() {
    if (!toque() || !identificado() || !servidor() || semContagem()) return false;
    const c = grupos().length ? confDe(emp(), loc(), setor().nome) : null;
    if (!c) return !pedidas().length;
    const s = situacaoConf(c);
    if (s.enviada) return revendo !== c.id;
    return !((infoLista().iniciadas || {})[c.id] || s.recontar);
  }
  function textoOcioso() {
    const tem = recebidasConf().some(c => !situacaoConf(c).enviada);
    $('lista').querySelector('.ocioso h3').textContent = tem ? 'Nenhuma contagem aceita' : 'Nenhuma contagem por aqui';
    $('lista').querySelector('.ocioso p').textContent = tem ? 'Toque no aviso lá em cima para aceitar.' : 'Quando houver uma, ela aparece nesta tela.';
  }

  /* Sugestão nº 27: os itens na ordem da prateleira de quem conta. null = a pessoa não tem ordem para este setor. */
  let organizando = '';
  function naOrdem(itens) {
    const O = window.Ordem, quem = identificado() ? estado.usuario : '', lugares = O.de(quem, emp().nome, loc());
    if (!lugares || !itens.length) return null;
    const minha = O.modo(quem) === 'minha', aqui = emp().id + '|' + loc() + '|' + setor().id, org = minha && organizando === aqui, barra = el('div', 'barraOrdem');
    const bt = (t, ligado, acao) => { const b = el('button', '', t); b.type = 'button'; if (ligado !== null) b.setAttribute('aria-pressed', String(ligado)); b.onclick = acao; return b; };
    const muda = m => () => { organizando = ''; O.mudarModo(quem, m); lista(); };
    barra.append(bt('Minha ordem', minha, muda('minha')), bt('A a Z', !minha, muda('az')));
    if (minha) barra.append(bt(org ? 'Pronto' : 'Organizar', null, () => { organizando = org ? '' : aqui; lista(); if (org) mandarOrdem(true); }));
    if (!minha) return [barra, ...itens.map(linha)];
    const nos = [barra];
    for (const g of O.arrumar(itens, lugares)) {
      if (g.nome) nos.push(el('div', 'lugar', g.nome));
      nos.push(...g.itens.map((it, n) => {
        if (!org || g.n < 0) return linha(it);
        const d = el('div', 'it organiza'), s = el('div', 'setas');
        for (const [t, passo, nome] of [['↑', -1, 'Subir '], ['↓', 1, 'Descer ']]) {
          const b = bt(t, null, () => { O.guardar(quem, emp().nome, loc(), O.trocar(O.de(quem, emp().nome, loc()), g.n, it, g.itens[n + passo])); lista(); const z = [...$('lista').querySelectorAll('.setas button')].find(x => x.getAttribute('aria-label') === nome + it.nome); if (z) z.focus(); });
          b.setAttribute('aria-label', nome + it.nome); b.disabled = !g.itens[n + passo]; s.append(b);
        }
        d.append(el('span', '', it.nome), s); return d;
      }));
    }
    return nos;
  }
  /* A ordem é de cada pessoa e segue com ela para qualquer aparelho. */
  function mandarOrdem(ja) {
    if (!identificado() || !servidor() || !navigator.onLine) return;
    window.Ordem.sincronizar(window.App, ja).then(m => { if (m && !organizando && !digitando()) lista(); }).catch(() => { /* fica neste aparelho e tenta depois */ });
  }

  function lista() {
    const ocioso = semContagem(), aceitar = faltaAceitar();
    document.body.classList.toggle('semContagem', ocioso);
    document.body.classList.toggle('aAceitar', aceitar);
    /* Sem conferência aceita: a animação. As solicitadas ficam só na caixa do topo. */
    if (ocioso || aceitar) {
      pintores = [];
      $('q').value = ''; $('filtro').value = ''; recontVista = '';
      /* Se a cena já está na tela, não recomeça a conversa. */
      if (!$('lista').querySelector('.ocioso')) {
        $('lista').replaceChildren($('tOcioso').content.cloneNode(true));
        window.Mundo($('lista').querySelector('.cenaOciosa'), emp().nome);
      }
      textoOcioso();
      status();
      avisos();
      return;
    }
    /* Recontagem que chega (ou é aberta) mostra só os itens pedidos; o ícone laranja volta a todos. */
    const rec = recontando(), recChave = rec ? loc() + '|' + setor().id + '|' + rec.join('|') : '';
    const chegouRecont = !!(recChave && recontVista && recChave !== recontVista);
    if (recChave && recChave !== recontVista) { $('filtro').value = 'recont'; $('q').value = ''; }
    recontVista = recChave;
    const s = setor(), q = C.norm($('q').value), f = $('filtro').value, aqui = noLocal().itens;
    const itens = aqui.filter(it => {
      if (q && !C.norm(it.nome + ' ' + it.cod).includes(q)) return false;
      const t = situacao(s, it).tipo;
      if (f === 'recont') return (rec || pedidas()).includes(K.chave(it));
      return !f || (f === 'div' ? t === 'falta' || t === 'sobra' : t === f);
    });
    pintores = [];
    itens.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    const nos = naOrdem(itens) || itens.map(linha);
    if (!nos.length) nos.push(el('div', 'vazio', !grupos().length ? 'Nenhum grupo neste setor. Os grupos aparecem quando têm produtos, ou quando marcados em Menu → Setores.'
      : aqui.length ? 'Nenhum item com esses filtros.' : 'Este grupo ainda não tem itens neste setor. Use Menu → Cadastrar itens.'));
    $('lista').replaceChildren(...nos);
    if (chegouRecont) chamarAtencao();
    else marcarTroca(loc() + '|' + s.id + '|' + f);
    ajustarTitulos();
    status();
    avisos();
  }

  /* A lista e redesenhada a cada tecla digitada. A animacao de entrada dos cartoes
     so vale quando a pessoa trocou de filtro, de setor ou de local — senao a lista
     inteira piscaria a cada digito. */
  let vistaAnterior = null, tempoFiltrou = null, tempoRecont = null;
  /* Chegou pedido de recontagem: os itens pedidos tremem uma vez, no lugar da
     entrada escalonada — as duas juntas brigariam pelo mesmo transform. */
  function chamarAtencao() {
    const l = $('lista');
    vistaAnterior = loc() + '|' + setor().id + '|' + $('filtro').value;
    l.classList.remove('filtrou');
    l.classList.add('chegouRecont');
    clearTimeout(tempoRecont);
    tempoRecont = setTimeout(() => l.classList.remove('chegouRecont'), 600);
  }

  function marcarTroca(vista) {
    if (vistaAnterior === null) return (vistaAnterior = vista);
    if (vista === vistaAnterior) return;
    vistaAnterior = vista;
    const l = $('lista');
    l.classList.add('filtrou');
    clearTimeout(tempoFiltrou);
    tempoFiltrou = setTimeout(() => l.classList.remove('filtrou'), 600);
  }

  /* Data da lista recebida e recontagem pedida pelo administrador. */
  const KLISTA = KEY + '-lista';
  const infoLista = () => { try { return JSON.parse(localStorage.getItem(KLISTA)) || {}; } catch (e) { return {}; } };
  const pedido = () => (infoLista().recontagens || {})[C.nomeArq(emp().nome)];
  const pedidas = () => (pedido() || { itens: [] }).itens;
  function avisos() {
    const info = infoLista();
    if (soConfere()) $('bImpConf').hidden = true;
    const quando = info.quando ? new Date(info.quando).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
    $('listaInfo').textContent = quando ? (info.origem ? 'Lista enviada em ' : 'Lista atualizada em ') + quando : '';
    $('filtro').querySelector('[value=recont]').hidden = false;
    marcarAbas();
  }
  document.querySelectorAll('[data-fechar]').forEach(b => b.onclick = () => b.closest('dialog').close());
  $('emp').onchange = () => { estado.sel = { emp: $('emp').value, set: '' }; salvar(); tudo(); salvar(); };
  $('loc').onchange = () => { estado.sel = { emp: emp().id, set: estado.sel.set, loc: $('loc').value }; tudo(); salvar(); };
  $('set').onchange = () => { estado.sel.set = $('set').value; tudo(); salvar(); };

  /* Identificação de quem conta (sem senha) e data automática. */
  /* Número mostrado na tela; deve ser o mesmo do CACHE em sw.js. */
  const VERSAO = 201;
  /* Até a 99, o número corrido; da 100 em diante, separado por pontos (101 aparece como 1.0.1). */
  const rotuloVersao = v => Number(v) >= 100 ? String(v).split('').join('.') : String(v);
  const SESSAO = KEY + '-sessao';
  /* Apelido deste computador e data do último backup baixado nele: servem só para a tela de
     Configurações se explicar ("quem é este aparelho" e "faz quanto tempo que você não salva"). */
  const APELIDO = KEY + '-apelido', BACKUPEM = KEY + '-backup-em';
  const apelido = () => { try { return localStorage.getItem(APELIDO) || ''; } catch (e) { return ''; } };
  const renomearAparelho = n => { try { localStorage.setItem(APELIDO, String(n || '').slice(0, 40)); } catch (e) { /* sem memória: segue */ } };
  const backupEm = () => { try { return localStorage.getItem(BACKUPEM) || ''; } catch (e) { return ''; } };
  const identificado = () => { try { return sessionStorage.getItem(SESSAO) === hoje() && !!estado.usuario; } catch (e) { return false; } };
  function cabecalho() {
    setor().data = hoje();
    /* Atalho do dia a dia: para quem pode importar e enviar o saldo. */
    $('bImpConf').hidden = !atalhoImportar();
    $('data').textContent = hoje().split('-').reverse().join('/');
    /* Antes de entrar, nada aparece por trás da tela de login: nem itens, nem andamento, nem nome. */
    document.body.classList.toggle('fora', !identificado());
    $('resp').textContent = $('respC').textContent = (identificado() && estado.usuario) || '—';
    $('dataC').textContent = $('data').textContent;
    $('verC').textContent = rotuloVersao(VERSAO);
    dispatchEvent(new Event('conf:mudou'));
  }
  /* Senha: evita contar no nome de outra pessoa por engano. Não é segurança forte. */
  const cadastrado = nome => (estado.usuarios || []).find(n => C.norm(n) === C.norm(nome));
  /* Com as pessoas no banco, a senha embaralhada dos outros não vem para este aparelho: vale o que o banco diz. */
  const criouSenha = nome => (pessoasNoBanco() || temPin(nome)) && !!(estado.definida || {})[nome];
  const temPin = nome => !!(nome && estado.pins && estado.pins[nome]);
  /* O Google manda só um verificador da senha (v:…), que não serve para entrar. A senha embaralhada fica só no aparelho de quem entrou. */
  const sha = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, '0')).join('');
  const confere = async (guardado, hash) => !!guardado && !!hash && (guardado.startsWith('v:') ? guardado === 'v:' + await sha('v:' + hash) : guardado === hash);
  const auth_ = () => (estado.chaves || {})[estado.usuario] || (estado.pins || {})[estado.usuario];
  const guardarChave = (nome, hash) => { estado.chaves = { [nome]: hash }; };
  async function resumoPin(nome, pin) {
    /* "sais" preserva a senha de quem teve o nome corrigido. */
    return resumoSal((estado.sais && estado.sais[nome]) || C.norm(nome), pin);
  }
  async function resumoSal(sal, pin) {
    const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sal + ':' + pin));
    return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
  }
  /* Tela de entrada: 'inicio' (aparelho sem usuários), 'entrar', 'novo' ou 'trocar' (senha). */
  let modoEntrada = '', trocando = null;
  const semUsuarios = () => !(estado.usuarios || []).length;
  /* Servidor (script no Google). Endereço e chave ficam só neste aparelho, fora dos backups. */
  const KSERV = KEY + '-servidor';
  /* Com as pessoas no banco (grupo `pessoas`), o aparelho está ligado mesmo sem Google: aí o endereço vem vazio. */
  const pessoasNoBanco = () => !!(window.Virada && window.Virada.pessoasNoBanco());
  const servidor = () => { let s = null; try { s = JSON.parse(localStorage.getItem(KSERV)); } catch (e) { /* sem conexão */ } return s || (pessoasNoBanco() ? { url: '', chave: '' } : null); };
  /* O abort() do fetch deveria bastar sozinho, mas já se viu na prática a tela passar do prazo
     e nunca desistir: por segurança, uma segunda contagem (prazo + 2s) também desiste, mesmo
     que o fetch/abort não tenha resolvido ainda (igual ao chamar() de tratamento.js). */
  /* A VIRADA (22/12/2026): esta é a porta por onde o app inteiro fala com o
     Google. A ação que o banco já sabe fazer para por aqui e não vai mais
     adiante (virada.js). Com `cfg` — o teste da tela de conexão, que fala
     com um endereço escolhido na hora — segue sempre para o Google. */
  async function chamar(acao, dados, cfg) {
    if (!cfg && window.Virada && window.Virada.cuidaDe(acao)) {
      return window.Virada.acao(acao, dados, () => chamarGoogle(acao, dados));
    }
    return chamarGoogle(acao, dados, cfg);
  }
  async function chamarGoogle(acao, dados, cfg) {
    const c = cfg || servidor(), limite = 30000;
    if (!c || !c.url) throw new Error('Este aparelho não está conectado ao Google. Só as planilhas precisam dele: conecte em Configurações.');
    if (!cfg && pessoasNoBanco()) {
      const t = await SB.token();
      if (!t) throw Object.assign(new Error('Sem acesso ao banco. Saia e entre de novo no app.'), { semPasse: true });
      dados = Object.assign({}, dados, { auth: 'sb:' + t });
    }
    if (['usuarios', 'iniciar', 'salvar', 'senha', 'excluir', 'codigo', 'recuperar'].includes(acao)) dados = Object.assign({ v: 2 }, dados);
    const corta = new AbortController(), t = setTimeout(() => corta.abort(), limite);
    const pedido = fetch(c.url, { method: 'POST', body: JSON.stringify(Object.assign({ acao, chave: c.chave }, dados)), signal: corta.signal }).then(res => res.json());
    pedido.catch(() => { /* se o seguro vencer primeiro, o erro do pedido original não precisa aparecer de novo */ });
    const seguro = new Promise((_, rej) => setTimeout(() => rej(new Error('prazo esgotado')), limite + 2000));
    let r;
    try {
      r = await Promise.race([pedido, seguro]);
    } catch (e) {
      throw Object.assign(new Error('Sem conexão com o Google.'), { semRede: true });
    } finally { clearTimeout(t); }
    if (!r || !r.ok) throw new Error((r && r.erro) || 'O Google não respondeu como esperado.');
    return r;
  }
  let recPendente = '';
  /* A lista do servidor vale para todos os aparelhos. */
  function aplicarUsuarios(r) {
    if (!r.usuarios || !r.usuarios.length) return;
    relerSeMudou();
    const viaAntes = minhas().map(e => e.id).join();
    /* Aparelho que vem da versão anterior: a senha de quem está dentro passa a ser guardada à parte. */
    const minha = (estado.pins || {})[estado.usuario];
    if (estado.usuario && !(estado.chaves || {})[estado.usuario] && minha && !minha.startsWith('v:')) guardarChave(estado.usuario, minha);
    for (const k of ['usuarios', 'pins', 'sais', 'admin', 'recuperacao', 'logins', 'definida', 'permissoes', 'visiveis']) if (r[k] !== undefined) estado[k] = r[k];
    if (estado.usuario && !estado.usuarios.includes(estado.usuario)) {
      estado.usuario = '';
      try { sessionStorage.removeItem(SESSAO); } catch (e) { /* sem sessão */ }
    }
    salvar();
    conferirMinhaSenha();
    /* Mudaram as empresas liberadas: redesenha já. */
    if (minhas().map(e => e.id).join() !== viaAntes) { tudo(); salvar(); } else cabecalho();
  }
  /* A senha foi trocada em outro aparelho: pede para entrar de novo, em vez de falhar a cada envio. */
  async function conferirMinhaSenha() {
    const nome = estado.usuario;
    if (!identificado() || await confere((estado.pins || {})[nome], auth_()) || estado.usuario !== nome) return;
    estado.chaves = {}; salvar(); sair();
  }
  async function sincronizar() {
    if (!servidor() || recPendente) return;
    /* No banco, sem passe não há lista a pedir: quem traz a equipe é a própria entrada. */
    if (!pessoasNoBanco() || SB.passe()) try { aplicarUsuarios(await chamar('usuarios')); } catch (e) { return; }
    if (!$('dUser').open) { if (!identificado()) pedirUsuario(); return; }
    if (modoEntrada === 'inicio' && (!semUsuarios() || pessoasNoBanco())) mostrar('entrar');
    $('uCancelar').hidden = !identificado();
  }

  const logins = () => C.loginsDe(estado.usuarios, estado.logins);
  const comLogin = l => { const m = logins(); return (estado.usuarios || []).find(n => m[n] === l); };
  function mostrar(m) {
    if (m === 'entrar' && semUsuarios() && !pessoasNoBanco()) m = 'inicio';
    modoEntrada = m;
    if (m !== 'trocar') trocando = null;
    /* Só dá para criar usuário aqui enquanto o aparelho não tem administrador nem Google. */
    const livre = !estado.admin && !servidor();
    $('uTitulo').textContent = m === 'trocar' ? 'Crie a sua senha' : m === 'novo' ? 'Novo usuário' : 'Entrar';
    $('uTexto').textContent = m === 'inicio' ? 'Este aparelho ainda não tem usuários. Se já existe um cadastro, abra o link de conexão enviado pelo administrador.'
      : m === 'novo' ? 'Informe o nome completo. O login é sugerido e você pode ajustar.'
      : m === 'trocar' ? 'Escolha uma senha só sua, com 6 caracteres ou mais.' : 'Digite o seu login e a sua senha.';
    $('uCampos').hidden = m === 'inicio';
    $('uEntrar').hidden = m === 'inicio';
    $('uEntrar').textContent = m === 'trocar' ? 'Salvar senha' : m === 'novo' ? 'Criar e entrar' : 'Entrar';
    $('uNome').hidden = m !== 'novo';
    $('uLogin').hidden = m === 'trocar';
    $('uPin2').hidden = m !== 'novo' && m !== 'trocar';
    $('uPin').placeholder = m === 'trocar' ? 'Nova senha' : m === 'novo' ? 'Senha (6 ou mais)' : 'Senha';
    $('uNome').value = $('uLogin').value = $('uPin').value = $('uPin2').value = '';
    $('uVer').checked = false; $('uPin').type = $('uPin2').type = 'password';
    $('uServ').hidden = !!servidor() || m === 'novo' || m === 'trocar' || !livre;
    $('uNovo').hidden = m === 'novo' || m === 'trocar' || !livre;
    $('uNovo').textContent = semUsuarios() ? 'Criar o primeiro usuário' : 'Criar usuário';
    $('uTrazer').hidden = m !== 'inicio';
    $('uVoltar').hidden = m !== 'novo';
    $('uErro').textContent = '';
    /* O aparelho lembra o login de quem entrou por último; a senha é sempre pedida.
       Em "Trocar" o campo vem vazio, porque é outra pessoa. */
    if (m === 'entrar' && !identificado() && estado.usuario) $('uLogin').value = logins()[estado.usuario] || '';
  }
  function pedirUsuario() {
    if ($('dUser').open) return;
    $('uCancelar').hidden = !identificado();
    recPendente = '';
    mostrar('entrar');
    $('dUser').showModal();
    if (modoEntrada === 'entrar') $($('uLogin').value ? 'uPin' : 'uLogin').focus();
  }
  $('uNovo').onclick = () => { mostrar('novo'); $('uNome').focus(); };
  $('uVoltar').onclick = () => mostrar('entrar');
  $('uVer').onchange = () => { $('uPin').type = $('uPin2').type = $('uVer').checked ? 'text' : 'password'; };
  /* Enquanto a pessoa não mexer no login, ele acompanha o nome. */
  const sugerir = (nome, login) => {
    let ultimaSugestao = '';
    $(nome).addEventListener('input', () => {
      if ($(login).value && $(login).value !== ultimaSugestao) return;
      ultimaSugestao = $(nome).value.trim() ? C.loginDe($(nome).value) : ''; $(login).value = ultimaSugestao;
    });
  };
  sugerir('uNome', 'uLogin');
  $('uTrazer').onclick = () => $('uArq').click();
  $('uArq').onchange = async () => {
    const arq = $('uArq').files[0]; $('uArq').value = '';
    if (!arq || !semUsuarios()) return;
    try {
      Object.assign(estado, C.lerUsuarios(await arq.text()));
      salvar(); mostrar('entrar');
    } catch (e) { $('uErro').textContent = 'Esse não é um arquivo de usuários válido.'; }
  };
  const SENHA_CURTA = 'A senha precisa ter 6 caracteres ou mais.';
  const loginRuim = l => !C.loginValido(l) || !l.includes('.') ? 'O login deve ser nome.sobrenome (ou nome.setor), sem espaços.' : '';
  const loginEmUso = l => 'Já existe um cadastro com o login ' + l + '. Use outro sobrenome ou o nome do setor.';
  function concluir(nome) {
    estado.usuarios = estado.usuarios || [];
    if (!estado.usuarios.includes(nome)) estado.usuarios.push(nome);
    estado.usuario = nome;
    try { sessionStorage.setItem(SESSAO, hoje()); } catch (e) { /* pergunta de novo depois */ }
    trocando = null; recPendente = '';
    /* A pessoa pode ter escolhido em que empresa e tela o app abre (Aparência). */
    const ini = window.Aparencia.inicioDe(nome), dela = ini.empresa && minhas().find(e => e.nome === ini.empresa);
    if (dela && dela.id !== estado.sel.emp) estado.sel = { emp: dela.id, set: '' };
    /* Redesenha já com a pessoa identificada: sem conferência, o celular mostra o robô sem precisar atualizar. */
    salvar(); tudo(); $('dUser').close();
    /* Quem acabou de entrar recebe já o que o banco tem, sem esperar a próxima volta. */
    if (servidor()) sincronizarLista();
    /* Quem abriu a Conferência sem ter entrado volta para ela. */
    let voltar = '';
    try { voltar = sessionStorage.getItem(KEY + '-voltar') || ''; sessionStorage.removeItem(KEY + '-voltar'); } catch (e) { /* sem sessão */ }
    if (/^tratamento\.html(\?[\w=&]*)?$/.test(voltar)) return location.replace(voltar);
    if (!toque() && !location.hash) {
      if (ini.tela === 'conf' && pode('ver')) return location.replace('tratamento.html');
      if (ini.tela === 'req' && window.PC && podeTela('req')) window.PC.ir('req');
    }
    setTimeout(mostrarRecebidas, 300);
  }
  const guardarSenha = (nome, hash) => {
    estado.pins = estado.pins || {}; estado.definida = estado.definida || {};
    estado.pins[nome] = hash; estado.definida[nome] = true; guardarChave(nome, hash);
  };
  function pedirNovaSenha(nome, antigo) {
    mostrar('trocar'); trocando = { nome, antigo }; $('uPin').focus();
  }
  /* Etapa 4 da mudança para o Supabase. Com a chavinha ligada, o banco confere
     a senha antes do caminho de hoje. Nenhum dado passa por ele ainda: itens,
     saldo e contagens continuam no script do Google, e é por isso que as duas
     senhas precisam ser a MESMA — é a senha de hoje que autoriza a gravação no
     Google. Devolve 'google' quando o app deve seguir pelo login de sempre. */
  async function entrarPeloSupabase(nome, login, senha) {
    const erro = t => { $('uErro').textContent = t; };
    const desligarChavinha = () => { const c = SB.cfg(); if (c) { c.login = false; SB.gravarCfg(c); } };
    let p = null;
    erro('Entrando…');
    try { p = await SB.entrar(login, senha); }
    catch (e) {
      if (e.semRede) { erro('O Supabase não respondeu. Entrando pelo Google.'); return 'google'; }
      /* Administrador com o código de 8 números: a recuperação continua no script
         do Google, porque trocar a senha no cofre exige a chave secreta. */
      if (nome === estado.admin && /^\d{8}$/.test(senha)) {
        desligarChavinha();
        erro('Código de recuperação: desliguei a chavinha deste aparelho.');
        return 'google';
      }
      /* Senha recusada aqui ainda pode estar certa no Google: quem decide é o
         caminho de sempre, para ninguém ficar de fora por causa do banco novo. */
      aviso(e.status === 401 || /api key/i.test(e.message)
        ? 'O Supabase recusou a chave deste aparelho. A entrada foi pelo Google; confira a chave em Configurações.'
        : 'O Supabase recusou esta senha. Enquanto as duas não forem iguais, a entrada é pelo Google.');
      return 'google';
    }
    let cad = null;
    try { cad = await SB.meuCadastro(login, p.access_token); } catch (e) { /* entrou no banco; o cadastro pode esperar */ }
    if (cad && cad.situacao === 'inativo') { SB.sair(); return erro('Este cadastro está inativo.'); }
    const hash = await resumoPin(nome, senha);
    /* Senha provisória: a pessoa cria a dela agora, e tem de ser a mesma do app. */
    if (cad && cad.senha_definida === false) {
      pedirNovaSenha(nome, '');
      trocando.supa = true;
      return erro('Senha provisória aceita. Crie a sua senha: use a mesma que você já usa no app hoje.');
    }
    if (!await confere((estado.pins || {})[nome], hash)) {
      SB.sair();
      return erro('Esta senha entra no Supabase, mas não é a senha que o app usa hoje. Nesta etapa as duas precisam ser iguais.');
    }
    aviso('');
    guardarChave(nome, hash);
    concluir(nome);
    return 'pronto';
  }
  /* As pessoas moram no banco (24/12/2026): uma senha só, conferida lá. O aparelho guarda a senha embaralhada de quem
     entrou para a mesma pessoa conseguir abrir o app sem internet, como sempre foi. */
  async function entrarSoPeloBanco(login, senha, recusa, erro) {
    erro('Entrando…');
    try { await SB.entrar(login, senha); }
    catch (e) {
      const nome = comLogin(login);
      if (e.semRede) {
        if (nome && await confere((estado.pins || {})[nome], await resumoPin(nome, senha))) { guardarChave(nome, await resumoPin(nome, senha)); return concluir(nome); }
        return erro('O banco não respondeu. Sem internet, só entra quem já entrou neste aparelho, com a mesma senha.');
      }
      if (/api key/i.test(e.message)) return erro('O banco recusou a chave deste aparelho. Peça um link novo ao administrador.');
      if (e.status === 429) return erro('Muitas tentativas. Espere um pouco e tente de novo.');
      /* O código de recuperação do administrador: quem confere é a função do banco, ao salvar a senha nova. */
      if (/^\d{8}$/.test(senha) && (!nome || nome === estado.admin)) {
        pedirNovaSenha(nome || login, ''); recPendente = { login, codigo: senha };
        return erro('Se este é o código de recuperação, crie a nova senha. O código é conferido ao salvar.');
      }
      return recusa();
    }
    return concluirPeloBanco(login, senha, erro);
  }
  async function concluirPeloBanco(login, senha, erro) {
    try { aplicarUsuarios(await chamar('usuarios')); }
    catch (e) { SB.limparPasse(); return erro(e.message); }
    const nome = comLogin(login);
    if (!nome) { SB.sair(); return erro('Este cadastro está inativo ou não tem acesso ao app.'); }
    if (!(estado.definida || {})[nome]) { pedirNovaSenha(nome, ''); return erro('Senha provisória aceita. Agora crie a sua.'); }
    guardarSenha(nome, await resumoPin(nome, senha));
    aviso(''); concluir(nome);
  }
  async function trocarNoBanco(nome, senha, erro) {
    const rec = recPendente && recPendente.login ? recPendente : null, login = rec ? rec.login : logins()[nome];
    try {
      if (rec) { await chamar('recuperar', { login, codigo: rec.codigo, senha }); recPendente = ''; await SB.entrar(login, senha); }
      else { await SB.trocarSenha(senha); await SB.marcarSenhaDefinida(login); }
    } catch (e) { return erro(e.semRede ? 'Para criar a senha é preciso internet.' : 'A senha não foi criada: ' + e.message); }
    return concluirPeloBanco(login, senha, erro);
  }
  async function entrar() {
    const erro = t => { $('uErro').textContent = t; };
    const senha = $('uPin').value, repetida = $('uPin2').value;
    if (modoEntrada === 'novo') return criarAqui(senha, repetida, erro);
    if (modoEntrada === 'trocar') return trocarSenha(senha, repetida, erro);
    if (modoEntrada !== 'entrar') return;
    const login = C.normLogin($('uLogin').value);
    if (!login || !senha) return erro('Digite o login e a senha.');
    const recusa = () => { $('uPin').value = ''; erro('Login ou senha incorretos.'); };
    if (pessoasNoBanco()) return entrarSoPeloBanco(login, senha, recusa, erro);
    /* Usuário criado ou alterado em outro aparelho: busca a lista antes de recusar. */
    if (!comLogin(login) && servidor()) await sincronizar();
    let nome = comLogin(login);
    if (!nome) return recusa();
    /* Chavinha do Supabase ligada neste aparelho: ele confere quem é a pessoa antes. */
    if (SB.ligado() && await entrarPeloSupabase(nome, login, senha) !== 'google') return;
    if (!temPin(nome)) return estado.admin ? erro('Peça ao administrador uma senha provisória.') : pedirNovaSenha(nome, '');
    let hash = await resumoPin(nome, senha);
    if (!await confere(estado.pins[nome], hash) && servidor()) { await sincronizar(); nome = comLogin(login); if (!nome) return recusa(); hash = await resumoPin(nome, senha); }
    if (!await confere(estado.pins[nome], hash)) {
      /* Administrador esqueceu a senha: o código de recuperação, de 8 números, vale uma vez. */
      if (nome !== estado.admin || !/^\d{8}$/.test(senha) || !await confere(estado.recuperacao, hash)) return recusa();
      if (servidor()) recPendente = hash;
      pedirNovaSenha(nome, '');
      return erro('Código aceito. Crie a nova senha.');
    }
    if (!(estado.definida && estado.definida[nome])) return pedirNovaSenha(nome, hash);
    guardarChave(nome, hash);
    concluir(nome);
  }
  async function trocarSenha(senha, repetida, erro) {
    const { nome, antigo, supa } = trocando;
    if (senha.length < 6) return erro(SENHA_CURTA);
    if (senha !== repetida) return erro('As duas senhas precisam ser iguais.');
    if (pessoasNoBanco()) return trocarNoBanco(nome, senha, erro);
    const hash = await resumoPin(nome, senha);
    /* Criando a senha depois da provisória do Supabase: ela passa a ser a senha
       do cofre, e tem de ser a mesma que o app já usa, porque é essa que
       autoriza a gravação no Google. O app não é tocado aqui. */
    if (supa) {
      if (!await confere((estado.pins || {})[nome], hash)) return erro('Use a mesma senha que você já usa no app hoje: nesta etapa as duas andam juntas.');
      try { await SB.trocarSenha(senha); }
      catch (e) { return erro(e.semRede ? 'Para criar a senha é preciso internet.' : 'O Supabase recusou: ' + e.message); }
      try { await SB.marcarSenhaDefinida(logins()[nome]); } catch (e) { /* a marca pode esperar; a senha já mudou */ }
      aviso('');
      guardarChave(nome, hash);
      return concluir(nome);
    }
    if (hash === antigo) return erro('A nova senha precisa ser diferente da atual.');
    if (servidor()) {
      try {
        const r = recPendente ? await chamar('recuperar', { recuperacao: recPendente, hash }) : await chamar('senha', { nome, antigo, hash });
        aplicarUsuarios(r);
      } catch (e) {
        if (!e.semRede) return erro(e.message);
        if (!antigo) return erro('Para trocar a senha é preciso internet.');
        alert('Sem internet. Você entra agora com a senha atual e cria a nova na próxima vez.');
        guardarChave(nome, antigo);
        return concluir(nome);
      }
    }
    guardarSenha(nome, hash);
    /* As duas senhas andam juntas enquanto a chavinha existir. */
    if (SB.ligado() && SB.passe()) {
      try { await SB.trocarSenha(senha); }
      catch (e) {
        const c = SB.cfg(); if (c) { c.login = false; SB.gravarCfg(c); }
        aviso('A senha mudou no app, mas o Supabase recusou. Desliguei a chavinha deste aparelho.');
      }
    }
    concluir(nome);
  }
  async function criarAqui(senha, repetida, erro) {
    if (estado.admin || servidor()) return erro('Só o administrador cadastra usuários.');
    const nome = $('uNome').value.replace(/\s+/g, ' ').trim(), login = C.normLogin($('uLogin').value);
    if (!nome || nome.includes(',')) return erro('Digite o nome, sem vírgulas.');
    if (cadastrado(nome)) return erro('Já existe um usuário com esse nome.');
    if (loginRuim(login)) return erro(loginRuim(login));
    if (comLogin(login)) return erro(loginEmUso(login));
    if (senha.length < 6) return erro(SENHA_CURTA);
    if (senha !== repetida) return erro('As duas senhas precisam ser iguais.');
    estado.logins = logins(); estado.logins[nome] = login;
    guardarSenha(nome, await resumoPin(nome, senha));
    concluir(nome);
  }
  $('uForm').onsubmit = e => { e.preventDefault(); entrar().catch(() => { $('uErro').textContent = 'Não foi possível conferir a senha neste navegador.'; }); };

  /* ---------- Conferências com ID (preparadas no computador) ---------- */
  const toque = () => matchMedia('(pointer: coarse)').matches;
  const recebidasConf = () => (infoLista().conferencias || []).filter(c => !c.concluida && Q.empresaDe(minhas(), c.empresa));
  const chaveGrupo = (empresaId, local, grupo) => [empresaId, local, grupo].join('|');
  /* A conferência que vale para a família aberta (passe o nome dela): a primeira ainda não enviada. */
  /* Conferência aberta por “Contar aqui” no computador: vale ela, e não outra do mesmo grupo. */
  let contandoAqui = null;
  function confDe(empresa, local, familia) {
    const a = contandoAqui;
    if (a && a.empresa === C.nomeArq(empresa.nome) && a.local === local && Q.casa(familia, a.grupo)) return a;
    const l = recebidasConf().filter(c => c.empresa === C.nomeArq(empresa.nome) && c.local === local && Q.casa(familia, c.grupo));
    const env = infoLista().enviadas || {};
    return l.find(c => !env[c.id]) || l[l.length - 1] || null;
  }
  const fotoCont = (e, local, grupo) => JSON.stringify(Q.itens(e, local, grupo).map(x => x.s.cont[x.it.id] || null));
  function marcarEnviada(c, grupo) {
    const e = Q.empresaDe(estado.empresas, c.empresa);
    gravarInfo({ enviadas: Object.assign({}, infoLista().enviadas, { [c.id]: hoje() + ' ' + agora() }),
      fotos: Object.assign({}, infoLista().fotos, { [chaveGrupo(e.id, c.local, grupo)]: fotoCont(e, c.local, grupo) }) });
  }
  /* Itens da conferência que ainda faltam recontar (pedidos depois do último envio deste aparelho). */
  function aRecontarDe(c) {
    const its = Q.itensDa(Q.empresaDe(estado.empresas, c.empresa), c), env = (infoLista().enviadas || {})[c.id];
    const p = K.pedidoDoDia((infoLista().recontagens || {})[c.empresa], c.data);
    return p ? its.map(x => K.chave(x.it)).filter(k => p.itens.includes(k) && (!env || ((p.desde || {})[k] || p.quando) > env)) : [];
  }
  function situacaoConf(c) {
    const its = Q.itensDa(Q.empresaDe(estado.empresas, c.empresa), c), env = (infoLista().enviadas || {})[c.id], rec = aRecontarDe(c).length;
    return { itens: its.length, recontar: rec, enviada: !!env && !rec };
  }
  /* Celular só recontando o grupo aberto: as chaves pedidas. null = contagem normal, inclusive quando o pedido chega no meio dela. */
  function recontando() {
    const c = toque() && grupos().length ? confDe(emp(), loc(), setor().nome) : null, info = infoLista();
    if (!c || ((info.iniciadas || {})[c.id] && !(info.enviadas || {})[c.id])) return null;
    const l = aRecontarDe(c);
    return l.length ? l : null;
  }
  let recontVista = '';
  function abrirConf(c) {
    const e = Q.empresaDe(estado.empresas, c.empresa), its = Q.itensDa(e, c);
    if (!its.length) return alert('Este aparelho ainda não tem os itens desta conferência. Aguarde a lista chegar.');
    const iniciadas = infoLista().iniciadas || {}, s = situacaoConf(c);
    const antigas = its.filter(x => (x.s.cont[x.it.id] || []).length);
    /* Conferência nova começa do zero. O que já foi enviado sai sozinho; o resto, só com confirmação. */
    if (!iniciadas[c.id] && !s.recontar && !s.enviada && antigas.length) {
      const enviado = (infoLista().fotos || {})[chaveGrupo(e.id, c.local, c.grupo)] === fotoCont(e, c.local, c.grupo);
      if (enviado || confirm('Há quantidades digitadas antes neste grupo (' + antigas.length + (antigas.length === 1 ? ' item' : ' itens') + '). Apagar para começar a conferência do zero?\n\nCancelar mantém o que está digitado.')) {
        for (const x of antigas) { delete x.s.cont[x.it.id]; delete x.s.obs[x.it.id]; for (const k of ['motivos', 'validades']) if (estado[k]) delete estado[k][x.it.id]; }
        R.porque(enviado ? null : 'Apagado ao começar outra conferência'); salvar();
      }
    }
    /* "Contar aqui": o computador que envia a lista não passa pela limpeza do sincronismo, e a recontagem somava
       por cima do número antigo. Apaga ao abrir, uma vez para cada pedido. */
    const pedidosAqui = toque() ? [] : aRecontarDe(c), info = infoLista();
    if (pedidosAqui.length) {
      const p = K.pedidoDoDia((info.recontagens || {})[c.empresa], c.data), limpas = Object.assign({}, info.recLimpas);
      const novas = pedidosAqui.filter(k => limpas[c.id + '|' + k] !== ((p.desde || {})[k] || p.quando));
      if (novas.length) {
        R.porque('Limpo por pedido de recontagem'); K.limparParaRecontar(estado, c.empresa, novas); salvar();
        for (const k of novas) limpas[c.id + '|' + k] = (p.desde || {})[k] || p.quando;
        gravarInfo({ recLimpas: Object.fromEntries(Object.entries(limpas).slice(-500)) });
      }
    }
    /* Aparelho que só vai recontar não começa a conferência inteira. */
    const soRec = s.recontar && !iniciadas[c.id];
    gravarInfo(Object.assign({ aMao: hoje() }, soRec ? {} : { iniciadas: Object.assign({}, iniciadas, { [c.id]: true }) }));
    recontVista = '';
    fecharLocal(); avisoConf = null;
    revendo = s.enviada ? c.id : null;
    $('q').value = ''; $('filtro').value = '';
    irPara(e.id, c.local, its[0].s.id);
    scrollTo(0, 0);
    return true;
  }
  /* Aguardando: ainda não iniciada, ou com recontagem pedida. */
  const pendente = c => { const s = situacaoConf(c); return s.recontar > 0 || (!s.enviada && !(infoLista().iniciadas || {})[c.id]); };
  /* Iniciar só com a autorização de quem conta; conferência já iniciada abre direto. */
  /* O banco só recebe contagem de quem tem "Contar". Avisa antes: a pessoa contava tudo e só no fim era recusada. */
  function podeContar() {
    if (pode('contar')) return true;
    alert('O seu usuário não pode contar. Peça ao administrador para marcar “Contar” no seu cadastro.');
    return false;
  }
  function iniciarConf(c) {
    if (!podeContar()) return;
    const e = Q.empresaDe(estado.empresas, c.empresa), s = situacaoConf(c), iniciada = !!(infoLista().iniciadas || {})[c.id] || s.recontar > 0;
    const outra = e.id !== emp().id;
    if (!iniciada) {
      let msg = 'Iniciar a contagem?\n\n' + Q.idTxt(c.id) + ' ' + Q.nomeGrupo(e, c.grupo) + '\n' + e.nome + ' · ' + c.local + ' · ' + s.itens + (s.itens === 1 ? ' item' : ' itens');
      if (outra) msg += '\n\nVocê está contando no ' + emp().nome + '. Ao iniciar, o celular passa para o ' + e.nome + '. O que já foi contado fica guardado.';
      if (!confirm(msg)) return;
    } else if (outra && !confirm('Trocar para o ' + e.nome + '? O que já foi contado no ' + emp().nome + ' fica guardado.')) return;
    abrirConf(c);
  }
  /* Conferência que já virou filtro no topo: iniciada ou com recontagem pedida, e ainda não enviada. */
  const emAndamento = (c, ini) => !!(ini[c.id] || situacaoConf(c).recontar) && !situacaoConf(c).enviada;
  /* Caixa do topo: empresa e número de conferências aguardando; azul quando chega uma nova. Linha de IDs logo abaixo. */
  function pintarConf() {
    /* Chegou (ou acabou) o que contar: troca entre o robô e os itens. */
    if (semContagem() !== document.body.classList.contains('semContagem') || faltaAceitar() !== document.body.classList.contains('aAceitar')) return lista();
    /* Conferência que chega ou sai enquanto os robôs estão na tela. */
    if ($('lista').querySelector('.ocioso')) textoOcioso();
    const todas = recebidasConf(), pend = todas.filter(pendente), e = emp(), ini = infoLista().iniciadas || {};
    if (avisoConf && !pend.length) avisoConf = null;
    /* Enquanto houver conferência solicitada, o aviso continua no topo. */
    const novo = avisoConf || (pend.length ? { empresa: Q.empresaDe(estado.empresas, pend[0].empresa).nome, recontagem: situacaoConf(pend[0]).recontar > 0 && !!ini[pend[0].id] } : null), outra = novo && novo.empresa !== e.nome;
    const texto = novo ? (novo.recontagem ? 'Recontagem a realizar' : 'Nova conferência' + (outra ? ' · ' + novo.empresa : ' a realizar'))
      : document.body.classList.contains('comAptos') ? '🏨 Apartamentos · ' + e.nome : e.nome;
    $('onde').classList.toggle('novo', !!novo);
    $('ondeSino').hidden = !novo;
    $('ondeEmp').textContent = '';
    $('ondeLoc').textContent = texto;
    $('ondeN').hidden = !pend.length; $('ondeN').textContent = pend.length;
    $('onde').setAttribute('aria-label', texto + (pend.length ? ' — ' + pend.length + (pend.length === 1 ? ' aguardando' : ' aguardando') : '') + '. Tocar para ver as conferências.');
    const aqui = todas.filter(c => c.empresa === C.nomeArq(e.nome) && emAndamento(c, ini));
    const atual = grupos().length ? confDe(e, loc(), setor().nome) : null;
    if (atual && !faltaAceitar() && !aqui.some(x => x.id === atual.id) && (ini[atual.id] || situacaoConf(atual).recontar)) aqui.push(atual);
    const chips = aqui.map(c => {
      const b = el('button', '', Q.idTxt(c.id));
      b.type = 'button'; b.setAttribute('aria-pressed', !!atual && atual.id === c.id);
      b.onclick = () => abrirConf(c);
      return b;
    });
    $('chipsConf').hidden = !chips.length;
    $('chipsConf').replaceChildren(...chips);
  }
  const vistas = new Set();
  /* Quando chega algo para contar ou recontar, a caixa do topo avisa (sem abrir janela por cima da contagem). */
  function mostrarRecebidas() {
    if (!toque() || !identificado()) return;
    const ini = infoLista().iniciadas || {};
    let novo = null;
    for (const c of recebidasConf()) {
      const s = situacaoConf(c), k = c.id + '|' + s.recontar;
      if (!s.enviada && !vistas.has(k)) {
        vistas.add(k);
        const e = Q.empresaDe(estado.empresas, c.empresa), recont = s.recontar > 0 && !!ini[c.id];
        if (!novo || (novo.recontagem && !recont)) novo = { empresa: e.nome, recontagem: recont };
      }
    }
    if (novo) { avisoConf = novo; pintarConf(); }
  }

  /* Quando o saldo de cada grupo foi informado neste computador (para a situação na tela Início). */
  const KSALDOEM = KEY + '-saldo-em';
  const saldoEm = () => { try { return JSON.parse(localStorage.getItem(KSALDOEM)) || {}; } catch (e) { return {}; } };
  function carimbarSaldo(vindos) {
    const m = saldoEm(), dia = hoje(), info = {};
    try { Object.assign(info, JSON.parse(localStorage.getItem(KSALDOEM + '-info')) || {}); } catch (e) { /* começa vazio */ }
    const hora = new Date().toTimeString().slice(0, 5);
    for (const e of estado.empresas) for (const s of e.setores) for (const i of s.itens) {
      if (vindos.has(C.chaveSaldo({ e: e.nome, s: s.nome, cat: i.cat || '', cod: i.cod || '', nome: i.nome }))) {
        const k = chaveGrupo(e.id, C.localItem(i), C.nomeArq(s.nome));
        m[k] = dia; info[k] = { dia, hora, por: estado.usuario || '' };
      }
    }
    try { localStorage.setItem(KSALDOEM, JSON.stringify(m)); localStorage.setItem(KSALDOEM + '-info', JSON.stringify(info)); } catch (e) { /* só afeta a situação na tela */ }
  }
  /* Saldo que o Google importou do e-mail do OMIE: marca os grupos com a data e a hora dele.
     Não troca a marca de um saldo mais novo, informado neste computador. Devolve true se algo mudou. */
  function carimbarImportado(x) {
    if (!x || !/^\d{4}-\d{2}-\d{2}$/.test(x.dia) || !Array.isArray(x.grupos)) return false;
    gravarInfo({ importado: { empresa: x.empresa, grupos: x.grupos } });
    const e = estado.empresas.find(v => C.norm(v.nome) === C.norm(x.empresa)), m = saldoEm(), info = {};
    if (!e) return false;
    try { Object.assign(info, JSON.parse(localStorage.getItem(KSALDOEM + '-info')) || {}); } catch (erro) { /* começa vazio */ }
    const hora = String(x.hora || ''), por = String(x.por || '');
    let mudou = false;
    for (const [local, grupo] of x.grupos) {
      const k = chaveGrupo(e.id, local, C.nomeArq(grupo)), daqui = info[k] && info[k].dia === m[k] ? info[k].hora || '' : '';
      if (m[k] && m[k] + daqui >= x.dia + hora) continue;
      m[k] = x.dia; info[k] = { dia: x.dia, hora, por }; mudou = true;
    }
    if (mudou) try { localStorage.setItem(KSALDOEM, JSON.stringify(m)); localStorage.setItem(KSALDOEM + '-info', JSON.stringify(info)); } catch (erro) { return false; }
    return mudou;
  }
  /* Tela Informar saldo: grava o que foi colado nos grupos escolhidos. */
  /* pares = [{ sid: grupo, id: item, q: quantidade }], já conferidos na tela. */
  function gravarSaldo(empresaId, local, pares) {
    const aplicar = est => { const e = est.empresas.find(x => x.id === empresaId);
      for (const sid of new Set(pares.map(p => p.sid))) C.gravarSaldoPares(e.setores.find(s => s.id === sid), local, pares.filter(p => p.sid === sid)); };
    const vindos = saldoVindo(aplicar), enviar = comSaldo(() => aplicar(estado), vindos);
    salvar(); tudo(); salvar();
    setTimeout(enviar, 0);
  }

  /* Tela Colar itens: cadastra a lista colada no setor e grupo escolhidos. */
  /* linhas: o texto colado ou só as linhas que a tela mandou gravar. */
  async function colarItens(empresaId, local, setorId, linhas) {
    const e = estado.empresas.find(z => z.id === empresaId), s = e.setores.find(z => z.id === setorId);
    if (soInclui()) {
      const novas = linhas.map(l => l.length === 1 ? ['', l[0]] : l).map(([cod, nome, un]) => entrada(e, s, local, { cod, nome, un: C.numSistema(un) === null ? un : '' }));
      const r = await incluirItens(novas);
      return { novos: r.incluidos, atualizados: 0, ignorados: r.fora.map(textoFora) };
    }
    const r = C.importarCadastro(s, linhas, { removerAusentes: false, desligados: e.desligados, excluidos: e.excluidos, local, cat: C.catPara(e, local) });
    salvar(); tudo(); salvar();
    return r;
  }

  /* O computador comanda: celular ou tablet que recebe a lista de outro aparelho só confere. */
  const soConfere = () => !!servidor() && infoLista().origem === false && matchMedia('(pointer: coarse)').matches;

  /* Desde a 1.8.6 qualquer computador do administrador edita os cadastros e salva para todos (ver enviarLista).
     Celular e outras pessoas só recebem. */
  const podeEditar = () => podeEnviar() && (!toque() || infoLista().origem === true);
  const soRecebe = () => !!servidor() && infoLista().origem === false && !podeEditar();
  /* Cadastrar itens sem ser administrador: o item vai direto para o banco, que só acrescenta, e volta na lista de todos. */
  const soInclui = () => !!servidor() && !!estado.admin && !podeEditar() && !toque() && pode('cadastrar');
  const podeCadastrar = () => soInclui() || (!$('bItens').hidden && !$('gItens').hidden);
  /* Sem poder editar o cadastro, a planilha só atualiza o saldo dos itens que já existem. */
  const soSaldo = () => !!servidor() && !!estado.admin && !podeEditar();
  const entrada = (e, s, local, d) => ({ e: e.nome, s: s.nome, cat: C.catPara(e, local), cod: String(d.cod || '').trim(), nome: String(d.nome || '').trim(), un: String(d.un || '').trim().toUpperCase() });
  const textoFora = x => [x.cod, x.nome].filter(Boolean).join(' ') + ' (' + x.motivo + ')';
  async function incluirItens(entradas) {
    if (!window.Virada || !window.Virada.cuidaDe('incluirItens')) throw new Error('Este computador precisa estar ligado ao banco para cadastrar itens.');
    const r = await chamar('incluirItens', { entradas });
    /* A volta que já estava no ar pode ter lido a lista de antes. */
    if (sincLista) await sincLista;
    await sincronizarLista();
    return r;
  }
  /* Cadastro de usuários: só o administrador. */
  const souAdmin = () => identificado() && !!estado.admin && estado.usuario === estado.admin;
  const podeTela = t => !estado.admin || !identificado() || C.podeTela(estado, estado.usuario, t);
  function pode(p) { return !estado.admin || (identificado() && C.permitido(estado, estado.usuario, p)); }
  function atalhoImportar() { return !!servidor() && !!estado.admin && !soConfere() && pode('importar') && pode('enviar') && !matchMedia('(pointer: coarse)').matches; }
  function ajustarMenu() {
    $('mSouAdm').hidden = !!estado.admin || !identificado();
    $('mServ').hidden = !!estado.admin && !souAdmin();
    $('mServ').querySelector('b').textContent = servidor() && servidor().url ? '✔ Conectado ao Google' : 'Conectar ao Google';
    $('mLink').hidden = !souAdmin();
    $('mLista').hidden = !souAdmin() || !servidor();
    $('mComp').hidden = !identificado() || !servidor() || !pode('ver');
    $('mTrat').hidden = !identificado() || !servidor() || !pode('ver') || matchMedia('(pointer: coarse)').matches;
    $('mUsuarios').hidden = !souAdmin();
    /* Itens se editam só no computador do administrador; nos outros aparelhos, a mudança se perderia. */
    $('mItensEd').hidden = soRecebe();
    $('gRel').hidden = $('mComp').hidden && $('mTrat').hidden;
    $('mAdmTxt').textContent = !estado.admin ? 'Este aparelho ainda não tem administrador.' : souAdmin() ? 'Você é o administrador deste aparelho.' : '';
    /* Cadastros são do administrador; o resto segue as marcas de cada usuário. */
    const restrito = !!estado.admin && !souAdmin(), conferencia = soConfere();
    for (const id of ['bExcel', 'bSaldo']) $(id).hidden = !pode('importar');
    for (const id of ['gCad', 'gAp']) $(id).hidden = restrito;
    for (const id of ['bItens', 'mMotel']) $(id).hidden = restrito || conferencia || soRecebe();
    if (soInclui()) $('bItens').hidden = false;
    for (const id of ['mLocais', 'mSetores', 'mEmpresas']) $(id).hidden = soRecebe();
    $('gItens').hidden = !pode('importar') && !soInclui() && (restrito || conferencia);
    $('gInv').hidden = !pode('inventario');
    $('mRs').hidden = conferencia || restrito;
    if (conferencia) {
      for (const id of ['gCad', 'gInv']) $(id).hidden = true;
      for (const id of ['mSouAdm', 'mLink', 'mLista', 'mUsuarios']) $(id).hidden = true;
      $('mAdmTxt').textContent = 'Aparelho de conferência. Cadastros são feitos no computador.';
    }
  }
  async function novoCodigo() {
    const codigo = String(10000000 + crypto.getRandomValues(new Uint32Array(1))[0] % 90000000);
    const rec = await resumoPin(estado.admin, codigo);
    if (servidor()) {
      try { await chamar('codigo', pessoasNoBanco() ? { codigo } : { auth: auth_(), recuperacao: rec }); }
      catch (e) { return alert('O código não foi trocado. ' + e.message); }
    }
    estado.recuperacao = rec; salvar();
    alert('ANOTE E GUARDE o código de recuperação do administrador:\n\n' + codigo + '\n\nSe esquecer a senha, digite esse código no lugar dela. Ele não será mostrado novamente.');
  }
  $('mSouAdm').onclick = async () => {
    if (estado.admin || !confirm('Definir “' + estado.usuario + '” como administrador deste aparelho?')) return;
    estado.admin = estado.usuario; salvar(); await novoCodigo(); ajustarMenu();
  };
  let editando = '';
  function editar(nome) {
    editando = nome;
    $('aPin').placeholder = nome ? 'Vazia mantém a atual' : '6 ou mais caracteres';
    $('aPend').hidden = !nome || criouSenha(nome);
    $('aNome').value = nome; $('aLogin').value = nome ? logins()[nome] : ''; $('aPin').value = ''; dizU('');
    $('aPerm').hidden = !!nome && nome === estado.admin;
    pintarMarcas(C.marcasNovas((estado.permissoes || {})[nome] || C.PADRAO));
    marcasIniciais = marcadas().join();
    const ve = (estado.visiveis || {})[nome];
    $('aEmp').hidden = $('aPerm').hidden;
    const caixasEmp = el('div', 'caixasU');
    caixasEmp.append(...estado.empresas.map(e => {
      const lab = el('label'), cx = el('input'); cx.type = 'checkbox'; cx.value = e.nome;
      cx.checked = !ve || !ve.length || ve.some(v => C.norm(v) === C.norm(e.nome));
      lab.append(cx, el('span', '', e.nome)); return lab;
    }));
    $('aEmp').replaceChildren(el('legend', '', 'Empresas'), caixasEmp);
    empresasIniciais = empresasMarcadas().join();
  }
  /* Perfil pronto em cima; embaixo, as marcas por tela. Marcar uma liga o que ela exige. */
  function pintarMarcas(marcas, foco) {
    const caixa = (tipo, valor, rotulo, dica, ligado, faz) => {
      const lab = el('label'), cx = el('input'); cx.type = tipo; cx.value = valor; cx.checked = ligado;
      if (tipo === 'radio') cx.name = 'aPerfil';
      if (dica) lab.title = dica;
      cx.onchange = faz; lab.append(cx, el('span', '', rotulo)); return lab;
    };
    const perfil = C.nomePerfil(marcas), linhaP = el('div', 'caixasU perfisU'), nos = [el('legend', '', 'Perfil'), linhaP];
    linhaP.append(...C.PERFIS.map(([n, l]) => caixa('radio', n, n, '', n === perfil, () => pintarMarcas(C.marcasNovas(l), n))));
    if (perfil === 'Personalizado') linhaP.append(caixa('radio', perfil, perfil, 'Marcas escolhidas uma a uma', true, () => {}));
    for (const [titulo, l] of C.GRUPOS_PERM) {
      const g = el('div', 'caixasU' + (titulo === 'Cuidado' ? ' cuidadoU' : '')); g.setAttribute('role', 'group'); g.setAttribute('aria-label', titulo);
      g.append(...l.map(([id, rotulo, explica]) => caixa('checkbox', id, rotulo, explica, marcas.includes(id), e => pintarMarcas(C.trocarMarca(marcas, id, e.target.checked), id))));
      nos.push(el('p', 'telaU', titulo), g);
    }
    $('aPerm').replaceChildren(...nos);
    if (foco) { const f = $('aPerm').querySelector('input[value="' + foco + '"]'); if (f) f.focus({ preventScroll: true }); }
  }
  let marcasIniciais = '', empresasIniciais = '';
  const empresasMarcadas = () => [...$('aEmp').querySelectorAll('input:checked')].map(c => c.value);
  const marcadas = () => [...$('aPerm').querySelectorAll('input[type=checkbox]:checked')].map(c => c.value);
  /* Recado da janela. O de sucesso some sozinho; o de erro fica até a pessoa agir. */
  let somePorUsuario = 0;
  function dizU(texto, bom) {
    clearTimeout(somePorUsuario);
    $('aMsg').textContent = texto; $('aMsg').classList.toggle('bom', !!bom);
    if (bom) somePorUsuario = setTimeout(() => dizU(''), 8000);
  }
  const menuU = abrir => { $('aMenu').hidden = !abrir; $('aMais').setAttribute('aria-expanded', !!abrir); };
  /* A janela tem duas vistas: a lista, só com os nomes, e a ficha de uma pessoa. */
  function vistaU(ficha) {
    menuU(false);
    $('aForm').hidden = !ficha; $('aVer').hidden = $('aMais').hidden = ficha;
    $('aLixo').hidden = !ficha || !editando || editando === estado.admin;
    $('aTitulo').textContent = !ficha ? 'Usuários' : editando || 'Novo usuário';
    $('aX').title = ficha ? 'Voltar' : 'Fechar'; $('aX').setAttribute('aria-label', $('aX').title);
    $('dAdm').classList.toggle('ficha', ficha);
    $('aRosto').hidden = !ficha;
    if (ficha) { const r = rostoU(editando); $('aRosto').textContent = r.textContent; $('aRosto').dataset.c = r.dataset.c; }
    $('dAdm').scrollTop = 0;
  }
  const abrirForm = nome => { editar(nome); vistaU(true); $(nome ? 'aX' : 'aNome').focus(); };
  const fecharForm = () => { editar(''); vistaU(false); listaUsuarios(); };
  const ICONE_U = { alterar: 'M4 20l1-4L16 5l3 3L8 19z', excluir: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13', abrir: 'M6 9l6 6 6-6' };
  const ordemU = () => (estado.usuarios || []).slice().sort((x, y) => (y === estado.admin) - (x === estado.admin) || x.localeCompare(y, 'pt-BR'));
  /* Círculo com as iniciais. A cor sai do lugar da pessoa na lista, para vizinhos nunca repetirem. */
  function rostoU(nome) {
    const partes = nome.split(' ').filter(Boolean), r = el('span', 'avU');
    r.textContent = !partes.length ? '+' : (partes[0][0] + (partes.length > 1 ? partes[partes.length - 1][0] : '')).toUpperCase();
    r.dataset.c = Math.max(0, ordemU().indexOf(nome)) % 6; r.setAttribute('aria-hidden', 'true');
    return r;
  }
  let abertaU = '';
  function detalhesU(n) {
    const adm = n === estado.admin, d = el('div', 'dentroU'), ve = (estado.visiveis || {})[n], m = C.marcasNovas((estado.permissoes || {})[n] || C.PADRAO);
    const tags = (lista, classe) => { const c = el('div', 'tagsU'); c.append(...lista.map(x => el('span', classe, x))); return c; };
    const todas = adm || !ve || !ve.length || ve.length === estado.empresas.length;
    d.append(el('p', '', 'Empresas'), tags(todas ? ['Todas'] : ve, 'emp'));
    d.append(el('p', '', adm ? 'Pode fazer' : 'Pode fazer · ' + C.nomePerfil(m)), tags(adm ? ['Administrador, acessa tudo'] : C.PERMISSOES.filter(([id]) => m.includes(id)).map(([, r]) => r), ''));
    if (!criouSenha(n)) d.append(tags(['Ainda não criou a própria senha'], 'av'));
    const acoes = el('div', 'acoesU');
    const botao = (tipo, rotulo, classe, faz) => {
      const b = el('button', classe); b.type = 'button'; b.onclick = faz; b.setAttribute('aria-label', rotulo + ' ' + n);
      b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + ICONE_U[tipo] + '"/></svg>';
      b.append(rotulo); acoes.append(b);
    };
    botao('alterar', 'Alterar', '', () => abrirForm(n));
    if (!adm) botao('excluir', 'Excluir', 'x', () => excluirUsuario(n));
    d.append(acoes);
    return d;
  }
  function listaUsuarios() {
    $('aLista').replaceChildren(...ordemU().map(n => {
      const on = abertaU === n, d = el('div', 'pessoaU' + (on ? ' on' : '')), b = el('button', 'nomeU');
      b.type = 'button'; b.setAttribute('aria-expanded', on);
      b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + ICONE_U.abrir + '"/></svg>';
      b.prepend(rostoU(n), el('span', '', n));
      b.onclick = () => {
        abertaU = on ? '' : n; dizU(''); listaUsuarios();
        const novo = $('aLista').children[ordemU().indexOf(n)];
        novo.querySelector('.nomeU').focus(); novo.scrollIntoView({ block: 'nearest' });
      };
      d.append(b); if (on) d.append(detalhesU(n));
      return d;
    }));
  }
  async function excluirUsuario(n) {
    if (!souAdmin() || !confirm('Excluir o usuário “' + n + '”? As contagens já feitas continuam com o nome dele.')) return;
    if (servidor()) {
      try { await chamar('excluir', { auth: auth_(), nome: n, login: logins()[n] }); }
      catch (e) { return dizU(e.message); }
    }
    estado.usuarios = estado.usuarios.filter(u => u !== n);
    for (const k of ['pins', 'sais', 'logins', 'definida', 'permissoes', 'visiveis']) delete (estado[k] || {})[n];
    salvar(); fecharForm();
  }
  async function salvarUsuario() {
    if (!souAdmin()) return;
    const novo = $('aNome').value.replace(/\s+/g, ' ').trim(), login = C.normLogin($('aLogin').value), senha = $('aPin').value, antigo = editando;
    const erro = t => dizU(t);
    if (!novo || novo.includes(',')) return erro('Digite o nome, sem vírgulas.');
    const outro = cadastrado(novo);
    if (outro && outro !== antigo) return erro('Já existe um usuário com esse nome.');
    const atual = logins();
    /* Login antigo, sem ponto (quem tem um nome só), continua valendo enquanto não for mudado. */
    if ((!antigo || login !== atual[antigo]) && loginRuim(login)) return erro(loginRuim(login));
    if ((estado.usuarios || []).some(n => n !== antigo && atual[n] === login)) return erro(loginEmUso(login));
    if (senha && senha.length < 6) return erro(SENHA_CURTA);
    if (!antigo && !senha) return erro('Informe uma senha provisória para o novo usuário.');
    const vaiRestringir = antigo !== estado.admin && empresasMarcadas().join() !== empresasIniciais;
    if (vaiRestringir && !empresasMarcadas().length) return erro('Marque pelo menos uma empresa.');
    for (const k of ['pins', 'sais', 'definida']) estado[k] = estado[k] || {};
    estado.usuarios = estado.usuarios || [];
    estado.logins = atual;
    /* A senha é embaralhada com o mesmo "sal" que o usuário já tinha. */
    const sal = antigo ? (estado.sais[antigo] || C.norm(antigo)) : C.norm(novo);
    const hash = senha ? await resumoSal(sal, senha) : '';
    /* As marcas só são gravadas quando mudam. Pessoa nova sempre leva as dela. */
    const permissoes = (!antigo || antigo !== estado.admin) && (!antigo || marcadas().join() !== marcasIniciais) ? marcadas() : undefined;
    /* Lista vazia = todas, inclusive as que forem criadas depois. */
    const visiveis = !vaiRestringir ? undefined : empresasMarcadas().length === estado.empresas.length ? [] : empresasMarcadas();
    let semScript = false, semEmpresas = false;
    if (servidor()) {
      try {
        /* A senha em si só vai para o banco, que precisa dela para o cofre; ao Google continua indo só a embaralhada. */
        const r = await chamar('salvar', pessoasNoBanco() ? { loginAntigo: antigo ? atual[antigo] : '', nome: novo, login, senha, permissoes, visiveis }
          : { auth: auth_(), antigo, nome: novo, login, hash, permissoes, visiveis });
        semScript = !!permissoes && !r.permissoes;
        semEmpresas = !!visiveis && !r.visiveis;
      } catch (e) { return erro(e.message); }
    }
    if (!antigo) { estado.usuarios.push(novo); estado.sais[novo] = sal; }
    else if (antigo !== novo) {
      estado.sais[novo] = sal; delete estado.sais[antigo];
      estado.permissoes = estado.permissoes || {}; estado.visiveis = estado.visiveis || {};
      for (const k of ['pins', 'logins', 'definida', 'permissoes', 'visiveis']) { if (estado[k][antigo] !== undefined) estado[k][novo] = estado[k][antigo]; delete estado[k][antigo]; }
      estado.usuarios[estado.usuarios.indexOf(antigo)] = novo;
      if (estado.usuario === antigo) { if ((estado.chaves || {})[antigo]) guardarChave(novo, estado.chaves[antigo]); estado.usuario = novo; }
      if (estado.admin === antigo) estado.admin = novo;
      for (const e of estado.empresas) for (const s of e.setores) if (s.resp) s.resp = s.resp.split(', ').map(n => n === antigo ? novo : n).join(', ');
    }
    estado.logins[novo] = login;
    if (permissoes && !semScript) { estado.permissoes = estado.permissoes || {}; estado.permissoes[novo] = permissoes; }
    if (visiveis && !semEmpresas) { estado.visiveis = estado.visiveis || {}; if (visiveis.length) estado.visiveis[novo] = visiveis; else delete estado.visiveis[novo]; }
    if (hash) { estado.pins[novo] = hash; if (novo === estado.usuario) guardarChave(novo, hash); estado.definida[novo] = novo === estado.admin; }
    salvar(); cabecalho(); fecharForm();
    if (semScript || semEmpresas) return erro('Salvo, mas as permissões NÃO: o script do Google ainda não está atualizado.');
    dizU(antigo ? 'Salvo.' : 'Salvo. “' + novo + '” entra com o login ' + login + ' e a senha provisória.', true);
  }
  /* Abre mostrando o que já tem e busca no Google quem se cadastrou em outro aparelho. */
  async function atualizarUsuarios() {
    /* Só aparece quando há algo a saber: a lista em dia não precisa de aviso. */
    const diz = t => { $('aEstado').textContent = t; $('aEstado').hidden = !t; };
    diz('');
    if (!servidor()) return diz('Lista só deste aparelho. Conecte ao Google para ver os cadastros dos outros.');
    try { aplicarUsuarios(await chamar('usuarios')); } catch (e) { return diz('Sem conexão: esta é a última lista salva neste aparelho.'); }
    listaUsuarios();
  }
  $('mUsuarios').onclick = () => { if (!souAdmin()) return; $('dMenu').close(); abertaU = ''; fecharForm(); $('dAdm').showModal(); atualizarUsuarios(); };
  $('aForm').onsubmit = e => { e.preventDefault(); salvarUsuario(); };
  $('aExportar').onclick = () => {
    if (!souAdmin()) return;
    baixar('usuarios_conferencia_' + hoje() + '.json', C.arquivoUsuarios(estado), 'application/json');
    menuU(false); dizU('Arquivo salvo em Downloads.', true);
  };
  sugerir('aNome', 'aLogin');
  $('aNovo').onclick = () => abrirForm('');
  /* O × e a tecla Esc voltam da ficha para a lista; na lista, fecham a janela. */
  $('aX').onclick = () => $('aForm').hidden ? $('dAdm').close() : fecharForm();
  $('dAdm').addEventListener('cancel', e => { if (!$('aForm').hidden) { e.preventDefault(); fecharForm(); } });
  $('aMais').onclick = () => menuU($('aMenu').hidden);
  $('dAdm').addEventListener('click', e => { if (!e.target.closest('#aMais,#aMenu')) menuU(false); });
  $('aLixo').onclick = () => excluirUsuario(editando);
  /* Senha provisória: o administrador não precisa inventar uma, nem copiar à mão para mandar
     à pessoa. Palavras simples de digitar num celular, com quatro números no fim. */
  const PALAVRAS = ['abacaxi', 'jacare', 'girassol', 'manga', 'sereia', 'tucano', 'veleiro', 'coqueiro', 'pitanga', 'caju', 'tucunare', 'caravela'];
  $('aGerar').onclick = () => {
    const p1 = PALAVRAS[Math.floor(Math.random() * PALAVRAS.length)];
    $('aPin').value = p1 + '-' + String(Math.floor(1000 + Math.random() * 9000));
    dizU('Ela só vale depois de Salvar.', true);
    $('aPin').focus(); $('aPin').select();
  };
  $('aCopiar').onclick = async () => {
    const senha = $('aPin').value.trim(), login = C.normLogin($('aLogin').value);
    if (!login) return dizU('Preencha o login antes de copiar.');
    const texto = 'Conferência de Estoque\n' + location.origin + location.pathname +
      '\n\nLogin: ' + login + (senha ? '\nSenha provisória: ' + senha : '') +
      (senha ? '\n\nNo primeiro acesso o app pede para você criar a sua senha.' : '');
    try { await navigator.clipboard.writeText(texto); dizU('Copiado. É só colar no WhatsApp.', true); }
    catch (e) { dizU('Não consegui copiar. Clique dentro da janela e tente de novo.'); }
  };
  $('aCodigo').onclick = () => { menuU(false); if (souAdmin() && confirm('Gerar um novo código? O anterior deixa de valer.')) novoCodigo(); };
  $('uCancelar').onclick = () => $('dUser').close();
  $('dUser').addEventListener('cancel', e => { if (!identificado()) e.preventDefault(); });
  $('dUser').addEventListener('close', () => { if (!identificado()) setTimeout(pedirUsuario); });
  $('bTrocar').onclick = pedirUsuario;
  /* Sair: encerra o acesso deste computador; só volta com login e senha. */
  function sair() {
    try { sessionStorage.removeItem(SESSAO); } catch (e) { /* sem sessão */ }
    cabecalho(); pedirUsuario();
  }
  /* App deixado aberto de um dia para o outro: atualiza a data e pede o nome. */
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { relerSeMudou(); cabecalho(); if (!identificado()) pedirUsuario(); } });

  /* O relatório leva quem contou o setor; se ninguém contou ainda, quem está usando. */
  $('q').oninput = $('filtro').onchange = lista;
  $('bFiltros').onclick = () => { const abrir = $('menuF').hidden; fecharMenus(); $('menuF').hidden = !abrir; $('bFiltros').setAttribute('aria-expanded', abrir); };
  $('menuF').addEventListener('click', e => { if (e.target.closest('button')) { fecharMenus(); fecharLocal(); } });

  /* Telas do menu escolhem empresa, setor e grupo nelas mesmas; a tela de contagem acompanha. */
  const irPara = (empresaId, local, setorId) => { estado.sel = { emp: empresaId, set: setorId || '', loc: local }; salvar(); tudo(); salvar(); };
  /* todos: lista todos os grupos (para cadastrar num grupo que o setor ainda não tem). */
  function onde(selEmp, selLoc, selSet, depois, todos) {
    const encher = (grupoId) => {
      opcoes($(selEmp), minhas().map(x => [x.id, x.nome]), emp().id);
      if (selLoc) opcoes($(selLoc), C.locaisDe(emp()).map(x => [x, x]), loc());
      if (!selSet) return;
      const g = todos ? emp().setores : grupos();
      opcoes($(selSet), g.length ? g.map(x => [x.id, x.nome]) : [['', 'Nenhum grupo']], g.some(x => x.id === grupoId) ? grupoId : g.length ? g[0].id : '');
    };
    $(selEmp).onchange = () => { irPara($(selEmp).value); encher(setor().id); depois(); };
    if (selLoc) $(selLoc).onchange = () => { const g = selSet && $(selSet).value; irPara(emp().id, $(selLoc).value, g); encher(g); depois(); };
    if (selSet) $(selSet).onchange = () => { irPara(emp().id, loc(), $(selSet).value); depois(); };
    encher(setor().id);
  }

  /* Importação */
  let modo = '';
  function abrirImp(m) {
    modo = m;
    $('impT').textContent = m === 'itens' ? 'Cadastrar itens' : 'Saldo do sistema';
    onde('impEmp', 'impLoc', 'impSet', () => { $('dres').textContent = ''; }, true);
    $('impA').textContent = m === 'itens'
      ? 'Copie da planilha e cole, nesta ordem: Código, Item, Unidade. Uma coluna só é lida como nome do item. Os itens entram no setor e no grupo escolhidos acima.'
      : 'Cole as linhas copiadas do ' + C.sistemaDe(emp().nome) + ', ou duas colunas: Código (ou nome do item) e Quantidade. O saldo entra no setor e no grupo escolhidos acima e substitui o anterior.';
    $('impRl').style.display = m === 'itens' ? '' : 'none';
    $('impX').value = ''; $('impF').value = ''; $('impR').checked = false; $('dres').textContent = '';
    $('dImp').showModal();
  }
  $('bItens').onclick = () => { $('dMenu').close(); abrirImp('itens'); };
  $('bSaldo').onclick = () => { $('dMenu').close(); abrirImp('saldo'); };
  $('impF').onchange = async () => {
    const f = $('impF').files[0];
    if (!f) return;
    const buf = await f.arrayBuffer();
    let t;
    try { t = new TextDecoder('utf-8', { fatal: true }).decode(buf); }
    catch (e) { t = new TextDecoder('windows-1252').decode(buf); }
    $('impX').value = t;
  };
  /* Aviso de para onde vai o saldo gravado aqui. */
  /* A empresa é a raiz de tudo no banco (contagens, painéis): trocar o nome ou excluir só aqui deixaria os aparelhos com listas diferentes. */
  const SO_DEV = 'Esta empresa tem contagens e painéis no banco. Para renomear ou excluir, peça ao DEV.';
  const empresaNoBanco = e => !!window.Virada && window.Virada.cuidaDe('lista') && !(infoLista().foraDoBanco || []).includes(e.nome);
  const avisoSaldo = () => !servidor() ? ''
    : enviaSaldo() ? '\n\nEste saldo vai para os outros aparelhos.'
    : '\n\nAtenção: este saldo ficou só neste aparelho, até chegar uma lista nova do computador do administrador.';
  const bloco = (titulo, l) => l.length ? '\n\n' + titulo + ' (' + l.length + '):\n' + l.slice(0, 30).join('\n') + (l.length > 30 ? '\n…' : '') : '';
  $('impOk').onclick = () => {
    const s = emp().setores.find(x => x.id === $('impSet').value), local = $('impLoc').value, t = $('impX').value;
    if (!t.trim()) { $('dres').textContent = 'Cole a lista ou escolha um arquivo.'; return; }
    if (modo === 'itens') {
      if ($('impR').checked && !confirm('Itens fora da lista serão removidos, junto com suas contagens. Continuar?')) return;
      const r = C.importarCadastro(s, t, { removerAusentes: $('impR').checked, desligados: emp().desligados, excluidos: emp().excluidos, local, cat: C.catPara(emp(), local) });
      $('dres').textContent = r.novos + ' novos, ' + r.atualizados + ' atualizados, ' + r.removidos + ' removidos.' + bloco('Linhas ignoradas', r.ignorados);
    } else {
      const vindos = saldoVindo(b => C.importarSaldo(b.empresas.find(e => e.id === emp().id).setores.find(x => x.id === s.id), t, local, C.locaisDe(emp())));
      let r;
      const enviar = comSaldo(() => { r = C.importarSaldo(s, t, local, C.locaisDe(emp())); }, vindos);
      setTimeout(enviar, 0); /* depois de a tela gravar */
      $('dres').textContent = (r.casados ? 'Saldo carregado para ' + r.casados + ' itens. Itens deste setor e grupo sem saldo: ' + r.semSaldo + '.' : 'Nenhuma linha casou com os itens. O saldo anterior foi mantido.') +
        bloco('NÃO encontrados no cadastro', r.naoEncontrados) + bloco('Sem quantidade válida', r.invalidos) + bloco('Repetidos e somados', r.somados) + (r.casados ? avisoSaldo() : '');
    }
    irPara(emp().id, local, s.id);
  };

  /* Excel "Posição de Estoque" */
  let conferirDepois = false;
  const escolherExcel = conferir => { conferirDepois = conferir; $('xFile').value = ''; $('xFile').click(); };
  $('bExcel').onclick = () => { $('dMenu').close(); escolherExcel(false); };
  $('bImpConf').onclick = () => escolherExcel(true);
  /* O administrador importa saldo e cadastro. Os outros, só o saldo: o cadastro mudado aqui não valeria para ninguém e
     sumiria na lista seguinte. Os itens novos voltam em `itensNovos`, para cadastrar ou avisar. */
  function importarPlanilha(est, plan) {
    if (!soSaldo()) return C.importarExcel(est, emp().id, plan);
    const c = JSON.parse(JSON.stringify(est)), ids = new Set(est.empresas.flatMap(e => e.setores.flatMap(s => s.itens.map(i => i.id))));
    const r = C.importarExcel(c, emp().id, plan), sys = new Map(); r.itensNovos = [];
    for (const e of c.empresas) for (const s of e.setores) for (const i of s.itens) {
      if (ids.has(i.id)) { if (s.sys[i.id] !== undefined) sys.set(i.id, s.sys[i.id]); }
      else r.itensNovos.push(entrada(est.empresas.find(x => x.id === e.id), s, C.localItem(i), i));
    }
    for (const e of est.empresas) for (const s of e.setores) for (const i of s.itens) if (sys.has(i.id)) s.sys[i.id] = sys.get(i.id);
    return r;
  }
  $('xFile').onchange = async () => {
    const f = $('xFile').files[0];
    if (!f) return;
    try {
      const plan = await window.lerXlsx(await f.arrayBuffer());
      /* Trabalha numa cópia: se algo falhar ou for cancelado, nada muda. */
      let copia = JSON.parse(JSON.stringify(estado)), foraNovos = [];
      const r = importarPlanilha(copia, plan), novos = r.itensNovos || [], cadastra = soInclui();
      /* No atalho só pergunta se algum item ficaria de fora. */
      if ((!conferirDepois || novos.length || r.naoIdentificados.length || (r.propria && r.novos)) && !confirm('Importar para “' + r.destino + '”?\n\n' + r.total + ' itens na planilha\n' + r.atualizados + ' já cadastrados (contagens mantidas)\n' + r.novos + (novos.length ? cadastra ? ' novos (serão cadastrados para todos)\n' : ' novos, que NÃO entram: só quem tem “Cadastrar itens” inclui item\n' : ' novos\n') + r.fora + ' do app que não estão na planilha (mantidos)' + (r.desligados ? '\n' + r.desligados + ' desativados ou excluídos por você (ignorados)' : '')
        + (r.naoIdentificados.length ? '\n\nNÃO importados, empresa não identificada (' + r.naoIdentificados.length + '):\n' + r.naoIdentificados.slice(0, 10).join('\n') : ''))) return;
      if (novos.length && cadastra) {
        foraNovos = (await incluirItens(novos)).fora.map(textoFora);
        /* A lista voltou do banco com os itens novos: agora o saldo deles também tem onde entrar. */
        copia = JSON.parse(JSON.stringify(estado)); importarPlanilha(copia, plan);
      } else foraNovos = novos.map(x => [x.cod, x.nome].filter(Boolean).join(' '));
      const vindos = saldoVindo(b => importarPlanilha(b, plan));
      const envio = comSaldo(() => { estado = copia; }, vindos);
      $('q').value = ''; $('filtro').value = '';
      salvar(); tudo(); salvar();
      envio();
      const resumo = 'Saldo atualizado: ' + r.total + (r.total === 1 ? ' item' : ' itens') + (r.novos && !novos.length ? ' (' + r.novos + (r.novos === 1 ? ' novo)' : ' novos)') : '') + '.' + (novos.length > foraNovos.length ? ' Itens cadastrados: ' + (novos.length - foraNovos.length) + '.' : '');
      if (foraNovos.length) alert('Ficaram de fora ' + foraNovos.length + (foraNovos.length === 1 ? ' item novo' : ' itens novos') + '. Envie ao administrador para cadastrar:\n\n' + foraNovos.slice(0, 20).join('\n') + (foraNovos.length > 20 ? '\n… e mais ' + (foraNovos.length - 20) : ''));
      if (!conferirDepois) return alert('Pronto. ' + resumo + avisoSaldo());
      /* Arquivo do Portal importado com outra empresa aberta: mostra o Portal. */
      const portal = minhas().filter(e => e.nome === 'Portal Beach' || e.nome === 'Portal A&B');
      if (r.destino === 'Portal Beach e Portal A&B' && portal.length && !portal.includes(emp())) { estado.sel = { emp: (portal.find(e => e.nome === 'Portal Beach') || portal[0]).id, set: '' }; salvar(); tudo(); salvar(); }
      if (pode('ver')) window.Conferir.abrirEBuscar(resumo);
      else alert('Pronto. ' + resumo + avisoSaldo());
    } catch (e) { alert('Não foi possível importar. ' + e.message); }
  };

  function baixar(nome, conteudo, tipo) {
    const a = el('a'); a.href = URL.createObjectURL(new Blob([conteudo], { type: tipo })); a.download = nome;
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  /* Enviar para o computador (pelo Drive); sem internet, fica na fila. */
  const KFILA = KEY + '-fila';
  const lerFila = () => { try { return JSON.parse(localStorage.getItem(KFILA)) || []; } catch (e) { return []; } };
  function mostrarPendentes() {
    const n = lerFila().length;
    $('bPend').hidden = !n;
    $('bPend').textContent = '⏳ Enviar pendentes (' + n + ')';
    /* A tela dos apartamentos acompanha a contagem dela por aqui (tela-motel.js). */
    dispatchEvent(new CustomEvent('fila:mudou', { detail: lerFila().map(x => x.id) }));
    /* A janela ainda mostra "sem internet" e a contagem dela acabou de sair da fila: chegou de verdade, então comemora. */
    if (guardada && $('dFim').open && !lerFila().some(x => x.id === guardada.id)) chegouAtrasada();
  }
  function chegouAtrasada() {
    const n = guardada.n; guardada = null;
    $('dFim').classList.remove('guardada'); $('dFim').classList.add('enviada');
    try { window.Envio($('fCena'), emp().nome).foi(n); } catch (e) { /* enfeite */ }
    $('fMsg').classList.add('bom'); $('fMsg').textContent = '✔ A internet voltou e a contagem foi enviada para conferência no computador.';
    sumir = setTimeout(() => { if ($('dFim').open) $('dFim').close(); }, 6000);
  }
  /* Etapa 8: a mesma contagem que vai para o Google vai tambem para o banco.
     So o arquivo de contagem -- o backup do aparelho, que viaja no mesmo
     pacote, nao tem nada que fazer la. Se falhar, ninguem fica sabendo: a
     fila e o Google continuam sendo o caminho de verdade. */
  function contagemParaBanco(pacote) {
    const c = SB.cfg();
    if (!window.Banco || !c || !c.contagem || !SB.passe() || !pacote) return;
    const arq = (pacote.arquivos || []).find(a => /_contagem\.json$/.test(a.nome));
    if (!arq) return;
    let obj = null;
    try { obj = JSON.parse(arq.conteudo); } catch (e) { return; }
    const login = (C.loginsDe(estado.usuarios, estado.logins) || {})[estado.usuario] || '';
    try { window.Banco.gravarContagem(arq.nome, obj, login).catch(() => {}); } catch (e) { /* nunca atrapalha */ }
  }
  let enviando = null;
  function enviarFila() {
    if (!enviando) enviando = (async () => {
      let erro = null;
      while (servidor()) {
        const item = lerFila()[0];
        if (!item) break;
        try { await chamar('arquivo', item); } catch (e) { erro = e; break; }
        localStorage.setItem(KFILA, JSON.stringify(lerFila().filter(x => x.id !== item.id)));
        mostrarPendentes();
      }
      return erro;
    })().finally(() => { enviando = null; mostrarPendentes(); });
    return enviando;
  }
  const famNome = chave => (emp().setores.find(s => C.nomeArq(s.nome) === chave) || { nome: chave }).nome;
  const agora = () => new Date().toTimeString().slice(0, 8).replace(':', 'h').replace(':', '-');
  const localAtual = () => loc();
  function montar() {
    const data = hoje(), hora = agora(), fam = $('fGrupo').value, grupo = C.grupoDe(famNome(fam));
    const conf = confDe(emp(), localAtual(), famNome(fam)), so = conf && Array.isArray(conf.itens) ? new Set(Q.itensDa(emp(), conf).map(x => x.it.id)) : null;
    const f = C.finalizacao(estado, emp().id, grupo, localAtual(), estado.usuario, data, hora, fam, so);
    const meta = { usuario: estado.usuario, aparelho: idAparelho(), data, hora, familia: fam };
    if (pedido()) meta.recontagem = pedido().id;
    if (conf) { meta.conferencia = conf.id; f.conf = conf; }
    /* O que este aparelho já tinha enviado desta conferência e depois apagou vai como apagado. Item aguardando recontagem não. */
    f.ref = conf ? 'c' + conf.id : [data, C.nomeArq(emp().nome), localAtual(), fam].join('|');
    const antes = ((infoLista().jaEnviados || {})[f.ref] || []).filter(k => !pedidas().includes(k));
    const c = K.contagemDe(estado, emp().id, grupo, localAtual(), Object.assign({ nomesPontos: PONTOS }, meta), antes);
    if (so) c.itens = c.itens.filter(i => conf.itens.includes(K.chave(i)));
    f.apagados = c.itens.filter(i => !i.q.length).length;
    f.chaves = c.itens.filter(i => i.q.length).map(i => K.chave(i));
    f.pacote.arquivos.push({ nome: f.pacote.id + '_contagem.json', conteudo: JSON.stringify(c) });
    return f;
  }
  /* Volta a janela ao normal: sem a animação do envio. */
  let sumir = 0, guardada = null;
  function limparEnvio() { clearTimeout(sumir); guardada = null; $('dFim').classList.remove('enviada', 'guardada'); $('fCena').className = ''; $('fCena').replaceChildren(); }
  $('dFim').addEventListener('close', limparEnvio);
  function resumoFim() {
    if (/enviada|guardada/.test($('dFim').className)) return; /* a lista que chega depois do envio não desfaz o aviso */
    $('fMsg').textContent = ''; $('fMsg').classList.remove('bom');
    const f = montar(), r = f.total;
    const cego = emp().setores.some(s => s.cego && C.nomeArq(s.nome) === $('fGrupo').value);
    const conf = confDe(emp(), localAtual(), famNome($('fGrupo').value));
    $('fOnde').textContent = (conf ? Q.idTxt(conf.id) + ' · ' : '') + emp().nome + ' · ' + localAtual() + ' · ' + estado.usuario;
    $('fResumo').textContent = cego ? '' : 'Faltas: ' + r.falta + ' · Sobras: ' + r.sobra;
    $('fConta').replaceChildren(...[[r.contados, r.contados === 1 ? 'contado' : 'contados'], [r.nao_contado, r.nao_contado === 1 ? 'falta' : 'faltam']].map(([q, t]) => { const d = document.createElement('div'), b = document.createElement('b'); b.textContent = q; d.append(b, t); return d; }));
    /* Etapa 5: toda contagem precisa de uma conferência, senão não há como
       comparar o banco com a planilha. Decidido com o usuário em 17/12/2026. */
    if (!conf) {
      $('fOk').disabled = true;
      $('fMsg').textContent = 'Esta contagem está sem conferência. Se ela acabou de ser aberta no computador, espere alguns segundos. Senão, peça ao administrador para abrir a conferência deste grupo e setor.';
      return;
    }
    const parciais = emp().setores.filter(s => C.nomeArq(s.nome) === $('fGrupo').value)
      .reduce((n, s) => n + s.itens.filter(i => C.localItem(i) === localAtual() && (!conf.itens || conf.itens.includes(K.chave(i))) && emBranco(s, i)).length, 0);
    if (parciais) $('fMsg').textContent = 'Atenção: ' + parciais + (parciais === 1 ? ' item está' : ' itens estão') + ' com ponto em branco. A diferença vai considerar só o que foi digitado.';
    $('fOk').disabled = !r.contados && !f.apagados;
    if (f.apagados) $('fMsg').textContent = ($('fMsg').textContent + ' ' + f.apagados + (f.apagados === 1 ? ' item apagado depois do envio anterior deixa' : ' itens apagados depois do envio anterior deixam') + ' de valer no computador.').trim();
    if (!r.contados && !f.apagados) $('fMsg').textContent = r.total ? 'Nenhum item contado neste grupo.' : 'Este grupo não tem itens no setor escolhido.';
  }
  $('bFim').onclick = () => {
    if (!identificado()) return pedirUsuario();
    const fams = emp().setores.filter(s => s.itens.length).sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR'));
    if (!fams.length) return alert('Esta empresa ainda não tem itens.');
    if (!servidor()) { alert('Primeiro conecte este aparelho ao Google.'); return abrirServidor(); }
    const atual = C.nomeArq(setor().nome), chaves = fams.map(s => C.nomeArq(s.nome));
    /* Contando uma conferência no computador, só o grupo dela pode ser finalizado. */
    opcoes($('fGrupo'), fams.filter(s => !contandoAqui || C.nomeArq(s.nome) === atual).map(s => [C.nomeArq(s.nome), s.nome]), chaves.includes(atual) ? atual : chaves[0]);
    limparEnvio(); resumoFim();
    $('dFim').showModal();
    /* A conferência pode ter sido aberta agora no computador: busca a lista
       antes de dizer que não há. Sem internet, segue com o que o aparelho tem. */
    if (navigator.onLine) sincronizarLista().then(() => { if ($('dFim').open) resumoFim(); }).catch(() => {});
  };
  $('fGrupo').onchange = resumoFim;
  /* Itens que ninguém contou ainda (nem outro aparelho), ou os pedidos de recontagem que faltam. */
  function semContar(f, rec) {
    const s = emp().setores.find(x => C.nomeArq(x.nome) === $('fGrupo').value), so = f.conf && f.conf.itens;
    return !s ? [] : s.itens.filter(it => C.localItem(it) === localAtual() && (!so || so.includes(K.chave(it))) && (!rec || rec.includes(K.chave(it))) && !(s.cont[it.id] || []).length
      && (rec || situacao(s, it).tipo === 'nao_contado')).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map(it => ({ s, it }));
  }
  function contarZero(l) {
    for (const { s, it } of l) {
      s.cont[it.id] = [0];
      if (temPontos(it)) { const p = [[], [], []]; p[pontosDoGrupo(s.nome)[0]] = [0]; (estado.pontos || (estado.pontos = {}))[it.id] = p; }
    }
    salvar(); lista();
  }
  /* Sugestão nº 25: não contado só vira 0 se quem contou disser que não tem. Automático, um esquecimento viraria falta. */
  function perguntarFaltam(l, rec) {
    return new Promise(ok => {
      const d = el('dialog', 'dFaltam'), ul = el('div', 'faltamL'), n = l.length; let feito = false;
      /* Age no toque, sem esperar o aviso de janela fechada, que atrasa com o app em segundo plano. */
      const fim = r => {
        if (feito) return;
        feito = true; d.close(); d.remove();
        if (r === 'voltar') { $('dFim').close(); $('q').value = ''; $('filtro').value = rec ? 'recont' : 'nao_contado'; lista(); scrollTo(0, 0); }
        ok(r === 'voltar' ? null : r);
      };
      const bt = (t, v, cls) => { const b = el('button', cls || '', t); b.type = 'button'; b.onclick = () => fim(v); return b; };
      ul.append(...l.map(({ s, it }) => { const x = el('div'); x.append(el('span', '', it.nome)); if (!s.cego && s.sys[it.id] !== undefined) x.append(el('small', '', 'sistema: ' + C.fmt(s.sys[it.id]))); return x; }));
      d.append(el('h3', '', n === 1 ? '1 item não foi ' + (rec ? 'recontado' : 'contado') : n + ' itens não foram ' + (rec ? 'recontados' : 'contados')), ul,
        bt('Não tem: contar como 0', 'zero', 'p'), bt('Esqueci: voltar e contar', 'voltar'), bt('Enviar sem ' + (n === 1 ? 'ele' : 'eles'), 'assim', 'liga'),
        el('p', 'nota', 'Enviar sem contar serve para quando outra pessoa conta o resto. No computador, aparece como Não contado.'));
      d.addEventListener('close', () => fim(null));
      document.body.append(d); d.showModal();
    });
  }
  $('fOk').onclick = async () => {
    let f = montar();
    const rec = f.conf && C.nomeArq(setor().nome) === $('fGrupo').value ? recontando() : null, faltam = semContar(f, rec);
    if (faltam.length) {
      const r = await perguntarFaltam(faltam, rec);
      if (!r) return;
      if (r === 'zero') { contarZero(faltam); f = montar(); resumoFim(); }
    }
    try { localStorage.setItem(KFILA, JSON.stringify(lerFila().concat(f.pacote))); }
    catch (e) { $('fMsg').textContent = 'Sem espaço no aparelho. Envie os pendentes antes.'; return; }
    mostrarPendentes();
    contagemParaBanco(f.pacote);
    const ja = Object.entries(Object.assign({}, infoLista().jaEnviados, { [f.ref]: [...new Set(((infoLista().jaEnviados || {})[f.ref] || []).filter(k => pedidas().includes(k)).concat(f.chaves))] })).slice(-30);
    gravarInfo({ aMao: '', jaEnviados: Object.fromEntries(ja) });
    if (f.conf) marcarEnviada(f.conf, f.conf.grupo);
    if (contandoAqui) dispatchEvent(new Event('conf:finalizada'));
    avisos();
    /* No celular, a contagem enviada sai da tela. */
    if (toque() && f.conf) { revendo = null; lista(); pintarConf(); }
    $('fOk').disabled = true; $('fMsg').classList.add('bom'); $('fMsg').textContent = 'Enviando…';
    /* Enquanto espera, o analista anota; só comemora se o envio deu certo (mundo.js). */
    $('dFim').classList.add('enviada');
    let cena = null; try { cena = window.Envio($('fCena'), emp().nome); } catch (e) { /* enfeite: o envio segue */ }
    let erro = await enviarFila();
    if (!erro && lerFila().some(x => x.id === f.pacote.id)) erro = await enviarFila();
    if (erro) {
      limparEnvio();
      /* Sem internet a contagem está guardada: mostra isso, sem comemorar. Recusa do banco fica só com o aviso. */
      if (erro.semRede && $('dFim').open) {
        guardada = { id: f.pacote.id, n: f.chaves.length }; $('dFim').classList.add('guardada');
        try { window.SemRede($('fCena'), emp().nome, toque()); } catch (e) { /* enfeite: o aviso basta */ }
      }
    }
    else {
      if (cena) cena.foi(f.chaves.length);
      /* Fecha sozinha, a menos que a pessoa feche antes. */
      sumir = setTimeout(() => { if ($('dFim').open) $('dFim').close(); }, 6000);
    }
    $('fMsg').classList.toggle('bom', !erro);
    $('fMsg').textContent = !erro ? '✔ Contagem enviada para conferência no computador.'
      : erro.semRede ? 'Sem internet: ficou PENDENTE e será enviado quando a conexão voltar, com o app aberto.'
      : 'Ficou PENDENTE. O envio foi recusado: ' + erro.message;
  };
  $('bPend').onclick = async () => {
    const erro = await enviarFila();
    alert(erro ? 'Ainda pendente. ' + erro.message : 'Pendentes enviados.');
  };

  /* Lista de itens: o aparelho que a enviou pelo botão é a origem; os outros recebem. */
  function gravarInfo(mais) {
    try { localStorage.setItem(KLISTA, JSON.stringify(Object.assign(infoLista(), mais))); } catch (e) { /* baixa de novo depois */ }
  }
  function idAparelho() {
    let id = infoLista().aparelho;
    if (!id) { id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8); gravarInfo({ aparelho: id }); }
    return id;
  }
  const podeEnviar = () => !!servidor() && !bloqueado && !!estado.admin && estado.usuario === estado.admin && identificado();
  /* O saldo vai sempre à parte da lista, pela fila; sem internet, espera nela. */
  const KSALDO = KEY + '-saldo-fila';
  const lerSaldoFila = () => { try { return JSON.parse(localStorage.getItem(KSALDO)) || {}; } catch (e) { return {}; } };
  function enviaSaldo() { return !!servidor() && !!estado.admin && identificado(); }
  /* Roda a importação numa cópia sem saldo nenhum, para saber o que ela traz. */
  function saldoVindo(importar) {
    const b = JSON.parse(JSON.stringify(estado));
    for (const e of b.empresas) for (const s of e.setores) s.sys = {};
    try { importar(b); } catch (e) { return new Set(); }
    return new Set([...C.fotoSaldo(b)].filter(([, x]) => x.sys !== null).map(([k]) => k));
  }
  /* Faz a mudança, guarda na fila o que mudou de saldo e devolve a função que envia. */
  function comSaldo(fazer, vindos) {
    const antes = C.fotoSaldo(estado), fila = lerSaldoFila();
    fazer();
    if (vindos) carimbarSaldo(vindos);
    const novas = enviaSaldo() ? C.mudancasSaldo(antes, C.fotoSaldo(estado), vindos) : [];
    if (novas.length) {
      /* A hora vai junto: saldo que esperou a internet não passa por cima de um mais novo. */
      const em = hoje() + new Date().toTimeString().slice(0, 5);
      for (const x of novas) fila[C.chaveSaldo(x)] = Object.assign({}, x, { em });
      try { localStorage.setItem(KSALDO, JSON.stringify(fila)); } catch (e) { alert('Sem espaço no aparelho: o saldo não será enviado aos outros.'); }
    }
    return () => { if (novas.length) enviarSaldoAgora(); };
  }
  async function mandarSaldos() {
    if (!Object.keys(lerSaldoFila()).length || !enviaSaldo()) return null;
    /* Item novo primeiro, senão o banco não o conhece e o saldo dele fica de fora. */
    if (podeEditar() && faltaSalvar()) await enviarLista(true);
    const fila = lerSaldoFila(), itens = Object.values(fila);
    const r = await chamar('salvarSaldo', { auth: auth_(), aparelho: idAparelho(), itens });
    /* Só sai da fila o que não mudou de novo enquanto enviava. */
    const agora = lerSaldoFila();
    for (const k in fila) if (JSON.stringify(agora[k]) === JSON.stringify(fila[k])) delete agora[k];
    localStorage.setItem(KSALDO, JSON.stringify(agora));
    return r;
  }
  const recusaSaldo = e => /desconhecido/i.test(e.message) ? 'O script do Google ainda não está atualizado.' : e.message;
  async function enviarSaldoAgora() {
    try {
      const r = await mandarSaldos();
      if (!r) return;
      await sincronizarLista();
      if (r.fora) alert(r.fora + (r.fora === 1 ? ' item novo não foi enviado' : ' itens novos não foram enviados') + ' aos outros aparelhos: o administrador precisa importar a planilha no computador dele.');
    } catch (e) { if (!e.semRede) alert('O saldo não foi enviado aos outros aparelhos. ' + recusaSaldo(e)); }
  }
  /* Computador: libera (ou cancela) "Conferir apartamentos" nos celulares para hoje. Vai junto com a lista de itens. */
  async function liberarApartamentos(nomeArq, liberar) {
    const m = estado.motel && estado.motel[nomeArq];
    if (!m) throw new Error('Esta empresa não tem apartamentos cadastrados (Cadastros › Apartamentos).');
    if (!podeEnviar() || soRecebe()) throw new Error('Só o computador do administrador pode liberar os apartamentos.');
    const antes = m.liberado || '';
    m.liberado = liberar ? hoje() : '';
    salvar();
    try { await enviarLista(infoLista().origem === true); }
    catch (e) { m.liberado = antes; salvar(); throw e; }
  }
  let saldoEmDia = false;
  /* Dia e hora do saldo que este aparelho tem para o grupo, para comparar com o que chega. */
  const lerSaldoInfo = () => { try { return JSON.parse(localStorage.getItem(KSALDOEM + '-info')) || {}; } catch (e) { return {}; } };
  const marcaDaqui = (k, m, info) => m[k] ? m[k] + (info[k] && info[k].dia === m[k] ? info[k].hora || '' : '') : '';
  const daMarca = i => i.saldoEm && /^\d{4}-\d{2}-\d{2}$/.test(i.saldoEm.dia) ? i.saldoEm.dia + String(i.saldoEm.hora || '') : '';
  /* `base` = a lista como este computador a viu pela última vez, no banco. O que está diferente dela foi mudado aqui
     e ainda não foi salvo para todos. */
  const lerBase = () => { try { return JSON.parse(infoLista().base) || null; } catch (e) { return null; } };
  const guardarBase = l => gravarInfo({ base: C.soCadastro(l) });
  const faltaSalvar = () => { const b = infoLista().base; return !!b && b !== C.soCadastro(C.listaItens(estado)); };
  /* Lista nova do banco. Mudança feita aqui e ainda não salva é juntada à nova, nunca apagada por ela. */
  function receberLista(r) {
    if (!r.lista) return false;
    const base = podeEditar() ? lerBase() : null, minha = C.listaItens(estado);
    const puro = C.aplicarLista(estado, r.lista), nova = base && C.soCadastro(base) !== C.soCadastro(minha) ? C.juntarListas(base, minha, r.lista) : null;
    estado = nova ? C.aplicarLista(estado, nova) : puro;
    R.porque('Saiu com a lista de itens nova'); R.conferir(estado); carimbarItens(r.lista);
    gravarInfo({ versao: r.versao, formato: r.lista.saldo ? 2 : 1, saldoVisto: r.saldo ? r.saldo.seq : 0 });
    if (podeEditar()) {
      const vista = C.listaItens(puro);
      /* Lista gravada antes da 1.8.6, sem os inativos: os que estão aqui contam como mudança e sobem. */
      vista.empresas.forEach(e => { const de = r.lista.empresas.find(x => C.norm(x.nome) === C.norm(e.nome)); for (const k of ['desligados', 'excluidos', 'ajustes']) if (de && !Array.isArray(de[k])) e[k] = []; });
      guardarBase(vista);
    } else gravarInfo({ base: undefined }); // quem só recebe não tem o que salvar: a base velha virava aviso falso de mudança
    /* Desfazer agora voltaria também o que o outro computador mudou. */
    $('desfazer').hidden = true;
    return true;
  }
  /* Saldo informado em outro computador: a tela passa a dizer quando foi e por quem. */
  function carimbarItens(lista) {
    const m = saldoEm(), info = lerSaldoInfo();
    let mudou = false;
    for (const de of lista.empresas) {
      const daqui = estado.empresas.find(e => C.norm(e.nome) === C.norm(de.nome));
      if (daqui) for (const s of de.setores) for (const i of s.itens) {
        const quando = daMarca(i), k = chaveGrupo(daqui.id, C.localItem(i), C.nomeArq(s.nome));
        if (!quando || !Number.isFinite(i.sys) || marcaDaqui(k, m, info) >= quando) continue;
        m[k] = i.saldoEm.dia; info[k] = { dia: i.saldoEm.dia, hora: String(i.saldoEm.hora || ''), por: String(i.saldoEm.por || '') }; mudou = true;
      }
    }
    if (mudou) try { localStorage.setItem(KSALDOEM, JSON.stringify(m)); localStorage.setItem(KSALDOEM + '-info', JSON.stringify(info)); } catch (e) { /* só afeta o que a tela diz */ }
  }
  /* Salva o cadastro para todos. O banco só aceita de quem já viu a versão atual: se outro computador salvou antes,
     traz a dele, junta e tenta de novo. */
  let salvandoCad = null;
  function enviarLista(auto) {
    if (!salvandoCad) salvandoCad = salvarParaTodos(auto).finally(() => {
      salvandoCad = null; situacaoCad();
      /* Configurações também diz se falta salvar, e ficava com o texto de antes do envio. */
      if (window.PC && window.PC.pagina() === 'config') window.PC.depois();
    });
    situacaoCad();
    return salvandoCad;
  }
  async function salvarParaTodos(auto) {
    for (let vez = 0; vez < 4; vez++) {
      const info = infoLista(), nova = await chamar('lista', { versao: info.base ? info.versao || '' : '' });
      if (nova.lista && nova.versao && (nova.versao !== info.versao || !info.base)) {
        if (digitando()) throw new Error('Termine de digitar a quantidade e tente de novo.');
        receberLista(nova); salvar(); tudo();
      }
      const lista = C.listaItens(estado), tinha = faltaSalvar();
      const r = await chamar('salvarLista', { auth: auth_(), aparelho: idAparelho(), auto, lista, vista: infoLista().versao || '', saldoVisto: infoLista().saldoVisto || 0 });
      if (r.conflito) continue;
      if (r.assumida) { gravarInfo({ origem: true, semDono: false, versao: r.versao, foraDoBanco: r.fora || [], quando: new Date().toISOString() }); guardarBase(lista); if (tinha) salvoParaTodos(r.fora || []); }
      else gravarInfo({ origem: false });
      avisos();
      return r;
    }
    throw new Error('Outro computador está salvando ao mesmo tempo. O app tenta de novo sozinho.');
  }
  /* O aviso pequeno, no lugar da faixa: some sozinho. Com o Desfazer na tela, vai nele. */
  function salvoParaTodos(fora) {
    if (toque()) return;
    if (fora.length) return alert('Salvo para todos, menos a empresa ' + fora.join(', ') + ': ela ainda não existe no banco e ficou só neste computador.');
    const t = $('desfTxt'), aberto = !$('desfazer').hidden;
    if (aberto) { if (!t.textContent.startsWith('✓')) t.textContent = '✓ ' + t.textContent.replace(/\.$/, '') + ' e salvo para todos.'; return; }
    oferecerDesfazer('✓ Salvo para todos.', null);
  }
  const situacaoCad = () => { const s = document.getElementById('cadSit'); if (s) pintarSituacao(s); };
  function pintarSituacao(s) {
    const falta = faltaSalvar();
    s.className = falta && !salvandoCad ? 'falta' : '';
    s.textContent = salvandoCad && falta ? 'Salvando…' : falta ? '↑ Falta enviar' : '✓ Salvo para todos';
    s.title = falta && !salvandoCad ? 'A mudança está guardada neste computador e vai sozinha quando a internet voltar.' : '';
  }
  /* Digitação ainda não somada: não mexe na tela agora. */
  const digitando = () => [...document.querySelectorAll('.it .valor')].some(i => i.value.trim());
  /* Janela aberta ou campo do Cadastros em uso: a lista nova espera, para não apagar o que a pessoa está escrevendo. */
  const editandoCadastro = () => podeEditar() && (!!document.querySelector('dialog[open]') || !!(document.activeElement && document.activeElement.matches('#pc input,#pc textarea') && document.activeElement.value));
  let sincLista = null, avisouAcesso = false;
  /* O passe do banco caiu: diz na tela, porque nada chega nem sai até a pessoa entrar de novo. */
  function semAcesso(sim) {
    if (sim && !identificado()) return;
    if (sim) aviso('Sem acesso ao banco: a tela pode estar desatualizada. Saia e entre de novo no app.');
    else if (avisouAcesso) aviso('');
    avisouAcesso = sim;
  }
  function sincronizarLista() {
    relerSeMudou();
    if (!sincLista) sincLista = (async () => {
      const cfg = servidor();
      saldoEmDia = false;
      if (!cfg || bloqueado) return;
      /* formato 2 = lista com saldo; quem tem a antiga busca de novo. */
      await mandarSaldos().catch(() => { /* fica na fila */ });
      let info = infoLista();
      /* Vindo da 1.8.5: o computador que mandava a lista já sabe qual foi a última; os outros buscam de novo. */
      if (!info.base && podeEditar() && info.origem === true && info.enviado) try { guardarBase(JSON.parse(info.enviado)); } catch (e) { /* busca inteira */ }
      if (info.enviado) gravarInfo({ enviado: undefined });
      info = infoLista();
      const mesmo = info.url === cfg.url && info.formato !== 1 && (!!info.base || !podeEditar());
      const r = await chamar('lista', { versao: mesmo ? info.versao : '', saldoVisto: mesmo ? info.saldoVisto || 0 : 0 });
      gravarInfo({ url: cfg.url });
      if (r.conferencias) {
        const mudouConf = JSON.stringify(r.conferencias) !== JSON.stringify(infoLista().conferencias || []);
        gravarInfo({ conferencias: r.conferencias });
        /* Etapa 7: conferência criada, concluída ou excluída em qualquer
           aparelho aparece aqui em até 20 segundos. Quando muda alguma
           coisa, a lista inteira é recopiada já, sem esperar os 10 minutos. */
        if (mudouConf) confEm = 0;
        if (mudouConf) setTimeout(() => { if (!digitando()) avisos(); mostrarRecebidas(); });
      }
      if (!r.versao) return;
      const daqui = r.origem === idAparelho();
      gravarInfo({ origem: daqui, semDono: false });
      /* Número digitado e ainda não gravado: tenta depois. O horário do saldo só muda quando ele é aplicado. */
      if (digitando() || editandoCadastro()) return;
      gravarInfo({ quando: r.quando || '' });
      let mudou = false;
      if (receberLista(r)) mudou = true;
      if (carimbarImportado(r.saldoEm)) mudou = true;
      /* Recontagem nova: apaga a contagem anterior dos itens pedidos, uma vez só. */
      /* Sem o campo na resposta, a leitura dos pedidos falhou: não é "nenhum pedido". Tratar como vazio
         fazia o mesmo pedido parecer novo na volta seguinte e apagava o que já tinha sido recontado. */
      const antes = infoLista().recontagens || {}, agoraPedidos = r.recontagens || antes;
      for (const nome in agoraPedidos) {
        const novos = K.novosPedidos(antes[nome], agoraPedidos[nome]);
        /* No computador que salvou a lista por último a contagem fica, como sempre foi. */
        if (!daqui && novos.length && K.limparParaRecontar(estado, nome, novos)) { mudou = true; R.porque('Limpo por pedido de recontagem'); }
      }
      gravarInfo({ recontagens: agoraPedidos });
      saldoEmDia = true;
      if (mudou) { salvar(); tudo(); salvar(); } else avisos();
      setTimeout(mostrarRecebidas);
      if (podeEditar() && faltaSalvar()) await enviarLista(true); else situacaoCad();
    })().then(() => { semAcesso(false); mandarOrdem(); }).catch(e => { semAcesso(!!(e && e.semPasse)); /* sem internet ou script antigo: tenta de novo depois */ })
      .then(espelharCadastro).then(conferenciasCompletas).then(configDoBanco).then(permissoesDoBanco)
      .finally(() => { sincLista = null; });
    return sincLista;
  }
  /* A configuração deste aparelho vem do banco (virada.js): assim o
     administrador liga e desliga as partes de qualquer celular sem precisar
     mandar um link novo. O aparelho também se anuncia, para aparecer na
     lista de Configurações. Nunca atrapalha: erro aqui é silêncio. */
  async function configDoBanco() {
    if (!window.Virada || !window.Virada.manterConfig || !SB.passe()) return;
    try { await window.Virada.manterConfig(idAparelho(), rotuloVersao(VERSAO)); } catch (e) { /* fica como está */ }
  }
  /* Permissões e empresas mudadas pelo administrador valem aqui sem fechar o app (24/12/2026): antes só chegavam ao
     abrir ou ao voltar para ele. Espera quem está digitando ou com uma janela aberta; nesse caso vai na próxima volta. */
  const DA_EQUIPE = ['usuarios', 'admin', 'logins', 'definida', 'permissoes', 'visiveis'];
  async function permissoesDoBanco() {
    const ocupado = () => digitando() || !!document.querySelector('dialog[open]');
    if (!pessoasNoBanco() || !SB.passe() || !identificado() || ocupado()) return;
    let r;
    try { r = await chamar('usuarios'); } catch (e) { return; }
    /* As chaves de um objeto mudam de ordem conforme a edição; em ordem fixa, só difere o que mudou de verdade. */
    const fixo = v => JSON.stringify(v && !Array.isArray(v) && typeof v === 'object' ? Object.keys(v).sort().map(k => [k, [].concat(v[k]).slice().sort()]) : Array.isArray(v) ? v.slice().sort() : v);
    if (ocupado() || DA_EQUIPE.every(k => fixo(r[k]) === fixo(estado[k]))) return;
    const nome = estado.usuario, minhas_ = () => fixo((estado.visiveis || {})[nome] || []), antes = minhas_();
    aplicarUsuarios(r);
    /* Empresa liberada agora pode nem estar neste aparelho: pede a lista inteira de novo. */
    if (minhas_() !== antes) gravarInfo({ versao: '' });
    if (window.PC && window.PC.desk()) window.PC.depois();
  }

  /* Mantém o cadastro e o saldo do banco em dia, no computador do
     administrador, depois que a lista chega. Em segundo plano e sem
     reclamar: o Google continua sendo a verdade. No máximo de hora em hora,
     para não fazer viagem à toa. */
  let cadastroEm = 0;
  async function espelharCadastro() {
    if (toque() || !souAdmin() || !window.Banco || !SB.gravaContagens() || !SB.passe()) return;
    /* Sem o saldo mais novo, copiar para o banco apagaria o que chegou nele. */
    if (!saldoEmDia || Date.now() - cadastroEm < 3600000) return;
    cadastroEm = Date.now();
    try { await window.Banco.espelharLista(); } catch (e) { cadastroEm = 0; }
  }
  /* Etapa 7: as conferências no banco. Quem copia é só o computador do
     administrador. A lista INTEIRA (com o histórico) vem de um pedido ao
     Google de 10 em 10 minutos, e já quando alguma conferência muda (o
     sincronismo de 20 em 20 segundos avisa). Gravar continua sendo no
     Google: é ele que dá o número da conferência. */
  let confEm = 0;
  async function conferenciasCompletas() {
    if (toque() || !souAdmin() || !window.Banco || !SB.gravaContagens() || !SB.passe()) return;
    /* Depois da virada (22/12/2026) a conferência nasce, é concluída e é
       excluída no banco, e a planilha do Google parou naquele dia. Copiar a
       lista dela por cima desfaria no banco o que foi feito aqui: uma
       conferência concluída hoje voltaria a ficar aberta. */
    try { if (window.Virada && window.Virada.cuidaDe('criarConferencia')) return; } catch (e) { /* segue copiando */ }
    if (Date.now() - confEm < 600000) return;
    confEm = Date.now();
    try {
      const r = await chamar('conferencias', { auth: auth_() });
      const x = await window.Banco.espelharConferencias(r.conferencias, true);
      if (!x || !x.gravadas) confEm = 0;
    } catch (e) { confEm = 0; }
  }
  /* O saldo guardado das conferências de até 22/12 que só o Google tem vem para o banco uma vez, pelo computador do
     administrador. Sem resposta, tenta de novo dali a uma hora. */
  const KSALDOS = KEY + '-saldos-antigos';
  let saldosEm = 0;
  async function saldosAntigos() {
    const s = servidor();
    if (toque() || !souAdmin() || !s || !s.url || !SB.gravaContagens() || !SB.passe() || !window.Virada || !window.Virada.cuidaDe('saldosGuardados')) return;
    if (localStorage.getItem(KSALDOS) || Date.now() - saldosEm < 3600000) return;
    saldosEm = Date.now();
    try {
      const r = await window.Virada.copiarSaldosAntigos(async (empresa, datas) => (await chamarGoogle('saldosGuardados', { auth: auth_(), empresa, datas })).saldos || {});
      if (!r.erros.length) localStorage.setItem(KSALDOS, JSON.stringify(Object.assign({ quando: new Date().toISOString() }, r)));
    } catch (e) { /* tenta de novo mais tarde */ }
  }
  /* Etapa 6: a lista de itens vinda do banco, pedida AO MESMO TEMPO que a do
     Google. A que chegar primeiro enche a tela; o Google continua chegando
     atrás e corrige qualquer diferença. Em qualquer dúvida (banco mudo,
     versão misturada, menos itens do que este aparelho já tem), o banco.js
     devolve nada e fica valendo o Google. O computador que é a ORIGEM da
     lista não lê: quem monta é ele. */
  async function listaDoBanco() {
    if (!window.Banco || !identificado() || !SB.passe()) return;
    const c = SB.cfg();
    if (!c || !c.lerLista) return;
    if (podeEditar() || digitando()) return;
    let r = null;
    try { r = await window.Banco.lerLista(infoLista().versao || ''); } catch (e) { return; }
    if (!r || r.mesma || !r.lista) return;
    let novo = null;
    try { novo = C.aplicarLista(estado, r.lista); } catch (e) { return; }
    /* Entre o pedido e a resposta alguém pode ter começado a digitar, ou este
       aparelho pode ter virado a origem da lista. */
    if (!novo || digitando() || podeEditar()) return;
    estado = novo; R.porque('Saiu com a lista de itens nova');
    gravarInfo({ versao: r.versao, formato: 2 });
    salvar(); tudo(); salvar();
  }
  agendarLista = () => {
    clearTimeout(esperaLista);
    esperaLista = setTimeout(() => {
      if (podeEditar() && faltaSalvar()) enviarLista(true).catch(() => { /* vai na próxima volta, a cada 20 segundos */ });
    }, 1200);
    situacaoCad();
  };
  $('mLista').onclick = async () => {
    if (!souAdmin() || !servidor()) return;
    $('dMenu').close();
    const n = C.contarItens(C.listaItens(estado));
    if (!n) return alert('Este aparelho não tem itens para enviar.');
    if (!confirm('Enviar a lista deste aparelho (' + n + ' itens, com o saldo do sistema)? O que foi mudado aqui passa a valer para todos os aparelhos.')) return;
    try {
      await enviarLista(false);
      alert('Lista enviada. Os outros aparelhos recebem ao abrir o app com internet. As próximas mudanças feitas aqui vão sozinhas.');
    } catch (e) { alert('Não foi possível enviar a lista. ' + e.message); }
  };

  /* Conexão com o Google */
  function abrirServidor() {
    const c = servidor();
    $('sUrl').value = c ? c.url : ''; const ligado = !!(c && c.url); $('sChave').value = c ? c.chave : '';
    $('sEstado').textContent = ligado ? 'Este aparelho está conectado.' : 'Informe o endereço do script e a chave de acesso.';
    $('sSair').hidden = !ligado; $('sMsg').textContent = '';
    $('dServ').showModal();
  }
  /* Devolve false se a pessoa desistir; lança erro se não der para conectar. */
  async function conectar(cfg) {
    let r = await chamar('usuarios', {}, cfg);
    /* Pessoas no banco: o Google só serve às planilhas, e a lista de usuários dele não entra mais aqui. */
    if (pessoasNoBanco()) {
      localStorage.setItem(KSERV, JSON.stringify(cfg)); $('dServ').close(); cabecalho();
      alert('Pronto. Este computador já pode gravar nas planilhas do Google.');
      return true;
    }
    if (!r.usuarios.length) {
      if (!estado.admin) throw new Error('O servidor ainda está vazio. Conecte primeiro o aparelho do administrador (Menu → Definir-me como administrador).');
      if (!confirm('Enviar os usuários deste aparelho para o Google? “' + estado.admin + '” será o administrador de todos.')) return false;
      r = await chamar('iniciar', { usuarios: estado.usuarios, pins: estado.pins, sais: estado.sais, admin: estado.admin, recuperacao: estado.recuperacao,
        logins: logins(), definida: estado.definida }, cfg);
    } else if (!semUsuarios()) {
      const soAqui = servidor() ? [] : estado.usuarios.filter(n => !r.usuarios.some(u => C.norm(u) === C.norm(n)));
      if (!confirm('Os usuários deste aparelho serão substituídos pelos do Google.' +
        (soAqui.length ? ' Só existem aqui: ' + soAqui.join(', ') + '. O administrador precisará cadastrá-los.' : '') + ' Continuar?')) return false;
    }
    localStorage.setItem(KSERV, JSON.stringify(cfg));
    aplicarUsuarios(r);
    $('dServ').close();
    if ($('dUser').open) mostrar('entrar'); else if (!identificado()) pedirUsuario();
    await sincronizarLista();
    alert(souAdmin() ? 'Aparelho conectado. Para conectar os outros: Configurações → Conectar um aparelho.' : 'Aparelho conectado.');
    enviarFila();
    return true;
  }
  $('sForm').onsubmit = async e => {
    e.preventDefault();
    const cfg = { url: $('sUrl').value.trim(), chave: $('sChave').value.trim() };
    const erro = t => { $('sMsg').textContent = t; };
    if (!C.enderecoValido(cfg.url)) return erro('O endereço deve começar com https://script.google.com/ e terminar com /exec.');
    if (!cfg.chave) return erro('Informe a chave de acesso.');
    erro('Conectando…');
    try { if (!await conectar(cfg)) erro(''); } catch (ex) { erro(ex.message); }
  };
  /* Link de conexão: o endereço e a chave vão depois do "#", que não é enviado ao GitHub. */
  $('mLink').onclick = async () => {
    const c = servidor();
    $('dMenu').close();
    if (!c) { abrirServidor(); $('sMsg').textContent = 'Para enviar o link, primeiro conecte este aparelho: informe o endereço e a chave.'; return; }
    /* Etapa 6: se este computador já está no Supabase, o link leva junto o
       endereço e a chave publicável, para ninguém digitar chave em celular. */
    const url = C.linkConexao(location.origin + location.pathname, c, SB.cfg());
    janelaConectar(url);
  };
  /* Conectar um aparelho: código para a câmera, link para copiar e os envios. O código é desenhado aqui mesmo (qr.js):
     o link leva a chave e não pode passar por site nenhum. */
  const ICONE_C = { copiar: 'M9 9h11v11H9zM5 15H4V4h11v1', zap: 'M4 20l1.3-4A8 8 0 1 1 8 18.8zM9 9c0 3 3 6 6 6l1-1.6-2-1-1 .8c-1-.5-1.700-1.200-2.200-2.200l.8-1-1-2z', email: 'M3 5h18v14H3zM3 7l9 6 9-6', sms: 'M4 5h16v11H9l-5 4z', mais: 'M18 7.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM6 14.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM18 21.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM8.200 10.800l7.600-4.500M8.200 13.200l7.600 4.500' };
  const icC = k => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + ICONE_C[k] + '"/></svg>';
  function janelaConectar(url) {
    const d = el('dialog', 'dConectar'); d.dataset.icone = 'elo';
    const titulo = 'Conectar a Conferência de Estoque', texto = titulo + ': ' + url;
    d.append(el('h3', '', 'Conectar um aparelho'));
    try {
      const q = window.qrcode(0, 'L'); q.addData(url, 'Byte'); q.make();
      const n = q.getModuleCount(), m = 4; let p = '';
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) { const x0 = x; while (x + 1 < n && q.isDark(y, x + 1)) x++; p += 'M' + (x0 + m) + ' ' + (y + m) + 'h' + (x - x0 + 1) + 'v1H' + (x0 + m) + 'z'; }
      const cx = el('div', 'qrC');
      cx.innerHTML = '<svg viewBox="0 0 ' + (n + 2 * m) + ' ' + (n + 2 * m) + '" role="img" aria-label="Código para a câmera do outro aparelho" shape-rendering="crispEdges"><path d="' + p + '"/></svg>';
      d.append(el('p', 'guiaC', 'No outro aparelho, abra a câmera e aponte para o código.'), cx, el('p', 'ouC', 'ou envie o link'));
    } catch (e) { /* sem o código, o link continua servindo */ }
    const campo = el('input'); campo.readOnly = true; campo.value = url; campo.setAttribute('aria-label', 'Link de conexão'); campo.onfocus = () => campo.select();
    const bC = el('button', 'p'); bC.type = 'button';
    const rotulo = t => { bC.innerHTML = icC('copiar'); bC.append(el('span', '', t)); };
    rotulo('Copiar');
    bC.onclick = async () => {
      try { await navigator.clipboard.writeText(url); } catch (e) { campo.focus(); campo.select(); if (!document.execCommand('copy')) return rotulo('Copie à mão'); }
      rotulo('Copiado ✓'); setTimeout(() => rotulo('Copiar'), 2500);
    };
    const lk = el('div', 'linkC'); lk.append(campo, bC); d.append(lk);
    /* Tablet com tela de computador também é aparelho de mão: olha o toque, não o tamanho. */
    const mao = navigator.maxTouchPoints > 1 && !/Windows/.test(navigator.userAgent), t = encodeURIComponent(texto);
    const envios = [['zap', 'WhatsApp', () => mao ? location.href = 'whatsapp://send?text=' + t : window.open('https://web.whatsapp.com/send?text=' + t, '_blank', 'noopener')],
      ['email', 'E-mail', () => { location.href = 'mailto:?subject=' + encodeURIComponent(titulo) + '&body=' + t; }]];
    if (mao) envios.push(['sms', 'Mensagem', () => { location.href = 'sms:?body=' + t; }]);
    if (mao && navigator.share) envios.push(['mais', 'Mais', () => navigator.share({ title: titulo, url }).catch(() => { /* desistiu */ })]);
    const cx = el('div', 'enviosC');
    for (const [k, nome, fn] of envios) { const b = el('button', 'envC ' + k), i = el('span'); b.type = 'button'; i.innerHTML = icC(k); b.append(i, document.createTextNode(nome)); b.onclick = fn; cx.append(b); }
    d.append(cx, el('p', 'avisoC', 'Leva a chave de acesso. Mostre só para quem vai usar.'));
    document.body.append(d); d.addEventListener('close', () => d.remove()); d.showModal();
  }
  async function abrirLink() {
    if (!location.hash.startsWith('#conectar=')) return;
    const cfg = C.lerLink(location.hash);
    history.replaceState(null, '', location.pathname + location.search); // tira a chave da barra de endereço
    if (!cfg) return alert('Link de conexão inválido. Peça outro ao administrador.');
    const atual = servidor(), comPessoas = !!cfg.supa && (cfg.supa.virada || []).includes('pessoas');
    /* Pessoas no banco: não há lista a buscar no Google. O endereço dele só é guardado, para as planilhas. */
    if (comPessoas) {
      if (await ligarBancoDoLink(cfg.supa, true) && cfg.url) localStorage.setItem(KSERV, JSON.stringify({ url: cfg.url, chave: cfg.chave }));
      cabecalho();
      return;
    }
    /* Já conectado ao mesmo Google: o que o link pode trazer de novo é o banco. */
    if (atual && atual.url === cfg.url && atual.chave === cfg.chave) return ligarBancoDoLink(cfg.supa, true);
    if (atual && lerFila().length) return alert('Há contagens pendentes. Envie-as antes de abrir o link de novo.');
    if (!confirm(atual ? 'ATENÇÃO: este aparelho já está conectado, com outro endereço ou chave. Trocar? Só aceite se o link veio do seu administrador.'
      : 'Conectar este aparelho ao Google? Só aceite se o link veio do seu administrador.')) return;
    try { await conectar(cfg); }
    catch (e) { return alert('Não foi possível conectar. ' + (e.semRede ? 'Verifique a internet e abra o link de novo.' : e.message)); }
    await ligarBancoDoLink(cfg.supa, false);
  }
  /* Etapa 6: o link traz também o endereço e a chave do banco. Aqui a pessoa
     decide — e, dizendo sim, este aparelho passa a entrar pelo Supabase e a
     ler a lista do banco. Tudo volta atrás por uma chavinha em Configurações. */
  async function ligarBancoDoLink(supa, soBanco) {
    const c = SB.cfg() || {};
    const temAVirada = !supa || (supa.virada || []).every(g => (c.virada || []).indexOf(g) >= 0);
    const jaEstá = supa && c.url === supa.url && c.chave === supa.chave && c.login && c.lerLista && (!supa.contagem || c.contagem) && temAVirada;
    const comPessoas = !!supa && (supa.virada || []).includes('pessoas');
    if (!supa || jaEstá) { if (soBanco) alert('Este aparelho já está conectado.'); return !!supa; }
    if (lerFila().length) return alert('Há contagens pendentes. Envie-as antes de ligar este aparelho ao banco.');
    if (!confirm(comPessoas ? 'Conectar este aparelho? Só aceite se o link veio do seu administrador.\n\nNa primeira entrada é preciso internet.' : 'Ligar este aparelho ao banco novo?\n\nA entrada passa a ser pelo banco, a lista de itens vem de lá (o app abre mais rápido) e a contagem finalizada passa a ser gravada também no banco, além do Google. ' +
      'Na PRIMEIRA entrada é preciso internet, e o administrador passa uma senha provisória.\n\nDá para desfazer em Configurações a qualquer momento.')) return;
    const antes = SB.cfg();
    /* A virada que o link traz entra junto: sem ela o aparelho continuaria
       pedindo tudo ao Google, que ja nao e mais quem guarda. */
    const viradaDoLink = [...new Set((supa.virada || []).concat(c.virada || []))];
    SB.gravarCfg(Object.assign({}, c, { url: supa.url, chave: supa.chave, login: true, lerLista: true,
      contagem: !!supa.contagem || !!c.contagem, virada: viradaDoLink, gravar: !!c.gravar || comPessoas }));
    try { await SB.testar(); }
    catch (e) {
      SB.gravarCfg(antes);
      return alert('Não consegui falar com o banco. ' + (e.semRede ? 'Verifique a internet e abra o link de novo.' : e.message) + ' Nada mudou neste aparelho.');
    }
    cabecalho();
    if (comPessoas) {
      /* Quem estava dentro entra de novo: agora é o banco que diz quem é quem. */
      alert('Pronto. Este aparelho está conectado. Entre com o seu login e a sua senha.');
      if (SB.passe()) return true;
      try { sessionStorage.removeItem(SESSAO); } catch (e) { /* sem sessão */ }
      cabecalho();
      if ($('dUser').open) mostrar('entrar'); else pedirUsuario();
      return true;
    }
    alert('Pronto. Este aparelho está ligado ao banco. Na próxima entrada use a senha provisória que o administrador passou e crie a sua senha — que tem de ser a mesma que você usa hoje.');
  }
  window.addEventListener('hashchange', abrirLink);
  $('sSair').onclick = () => {
    if (lerFila().length) return alert('Há contagens pendentes. Envie-as antes de desconectar.');
    if (!confirm('Desconectar este aparelho do Google?')) return;
    localStorage.removeItem(KSERV); $('dServ').close(); cabecalho();
  };
  $('uServ').onclick = abrirServidor;
  $('mServ').onclick = () => { $('dMenu').close(); abrirServidor(); };

  /* Conexão com o Supabase (Etapa 4 da mudança). A chave fica só neste aparelho:
     o repositório do app é público. Sem login ela não abre nada, porque todas as
     tabelas têm regra de acesso. A chavinha é deste aparelho, não da rede. */
  /* Os grupos da virada (virada.js): cada um é uma chavinha deste
     aparelho, e tirar a marca devolve aquele grupo ao Google na hora. */
  const GRUPOS_VIRADA = ['extras', 'conferencias', 'dia', 'agenda', 'tratamento', 'requisicoes', 'pessoas'];
  function abrirSupabase() {
    const c = SB.cfg() || {};
    $('sbUrl').value = c.url || ''; $('sbChave').value = c.chave || '';
    $('sbLigar').checked = !!c.login; $('sbGravar').checked = !!c.gravar; $('sbLerSaldo').checked = !!c.lerSaldo; $('sbLerLista').checked = !!c.lerLista; $('sbLerConf').checked = !!c.lerConf; $('sbContagem').checked = !!c.contagem;
    for (const g of GRUPOS_VIRADA) $('sbV' + g).checked = (c.virada || []).indexOf(g) >= 0;
    $('sbEstado').textContent = !c.url ? 'Informe o endereço do banco e a chave pública.'
      : c.login ? 'Este aparelho entra pelo Supabase.' : 'Conectado, com a chavinha desligada: a entrada é pelo Google.';
    if (c.url && c.gravar) $('sbEstado').textContent += ' As contagens recebidas também são copiadas para o banco.';
    $('sbSair').hidden = !c.url; $('sbMsg').textContent = '';
    /* Só o administrador manda nos outros aparelhos. */
    $('sbTodos').hidden = !(souAdmin() && c.url && SB.passe());
    if (!$('sbTodos').hidden) mostrarAparelhos();
    $('dSb').showModal();
  }
  /* A lista de aparelhos que se anunciaram, com o que cada um está usando. */
  async function mostrarAparelhos() {
    const alvo = $('sbAparelhosLista');
    /* Barrinha com brilho passando, em vez do texto parado. O nome acessível vai na
       própria barrinha, não no alvo: o alvo é reaproveitado para a lista pronta, e um
       aria-label nele faria o leitor de tela chamar a lista inteira de "Carregando". */
    const carregando = el('span', 'carregando');
    carregando.setAttribute('role', 'status');
    carregando.setAttribute('aria-label', 'Carregando');
    alvo.replaceChildren(carregando);
    let lista = null;
    try { lista = await window.Virada.listarAparelhos(); } catch (e) { lista = null; }
    if (!lista) return (alvo.textContent = 'Não consegui ler a lista de aparelhos agora.');
    if (!lista.length) return (alvo.textContent = 'Nenhum aparelho se anunciou ainda.');
    const quando = t => {
      const min = Math.round((Date.now() - Date.parse(t)) / 60000);
      return min < 2 ? 'agora' : min < 60 ? min + ' min' : min < 2880 ? Math.round(min / 60) + ' h' : Math.round(min / 1440) + ' dias';
    };
    alvo.replaceChildren(...lista.map(a => {
      const grupos = ((a.ajustes || {}).virada || []).length;
      const l = document.createElement('div');
      l.style.cssText = 'display:flex;justify-content:space-between;gap:10px;padding:4px 0;border-bottom:1px solid var(--bd);font-size:13px';
      l.append(Object.assign(document.createElement('span'), { textContent: (a.apelido || 'Aparelho') + ' · ' + (a.usuario_login || '—') }),
        Object.assign(document.createElement('span'), { textContent: (a.versao || '?') + ' · ' + (grupos ? 'banco' : 'Google') + ' · ' + quando(a.ultimo_acesso) }));
      return l;
    }));
  }
  $('sbAplicarTodos').onclick = async () => {
    const c = SB.cfg() || {};
    const ajustes = {};
    for (const k of window.Virada.DO_BANCO) ajustes[k] = k === 'virada' ? (c[k] || []) : !!c[k];
    if (!confirm('As chavinhas deste computador passam a valer para TODOS os aparelhos que entram no banco. Confirmar?')) return;
    $('sbTodosMsg').textContent = 'Salvando…';
    try {
      await window.Virada.salvarConfig(ajustes, estado.usuario || '', '*');
      $('sbTodosMsg').textContent = 'Pronto. Os aparelhos pegam esta configuração em até um minuto, sem link novo.';
    } catch (e) { $('sbTodosMsg').textContent = 'Não consegui salvar: ' + e.message; }
  };
  $('sbForm').onsubmit = async e => {
    e.preventDefault();
    const msg = t => { $('sbMsg').textContent = t; };
    const cfg = { url: $('sbUrl').value.trim().replace(/\/+$/, ''), chave: $('sbChave').value.trim(), login: $('sbLigar').checked, gravar: $('sbGravar').checked, lerSaldo: $('sbLerSaldo').checked, lerLista: $('sbLerLista').checked, lerConf: $('sbLerConf').checked, contagem: $('sbContagem').checked,
      virada: GRUPOS_VIRADA.filter(g => $('sbV' + g).checked) };
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(cfg.url)) return msg('O endereço deve ser https://….supabase.co, sem barra no fim.');
    if (!cfg.chave) return msg('Informe a chave pública.');
    if (cfg.login && lerFila().length) return msg('Há contagens pendentes. Envie-as antes de virar a chavinha.');
    const antes = SB.cfg();
    msg('Conferindo…');
    /* "Pessoas" só entra depois de conferida: antes disso, o sincronismo trocaria a lista do Google que ainda vai ser comparada. */
    const novaPessoas = cfg.virada.includes('pessoas') && !((antes || {}).virada || []).includes('pessoas');
    SB.gravarCfg(novaPessoas ? Object.assign({}, cfg, { virada: cfg.virada.filter(g => g !== 'pessoas') }) : cfg);
    try { await SB.testar(); }
    catch (ex) {
      SB.gravarCfg(antes);
      return msg(ex.semRede ? 'O Supabase não respondeu. Verifique a internet e o endereço.' : 'O Supabase recusou a chave. ' + ex.message);
    }
    if (novaPessoas) {
      const nao = await ligarPessoas(cfg);
      if (nao) { SB.gravarCfg(antes); return msg(nao); }
      SB.gravarCfg(cfg);
      $('dSb').close(); sincronizar();
      return alert('Pronto. As pessoas estão no banco.\n\nFalta agora, em menos de um minuto: abra esta tela de novo e toque em “Usar estas chavinhas em todos os aparelhos”. Sem isso, a configuração geral desliga esta parte sozinha.');
    }
    $('dSb').close();
    alert(cfg.login ? 'Pronto. Este aparelho passa a entrar pelo Supabase, com a mesma senha de hoje. Se o banco não responder, a entrada volta sozinha pelo Google.'
      : 'Pronto. A chavinha está desligada: este aparelho continua entrando pelo Google.');
  };
  /* Ligar "Pessoas" só com tudo pronto: a função no ar, o cadastro igual dos dois lados e ninguém esquecido.
     Devolve o motivo para não ligar, ou '' quando pode. */
  async function ligarPessoas(cfg) {
    if (!souAdmin() || !cfg.login || !SB.passe()) return 'Para levar as pessoas para o banco, entre como administrador pelo banco.';
    if (GRUPOS_VIRADA.some(g => !cfg.virada.includes(g)) || !cfg.gravar) return 'Ligue primeiro as outras partes: Pessoas é a última.';
    let x;
    try { x = await window.Virada.conferirPessoas(estado); }
    catch (e) { return 'O banco ainda não está pronto para as pessoas: ' + e.message; }
    if (x.fora.length) return 'Só existem no Google: ' + x.fora.join(', ') + '. Exclua quem não usa mais; os outros precisam entrar no banco antes.';
    const t = ['Levar usuários, senhas e permissões para o banco?'];
    if (x.semSenha.length) t.push('ATENÇÃO: ' + x.semSenha.join(', ') + ' ainda não criou a senha do banco. Vai precisar da senha provisória para entrar.');
    if (x.mudar.length) t.push('O cadastro do Google será copiado por cima do banco para: ' + x.mudar.map(m => m.nome).join(', ') + '.');
    if (x.sobram.length) t.push('Só existem no banco, e passam a aparecer aqui: ' + x.sobram.join(', ') + '.');
    t.push('Depois de ligar, gere um código de recuperação novo: o antigo deixa de valer.');
    if (!confirm(t.join('\n\n'))) return 'Nada mudou.';
    try { for (const m of x.mudar) await window.Virada.salvarPessoa(m); }
    catch (e) { return 'Não consegui copiar o cadastro: ' + e.message; }
    return '';
  }
  $('sbSair').onclick = async () => {
    if (!confirm('Desconectar este aparelho do Supabase? A entrada volta a ser só pelo Google.')) return;
    await SB.sair(); SB.gravarCfg(null); $('dSb').close(); cabecalho();
  };
  $('mSupa').onclick = () => { $('dMenu').close(); abrirSupabase(); };
  window.addEventListener('online', () => { enviarFila(); listaDoBanco(); sincronizar().then(sincronizarLista).then(() => receber(true)); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { enviarFila(); listaDoBanco(); sincronizar().then(sincronizarLista).then(() => receber(true)); } });
  setInterval(() => { if (lerFila().length && navigator.onLine) enviarFila(); }, 60000);
  /* Celular aberto: procura conferência nova ou recontagem de tempos em tempos. */
  setInterval(() => { if (toque() && document.visibilityState === 'visible' && navigator.onLine && identificado()) sincronizarLista(); }, 45000);

  /* Computador aberto: recebe sozinho o saldo e a lista novos. Não interrompe quem está digitando ou com janela aberta. */
  setInterval(() => {
    const a = document.activeElement, escrevendo = a && (a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.tagName === 'INPUT' && a.type !== 'checkbox');
    if (!toque() && document.visibilityState === 'visible' && navigator.onLine && identificado() && !escrevendo && !document.querySelector('dialog[open]')) sincronizarLista();
  }, 60000);

  /* O que a tela de conferência das contagens usa. */
  window.App = { sair, emp, estado: () => estado, salvar: () => salvar(), identificado, pedirUsuario, usuario: () => estado.usuario, servidor, idAparelho,
    abrirEmpresa: id => { estado.sel = { emp: id, set: '' }; salvar(); tudo(); salvar(); },
    podeTela, podeVerResultado: () => souAdmin() || !estado.admin,
    enviarPacote: async pacote => {
      localStorage.setItem(KFILA, JSON.stringify(lerFila().concat(pacote)));
      mostrarPendentes();
      contagemParaBanco(pacote);
      let erro = await enviarFila();
      if (!erro && lerFila().some(x => x.id === pacote.id)) erro = await enviarFila();
      return erro;
    },
    podeEnviar, enviarLista: auto => enviarLista(auto), liberarApartamentos, pintarTopo: () => pintarConf(), mandarSaldos: () => mandarSaldos(), gravarSaldo, colarItens, saldoEm, soRecebe, podeEditar, podeCadastrar, soInclui, pendente: faltaSalvar, pintarSituacao,
    saldoInfo: () => { try { return JSON.parse(localStorage.getItem(KSALDOEM + '-info')) || {}; } catch (e) { return {}; } },
    empresas: () => minhas(), chamar, souAdmin, pode, hoje, agora, baixar, avisos, auth: auth_, sincronizar: () => sincronizarLista(), infoLista, gravarInfo,
    apelido, renomearAparelho, backupEm, temAdmin: () => !!estado.admin, quantosUsuarios: () => (estado.usuarios || []).length };

  /* Menu */
  const fechar = () => $('dMenu').close();
  const pedir = (msg, atual) => (prompt(msg, atual || '') || '').trim();
  const gravar = () => { salvar(); tudo(); salvar(); };
  const mudou = () => { gravar(); fechar(); };
  /* No computador não há janela de menu: Cadastros e Configurações são telas. */
  $('bMenu').onclick = () => { if (window.PC && window.PC.desk()) return window.PC.pintar(); ajustarMenu(); $('dMenu').showModal(); };
  $('mNov').onclick = () => {
    /* Só o título de cada versão; o texto abre no toque. O título é o começo do texto, até os dois-pontos ou a primeira frase. */
    $('nLista').replaceChildren(...(window.NOVIDADES || []).map(([v, data, texto], i) => {
      const d = document.createElement('details'), s = document.createElement('summary'), n = document.createElement('b'), t = document.createElement('span'), p = document.createElement('p');
      const m = /^([^:.]{3,48}):\s+(.+)$/s.exec(texto);
      d.className = 'novJ'; d.open = i === 0;
      n.textContent = rotuloVersao(v); const resto = m ? m[2].charAt(0).toUpperCase() + m[2].slice(1) : texto;
      t.textContent = m ? m[1] : 'Melhorias'; const sub = document.createElement('small'); sub.textContent = resto; t.append(sub); p.textContent = data + ' · ' + resto;
      s.append(n, t); d.append(s, p); return d;
    }));
    fechar(); $('dNov').showModal(); $('dNov').scrollTop = 0;
  };

  /* Listas: a pessoa escolhe em qual setor ou empresa mexer, sem precisar abri-lo antes. */
  const zerarSetor = s => { R.porque('Grupo ou saldo zerado no computador'); if (estado.motivos) for (const i of s.itens) delete estado.motivos[i.id]; s.cont = {}; s.sys = {}; s.obs = {}; s.resp = ''; s.data = hoje(); };
  const avisoZerar = () => enviaSaldo() ? ' O saldo também sai dos outros aparelhos.' : '';
  const zerarEnviando = setores => { comSaldo(() => setores.forEach(zerarSetor))(); };
  const itensDe = n => n + (n === 1 ? ' item' : ' itens');
  const renomear = (alvo, msg) => { const n = pedir(msg, alvo.nome); if (n) alvo.nome = n; return !!n; };
  const TELAS = {
    setores: {
      titulo: () => 'Grupos', porEmpresa: true, porLocal: true, novo: '+ Novo grupo', txt: 'Excluir vale só para o setor escolhido. Renomear vale para todos.',
      criar: () => {
        const n = pedir('Nome do novo grupo (ele aparece no setor ' + loc() + ')'); if (!n) return false;
        if (emp().setores.some(s => C.norm(s.nome) === C.norm(n))) { alert('Esta empresa já tem o grupo “' + n + '”.'); return false; }
        const s = C.novoSetor(n); emp().setores.push(s); C.vincular(emp(), loc(), n, true); estado.sel.set = s.id; return true; },
      linhas: () => emp().setores.map(s => [s.nome + ' · ' + itensDe(s.itens.filter(i => C.localItem(i) === loc()).length), [
        ['Renomear', () => { const n = pedir('Novo nome do grupo', s.nome); if (n) C.renomearGrupo(emp(), s, n); return !!n; }],
        ['Excluir itens', () => {
          const l = loc(), n = s.itens.filter(i => C.localItem(i) === l).length;
          if (!n) { alert('O grupo “' + s.nome + '” não tem itens no setor ' + l + '.'); return false; }
          if (!confirm('Excluir ' + itensDe(n) + ' de “' + s.nome + '” do setor ' + l + ', com contagens e saldos?\n\nOs outros setores não mudam. Um backup é baixado antes.')) return false;
          baixar('backup_antes_de_excluir_' + hoje() + '.json', C.backup(estado), 'application/json');
          C.excluirGrupoNoLocal(emp(), s, l, true); return true; }, 'x'],
        ['Excluir grupo', () => {
          const l = loc(), n = s.itens.filter(i => C.localItem(i) === l).length;
          const noSetor = C.gruposNoLocal(emp(), l).includes(s), solto = !s.itens.length && C.locaisDe(emp()).every(x => x === l || !C.gruposNoLocal(emp(), x).includes(s));
          if (!noSetor && !solto) { alert('O grupo “' + s.nome + '” não está no setor ' + l + '. Escolha o setor no alto da tela.'); return false; }
          if (solto && emp().setores.length < 2) { alert('A empresa precisa de pelo menos um grupo.'); return false; }
          if (!confirm('Excluir o grupo “' + s.nome + '” do setor ' + l + (n ? ', com ' + itensDe(n) + ', contagens e saldos' : '') + '?\n\nOs outros setores não mudam.' + (n ? ' Um backup é baixado antes.' : ''))) return false;
          if (n) baixar('backup_antes_de_excluir_' + hoje() + '.json', C.backup(estado), 'application/json');
          C.excluirGrupoNoLocal(emp(), s, l, false); return true; }, 'x']]])
    },
    empresas: {
      titulo: () => 'Empresas', novo: '+ Nova empresa',
      criar: () => { const n = pedir('Nome da nova empresa'); if (!n) return false; const e = C.novaEmpresa(n, ['Geral']); C.vincular(e, C.ALMOX, 'Geral', true); estado.empresas.push(e); estado.sel = { emp: e.id, set: e.setores[0].id }; return true; },
      linhas: () => minhas().map(e => [e.nome, [
        ['Renomear', () => empresaNoBanco(e) ? (alert(SO_DEV), false) : renomear(e, 'Novo nome da empresa')],
        ['Excluir', () => {
          if (empresaNoBanco(e)) { alert(SO_DEV); return false; }
          if (estado.empresas.length < 2) { alert('É preciso manter pelo menos uma empresa.'); return false; }
          if (!confirm('Excluir a empresa “' + e.nome + '” com todos os grupos, setores e ' + itensDe(e.setores.reduce((n, s) => n + s.itens.length, 0)) + '?\n\nVale para todos os aparelhos. Um backup é baixado antes.')) return false;
          baixar('backup_antes_de_excluir_' + hoje() + '.json', C.backup(estado), 'application/json');
          estado.empresas = estado.empresas.filter(x => x !== e); return true; }, 'x']]])
    },
    nova: {
      titulo: () => 'Zerar um grupo', porEmpresa: true, txt: 'Escolha o grupo. Zera contagens, saldo e observações dele em todos os setores; os itens ficam.',
      linhas: () => emp().setores.map(s => [s.nome, [['Zerar', () => { if (!confirm('Zerar contagens, saldo e observações de “' + s.nome + '”?' + avisoZerar())) return false; zerarEnviando([s]); return true; }, 'x']]])
    },
    zerar: {
      titulo: () => 'Zerar saldos', txt: 'Escolha a empresa. Zera saldos, contagens e observações de todas as famílias dela. Um backup é baixado antes.',
      linhas: () => minhas().map(e => [e.nome, [['Zerar saldos', () => {
        if (!confirm('Zerar saldos, contagens e observações de TODAS as famílias de “' + e.nome + '”?' + avisoZerar())) return false;
        baixar('backup_antes_de_zerar_' + hoje() + '.json', C.backup(estado), 'application/json');
        zerarEnviando(e.setores); $('filtro').value = ''; return true; }, 'x']]])
    }
  };
  let tela = '';
  function mostrarLista() {
    const t = TELAS[tela];
    $('lTitulo').textContent = t.titulo();
    $('lTxt').textContent = t.txt || '';
    $('lOnde').hidden = !t.porEmpresa;
    $('lLocL').hidden = !t.porLocal;
    if (t.porEmpresa) onde('lEmp', t.porLocal ? 'lLoc' : null, null, mostrarLista);
    $('lNovo').hidden = !t.novo; $('lNovo').textContent = t.novo || '';
    $('lItens').replaceChildren(...t.linhas().map(([nome, acoes]) => {
      const lin = el('div', 'lin');
      lin.append(el('span', '', nome));
      for (const [rotulo, fazer, cls] of acoes) {
        const bt = el('button', cls || '', rotulo);
        bt.type = 'button';
        bt.onclick = () => { if (fazer()) { gravar(); mostrarLista(); } };
        lin.append(bt);
      }
      return lin;
    }));
  }
  const abrirTela = nome => { fechar(); tela = nome; mostrarLista(); $('dLista').showModal(); };
  $('mSetores').onclick = () => abrirTela('setores');

  /* Cadastros → Setores: os setores de cada empresa e os grupos que aparecem em cada um. */
  function telaDeSetores() {
    const e = emp(), l = loc(), padrao = l === C.ALMOX;
    opcoes($('stLoc'), C.locaisDe(e).map(x => [x, x]), l);
    $('stRen').disabled = $('stDel').disabled = padrao;
    $('stGrupos').replaceChildren(...e.setores.map(g => {
      const n = g.itens.filter(i => C.localItem(i) === l).length;
      const lin = el('label'), cx = el('input'), ligado = C.gruposNoLocal(e, l).includes(g);
      cx.type = 'checkbox'; cx.checked = ligado;
      cx.onchange = () => {
        /* Com produtos, só desmarca depois de decidir o que fazer com eles. */
        if (n && !cx.checked) { cx.checked = true; return tirarGrupo(g, l, n); }
        C.vincular(e, l, g.nome, cx.checked); gravar(); telaDeSetores();
      };
      lin.append(cx, el('span', '', g.nome), el('small', '', n ? n + (n === 1 ? ' produto' : ' produtos') : ligado ? 'marcado por você' : 'sem produtos'));
      return lin;
    }));
  }
  let tirando = null;
  function tirarGrupo(g, l, n) {
    const outros = C.locaisDe(emp()).filter(x => x !== l);
    tirando = { g, l, n };
    $('tiT').textContent = 'Tirar “' + g.nome + '” de ' + l;
    $('tiTxt').textContent = n === 1 ? 'Há 1 produto deste grupo no setor. O que fazer com ele?' : 'Há ' + n + ' produtos deste grupo no setor. O que fazer com eles?';
    $('tiMoverBox').hidden = !outros.length;
    opcoes($('tiDest'), outros.map(x => [x, x]), outros[0] || '');
    $('dTirar').showModal();
  }
  const produtos = n => n + (n === 1 ? ' produto' : ' produtos');
  $('tiMover').onclick = () => {
    const { g, l } = tirando, para = $('tiDest').value, r = C.moverGrupoDeSetor(emp(), g, l, para);
    $('dTirar').close(); gravar(); telaDeSetores();
    alert(produtos(r.movidos) + (r.movidos === 1 ? ' movido' : ' movidos') + ' para ' + para + '.' +
      bloco('Já existem em ' + para + ' e continuaram em ' + l, r.conflitos));
  };
  $('tiDes').onclick = () => {
    const { g, l, n } = tirando;
    if (!confirm('Desativar ' + produtos(n) + ' de “' + g.nome + '” em ' + l + '?')) return;
    C.desativarGrupoNoLocal(emp(), g, l);
    $('dTirar').close(); gravar(); telaDeSetores();
  };
  const tentar = fazer => { try { fazer(); } catch (e) { alert(e.message); return; } gravar(); telaDeSetores(); };
  $('mLocais').onclick = () => { fechar(); onde('stEmp', null, null, telaDeSetores); telaDeSetores(); $('dSetores').showModal(); };
  $('stLoc').onchange = () => { irPara(emp().id, $('stLoc').value); telaDeSetores(); };
  $('stNovo').onclick = () => { const n = pedir('Nome do novo setor (ex.: Cozinha, Bar da piscina, PDV)'); if (n) tentar(() => { estado.sel.loc = C.criarLocal(emp(), n); }); };
  $('stRen').onclick = () => { const n = pedir('Novo nome do setor', loc()); if (n && n !== loc()) tentar(() => { C.renomearLocal(emp(), loc(), n); estado.sel.loc = n.replace(/\s+/g, ' ').trim(); }); };
  $('stDel').onclick = () => { if (confirm('Excluir o setor “' + loc() + '” da empresa “' + emp().nome + '”?')) tentar(() => { C.excluirLocal(emp(), loc()); estado.sel.loc = C.ALMOX; }); };
  $('sVoltar').onclick = () => { $('dSetores').close(); $('bMenu').onclick(); };

  /* Cadastros → Itens: editar, desligar e reativar. */
  /* Unidade escolhida numa lista: as que já existem no cadastro e "Outra…". */
  function unidades(s, valor) {
    const v = String(valor || '').toUpperCase();
    const l = new Set(['UN', 'KG', 'CX', 'PCT', 'L', 'FD', 'GF', 'DS'].concat(estado.empresas.flatMap(e => e.setores.flatMap(x => x.itens.map(i => (i.un || '').toUpperCase())))).filter(Boolean));
    if (v) l.add(v);
    opcoes(s, [['', 'Sem unidade'], ...[...l].sort().map(x => [x, x]), ['+', 'Outra…']], v);
    let antes = v;
    s.onchange = () => {
      if (s.value !== '+') { antes = s.value; return; }
      const n = String(prompt('Nova unidade (ex.: UN, KG, CX)') || '').trim().toUpperCase().slice(0, 6);
      unidades(s, n && C.numSistema(n) === null ? n : antes);
    };
  }
  let itemAberto = '';
  const semAcento = C.norm;
  function listaDeItens() {
    const e = emp(), q = semAcento($('iQ').value);
    const locais = C.locaisDe(e);
    opcoes($('iLocal'), [['', 'Todos'], ...locais.map(c => [c, c])], locais.includes($('iLocal').value) ? $('iLocal').value : '');
    const local = $('iLocal').value;
    const grupos = (local ? C.gruposNoLocal(e, local) : e.setores).map(s => s.nome);
    opcoes($('iGrupo'), [['', 'Todos'], ...grupos.map(g => [g, g])], grupos.includes($('iGrupo').value) ? $('iGrupo').value : '');
    const grupo = $('iGrupo').value;
    const serve = (i, g) => (!q || semAcento(i.nome + ' ' + i.cod).includes(q)) && (!local || C.localItem(i) === local) && (!grupo || g === grupo);
    const fora = (e.desligados || []).filter(d => serve(d, d.setor));
    visiveisNaBusca = fora;
    /* Uma linha por produto, com os setores em que ele está inativo. */
    const porProduto = new Map();
    for (const d of fora) { const k = [C.chaveCod(d.cod), C.norm(d.nome), d.setor].join('|'); if (!porProduto.has(k)) porProduto.set(k, []); porProduto.get(k).push(d); }
    const LIXO = $('iRetirar').innerHTML;
    $('iLista').replaceChildren(...[...porProduto.values()].sort((a, b) => a[0].nome.localeCompare(b[0].nome, 'pt-BR')).map(l => {
      const d = l[0], lin = el('div', 'inat'), txt = el('span', '', d.nome), at = el('button', 'at', 'Ativar'), ex = el('button', 'ic');
      txt.append(el('small', '', [d.cod, l.map(C.localItem).join(', ')].filter(Boolean).join(' · ')));
      at.type = ex.type = 'button'; ex.innerHTML = LIXO; ex.title = 'Excluir'; ex.setAttribute('aria-label', 'Excluir ' + d.nome); at.setAttribute('aria-label', 'Ativar ' + d.nome);
      /* Procura de novo na hora: uma lista chegada do banco troca os registros por outros iguais. */
      const atual = x => (emp().desligados || []).find(y => C.localItem(y) === C.localItem(x) && y.setor === x.setor && (y.cod || '') === (x.cod || '') && y.nome === x.nome);
      const agir = (texto, fazer) => { comDesfazer('Item ' + texto + '.', () => l.map(atual).filter(Boolean).forEach(fazer)); inativos('✓ ' + d.nome + ' ' + texto + '.'); };
      at.onclick = () => agir('ativado', x => C.reativarItem(emp(), emp().desligados.indexOf(x)));
      ex.onclick = () => { if (confirm('Excluir “' + d.nome + '” de vez?\n\nEle não volta nem pela importação.')) agir('excluído', x => C.excluirDesligado(emp(), x)); };
      lin.append(txt, at, ex); return lin;
    }));
    if (!fora.length) $('iLista').append(el('p', 'nota', q ? 'Nenhum item inativo com essa busca.' : 'Nenhum item inativo nesta empresa.'));
    barra();
  }
  const marcados = new Set();
  let resumo = '';
  let visiveisNaBusca = [];
  /* Chave de item ativo é o id (texto); de desativado, o próprio registro. */
  const ativosMarcados = () => [...marcados].filter(k => typeof k === 'string');
  const desativadosMarcados = () => [...marcados].filter(k => typeof k !== 'string');
  function barra() {
    const total = visiveisNaBusca.length, n = marcados.size;
    $('iTodos').checked = !!total && n === total; $('iTodos').indeterminate = n > 0 && n < total; $('iTodos').disabled = !total;
    $('iTodosT').textContent = n ? n + (n === 1 ? ' marcado' : ' marcados') : 'Marcar todos (' + total + ')';
    $('iAtivar').disabled = !desativadosMarcados().length;
    $('iDesativar').disabled = !ativosMarcados().length;
    $('iMover').disabled = !ativosMarcados().length;
    $('iCopiar').disabled = !ativosMarcados().length;
    /* Excluir só com um setor escolhido, para não apagar de vários sem querer. */
    $('iExcluir').disabled = !n || !$('iLocal').value;
    $('iStat').textContent = n && !$('iLocal').value ? 'Para excluir, escolha um setor no filtro.' : resumo;
  }
  function emLote(fazer) { fazer(); marcados.clear(); gravar(); listaDeItens(); }
  /* A tela Cadastros usa as mesmas ações em lote (e as mesmas perguntas) da janela de itens. */
  function marcarDeFora(ids, local, grupo) {
    const e = emp();
    marcados.clear(); ids.forEach(k => marcados.add(k));
    opcoes($('iLocal'), [['', 'Todos'], ...C.locaisDe(e).map(x => [x, x])], local);
    opcoes($('iGrupo'), [['', 'Todos'], ...e.setores.map(x => [x.nome, x.nome])], grupo);
  }
  $('iTodos').onchange = () => { marcados.clear(); if ($('iTodos').checked) visiveisNaBusca.forEach(k => marcados.add(k)); listaDeItens(); };
  $('iAtivar').onclick = () => {
    const l = desativadosMarcados(), e = emp();
    if (!confirm('Ativar ' + itensDe(l.length) + ' em “' + e.nome + '”?')) return;
    emLote(() => l.forEach(d => C.reativarItem(e, e.desligados.indexOf(d))));
  };
  $('iDesativar').onclick = () => {
    const l = ativosMarcados(), e = emp();
    if (!confirm('Desativar ' + itensDe(l.length) + ' em “' + e.nome + '”?\n\nSaem da contagem, com saldo e contagem, e não voltam na importação. Dá para ativar depois.')) return;
    emLote(() => l.forEach(id => C.desligarItem(e, id)));
  };
  $('iExcluir').onclick = () => {
    const a = ativosMarcados(), d = desativadosMarcados(), e = emp(), n = a.length + d.length;
    if (!confirm('EXCLUIR ' + itensDe(n) + ' do setor ' + $('iLocal').value + ' de “' + e.nome + '”?\n\nOs outros setores não mudam. Saem deste setor, com saldo e contagem, e não voltam na importação. Os registros não marcados ficam.' + (n > 1 ? ' Um backup é baixado antes.' : ''))) return;
    if (n > 1) baixar('backup_antes_de_excluir_' + hoje() + '.json', C.backup(estado), 'application/json');
    emLote(() => { a.forEach(id => C.excluirItem(e, id)); d.forEach(x => C.excluirDesligado(e, x)); });
  };
  $('iMover').onclick = () => {
    const ids = ativosMarcados(), e = emp();
    $('mvT').textContent = 'Mover ' + itensDe(ids.length);
    opcoes($('mvDest'), e.setores.map(x => [x.nome, x.nome]), $('iGrupo').value || e.setores[0].nome);
    const outro = e.setores.find(x => x.nome !== $('iGrupo').value);
    if (outro) $('mvDest').value = outro.nome;
    $('dMover').showModal();
  };
  $('iCopiar').onclick = () => {
    const ids = ativosMarcados(), e = emp(), locais = C.locaisDe(e);
    $('cpT').textContent = 'Copiar ' + itensDe(ids.length);
    opcoes($('cpDest'), locais.map(l => [l, l]), locais.find(l => l !== $('iLocal').value) || locais[0]);
    $('dCopiar').showModal();
  };
  $('cpOk').onclick = () => {
    const para = $('cpDest').value, r = C.copiarParaSetor(emp(), ativosMarcados(), para);
    $('dCopiar').close(); marcados.clear(); gravar(); listaDeItens(); tudo();
    alert(itensDe(r.copiados) + (r.copiados === 1 ? ' copiado' : ' copiados') + ' para ' + para + '.' + bloco('Já existem nesse setor e não foram copiados', r.conflitos));
  };
  $('mvOk').onclick = () => {
    const r = C.moverParaGrupo(emp(), ativosMarcados(), $('mvDest').value), para = $('mvDest').value;
    $('dMover').close(); marcados.clear(); gravar();
    /* O filtro de grupo continua na origem: dá para marcar o próximo lote. */
    listaDeItens(); tudo();
    alert(itensDe(r.movidos) + (r.movidos === 1 ? ' movido' : ' movidos') + ' para ' + para + '.' + bloco('Já existem nesse setor e não foram movidos', r.conflitos));
  };
  let deFora = false; /* edição aberta pela tela Cadastros do computador */
  const telaDeItens = form => { $('dItens').classList.toggle('edita', form); menuRetirar(false); $('iForm').hidden = !form; $('iBusca').hidden = form; $('iTitulo').textContent = form ? 'Editar item' : 'Itens inativos'; };
  function abrirItem(s, it) {
    const e = emp();
    itemAberto = it.id;
    $('iNome').value = it.nome; $('iCod').value = it.cod || ''; unidades($('iUn'), it.un); $('iErro').textContent = '';
    const meu = C.localItem(it);
    $('iSetoresL').replaceChildren(...C.locaisDe(e).map(l => {
      const tem = e.setores.some(x => x.itens.some(i => C.localItem(i) === l && C.norm(i.nome) === C.norm(it.nome) && (i.cod || '') === (it.cod || '')));
      const off = !tem && (e.desligados || []).some(d => C.localItem(d) === l && C.norm(d.nome) === C.norm(it.nome) && (d.cod || '') === (it.cod || ''));
      const lab = el('label', 'marca'), cx = el('input'); cx.type = 'checkbox'; cx.value = l; cx.checked = tem; cx.disabled = off; cx.dataset.tinha = tem ? '1' : '';
      lab.append(cx, document.createTextNode(' ' + l + (off ? ' (desativado)' : ''))); return lab;
    }));
    opcoes($('iSet'), e.setores.map(x => [x.nome, x.nome]), s.nome);
    telaDeItens(true);
  }
  const fimDaEdicao = () => { if (deFora) { deFora = false; $('dItens').close(); return tudo(); } telaDeItens(false); filtrar(); };
  const limparFiltrosDeItens = () => { marcados.clear(); $('iQ').value = ''; $('iLocal').replaceChildren(); $('iGrupo').replaceChildren(); };
  function inativos(diz) {
    listaDeItens();
    $('iDiz').textContent = diz || 'Estão fora da contagem. Ativar traz o item de volta.'; $('iDiz').classList.toggle('bom', !!diz);
    /* Quantos há em cada empresa, para não procurar uma por uma. */
    for (const o of $('iEmp').options) { const x = estado.empresas.find(y => y.id === o.value), n = x ? new Set((x.desligados || []).map(d => C.chaveCod(d.cod) + '|' + C.norm(d.nome) + '|' + d.setor)).size : 0; if (x) o.textContent = x.nome + (n ? ' (' + n + ')' : ''); }
  }
  $('mItensEd').onclick = () => { deFora = false; fechar(); limparFiltrosDeItens(); onde('iEmp', null, null, () => { limparFiltrosDeItens(); inativos(); }); telaDeItens(false); inativos(); $('dItens').showModal(); };
  /* Mudou o filtro: desmarca, para nada escondido ser apagado sem querer. */
  const filtrar = () => { marcados.clear(); listaDeItens(); };
  $('iQ').oninput = filtrar;
  $('iLocal').onchange = filtrar;
  $('iGrupo').onchange = filtrar;
  $('iForm').onsubmit = ev => {
    ev.preventDefault();
    const caixas = [...$('iSetoresL').querySelectorAll('input')], marcados_ = caixas.filter(x => x.checked).map(x => x.value), tirar = caixas.filter(x => x.dataset.tinha && !x.checked).map(x => x.value);
    if (!marcados_.length) { $('iErro').textContent = 'Marque pelo menos um setor.'; return; }
    if (tirar.length && !confirm('Tirar este item de ' + tirar.join(', ') + '?\n\nEle é desativado nesse setor (saldo e contagem dele ali são apagados) e fica em Itens inativos, de onde dá para ativar depois.')) return;
    try { C.editarProduto(emp(), itemAberto, { nome: $('iNome').value, cod: $('iCod').value, un: $('iUn').value, setor: $('iSet').value }, marcados_); }
    catch (e) { $('iErro').textContent = e.message; return; }
    gravar(); fimDaEdicao();
  };
  /* A lixeira tira o item de todos os setores em que ele está; de um só, é desmarcar o setor e salvar. */
  function menuRetirar(sim) { $('iMenuR').hidden = !sim; $('iRetirar').setAttribute('aria-expanded', String(sim)); }
  $('iRetirar').onclick = ev => { ev.stopPropagation(); menuRetirar($('iMenuR').hidden); };
  $('dItens').addEventListener('click', () => menuRetirar(false));
  $('dItens').addEventListener('cancel', ev => { if (!$('iMenuR').hidden) { ev.preventDefault(); menuRetirar(false); } });
  function retirarItem(texto, tirar) {
    const e = emp(), it = e.setores.flatMap(s => s.itens).find(i => i.id === itemAberto);
    const ids = e.setores.flatMap(s => s.itens).filter(i => C.chaveCod(i.cod) === C.chaveCod(it.cod) && C.norm(i.nome) === C.norm(it.nome)).map(i => i.id);
    const r = comDesfazer(texto, () => ids.forEach(id => tirar(emp(), id)));
    if (r.erro) { $('iErro').textContent = r.erro; return; }
    fimDaEdicao();
  }
  $('iDesligar').onclick = () => retirarItem('Item desativado.', C.desligarItem);
  $('iExcluirUm').onclick = () => { if (confirm('Excluir “' + $('iNome').value + '” de todos os setores?\n\nSaldo e contagem dele também saem.')) retirarItem('Item excluído.', C.excluirItem); };
  $('mEmpresas').onclick = () => abrirTela('empresas');
  $('mNova').onclick = () => abrirTela('nova');
  $('mZerar').onclick = () => abrirTela('zerar');
  $('lNovo').onclick = () => { if (TELAS[tela].criar()) { gravar(); mostrarLista(); } };
  $('lVoltar').onclick = () => { $('dLista').close(); $('bMenu').onclick(); };
  $('mBk').onclick = () => {
    baixar('backup_conferencia_' + hoje() + '.json', C.backup(estado), 'application/json');
    try { localStorage.setItem(BACKUPEM, hoje()); } catch (e) { /* sem memória: segue */ }
    if (window.PC && window.PC.desk()) window.PC.pintar();
  };
  $('mRs').onclick = () => { $('mFile').value = ''; $('mFile').click(); };
  $('mFile').onchange = async () => {
    const f = $('mFile').files[0];
    if (!f) return;
    let novo;
    try { novo = C.lerBackup(await f.text()); } catch (e) { return alert('Arquivo de backup inválido.'); }
    const itensDoBackup = C.contarItens(C.listaItens(novo)), principal = podeEditar();
    if (!confirm('Substituir TODOS os dados deste aparelho pelo backup (' + itensDe(itensDoBackup) + ')?' + (principal ? '\n\nATENÇÃO: os ITENS do backup passam a valer para TODOS os aparelhos em segundos. O saldo continua sendo o do banco.' : '') + '\n\nUm backup do que está aqui agora é baixado antes.')) return;
    if (!bloqueado) baixar('backup_antes_de_restaurar_' + hoje() + '.json', C.backup(estado), 'application/json');
    if (estado.admin || !novo.usuarios) for (const k of ['usuarios', 'pins', 'sais', 'admin', 'recuperacao', 'logins', 'definida', 'permissoes', 'visiveis', 'usuario', 'chaves']) novo[k] = estado[k];
    estado = novo; R.porque('Backup restaurado'); bloqueado = false; aviso(''); converter(); if (principal && lerBase()) gravarInfo({ versao: '' }); mudou();
  };

  /* Outra janela gravou: passa a usar os dados dela, senão esta apagaria o trabalho ao salvar. */
  window.addEventListener('storage', ev => { if (ev.key === KEY && ev.newValue) adotar(ev.newValue); });
  function adotar(texto) {
    if (bloqueado || texto === gravado) return;
    let novo;
    try { novo = C.lerBackup(texto); } catch (e) { return; }
    gravado = texto;
    novo.sel = estado.sel;
    novo.usuario = estado.usuario;
    estado = novo; R.adotar(estado);
    /* O que estava sendo digitado e ainda não foi somado volta para o campo. */
    const soltos = visiveis().filter(i => !i.classList.contains('ponto') && i.value.trim()).map(i => [i.dataset.id, i.value]);
    tudo();
    for (const [id, v] of soltos) { const i = visiveis().find(x => x.dataset.id === id); if (i) i.value = v; }
  }
  /* O aviso acima não chega à janela que o navegador congelou (aba parada no fundo, botão Voltar). Ao acordar,
     ela gravaria a cópia velha por cima da contagem feita na outra: relê antes. */
  relerSeMudou = () => { let t = null; try { t = localStorage.getItem(KEY); } catch (e) { return; } if (t) adotar(t); };
  addEventListener('pageshow', ev => { if (ev.persisted) relerSeMudou(); });
  addEventListener('focus', () => relerSeMudou());

  for (const b of $('abas').children) b.onclick = () => { $('filtro').value = b.dataset.f; $('q').value = ''; lista(); };
  /* Topo do celular. */
  const topo = document.querySelector('header');
  let aPartirDe = 0;
  function fecharLocal() { $('pLocal').hidden = true; $('menuF').hidden = true; topo.classList.remove('escolhendo'); $('onde').setAttribute('aria-expanded', 'false'); }
  function fecharBusca() {
    topo.classList.remove('buscando');
    $('bLupa').setAttribute('aria-expanded', 'false');
    if ($('q').value) { $('q').value = ''; lista(); }
  }
  function recolher(sim) {
    if (sim) { fecharMenus(); fecharLocal(); }
    topo.classList.toggle('recolhido', sim);
    /* A posição é lida depois do desenho: a rolagem se ajusta sozinha quando o topo cresce. */
    if (!sim) { aPartirDe = Infinity; requestAnimationFrame(() => requestAnimationFrame(() => { aPartirDe = scrollY; })); }
  }
  /* Motéis: status de hoje da conferência dos apartamentos (null se a empresa não tem apartamentos cadastrados). */
  function statusApto(nome) {
    const m = estado.motel && estado.motel[nome];
    if (!m) return null;
    const c = m.conf;
    if (c.data !== hoje()) return 'disponivel';
    if (c.enviada) return 'enviada';
    return M.marcados(m, c) > 0 ? 'contando' : 'disponivel';
  }
  /* Ao tocar na caixa do topo: as conferências por empresa (uma linha cada) e, embaixo, as abas da lista e Finalizar. */
  function pintarLocal() {
    const todas = recebidasConf(), ini = infoLista().iniciadas || {}, aqui = C.nomeArq(emp().nome);
    const atual = grupos().length ? confDe(emp(), loc(), setor().nome) : null;
    const partes = [];
    /* Só aparece no dia em que o computador liberou a conferência dos apartamentos. */
    const liberaApto = nome => aptoLiberadoDe(nome);
    /* Mesmo sem conferência comum aguardando, a empresa entra na lista quando os apartamentos estão liberados. */
    const nomesMotel = Object.keys(estado.motel || {}).filter(nome => liberaApto(nome) && Q.empresaDe(minhas(), nome));
    const nomes = [...new Set([...todas.map(c => c.empresa), ...nomesMotel])].sort((a, b) => (b === aqui) - (a === aqui));
    for (const nome of nomes) {
      const e = Q.empresaDe(estado.empresas, nome), lista = todas.filter(c => c.empresa === nome), n = lista.filter(pendente).length;
      const cab = el('h5'); cab.append(el('strong', '', e.nome), ' · ' + (n ? n + ' aguardando' : 'nenhuma aguardando'));
      const seg = el('div', 'lista');
      /* "Conferir apartamentos" (empresas de motel). */
      if (estado.motel && estado.motel[nome] && liberaApto(nome)) {
        const s = statusApto(nome), b = el('button', 'cl'), t = el('span');
        b.type = 'button';
        t.append(el('b', '', '🏨'), ' Conferir apartamentos');
        b.append(t, el('em', s === 'enviada' ? 'enviada' : s === 'contando' ? 'contando' : '', s === 'enviada' ? 'Enviada' : s === 'contando' ? 'Em andamento' : 'Disponível'));
        b.onclick = () => {
          fecharLocal();
          if (e.id !== emp().id) { estado.sel = { emp: e.id, set: '' }; gravar(); }
          window.TelaMotel.abrir();
        };
        seg.append(b);
      }
      /* Conferência já iniciada (ou para recontar) vira filtro no topo e sai desta lista. */
      for (const c of lista.filter(c => faltaAceitar() || !emAndamento(c, ini))) {
        const s = situacaoConf(c), b = el('button', 'cl'), t = el('span');
        b.type = 'button';
        t.append(el('b', '', Q.idTxt(c.id)), Q.nomeGrupo(e, c.grupo));
        b.append(t, el('em', s.recontar ? 'recontar' : s.enviada ? 'enviada' : ini[c.id] ? 'contando' : '', s.recontar ? 'Recontar ' + s.recontar : s.enviada ? 'Enviada' : ini[c.id] ? 'Contando' : 'Para contar'));
        b.setAttribute('aria-pressed', !faltaAceitar() && !!atual && atual.id === c.id);
        b.onclick = () => { if (window.TelaMotel) window.TelaMotel.fechar(); iniciarConf(c); };
        seg.append(b);
      }
      partes.push(cab, seg);
    }
    if (!nomes.length) partes.push(el('p', 'nada', 'Nenhuma conferência recebida.'));
    $('pLocal').replaceChildren(...partes);
  }
  $('onde').onclick = () => {
    const abrir = $('pLocal').hidden;
    fecharMenus(); fecharBusca(); fecharLocal();
    if (!abrir) return;
    avisoConf = null; pintarConf();
    pintarLocal();
    $('pLocal').hidden = false;
    topo.classList.add('escolhendo');
    $('onde').setAttribute('aria-expanded', 'true');
  };
  $('bPronto').onclick = () => $('bFim').onclick();
  $('bLupa').onclick = () => {
    const abrir = !topo.classList.contains('buscando');
    fecharLocal();
    if (!abrir) return fecharBusca();
    topo.classList.add('buscando');
    $('bLupa').setAttribute('aria-expanded', 'true');
    $('q').focus();
  };
  $('bFiltros').addEventListener('click', () => { fecharLocal(); fecharBusca(); });
  /* Recontagem pedida: mostra só esses itens; tocar de novo volta a todos. */
  $('bRecont').onclick = () => {
    $('filtro').value = $('filtro').value === 'recont' ? '' : 'recont'; $('q').value = ''; lista();
    window.scrollTo({ top: 0 });
  };
  $('faixa').onclick = () => recolher(false);
  /* Leva ao próximo item sem contagem, na ordem da tela; depois do último, volta ao primeiro. */
  let ultimoFalta = '';
  function irAoQueFalta() {
    const achar = () => [...document.querySelectorAll('#lista .it')];
    let todos = achar();
    if (!todos.some(d => d.classList.contains('nao_contado'))) { organizando = ''; $('q').value = ''; $('filtro').value = recontando() ? 'recont' : ''; lista(); todos = achar(); }
    const campo = d => d.querySelector('.valor'), de = todos.findIndex(d => campo(d) && campo(d).dataset.id === ultimoFalta);
    const falta = todos.map((d, n) => n).filter(n => todos[n].classList.contains('nao_contado') && campo(todos[n]));
    if (!falta.length) return;
    const n = falta.find(x => x > de), d = todos[n === undefined ? falta[0] : n];
    fecharLocal(); fecharMenus();
    todos.forEach(x => x.classList.remove('destaque')); d.classList.add('destaque');
    ultimoFalta = campo(d).dataset.id;
    d.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    campo(d).focus({ preventScroll: true });
  }
  $('bFalta').onclick = irAoQueFalta;
  $('prog').onclick = () => { fecharBusca(); recolher(!topo.classList.contains('recolhido')); };
  addEventListener('scroll', () => {
    if (!matchMedia('(max-width:720px)').matches || topo.classList.contains('recolhido')) return;
    /* Não esconde enquanto a pessoa está escolhendo, buscando ou com o funil aberto. */
    if (!$('pLocal').hidden || !$('menuF').hidden || $('q').value || topo.contains(document.activeElement) && document.activeElement.id === 'q') return;
    if (scrollY > Math.max(160, aPartirDe + 60)) recolher(true);
  }, { passive: true });
  $('mTrat').onclick = () => { location.href = 'tratamento.html'; };
  /* Cadastros do computador: criar, renomear e excluir, sempre com a opção de desfazer. */
  const empPor = id => estado.empresas.find(e => e.id === id);
  const comDesfazer = (texto, fazer) => {
    const antes = JSON.stringify(estado);
    try { fazer(); } catch (e) { return { erro: e.message }; }
    gravar();
    oferecerDesfazer(texto, () => { estado = JSON.parse(antes); gravar(); });
    return { ok: true };
  };
  const limpo = t => String(t || '').replace(/\s+/g, ' ').trim();
  async function incluirNaTela(empId, locais, grupoId, d) {
    const e = empPor(empId), s = e.setores.find(x => x.id === grupoId);
    if (!s) return { erro: 'Escolha o grupo.' };
    if (!limpo(d.nome)) return { erro: 'Informe o nome do item.' };
    try {
      const r = await incluirItens([].concat(locais).map(l => entrada(e, s, l, d)));
      return r.incluidos ? { ok: true } : { erro: 'Não entrou: ' + (r.fora[0] || {}).motivo + '.' };
    } catch (x) { return { erro: x.message }; }
  }
  /* A trava do renomear tem de olhar onde o dado MORA. Depois da virada
     (22/12/2026) a conferência e a regra de agendamento nascem no banco, e a
     planilha do Google parou naquele dia: perguntar só a ela deixaria
     renomear um grupo com conferência aberta de hoje, e a conferência
     ficaria apontando para um nome que não existe mais. Banco primeiro,
     Google quando o banco não responde. */
  async function ondeMora(ler, acao, auth) {
    if (window.Banco && window.Banco[ler]) {
      try { const l = await window.Banco[ler](); if (l) return l; } catch (e) { /* vale o Google */ }
    }
    return (await chamar(acao, { auth }))[acao] || [];
  }
  /* Conferências, agendamentos, requisições e a importação do OMIE acham a empresa e o grupo pelo nome.
     Devolve o motivo para não renomear, ou '' quando ninguém usa. */
  async function usoDoNome(e, grupo) {
    if (!servidor()) return '';
    const auth = auth_(), emp_ = C.nomeArq(e.nome), g = grupo && C.nomeArq(grupo.nome), usa = x => x.empresa === emp_ && (!g || (x.grupos || [x.grupo]).includes(g)), onde = [];
    const imp = infoLista().importado;
    if (imp && C.norm(imp.empresa) === C.norm(e.nome) && (!g || imp.grupos.some(x => C.nomeArq(x[1]) === g))) onde.push('a importação do saldo do OMIE');
    try {
      const [c, a, r] = await Promise.all([ondeMora('lerConferencias', 'conferencias', auth),
        ondeMora('lerAgendamentos', 'agendamentos', auth), ondeMora('lerRequisicoes', 'requisicoes', auth)]);
      const abertas = c.filter(x => usa(x) && (!g || !x.concluida));
      if (abertas.length) onde.push(g ? 'conferência aberta (' + abertas.map(x => Q.idTxt(x.id)).join(', ') + ')' : 'conferências já registradas');
      if (a.some(usa)) onde.push('regra em Agendamentos');
      if (r.some(usa)) onde.push('Requisição');
    } catch (x) { return 'Não deu para verificar se o nome está em uso. ' + x.message; }
    return onde.length ? 'Não dá para renomear: o nome é usado em ' + onde.join(', ') + '. Com outro nome, ' + (onde.length === 1 ? 'isso deixaria' : 'eles deixariam') + ' de funcionar.' : '';
  }
  const cad = {
    criarEmpresa: (nome, copiarDe) => comDesfazer('Empresa criada.', () => {
      nome = limpo(nome); if (!nome) throw new Error('Informe o nome da empresa.');
      if (estado.empresas.some(e => C.norm(e.nome) === C.norm(nome))) throw new Error('Já existe a empresa “' + nome + '”.');
      const modelo = copiarDe && empPor(copiarDe);
      const e = C.novaEmpresa(nome, modelo ? modelo.setores.map(s => s.nome) : ['Geral']);
      if (!modelo) C.vincular(e, C.ALMOX, 'Geral', true);
      estado.empresas.push(e); estado.sel = { emp: e.id, set: e.setores[0].id };
    }),
    criarSetor: (empId, nome) => comDesfazer('Setor criado.', () => { const e = empPor(empId); const l = C.criarLocal(e, nome); estado.sel = { emp: e.id, set: '', loc: l }; }),
    criarGrupo: (empId, local, nome) => comDesfazer('Grupo criado.', () => {
      const e = empPor(empId); nome = limpo(nome); if (!nome) throw new Error('Informe o nome do grupo.');
      if (e.setores.some(s => C.norm(s.nome) === C.norm(nome))) throw new Error('Esta empresa já tem o grupo “' + nome + '”.');
      const s = C.novoSetor(nome); e.setores.push(s); C.vincular(e, local, nome, true); estado.sel = { emp: e.id, set: s.id, loc: local };
    }),
    criarItem: (empId, locais, grupoId, d) => soInclui() ? incluirNaTela(empId, locais, grupoId, d) : comDesfazer('Item criado.', () => {
      const e = empPor(empId), s = e.setores.find(x => x.id === grupoId); if (!s) throw new Error('Escolha o grupo.');
      const nome = limpo(d.nome); if (!nome) throw new Error('Informe o nome do item.');
      const linha = (d.cod || d.un) ? [limpo(d.cod), nome, limpo(d.un)].join('\t') : nome;
      const novos = [].concat(locais).filter(local => C.importarCadastro(s, linha, { removerAusentes: false, desligados: e.desligados, excluidos: e.excluidos, local, cat: C.catPara(e, local) }).novos);
      if (!novos.length) throw new Error('Este item já existe ou está em Itens inativos.');
      estado.sel = { emp: e.id, set: s.id, loc: novos[0] };
    }),
    renomearSetor: (empId, local) => { const n = pedir('Novo nome do setor', local); if (!n || n === local) return; return comDesfazer('Setor renomeado.', () => { C.renomearLocal(empPor(empId), local, n); estado.sel = { emp: empId, set: '', loc: limpo(n) }; }); },
    excluirSetor: (empId, local) => { if (!confirm('Excluir o setor “' + local + '” da empresa “' + empPor(empId).nome + '”?')) return; return comDesfazer('Setor excluído.', () => { C.excluirLocal(empPor(empId), local); estado.sel = { emp: empId, set: '', loc: C.ALMOX }; }); },
    renomearEmpresa: async (id, n) => {
      const e = empPor(id); n = limpo(n);
      if (estado.empresas.some(x => x !== e && C.norm(x.nome) === C.norm(n))) return { erro: 'Já existe a empresa “' + n + '”.' };
      if (C.nomeArq(n) !== C.nomeArq(e.nome)) { if (empresaNoBanco(e)) return { erro: SO_DEV }; const uso = await usoDoNome(e); if (uso) return { erro: uso }; }
      return comDesfazer('Empresa renomeada.', () => { e.nome = n; });
    },
    renomearSetorPara: (empId, local, n) => comDesfazer('Setor renomeado.', () => { C.renomearLocal(empPor(empId), local, n); estado.sel = { emp: empId, set: '', loc: limpo(n) }; }),
    renomear: async (id, n) => {
      const e = emp(), s = e.setores.find(x => x.id === id); n = limpo(n);
      if (!s) return { erro: 'Grupo não encontrado.' };
      if (e.setores.some(x => x !== s && C.norm(x.nome) === C.norm(n))) return { erro: 'Esta empresa já tem o grupo “' + n + '”.' };
      if (C.nomeArq(n) !== C.nomeArq(s.nome)) { const uso = await usoDoNome(e, s); if (uso) return { erro: uso }; }
      return comDesfazer('Grupo renomeado.', () => C.renomearGrupo(e, s, n));
    },
    linhas: t => TELAS[t].linhas(),
    executar: (fn, texto) => { const antes = JSON.stringify(estado); let r; try { r = fn(); } catch (e) { return alert(e.message); } if (!r) return; gravar(); oferecerDesfazer(texto, () => { estado = JSON.parse(antes); gravar(); }); }
  };
  Object.assign(window.App, { cad, loc, irPara, ajustarMenu, unidades,
    contarAqui: c => { if (!podeContar() || !abrirConf(c)) return false; contandoAqui = c; lista(); return true; },
    pararDeContar: () => { contandoAqui = null; },
    finalizar: () => $('bFim').onclick(),
    novoNome: tela => { if (TELAS[tela].criar()) gravar(); },
    novoSetorLocal: () => { const n = pedir('Nome do novo setor (ex.: Cozinha, Bar da piscina, PDV)'); if (!n) return;
      try { const l = C.criarLocal(emp(), n); estado.sel.loc = l; } catch (e) { return alert(e.message); } gravar(); },
    editarItem: id => { const s = emp().setores.find(x => x.itens.some(i => i.id === id)); if (!s) return;
      deFora = true; abrirItem(s, s.itens.find(i => i.id === id)); $('dItens').showModal(); },
    lote: (botao, ids, local, grupo) => { marcarDeFora(ids, local, grupo); $(botao).onclick(); } });
  tudo(); salvar();
  if (!identificado()) pedirUsuario();
  if (window.Abertura && window.Abertura.porCima) window.Abertura.porCima();
  mostrarPendentes(); enviarFila(); listaDoBanco(); sincronizar().then(sincronizarLista); abrirLink();
  document.querySelectorAll('.versao').forEach(p => { p.textContent = 'Versão ' + rotuloVersao(VERSAO); });
  /* Versão nova: janela obrigatória, sem “Depois”. O que mudou vem do novidades.js já guardado pela versão nova. */
  let recarregando = false;
  async function avisarVersaoNova() {
    const d = $('dVersao'); if (d.open) return;
    let v = '', itens = [];
    try {
      const txt = await (await fetch('novidades.js')).text(), w = {}; new Function('window', txt)(w);
      const n = (w.NOVIDADES || [])[0]; if (n) { v = n[0]; itens = String(n[2]).split(/(?<=\.)\s+/).filter(Boolean).slice(0, 4); }
    } catch (e) { /* sem lista: só o aviso */ }
    $('nvV').textContent = v ? rotuloVersao(v) : ''; $('nvT').firstChild.textContent = v ? 'Versão ' : 'Nova versão'; if (!v) { $('nvV').textContent = ''; $('nvT').lastChild.textContent = ' pronta'; }
    $('nvL').replaceChildren(...itens.map(t => { const li = document.createElement('li'); li.textContent = t; return li; }));
    d.addEventListener('cancel', ev => ev.preventDefault()); d.addEventListener('close', () => { if (!recarregando) d.showModal(); });
    $('nvB').onclick = () => { recarregando = true; if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); setTimeout(() => location.reload(), 60); };
    d.showModal();
  }
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    /* Na primeira instalação também há "troca": só avisa quem já usava uma versão. */
    let jaTinha = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (jaTinha) avisarVersaoNova();
      jaTinha = true;
    });
    navigator.serviceWorker.register('sw.js').then(r => {
      /* App deixado aberto: procura versão nova ao voltar para ele e de hora em hora. */
      const procurar = () => { if (document.visibilityState === 'visible') r.update().catch(() => {}); };
      document.addEventListener('visibilitychange', procurar);
      setInterval(procurar, 3600000);
    }).catch(() => aviso('O modo sem internet não foi ativado. Abra de novo com internet.'));
  }
})();
