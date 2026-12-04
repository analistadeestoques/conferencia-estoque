/* Telas do computador ligadas às conferências: Início, Informar saldo e Requisição. */
(function () {
  'use strict';
  const A = window.App, C = window.Core, K = window.Comparar, Q = window.Conf, P = window.PC;
  const { el, botao, filtro } = P;
  const $ = id => document.getElementById(id);
  const dataBR = d => d ? d.split('-').reverse().join('/') : '';
  const curta = d => dataBR(d).slice(0, 5);
  const nomeArq = () => C.nomeArq(A.emp().nome);
  const pode = () => A.identificado() && A.pode('conferir');
  const liberado = id => !$(id).hidden && !$(id).closest('section').hidden;

  /* ---------- dados do Google ---------- */
  const dados = { conferencias: null, contagens: {}, erro: '', quando: 0, quem: '' };
  let buscando = null;
  const recusa = e => /desconhecido/i.test(e.message) ? 'O script do Google ainda não está atualizado.' : e.message;
  const lerContagens = r => r.arquivos.map(t => { try { return JSON.parse(t); } catch (x) { return null; } }).filter(Boolean);
  /* Hoje vale por 20 s; dia que já passou, 5 min (ainda pode chegar contagem atrasada de aparelho sem internet). */
  const vencida = (k, d, forcar) => {
    const g = dados.contagens[k];
    if (!g || g.velha) return true;
    const idade = Date.now() - g.quando;
    return d === A.hoje() ? idade > 20000 : !!forcar && idade > 300000;
  };
  /* Conferências do mesmo dia aproveitam o mesmo pedido. */
  const voando = {};
  function buscarDia(empresa, d) {
    const k = empresa + '|' + d;
    if (!voando[k]) voando[k] = A.chamar('contagens', { auth: A.auth(), empresa, data: d })
      .then(r => { dados.contagens[k] = { quando: Date.now(), l: lerContagens(r) }; })
      .finally(() => { delete voando[k]; });
    return voando[k];
  }
  async function contagensDe(conf, forcar) {
    const lidas = [];
    await Promise.all(Q.dias(conf.data, A.hoje()).map(async d => {
      if (vencida(conf.empresa + '|' + d, d, forcar)) await buscarDia(conf.empresa, d);
    }));
    for (const d of Q.dias(conf.data, A.hoje())) lidas.push(...dados.contagens[conf.empresa + '|' + d].l);
    return lidas;
  }
  /* Antes da resposta do Google, mostra o que este computador viu por último. */
  function lembrar() {
    const v = Q.lerVisto(A.usuario());
    dados.conferencias = v.conferencias; dados.antigo = !!v.conferencias; dados.contagens = {};
    for (const [k, x] of Object.entries(v.contagens)) dados.contagens[k] = { quando: x.quando, l: x.l, velha: true };
  }
  const contagensGuardadas = conf => Q.dias(conf.data, A.hoje()).flatMap(d => (dados.contagens[conf.empresa + '|' + d] || { l: [] }).l);
  function carregar(forcar) {
    if (buscando || !A.servidor() || !A.identificado()) return buscando;
    const quem = A.usuario() + '|' + nomeArq();
    if (!forcar && dados.quem === quem && Date.now() - dados.quando < 20000) return null;
    if (dados.quem !== quem) lembrar();
    dados.quem = quem; dados.quando = Date.now();
    buscando = (async () => {
      try {
        const empresa = nomeArq(), auth = A.auth(), paraContar = c => c.empresa === empresa && c.enviada && !c.concluida;
        /* Um pedido só traz o que o Google já tem pronto, pelas conferências vistas por último. */
        const dias = [...new Set((dados.conferencias || []).filter(paraContar).flatMap(c => Q.dias(c.data, A.hoje())))]
          .filter(d => vencida(empresa + '|' + d, d, forcar));
        const prontos = await Q.daMemoria(A.chamar, [{ acao: 'conferencias', auth }, ...dias.map(d => ({ acao: 'contagens', auth, empresa, data: d }))]);
        dias.forEach((d, i) => { if (prontos[i + 1]) dados.contagens[empresa + '|' + d] = { quando: Date.now(), l: lerContagens(prontos[i + 1]) }; });
        const r = prontos[0] || await A.chamar('conferencias', { auth });
        dados.conferencias = r.conferencias; dados.erro = '';
        P.depois(); /* a lista aparece já; as contagens completam a situação em seguida */
        await Promise.all(r.conferencias.filter(paraContar).map(c => contagensDe(c, forcar)));
        dados.antigo = false;
        const v = Q.lerVisto(A.usuario());
        v.conferencias = r.conferencias; Object.assign(v.contagens, dados.contagens);
        Q.guardarVisto(v);
      } catch (e) { dados.erro = recusa(e); }
    })().finally(() => { buscando = null; P.depois(); });
    return buscando;
  }
  const daEmpresa = () => (dados.conferencias || []).filter(c => c.empresa === nomeArq());
  const abertas = () => daEmpresa().filter(c => !c.concluida);
  const pedidoDe = c => (A.infoLista().recontagens || {})[c.empresa] || null;

  function temSaldo(c) {
    const e = A.emp(), quando = A.saldoEm()[[e.id, c.local, c.grupo].join('|')];
    const desde = [c.data, String(c.quando || '').slice(0, 10) || c.data].sort()[0];
    return !!quando && quando >= desde && Q.itens(e, c.local, c.grupo).some(x => x.s.sys[x.it.id] !== undefined);
  }

  function cabeca(titulo, ...nos) {
    const topo = el('div', 'topoPc');
    topo.append(el('h1', '', titulo), ...nos);
    return topo;
  }
  /* Título com a ação principal à direita; os filtros vêm numa linha abaixo, sem rótulo (como no desenho). */
  function cabecaAcao(titulo, acao, voltar, sub) {
    const c = el('div', 'cabPc'), t = el('div');
    if (voltar) t.append(botao('← Conferências de hoje', () => P.ir('inicio'), 'liga volta'));
    t.append(el('h1', '', titulo));
    if (sub) t.append(el('div', 'sub', sub));
    c.append(t); if (acao) c.append(acao);
    return c;
  }
  const filtros = (...nos) => { const f = el('div', 'topoPc linha semRotulo'); f.append(...nos); return f; }
  const SEM = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const diaCurto = d => SEM[new Date(d + 'T12:00:00').getDay()] + ', ' + curta(d);
  const NOMES = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
  const diaLongo = d => NOMES[new Date(d + 'T12:00:00').getDay()] + ', ' + dataBR(d);
  const empresaFiltro = mudar => filtro('Empresa', A.empresas().map(x => [x.id, x.nome]), A.emp().id, v => { if (mudar) mudar(); A.irPara(v, A.loc()); });
  function tabela(cabecalho, linhas) {
    const t = el('table', 'tab14'), h = el('tr');
    for (const c of cabecalho) h.append(el('th', typeof c === 'object' ? c.cls : '', typeof c === 'object' ? c.t : c));
    t.append(h, ...linhas);
    return t;
  }
  const celula = (tr, conteudo, cls) => { const td = el('td', cls || ''); if (conteudo instanceof Node) td.append(conteudo); else td.textContent = conteudo === undefined || conteudo === null ? '' : String(conteudo); tr.append(td); return td; };
  const semServidor = raiz => raiz.append(el('p', 'nota', 'Este computador ainda não está conectado ao Google.'), botao('Conectar ao Google', () => $('mServ').click(), 'botao p'));

  /* ---------- Início ---------- */
  let dia = '', avisoInicio = '';
  function situacao(c) {
    const e = A.emp(), ver = '' + c.id;
    const conferir = texto => A.pode('consulta') ? botao(texto, () => { location.href = 'tratamento.html?id=' + ver; }, 'btn fixo') : null;
    const saldo = (texto, cls) => A.pode('importar') ? botao(texto, () => abrirSaldo(c), cls) : null;
    if (c.concluida) return c.encerrada || c.motivoEncerramento || c.motivo ? { texto: 'Cancelada', cls: 'cancelada', acao: conferir('Ver'), dica: c.motivo || c.motivoEncerramento } : { texto: 'Concluída', cls: 'ok', acao: conferir('Ver') };
    if (!c.enviada) {
      return temSaldo(c) ? { texto: 'Pronto para enviar', cls: 'pronto', acao: saldo('Ver saldo', 'btn fixo') }
        : { texto: 'Falta o saldo', cls: 'falta', acao: saldo('Informar saldo', 'btn fixo p') };
    }
    const r = Q.resultado(e, c, contagensGuardadas(c), pedidoDe(c));
    if (Q.emRecontagem(r)) return { texto: 'Em recontagem', cls: 'falta', acao: conferir('Conferir'), r };
    if (r.enviadas) return { texto: 'Contagem recebida', cls: 'ok', acao: conferir('Conferir'), r };
    return { texto: 'No celular', cls: 'nada', acao: null, encerrar: pode(), r };
  }
  /* Conferência que não foi contada: encerra dizendo o motivo, sem passar por Ajustar e Finalizar. */
  const MOTIVOS_ENC = ['Não consegui contar', 'Contagem incompleta: faltaram itens', 'Saldo do sistema desatualizado'];
  function encerrarSemContagem(c) {
    const d = document.createElement('dialog'); d.style.width = 'min(440px,94vw)';
    const fechar = () => { d.close(); d.remove(); };
    const msgEl = el('p', 'nota', ''), obs = document.createElement('textarea');
    obs.placeholder = 'Observação (opcional)'; obs.setAttribute('aria-label', 'Observação'); obs.style.cssText = 'width:100%;min-height:64px;margin:8px 0';
    const radios = MOTIVOS_ENC.map(t => {
      const l = el('label', ''), r = document.createElement('input'); r.type = 'radio'; r.name = 'encMot'; r.value = t;
      l.style.cssText = 'display:flex;gap:10px;align-items:center;padding:10px 12px;border:1px solid #dfe4ea;border-radius:10px;margin:0 0 8px;cursor:pointer';
      l.append(r, el('span', '', t)); return l;
    });
    const ok = botao('Encerrar conferência', async () => {
      const marcado = d.querySelector('input[name=encMot]:checked');
      if (!marcado) return (msgEl.textContent = 'Escolha o motivo.');
      const motivo = marcado.value, observacao = obs.value.trim();
      const quando = A.hoje() + ' ' + new Date().toTimeString().slice(0, 5);
      ok.disabled = true; msgEl.textContent = 'Encerrando…';
      try {
        dados.conferencias = (await A.chamar('concluirConferencia', { auth: A.auth(), id: c.id, diferencas: 0, encerrada: true, motivo, observacao,
          resultado: { data: c.data, itens: [], encerramento: { motivo, observacao, por: A.usuario(), quando } } })).conferencias;
        avisoInicio = 'Conferência ' + Q.idTxt(c.id) + ' encerrada. Motivo: ' + motivo + '.';
        fechar(); P.pintar();
      } catch (e) { msgEl.textContent = e.message; ok.disabled = false; }
    }, 'btn p');
    const topo = el('h3', '', 'Encerrar conferência ' + Q.idTxt(c.id));
    const sub = el('p', 'nota', c.local + ' · ' + Q.nomeGrupo(A.emp(), c.grupo) + '. Diga por que ela não foi concluída:');
    const linha = el('div', ''); linha.style.cssText = 'display:flex;justify-content:space-between;gap:8px';
    linha.append(botao('Cancelar', fechar, 'btn'), ok);
    d.append(topo, sub, ...radios, obs, msgEl, linha);
    document.body.append(d); d.showModal();
  }
  function ultima(c) {
    const antes = daEmpresa().filter(x => x.concluida && x.id !== c.id && x.local === c.local && x.grupo === c.grupo)
      .sort((a, b) => b.data.localeCompare(a.data) || b.id - a.id)[0];
    return antes ? curta(antes.data) + ' · ' + antes.diferencas + (antes.diferencas === 1 ? ' diferença' : ' diferenças') : '—';
  }
  const doDia = () => daEmpresa().filter(c => c.data === dia || !c.concluida && c.data < dia && dia === A.hoje()).sort((a, b) => b.id - a.id);

  async function enviar(botaoEnviar) {
    const novas = doDia().filter(c => !c.concluida && !c.enviada);
    if (!novas.length && !confirm('Não há conferência nova nesta lista. Enviar só o saldo aos aparelhos?')) return;
    const semSaldo = novas.filter(c => !temSaldo(c));
    if (semSaldo.length && !confirm(semSaldo.map(c => Q.idTxt(c.id)).join(', ') + (semSaldo.length === 1 ? ' está' : ' estão') + ' sem saldo informado. Enviar mesmo assim?')) return;
    botaoEnviar.disabled = true; avisoInicio = '';
    try {
      /* Antes de sincronizar, que também esvazia a fila: a mensagem precisa saber se o saldo foi. */
      /* Saldo recusado não segura a conferência: vai o aviso junto. */
      let erroSaldo = '';
      const mandar = () => A.mandarSaldos().then(r => !!r, e => { erroSaldo = recusa(e); return false; });
      let saldoFoi = await mandar();
      await A.sincronizar();
      if (A.podeEnviar() && A.infoLista().origem !== false) saldoFoi = (await A.enviarLista(A.infoLista().origem === true)).assumida || saldoFoi;
      if (!saldoFoi) saldoFoi = await mandar();
      if (novas.length) dados.conferencias = (await A.chamar('enviarConferencias', { auth: A.auth(), ids: novas.map(c => c.id) })).conferencias;
      avisoInicio = (novas.length ? novas.length + (novas.length === 1 ? ' conferência enviada.' : ' conferências enviadas.') : '') +
        (erroSaldo ? ' O saldo NÃO foi: ' + erroSaldo : saldoFoi ? ' Saldo enviado.' : ' O saldo deste computador não mudou os aparelhos.');
    } catch (e) { avisoInicio = 'Não foi possível enviar. ' + recusa(e); }
    P.pintar();
  }

  P.atualizar = () => { dados.quando = 0; dados.contagens = {}; P.pintar(); };
  P.telas.inicio = raiz => {
    fecharPontos();
    if (!dia) dia = A.hoje();
    const data = el('input'); data.type = 'date'; data.value = dia;
    data.onchange = () => { dia = data.value || A.hoje(); P.pintar(); };
    const rotulo = el('label', 'filtro', 'Data'); rotulo.append(data);
    const acoes = el('div', 'acoesPc');
    const topo = cabecaAcao(dia === A.hoje() ? 'Conferências de hoje' : 'Conferências de ' + dataBR(dia), null, false, diaLongo(dia) + ' · ' + A.emp().nome);
    const filtrosInicio = el('div', 'topoPc linha'); filtrosInicio.append(rotulo, empresaFiltro(() => { dados.quando = 0; avisoInicio = ''; }), acoes);
    raiz.replaceChildren(topo, filtrosInicio);
    if (!A.servidor()) { semServidor(raiz); return; }
    if (pode()) {
      const bNova = botao('Nova conferência', nova, 'btn'); bNova.id = 'pcNova';
      const bEnviar = botao('Enviar para o celular', () => enviar(bEnviar), 'btn p');
      bEnviar.id = 'pcEnviar';
      acoes.append(bNova, bEnviar);
    }
    carregar();
    if (dados.erro) raiz.append(el('p', 'nota', dados.erro));
    else if (dados.antigo) raiz.append(el('p', 'nota', 'Mostrando o último resultado. Atualizando…'));
    if (avisoInicio) { const p = el('p', 'nota', avisoInicio); p.setAttribute('role', 'status'); raiz.append(p); }
    const caixa = el('div', 'caixa rolar doDia'), lista = doDia(), e = A.emp();
    if (!dados.conferencias) caixa.append(el('p', 'nota', dados.erro ? 'Nada para mostrar.' : 'Buscando…'));
    else if (!lista.length) caixa.append(el('p', 'nota', 'Nenhuma conferência nesta data. Toque em Nova conferência.'));
    else {
      caixa.append(tabela(['ID', 'Local', 'Grupo', 'Data', 'Responsável', { t: 'Itens', cls: 'n' }, 'Última conferência', 'Situação', ''], lista.map(c => {
        const tr = el('tr'), s = situacao(c);
        celula(tr, Q.idTxt(c.id), 'id');
        celula(tr, c.local, 'neg'); celula(tr, Q.nomeGrupo(e, c.grupo), 'semi'); celula(tr, diaCurto(c.data), 'sem-quebra');
        celula(tr, c.responsavel || (s.r && s.r.responsaveis.join(', ')) || (c.concluida ? c.concluidaPor : '') || '—');
        celula(tr, Q.itens(e, c.local, c.grupo).length, 'n');
        celula(tr, ultima(c));
        { const sp = el('span', 'sit pilula ' + s.cls, s.texto); if (s.dica) sp.title = 'Motivo: ' + s.dica; celula(tr, sp); }
        const td = celula(tr, '', 'acoes'), cel = el('div', 'acaoCel');
        if (s.acao) cel.append(s.acao);
        const opcoesLinha = [];
        if (!c.concluida) {
          if (!s.r || !s.r.enviadas || Q.emRecontagem(s.r)) opcoesLinha.push(['Contar aqui', () => P.contarAqui(c)]);
          /* Antes do envio o saldo tem botão na linha; depois, fica aqui para atualizar. */
          if (c.enviada && A.identificado() && A.pode('importar')) opcoesLinha.push(['Informar saldo', () => abrirSaldo(c)]);
          if (s.encerrar) opcoesLinha.push(['Encerrar', () => encerrarSemContagem(c)]);
          if (pode()) opcoesLinha.push(['Excluir', () => excluir(c)]);
        }
        if (opcoesLinha.length) cel.append(tresPontos(Q.idTxt(c.id), opcoesLinha));
        td.append(cel);
        return tr;
      })));
    }
    raiz.append(caixa);
  };
  const fecharPontos = () => document.querySelectorAll('.menuPontos').forEach(m => m.remove());
  document.addEventListener('click', e => { if (!e.target.closest('.menuPontos, .tresPontos')) fecharPontos(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') fecharPontos(); });
  addEventListener('scroll', fecharPontos, { passive: true });
  addEventListener('resize', fecharPontos);
  /* O menu fica solto na página para a tabela não cortar. */
  function tresPontos(id, opcoesLinha) {
    const b = botao('⋮', () => {
      const havia = document.querySelector('.menuPontos[data-id="' + id + '"]');
      fecharPontos();
      if (havia) return;
      const m = el('div', 'menuPontos'); m.dataset.id = id;
      m.append(...opcoesLinha.map(([texto, acao]) => botao(texto, () => { fecharPontos(); acao(); })));
      document.body.append(m);
      const r = b.getBoundingClientRect();
      m.style.top = (r.bottom + m.offsetHeight + 4 > innerHeight ? r.top - m.offsetHeight - 4 : r.bottom + 4) + 'px';
      m.style.left = Math.max(8, r.right - m.offsetWidth) + 'px';
    }, 'tresPontos');
    b.setAttribute('aria-label', 'Opções da conferência ' + id);
    b.setAttribute('aria-haspopup', 'true');
    return b;
  }
  async function excluir(c) {
    if (!confirm('Excluir a conferência ' + Q.idTxt(c.id) + ' (' + c.local + ' · ' + Q.nomeGrupo(A.emp(), c.grupo) + ')? O número não será usado de novo.')) return;
    try { dados.conferencias = (await A.chamar('excluirConferencia', { auth: A.auth(), id: c.id })).conferencias; }
    catch (e) { avisoInicio = recusa(e); }
    P.pintar();
  }

  /* ---------- Nova conferência ---------- */
  const opcoes = (id, lista, valor) => {
    $(id).replaceChildren(...lista.map(([v, t]) => { const o = el('option', '', t); o.value = v; return o; }));
    $(id).value = valor;
  };
  function gruposDaNova() {
    const e = A.empresas().find(x => x.id === $('nEmp').value), local = $('nLoc').value, lista = Q.gruposDoLocal(e, local);
    const nos = [el('legend', '', 'Grupos')];
    if (lista.length > 1) {
      const todos = el('label'), c = el('input'); c.type = 'checkbox'; c.id = 'nTodos';
      c.onchange = () => $('nGrupos').querySelectorAll('input[data-g]').forEach(x => { x.checked = c.checked; });
      todos.append(c, el('strong', '', 'Todos')); nos.push(todos);
    }
    for (const g of lista) {
      const l = el('label'), c = el('input'); c.type = 'checkbox'; c.dataset.g = g;
      l.append(c, el('span', '', Q.nomeGrupo(e, g) + ' (' + Q.itens(e, local, g).length + ')')); nos.push(l);
    }
    if (!lista.length) nos.push(el('p', '', 'Este setor não tem itens.'));
    $('nGrupos').replaceChildren(...nos);
  }
  function locaisDaNova(local) {
    const e = A.empresas().find(x => x.id === $('nEmp').value), lista = C.locaisDe(e);
    opcoes('nLoc', lista.map(x => [x, x]), lista.includes(local) ? local : lista[0]);
    gruposDaNova();
  }
  function nova() {
    opcoes('nEmp', A.empresas().map(x => [x.id, x.nome]), A.emp().id);
    locaisDaNova(A.loc());
    opcoes('nResp', [['', 'Quem contar'], ...(A.estado().usuarios || []).map(n => [n, n])], '');
    $('nData').value = dia || A.hoje(); $('nMsg').textContent = ''; $('nOk').disabled = false;
    $('dNova').showModal();
  }
  $('nEmp').onchange = () => locaisDaNova($('nLoc').value);
  $('nLoc').onchange = gruposDaNova;
  $('nForm').onsubmit = async ev => {
    ev.preventDefault();
    const e = A.empresas().find(x => x.id === $('nEmp').value), local = $('nLoc').value;
    const grupos = [...$('nGrupos').querySelectorAll('input[data-g]:checked')].map(x => x.dataset.g);
    if (!grupos.length) { $('nMsg').textContent = 'Marque pelo menos um grupo.'; return; }
    $('nOk').disabled = true; $('nMsg').textContent = 'Criando…';
    try {
      const r = await A.chamar('criarConferencia', { auth: A.auth(), empresa: C.nomeArq(e.nome), local, grupos, data: $('nData').value, responsavel: $('nResp').value });
      dados.conferencias = r.conferencias; dia = $('nData').value; avisoInicio = '';
      $('dNova').close();
      if (e.id !== A.emp().id) A.irPara(e.id, local);
      P.pintar();
    } catch (x) { $('nMsg').textContent = x.semRede ? 'Sem internet não dá para criar: o ID vem do Google.' : recusa(x); $('nOk').disabled = false; }
  };

  /* ---------- Informar saldo ---------- */
  const sal = { id: '', texto: '', mostrar: 'todos', escolhas: {} };
  function abrirSaldo(c) {
    sal.id = c ? String(c.id) : '';
    if (c) A.irPara(A.emp().id, c.local);
    P.ir('saldo');
  }
  const SITUACAO = { pronto: '✓ Pronto', novo: 'Item novo', outro: 'É de outro setor', invalido: 'Sem quantidade', repetido: 'Código repetido', confirmar: 'Confirmar' };
  P.telas.saldo = raiz => {
    carregar();
    const e = A.emp(), local = A.loc(), sis = C.sistemaDe(e.nome);
    const alvo = abertas().find(c => String(c.id) === sal.id);
    if (sal.id && dados.conferencias && !alvo) sal.id = '';
    const bGravar = botao('Gravar saldo', null, 'btn p'); bGravar.id = 'pcGravar';
    const acoesSaldo = el('div', 'acoesPc');
    if (liberado('bExcel')) acoesSaldo.append(botao('Importar Excel do sistema', () => $('bExcel').click(), 'btn'));
    acoesSaldo.append(bGravar);
    const cab = cabecaAcao('Informar saldo', acoesSaldo, true);
    const topo = filtros(
      filtro('ID', [['', 'Todos os IDs'], ...abertas().map(c => [String(c.id), Q.idTxt(c.id) + ' ' + c.local + ' · ' + Q.nomeGrupo(e, c.grupo)])], sal.id, v => {
        sal.id = v; const c = abertas().find(x => String(x.id) === v); if (c) A.irPara(e.id, c.local); P.pintar();
      }),
      empresaFiltro(() => { sal.id = ''; dados.quando = 0; }),
      filtro('Setor', C.locaisDe(e).map(x => [x, x]), local, v => { sal.id = ''; A.irPara(e.id, v); }),
      filtro('Mostrar', [['todos', 'Todas as linhas'], ['pronto', 'Só prontas'], ['fora', 'Só as que não entram']], sal.mostrar, v => { sal.mostrar = v; P.pintar(); }));
    const faixa = el('div', 'faixa'), caixa = el('div', 'caixa rolar');
    /* Linha em dúvida: vale o item que a pessoa escolheu; "pular" tira a linha da gravação. */
    function linhasColadas() {
      const l = Q.lerSaldo(e, local, sal.texto).map((x, n) => {
        x.n = n;
        const c = sal.escolhas[n];
        /* Nome em dúvida ou código repetido: vale o que a pessoa escolheu. */
        const duvida = x.estado === 'confirmar' || x.estado === 'repetido';
        if (duvida && c === 'pular') x.estado = 'pulada';
        else if (duvida && c) {
          const y = x.candidatos.find(k => k.it.id === c);
          if (y) Object.assign(x, { s: y.s, it: y.it, cod: y.it.cod || '', nome: y.it.nome, un: y.it.un || '', estado: 'pronto', manual: true });
        }
        return x;
      });
      return alvo ? l.filter(x => !x.s || Q.casa(x.s.nome, alvo.grupo)) : l;
    }
    function desenhar() {
      if (!sal.texto.trim()) {
        const t = el('textarea'); t.id = 'pcColar'; t.placeholder = 'Copie as linhas no ' + sis + ' e cole aqui (Ctrl+V)'; t.setAttribute('aria-label', 'Linhas copiadas do ' + sis);
        t.oninput = () => { if (t.value.trim()) { sal.texto = t.value; sal.escolhas = {}; desenhar(); } };
        faixa.replaceChildren(t);
        bGravar.disabled = true;
        return caixa.replaceChildren(el('p', 'nota', 'Nada colado ainda. Valem duas colunas (código e quantidade) ou as linhas copiadas do ' + sis + '.'));
      }
      const todas = linhasColadas(), prontas = todas.filter(x => x.estado === 'pronto');
      const n = Q.lerSaldo(e, local, sal.texto).length;
      const resumoFaixa = el('span'); resumoFaixa.append(el('strong', '', n + (n === 1 ? ' linha colada' : ' linhas coladas') + ' do ' + sis),
        el('span', 'nota', ' · ' + prontas.length + (prontas.length === 1 ? ' pronta' : ' prontas') + ' · para trocar, aperte Ctrl+V'));
      faixa.replaceChildren(resumoFaixa, botao('Limpar', () => { sal.texto = ''; sal.escolhas = {}; desenhar(); }, 'btn peq'));
      const duvidas = todas.filter(x => x.estado === 'confirmar' || x.estado === 'repetido').length;
      /* O mesmo item em mais de uma linha: os saldos são somados; avisa quais. */
      const soma = {};
      for (const x of prontas) { const k = x.s.id + '|' + x.it.id, g = soma[k] || (soma[k] = { n: 0, q: 0 }); g.n++; g.q += x.q; }
      const somaDe = x => x.estado === 'pronto' ? soma[x.s.id + '|' + x.it.id] : null;
      const repetidos = Object.values(soma).filter(g => g.n > 1).length;
      if (repetidos) resumoFaixa.append(el('strong', 'avisoSoma', ' · ' + repetidos + (repetidos === 1 ? ' item repetido: os saldos serão somados' : ' itens repetidos: os saldos serão somados')));
      if (duvidas) resumoFaixa.append(el('strong', 'nota', ' · ' + duvidas + (duvidas === 1 ? ' linha para confirmar' : ' linhas para confirmar')));
      bGravar.disabled = !prontas.length || duvidas > 0 || !A.pode('importar');
      const ver = todas.filter(x => sal.mostrar === 'todos' || (sal.mostrar === 'pronto') === (x.estado === 'pronto'));
      const nos = [tabela(['Cód.', 'Produto', 'Unid.', { t: 'Saldo', cls: 'n' }, 'Vai para', 'Situação'], ver.map(x => {
        const tr = el('tr'), grupo = x.s ? C.nomeArq(x.s.nome) : '';
        const c = x.s && abertas().find(c => c.local === local && c.grupo === grupo);
        celula(tr, x.cod); const tdNome = celula(tr, x.nome, 'semi'); celula(tr, x.un);
        if (x.it && x.omie && C.norm(x.omie) !== C.norm(x.nome)) tdNome.append(el('div', 'nota', 'No ' + sis + ': ' + x.omie));
        if (somaDe(x) && somaDe(x).n > 1) tdNome.append(el('div', 'avisoSoma', 'Repetido em ' + somaDe(x).n + ' linhas: vai gravar a soma, ' + C.fmt(somaDe(x).q)));
        celula(tr, x.q === null ? '' : C.fmt(x.q), 'n neg');
        const vai = celula(tr, '');
        if (x.estado === 'confirmar' || x.estado === 'repetido') {
          const sel = el('select'); sel.setAttribute('aria-label', 'Qual item é: ' + x.nome);
          sel.append(new Option('Escolha o item…', ''));
          for (const y of x.candidatos) sel.append(new Option(y.it.nome + (y.it.cod ? ' (' + y.it.cod + ')' : '') + ' · ' + y.s.nome, y.it.id));
          sel.append(new Option('Não usar esta linha', 'pular'));
          sel.onchange = () => { if (sel.value) sal.escolhas[x.n] = sel.value; else delete sal.escolhas[x.n]; desenhar(); };
          vai.append(sel);
        } else if (x.manual || x.estado === 'pulada') {
          if (x.estado === 'pulada') vai.append('Linha não usada ');
          else { if (c) vai.append(el('strong', 'id', Q.idTxt(c.id)), ' '); vai.append(x.s.nome + ' (escolhido) '); }
          vai.append(botao('Mudar', () => { delete sal.escolhas[x.n]; desenhar(); }, 'btn peq'));
        } else if (x.s) { if (c) vai.append(el('strong', 'id', Q.idTxt(c.id)), ' '); vai.append(x.s.nome); }
        celula(tr, el('span', 'sit' + (x.estado === 'pronto' ? ' ok' : ' pilula falta'), x.estado === 'outro' ? 'É do setor ' + x.local : x.estado === 'pulada' ? 'Não usada' : SITUACAO[x.estado]));
        return tr;
      }))];
      if (todas.some(x => x.estado === 'novo')) nos.push(el('p', 'nota', 'Item novo não entra: cadastre em Cadastros ou importe o Excel do sistema.'));
      if (prontas.length) nos.push(el('p', 'nota', 'Gravar substitui o saldo anterior dos grupos que aparecem acima, neste setor.'));
      caixa.replaceChildren(...nos);
    }
    bGravar.onclick = () => {
      const prontas = linhasColadas().filter(x => x.estado === 'pronto');
      if (!prontas.length) return;
      A.gravarSaldo(e.id, local, prontas.map(x => ({ sid: x.s.id, id: x.it.id, q: x.q })));
      avisoInicio = 'Saldo gravado em ' + prontas.length + (prontas.length === 1 ? ' item.' : ' itens.') + ' Toque em Enviar para o celular.';
      sal.texto = ''; sal.id = ''; sal.escolhas = {};
      P.ir('inicio');
    };
    desenhar();
    raiz.replaceChildren(cab, faixa, topo, caixa);
  };
  /* Ctrl+V fora de um campo também vale. */
  addEventListener('paste', ev => {
    if (!P.desk() || P.pagina() !== 'saldo' || /INPUT|TEXTAREA|SELECT/.test(ev.target.tagName) || document.querySelector('dialog[open]')) return;
    const t = ev.clipboardData && ev.clipboardData.getData('text');
    if (t && t.trim()) { ev.preventDefault(); sal.texto = t; sal.escolhas = {}; P.pintar(); }
  });

  /* ---------- Colar itens ---------- */
  const ci = { texto: '', grupo: '', escolhas: {} };
  P.telas.itens = raiz => {
    const e = A.emp(), local = A.loc();
    if (!e.setores.some(s => s.id === ci.grupo)) ci.grupo = (e.setores[0] || {}).id || '';
    const grupo = e.setores.find(s => s.id === ci.grupo);
    const bGravar = botao('Gravar itens', null, 'botao p'); bGravar.id = 'pcGravar';
    const cab = el('div', 'cabPc'), t = el('div');
    t.append(botao('← Cadastros', () => P.ir('cad'), 'liga volta'), el('h1', '', 'Colar lista de itens'), el('div', 'sub', e.nome + ' › ' + local + (grupo ? ' › ' + grupo.nome : '')));
    cab.append(t, bGravar);
    const topo = filtros(empresaFiltro(() => { ci.grupo = ''; }),
      filtro('Setor', C.locaisDe(e).map(x => [x, x]), local, v => A.irPara(e.id, v)),
      filtro('Grupo', e.setores.map(s => [s.id, s.nome]), ci.grupo, v => { ci.grupo = v; P.pintar(); }));
    const faixa = el('div', 'faixa'), caixa = el('div', 'caixa rolar');
    /* Item que já está em outro grupo: quem decide é a pessoa. As escolhas valem para este grupo. */
    const marca = (x, n) => [e.id, local, grupo && grupo.id, n, x.cod, x.nome].join('|');
    const lidas = () => grupo ? C.previaCadastro(e, grupo, local, ci.texto).map((x, n) => Object.assign(x, { marca: marca(x, n) })) : [];
    const entra = x => x.estado === 'novo' || x.estado === 'existe' || (x.estado === 'outro' && ci.escolhas[x.marca] === 'criar');
    function desenhar() {
      if (!ci.texto.trim()) {
        const x = el('textarea'); x.id = 'pcColarItens'; x.placeholder = 'Copie a lista (código e nome) e cole aqui (Ctrl+V)'; x.setAttribute('aria-label', 'Lista de itens');
        x.oninput = () => { if (x.value.trim()) { ci.texto = x.value; ci.escolhas = {}; desenhar(); } };
        faixa.replaceChildren(x); bGravar.disabled = true;
        return caixa.replaceChildren(el('p', 'nota', 'Nada colado ainda. Valem duas colunas (código e nome) ou só o nome. A unidade pode vir numa terceira coluna.'));
      }
      const todas = lidas(), conta = estado => todas.filter(x => x.estado === estado).length;
      const novos = conta('novo'), existem = conta('existe'), outros = conta('outro');
      const duvidas = todas.filter(x => x.estado === 'outro' && !ci.escolhas[x.marca]).length;
      const resumo = el('span'); resumo.append(el('strong', '', todas.length + (todas.length === 1 ? ' linha colada' : ' linhas coladas')),
        el('span', 'nota', ' · ' + novos + (novos === 1 ? ' nova' : ' novas') + ' · ' + existem + (existem === 1 ? ' já existe' : ' já existem') + (outros ? ' · ' + outros + ' em outro grupo' : '') + ' · para trocar, aperte Ctrl+V'));
      if (duvidas) resumo.append(el('strong', 'nota', ' · ' + duvidas + (duvidas === 1 ? ' linha para confirmar' : ' linhas para confirmar')));
      faixa.replaceChildren(resumo, botao('Limpar', () => { ci.texto = ''; ci.escolhas = {}; desenhar(); }, 'btn peq'));
      bGravar.disabled = duvidas > 0 || !todas.some(entra) || !A.pode('importar');
      const SIT = { novo: 'Item novo', existe: 'Já existe (atualiza)', invalido: 'Sem nome', repetido: 'Repetido (não entra)', desligado: 'Desligado (não entra)' };
      caixa.replaceChildren(tabela(['Cód.', 'Item', 'Unid.', 'Situação'], todas.map(x => {
        const tr = el('tr'); celula(tr, x.cod); const tdNome = celula(tr, x.nome, 'semi'); celula(tr, x.un);
        if (x.estado !== 'outro') { celula(tr, el('span', 'sit' + (x.estado === 'novo' ? ' ok' : ' pilula falta'), SIT[x.estado])); return tr; }
        tdNome.append(el('div', 'avisoSoma', 'Já está no grupo ' + x.grupo + (C.norm(x.outro) !== C.norm(x.nome) ? ' como “' + x.outro + '”' : '')));
        const sel = el('select'); sel.setAttribute('aria-label', 'O que fazer com ' + x.nome);
        for (const [v, t] of [['', 'Escolha…'], ['nao', 'Não criar (fica em ' + x.grupo + ')'], ['criar', 'Criar também em ' + grupo.nome]]) { const o = el('option', '', t); o.value = v; sel.append(o); }
        sel.value = ci.escolhas[x.marca] || '';
        sel.onchange = () => { ci.escolhas[x.marca] = sel.value; const topoAntes = caixa.scrollTop; desenhar(); caixa.scrollTop = topoAntes; };
        celula(tr, sel); return tr;
      })), el('p', 'nota', 'Vai para ' + e.nome + ' › ' + local + (grupo ? ' › ' + grupo.nome : '') + '. Itens que já existem neste grupo só têm o nome, a unidade e o código atualizados; o saldo e a contagem ficam.'));
    }
    bGravar.onclick = () => {
      if (!grupo || !ci.texto.trim()) return;
      const todas = lidas(), recusada = x => x.estado === 'outro' && !entra(x), fora = todas.filter(recusada).length;
      /* As repetidas, sem nome e desligadas seguem para a gravação, que as lista como ignoradas. */
      const r = A.colarItens(e.id, local, grupo.id, todas.filter(x => !recusada(x) && !(x.de && recusada(x.de))).map(x => x.l));
      ci.texto = ''; ci.escolhas = {};
      alert(r.novos + (r.novos === 1 ? ' item novo' : ' itens novos') + ', ' + r.atualizados + (r.atualizados === 1 ? ' atualizado' : ' atualizados') + (fora ? ', ' + fora + (fora === 1 ? ' não criado (já está em outro grupo)' : ' não criados (já estão em outro grupo)') : '') + '.' + (r.ignorados.length ? '\n\nLinhas ignoradas (' + r.ignorados.length + '):\n' + r.ignorados.slice(0, 20).join('\n') : '') + '\n\nToque em Enviar para o celular para levar a lista.');
      P.ir('cad');
    };
    desenhar();
    raiz.replaceChildren(cab, faixa, topo, caixa);
  };
  addEventListener('paste', ev => {
    if (!P.desk() || P.pagina() !== 'itens' || /INPUT|TEXTAREA|SELECT/.test(ev.target.tagName) || document.querySelector('dialog[open]')) return;
    const t = ev.clipboardData && ev.clipboardData.getData('text');
    if (t && t.trim()) { ev.preventDefault(); ci.texto = t; P.pintar(); }
  });

  /* ---------- Requisição ---------- */
  const req = { id: '', grupo: '', mostrar: 'todos' };
  const ideais = { empresa: '', v: null, erro: '', pendentes: {}, estado: '' };
  const extras = { chave: '', marcas: {}, pronto: false };
  async function carregarIdeais() {
    const empresa = nomeArq();
    if (ideais.empresa === empresa) return;
    Object.assign(ideais, { empresa, v: null, erro: '', pendentes: {}, estado: '' });
    try { ideais.v = (await A.chamar('ideais', { auth: A.auth(), empresa })).ideais; }
    catch (e) { ideais.erro = recusa(e); }
    P.depois();
  }
  let gravando = Promise.resolve();
  function gravarIdeais(avisar) {
    const empresa = ideais.empresa;
    gravando = gravando.then(async () => {
      const itens = Object.assign({}, ideais.pendentes);
      if (!Object.keys(itens).length) return;
      avisar('Salvando…');
      try {
        await A.chamar('salvarIdeais', { auth: A.auth(), empresa, itens });
        for (const k in itens) if (ideais.pendentes[k] === itens[k]) delete ideais.pendentes[k];
        avisar('Ideal salvo.');
      } catch (e) { avisar('O ideal NÃO foi salvo. ' + recusa(e)); }
    });
  }
  /* A conferência de cada grupo: a do ID escolhido ou a última já enviada. */
  const enviadas = local => daEmpresa().filter(c => c.local === local && (c.enviada || c.concluida)).sort((a, b) => b.id - a.id);
  async function carregarContados(confs) {
    const chave = confs.map(c => c.id).join(',') + '|' + (confs[0] || {}).empresa;
    if (extras.chave === chave && Date.now() - extras.quando < 20000) return;
    Object.assign(extras, { chave, quando: Date.now(), pronto: extras.chave === chave && extras.pronto });
    try {
      const marcas = {};
      for (const c of confs) {
        await contagensDe(c);
        try { Object.assign(marcas, (await A.chamar('marcacoes', { auth: A.auth(), empresa: c.empresa, data: c.data })).marcas); } catch (e) { /* sem observações: segue */ }
      }
      Object.assign(extras, { marcas, pronto: true });
    } catch (e) { dados.erro = recusa(e); }
    P.depois();
  }

  /* Tela de antes: só enquanto o script do Google não tem as requisições. */
  const telaAntiga = raiz => {
    const e = A.emp(), local = A.loc();
    const bCopiar = botao('Copiar lista', null, 'botao p'); bCopiar.id = 'pcCopiar';
    const cab = cabecaAcao('Requisição', bCopiar, true), topo = filtros();
    raiz.replaceChildren(cab, topo);
    if (!A.servidor()) { topo.append(empresaFiltro()); return semServidor(raiz); }
    carregar(); carregarIdeais();
    const escolhida = daEmpresa().find(c => String(c.id) === req.id && c.local === local);
    if (!escolhida) req.id = '';
    const grupos = Q.gruposDoLocal(e, local);
    if (escolhida) req.grupo = escolhida.grupo;
    if (req.grupo && !grupos.includes(req.grupo)) req.grupo = '';
    const verGrupos = req.grupo ? [req.grupo] : grupos;
    const confs = escolhida ? [escolhida] : verGrupos.map(g => enviadas(local).find(c => c.grupo === g)).filter(Boolean);
    topo.append(
      filtro('ID', [['', 'Última de cada grupo'], ...daEmpresa().filter(c => c.enviada || c.concluida).sort((a, b) => b.id - a.id)
        .map(c => [String(c.id), Q.idTxt(c.id) + ' ' + c.local + ' · ' + Q.nomeGrupo(e, c.grupo) + ' ' + curta(c.data)])], req.id, v => {
        const c = daEmpresa().find(x => String(x.id) === v);
        req.id = v; if (!v) req.grupo = '';
        if (c && c.local !== local) A.irPara(e.id, c.local); else P.pintar();
      }),
      empresaFiltro(() => { req.id = ''; req.grupo = ''; dados.quando = 0; }),
      filtro('Setor', C.locaisDe(e).map(x => [x, x]), local, v => { req.id = ''; req.grupo = ''; A.irPara(e.id, v); }),
      filtro('Grupo', [['', 'Todos'], ...grupos.map(g => [g, Q.nomeGrupo(e, g)])], req.grupo, v => { req.grupo = v; req.id = ''; P.pintar(); }),
      filtro('Mostrar', [['todos', 'Todos os itens'], ['req', 'Só a requisitar']], req.mostrar, v => { req.mostrar = v; P.pintar(); }));
    if (dados.erro || ideais.erro) raiz.append(el('p', 'nota', dados.erro || ideais.erro));
    if (!dados.conferencias || !ideais.v) return raiz.append(el('p', 'nota', dados.erro || ideais.erro ? 'Nada para mostrar.' : 'Buscando…'));
    if (confs.length) carregarContados(confs);

    const contados = new Map();
    for (const c of confs) {
      const r = K.aplicarMarcas(Q.resultado(e, c, contagensGuardadas(c), pedidoDe(c)), extras.marcas);
      for (const l of r.linhas) if (l.fisico !== null && K.etapa(l) !== 'recontagem') contados.set(l.chave, l.fisico);
    }
    const linhas = verGrupos.flatMap(g => Q.itens(e, local, g)).map(x => {
      const k = K.chave(x.it);
      return { k, it: x.it, contado: contados.has(k) ? contados.get(k) : null };
    }).sort((a, b) => a.it.nome.localeCompare(b.it.nome, 'pt-BR'));
    const pedirDe = l => Q.requisitar(ideais.v[l.k], l.contado);
    const aPedir = () => linhas.filter(l => pedirDe(l) > 0);

    const resumo = el('strong'), salvo = el('span', 'nota');
    salvo.setAttribute('role', 'status'); resumo.id = 'pcResumo';
    const avisar = t => { salvo.textContent = t; };
    const contar = () => {
      const n = aPedir().length;
      resumo.textContent = 'A requisitar ' + n + (n === 1 ? ' item' : ' itens') + ' no HITS PMS';
      bCopiar.disabled = !n;
    };
    bCopiar.onclick = async () => {
      const texto = aPedir().map(l => l.it.nome + '  ' + C.fmt(pedirDe(l))).join('\n');
      try { await navigator.clipboard.writeText(texto); avisar('Lista copiada (' + aPedir().length + ').'); }
      catch (x) { prompt('Copie a lista:', texto); }
    };
    const lote = el('div', 'lote plano');
    lote.append(resumo, el('span', 'nota', confs.length ? 'Contagem: ' + confs.map(c => Q.idTxt(c.id)).join(', ') + (extras.pronto ? '' : ' (buscando…)') : 'Nenhuma conferência enviada neste setor.'), salvo);

    const ver = linhas.filter(l => req.mostrar === 'todos' || pedirDe(l) > 0);
    const t = el('table'), h1 = el('tr'), h2 = el('tr');
    const th = (texto, cls, linhasTh, colunas) => { const c = el('th', cls || '', texto); if (linhasTh) c.rowSpan = linhasTh; if (colunas) c.colSpan = colunas; return c; };
    h1.append(th('Cód.', '', 2), th('Produto', '', 2), th('Ideal', 'c grupoIdeal', 0, 3), th('Contado', 'n', 2), th('Requisitar', 'n', 2));
    h2.append(th('Restaurante', 'n'), th('Bar da Piscina', 'n'), th('Bar Molhado', 'n'));
    t.append(h1, h2);
    for (const l of ver) {
      const tr = el('tr');
      celula(tr, l.it.cod); celula(tr, l.it.nome, 'semi');
      const campos = ['Restaurante', 'Bar da Piscina', 'Bar Molhado'].map((ponto, i) => {
        const c = el('input', 'ideal'), v = (ideais.v[l.k] || [])[i];
        c.inputMode = 'decimal'; c.autocomplete = 'off'; c.value = typeof v === 'number' ? C.fmt(v) : '';
        c.disabled = !pode(); c.setAttribute('aria-label', 'Ideal ' + ponto + ': ' + l.it.nome);
        celula(tr, c, 'n');
        return c;
      });
      celula(tr, l.contado === null ? '—' : C.fmt(l.contado), 'n');
      const pedirTd = celula(tr, '', 'n pedir');
      const mostrarPedir = () => {
        const q = pedirDe(l);
        pedirTd.replaceChildren(...(q === null ? [] : [el(q > 0 ? 'strong' : 'span', q > 0 ? 'pedirN' : 'zero', C.fmt(q))]));
      };
      campos.forEach(c => {
        c.onchange = () => {
          const novos = campos.map(x => { if (!x.value.trim()) return null; const n = C.numsContagem(x.value); return n ? C.arred(n.reduce((a, b) => a + b, 0)) : undefined; });
          if (novos.includes(undefined)) { avisar('Digite só números no ideal.'); return; }
          const vazio = novos.every(n => n === null);
          if (vazio) delete ideais.v[l.k]; else ideais.v[l.k] = novos;
          ideais.pendentes[l.k] = vazio ? null : novos;
          mostrarPedir(); contar(); gravarIdeais(avisar);
        };
      });
      mostrarPedir();
      t.append(tr);
    }
    const caixa = el('div', 'caixa rolar');
    raiz.append(lote);
    caixa.append(ver.length ? t : el('p', 'nota', req.mostrar === 'req' ? 'Nada a requisitar. Preencha o ideal em “Todos os itens”.' : 'Nenhum item neste setor.'));
    raiz.append(caixa);
    contar();
  };

  /* ---------- Requisições personalizadas ---------- */
  const rq = { lista: null, erro: '', quando: 0, quem: '', antigo: false, buscando: false, id: '', conf: '', pendentes: {} };
  const LEMBRA = 'conferencia-estoque-v1-requisicao';
  const lembrada = () => { try { return localStorage.getItem(LEMBRA) || ''; } catch (e) { return ''; } };
  const escolherReq = id => { rq.id = String(id); rq.conf = ''; try { localStorage.setItem(LEMBRA, rq.id); } catch (e) { /* sem memória: segue */ } };
  /* O que ainda não chegou ao Google continua na tela. */
  function receber(lista) {
    for (const r of lista) for (const [k, v] of Object.entries(rq.pendentes[r.id] || {})) { if (v) r.valores[k] = v; else delete r.valores[k]; }
    rq.lista = lista;
  }
  async function carregarReqs() {
    const quem = A.usuario() || '';
    if (rq.buscando || (rq.quem === quem && Date.now() - rq.quando < 20000)) return;
    Object.assign(rq, { buscando: true, quem, quando: Date.now() });
    try { receber((await A.chamar('requisicoes', { auth: A.auth() })).requisicoes); rq.antigo = false; rq.erro = ''; }
    catch (e) { if (/desconhecid/i.test(e.message)) rq.antigo = true; else rq.erro = recusa(e); }
    rq.buscando = false; P.depois();
  }
  const empDe = r => A.empresas().find(x => C.nomeArq(x.nome) === r.empresa);
  const rotuloReq = r => {
    const e = empDe(r), nomes = r.grupos.map(g => Q.nomeGrupo(e, g));
    return e.nome + ' · ' + r.local + ' · ' + (nomes.length > 2 ? nomes[0] + ' e mais ' + (nomes.length - 1) : nomes.join(', '));
  };
  async function salvarDefinicao(requisicao, valores) {
    const r = await A.chamar('salvarRequisicao', { auth: A.auth(), requisicao, valores });
    receber(r.requisicoes); escolherReq(r.id);
  }
  let filaQ = Promise.resolve();
  function gravarQuantidades(id, avisar) {
    filaQ = filaQ.then(async () => {
      const itens = Object.assign({}, rq.pendentes[id]);
      if (!Object.keys(itens).length) return;
      avisar('Salvando…');
      try {
        await A.chamar('salvarQuantidades', { auth: A.auth(), id, itens });
        for (const k in itens) if (rq.pendentes[id][k] === itens[k]) delete rq.pendentes[id][k];
        avisar('Quantidade salva.');
      } catch (e) { avisar('A quantidade NÃO foi salva. ' + recusa(e)); }
    });
  }
  function janela(titulo, nos, textoOk, aoSalvar, aoExcluir) {
    const d = el('dialog', 'dNovoCad dReq'), f = el('form'), erro = el('div', 'erroCad'), acoes = el('div', 'acoesCad');
    erro.setAttribute('role', 'alert');
    const ok = el('button', 'btn p', textoOk); ok.type = 'submit';
    const rodar = async fn => {
      ok.disabled = true; erro.textContent = '';
      try { const msg = await fn(); if (msg) { erro.textContent = msg; ok.disabled = false; return; } d.close(); }
      catch (e) { erro.textContent = recusa(e); ok.disabled = false; }
    };
    if (aoExcluir) acoes.append(botao(aoExcluir[0], () => { if (confirm(aoExcluir[1])) rodar(aoExcluir[2]); }, 'btn excluirReq'));
    acoes.append(botao('Cancelar', () => d.close(), 'btn'), ok);
    f.append(el('h3', '', titulo), ...nos, erro, acoes);
    f.onsubmit = ev => { ev.preventDefault(); rodar(aoSalvar); };
    d.append(f); document.body.append(d);
    d.addEventListener('close', () => { d.remove(); P.depois(); });
    d.showModal();
    return d;
  }
  const campoReq = (rotulo, no) => { const l = el('label', 'campoCad', rotulo); l.append(no); return l; };
  const opcao = (v, t) => { const o = el('option', '', t); o.value = v; return o; };
  /* Os ideais da tela antiga entram na primeira requisição que mostrar aqueles itens. */
  async function aproveitarIdeais(e, local, grupos) {
    const antigos = (await A.chamar('ideais', { auth: A.auth(), empresa: C.nomeArq(e.nome) })).ideais || {};
    const chaves = grupos.flatMap(g => Q.itens(e, local, g)).map(x => K.chave(x.it)).filter(k => antigos[k]);
    const colunas = ['Restaurante', 'Bar da Piscina', 'Bar Molhado'].map((nome, i) => ({ id: 'c' + (i + 1), nome, i }))
      .filter(c => chaves.some(k => typeof antigos[k][c.i] === 'number'));
    const valores = {};
    for (const k of chaves) for (const c of colunas) if (typeof antigos[k][c.i] === 'number') (valores[k] = valores[k] || {})[c.id] = antigos[k][c.i];
    return { colunas: colunas.map(c => ({ id: c.id, nome: c.nome })), valores };
  }
  /* Nova requisição, ou a edição de setor e grupos de uma que já existe. */
  function janelaRequisicao(r) {
    const empresa = el('select'), setor = el('select'), caixa = el('fieldset');
    empresa.replaceChildren(...A.empresas().map(x => opcao(x.id, x.nome)));
    empresa.value = (r ? empDe(r) : A.emp()).id; empresa.disabled = !!r;
    const emp = () => A.empresas().find(x => x.id === empresa.value);
    const verGrupos = marcados => {
      const nomes = Q.gruposDoLocal(emp(), setor.value);
      caixa.replaceChildren(el('legend', '', 'Grupos'), ...(nomes.length ? nomes.map(g => {
        const l = el('label'), c = el('input'); c.type = 'checkbox'; c.value = g; c.checked = marcados.includes(g);
        l.append(c, el('span', '', Q.nomeGrupo(emp(), g))); return l;
      }) : [el('p', 'nota', 'Este setor não tem itens.')]));
    };
    const verSetores = (valor, marcados) => {
      const locais = C.locaisDe(emp());
      setor.replaceChildren(...locais.map(x => opcao(x, x)));
      setor.value = locais.includes(valor) ? valor : locais[0];
      verGrupos(marcados);
    };
    empresa.onchange = () => verSetores(setor.value, []);
    setor.onchange = () => verGrupos([]);
    verSetores(r ? r.local : A.loc(), r ? r.grupos : []);
    janela(r ? 'Editar requisição' : 'Nova requisição', [campoReq('Empresa', empresa), campoReq('Setor', setor), caixa], r ? 'Salvar' : 'Criar requisição', async () => {
      const grupos = [...caixa.querySelectorAll('input:checked')].map(c => c.value);
      if (!grupos.length) return 'Marque pelo menos um grupo.';
      const def = { id: r ? r.id : 0, empresa: C.nomeArq(emp().nome), local: setor.value, grupos, colunas: r ? r.colunas : [] };
      let valores = {};
      if (!r) { const velhos = await aproveitarIdeais(emp(), setor.value, grupos); def.colunas = velhos.colunas; valores = velhos.valores; }
      await salvarDefinicao(def, valores);
    });
  }
  /* Criar, renomear ou excluir uma coluna. */
  function janelaColuna(r, col) {
    const nome = el('input'); nome.maxLength = 40; nome.autocomplete = 'off'; nome.required = true; nome.value = col ? col.nome : '';
    const gravar = colunas => salvarDefinicao({ id: r.id, empresa: r.empresa, local: r.local, grupos: r.grupos, colunas });
    janela(col ? 'Coluna ' + col.nome : 'Nova coluna', [campoReq('Nome da coluna', nome)], col ? 'Salvar' : 'Criar coluna', async () => {
      const t = nome.value.trim().replace(/\s+/g, ' ');
      if (!t) return 'Escreva o nome da coluna.';
      if (r.colunas.some(c => c !== col && C.norm(c.nome) === C.norm(t))) return 'Já existe uma coluna com esse nome.';
      const proximo = 'c' + (Math.max(0, ...r.colunas.map(c => Number(c.id.slice(1)))) + 1);
      await gravar(col ? r.colunas.map(c => c === col ? { id: c.id, nome: t } : c) : [...r.colunas, { id: proximo, nome: t }]);
    }, col ? ['Excluir coluna', 'Excluir a coluna ' + col.nome + ' e as quantidades dela?', () => gravar(r.colunas.filter(c => c !== col))] : null);
    nome.focus();
  }
  async function excluirReq(r) {
    if (!confirm('Excluir a requisição ' + rotuloReq(r) + '? As quantidades digitadas nela serão apagadas.')) return;
    try { receber((await A.chamar('excluirRequisicao', { auth: A.auth(), id: r.id })).requisicoes); delete rq.pendentes[r.id]; rq.erro = ''; }
    catch (e) { rq.erro = recusa(e); }
    P.pintar();
  }

  P.telas.req = raiz => {
    if (A.servidor()) carregarReqs();
    if (rq.antigo) {
      telaAntiga(raiz);
      raiz.append(el('p', 'nota', 'Para criar as suas próprias requisições, falta atualizar o script do Google.'));
      return;
    }
    const bCopiar = botao('Copiar lista', null, 'botao p'); bCopiar.id = 'pcCopiar'; bCopiar.disabled = true;
    const acoes = el('div', 'acoesPc'), bNova = botao('+ Nova requisição', () => janelaRequisicao(), 'btn');
    bNova.id = 'pcNovaReq'; bNova.disabled = !rq.lista;
    if (pode()) acoes.append(bNova);
    acoes.append(bCopiar);
    raiz.replaceChildren(cabecaAcao('Requisição', acoes, true));
    if (!A.servidor()) return semServidor(raiz);
    carregar();
    if (rq.erro) raiz.append(el('p', 'nota', rq.erro));
    if (!rq.lista) return raiz.append(el('p', 'nota', rq.erro ? 'Nada para mostrar.' : 'Buscando…'));
    const todas = rq.lista.filter(empDe).sort((a, b) => rotuloReq(a).localeCompare(rotuloReq(b), 'pt-BR'));
    if (!todas.length) return raiz.append(el('p', 'nota', 'Nenhuma requisição criada. Use “+ Nova requisição” para escolher a empresa, o setor e os grupos.'));
    const achar = id => todas.find(x => String(x.id) === id);
    const r = achar(rq.id) || achar(lembrada()) || todas.find(x => x.empresa === nomeArq()) || todas[0];
    rq.id = String(r.id);
    const e = empDe(r), local = r.local;

    const doSetor = (dados.conferencias || []).filter(c => c.empresa === r.empresa && c.local === local && r.grupos.includes(c.grupo) && (c.enviada || c.concluida) && !(c.concluida && (c.encerrada || c.motivoEncerramento || c.motivo))).sort((a, b) => b.id - a.id);
    const escolhida = doSetor.find(c => String(c.id) === rq.conf);
    if (!escolhida) rq.conf = '';
    const verGrupos = escolhida ? [escolhida.grupo] : r.grupos;
    const confs = escolhida ? [escolhida] : verGrupos.map(g => doSetor.find(c => c.grupo === g)).filter(Boolean);

    const topo = filtros();
    const sel = filtro('Requisição', todas.map(x => [String(x.id), rotuloReq(x)]), rq.id, v => { escolherReq(v); P.pintar(); });
    sel.classList.add('seletorReq');
    topo.append(sel);
    if (pode()) {
      const tres = tresPontos('req' + r.id, [['Editar requisição', () => janelaRequisicao(r)], ['Excluir requisição', () => excluirReq(r)]]);
      tres.setAttribute('aria-label', 'Opções da requisição'); tres.classList.add('tresReq');
      topo.append(tres);
    }
    topo.append(
      filtro('ID', [['', 'Última de cada grupo'], ...doSetor.map(c => [String(c.id), Q.idTxt(c.id) + ' ' + Q.nomeGrupo(e, c.grupo) + ' ' + curta(c.data)])], rq.conf, v => { rq.conf = v; P.pintar(); }),
      filtro('Mostrar', [['todos', 'Todos os itens'], ['req', 'Só a requisitar']], req.mostrar, v => { req.mostrar = v; P.pintar(); }));
    raiz.append(topo);
    if (dados.erro) raiz.append(el('p', 'nota', dados.erro));
    if (!dados.conferencias) return raiz.append(el('p', 'nota', dados.erro ? 'Nada para mostrar.' : 'Buscando…'));
    if (confs.length) carregarContados(confs);

    const contados = new Map();
    for (const c of confs) {
      const res = K.aplicarMarcas(Q.resultado(e, c, contagensGuardadas(c), pedidoDe(c)), extras.marcas);
      for (const l of res.linhas) if (l.fisico !== null && K.etapa(l) !== 'recontagem') contados.set(l.chave, l.fisico);
    }
    const linhas = verGrupos.flatMap(g => Q.itens(e, local, g)).map(x => {
      const k = K.chave(x.it);
      return { k, it: x.it, contado: contados.has(k) ? contados.get(k) : null };
    }).sort((a, b) => a.it.nome.localeCompare(b.it.nome, 'pt-BR'));
    const pedirDe = l => Q.requisitar(r.colunas.map(c => (r.valores[l.k] || {})[c.id]), l.contado);
    const aPedir = () => linhas.filter(l => pedirDe(l) > 0);

    const resumo = el('strong'), salvo = el('span', 'nota');
    salvo.setAttribute('role', 'status'); resumo.id = 'pcResumo';
    const avisar = t => { salvo.textContent = t; };
    const contar = () => {
      const n = aPedir().length;
      resumo.textContent = 'A requisitar ' + n + (n === 1 ? ' item' : ' itens') + ' no HITS PMS';
      bCopiar.disabled = !n;
    };
    bCopiar.onclick = async () => {
      const texto = aPedir().map(l => l.it.nome + '  ' + C.fmt(pedirDe(l))).join('\n');
      try { await navigator.clipboard.writeText(texto); avisar('Lista copiada (' + aPedir().length + ').'); }
      catch (x) { prompt('Copie a lista:', texto); }
    };
    const lote = el('div', 'lote plano');
    lote.append(resumo, el('span', 'nota', confs.length ? 'Contagem: ' + confs.map(c => Q.idTxt(c.id)).join(', ') + (extras.pronto ? '' : ' (buscando…)') : 'Nenhuma conferência enviada neste setor.'), salvo);
    if (!r.colunas.length && pode()) lote.append(el('span', 'nota', 'Use o + da tabela para criar a primeira coluna.'));

    const ver = linhas.filter(l => req.mostrar === 'todos' || pedirDe(l) > 0);
    const t = el('table', 'tabReq'), h = el('tr');
    h.append(el('th', '', 'Cód.'), el('th', '', 'Produto'));
    for (const c of r.colunas) {
      const th = el('th', 'n', c.nome);
      if (pode()) { const b = botao('✎', () => janelaColuna(r, c), 'lapis'); b.setAttribute('aria-label', 'Renomear ou excluir a coluna ' + c.nome); th.append(b); }
      h.append(th);
    }
    if (pode() && r.colunas.length < 12) {
      const th = el('th', 'c colMais'), b = botao('+', () => janelaColuna(r), 'maisCol');
      b.setAttribute('aria-label', 'Nova coluna'); th.append(b); h.append(th);
    }
    h.append(el('th', 'n', 'Contado'), el('th', 'n', 'Requisitar'));
    t.append(h);
    for (const l of ver) {
      const tr = el('tr');
      celula(tr, l.it.cod); celula(tr, l.it.nome, 'semi');
      const campos = r.colunas.map(col => {
        const c = el('input', 'ideal'), v = (r.valores[l.k] || {})[col.id];
        c.inputMode = 'decimal'; c.autocomplete = 'off'; c.value = typeof v === 'number' ? C.fmt(v) : '';
        c.disabled = !pode(); c.setAttribute('aria-label', col.nome + ': ' + l.it.nome);
        celula(tr, c, 'n');
        return c;
      });
      if (pode() && r.colunas.length < 12) celula(tr, '');
      celula(tr, l.contado === null ? '—' : C.fmt(l.contado), 'n');
      const pedirTd = celula(tr, '', 'n pedir');
      const mostrarPedir = () => {
        const q = pedirDe(l);
        pedirTd.replaceChildren(...(q === null ? [] : [el(q > 0 ? 'strong' : 'span', q > 0 ? 'pedirN' : 'zero', C.fmt(q))]));
      };
      campos.forEach(c => {
        c.onchange = () => {
          const novos = {};
          for (let i = 0; i < campos.length; i++) {
            if (!campos[i].value.trim()) continue;
            const n = C.numsContagem(campos[i].value);
            if (!n) { avisar('Digite só números.'); return; }
            novos[r.colunas[i].id] = C.arred(n.reduce((a, b) => a + b, 0));
          }
          const vazio = !Object.keys(novos).length;
          /* A lista pode ter sido relida enquanto a tela estava aberta. */
          for (const alvo of new Set([r, rq.lista.find(x => x.id === r.id)])) if (alvo) { if (vazio) delete alvo.valores[l.k]; else alvo.valores[l.k] = novos; }
          (rq.pendentes[r.id] = rq.pendentes[r.id] || {})[l.k] = vazio ? null : novos;
          mostrarPedir(); contar(); gravarQuantidades(r.id, avisar);
        };
      });
      mostrarPedir();
      t.append(tr);
    }
    const tabelaCaixa = el('div', 'caixa rolar');
    raiz.append(lote);
    tabelaCaixa.append(t);
    if (!ver.length) tabelaCaixa.append(el('p', 'nota', req.mostrar === 'req' ? 'Nada a requisitar. Preencha as quantidades em “Todos os itens”.' : 'Nenhum item nesses grupos.'));
    raiz.append(tabelaCaixa);
    contar();
  };

  /* A tela Início se atualiza sozinha enquanto está aberta. */
  setInterval(() => {
    if (document.visibilityState === 'visible' && P.desk() && P.pagina() === 'inicio' && !document.querySelector('dialog[open]') && A.identificado()) carregar(true);
  }, 30000);
  P.pintar();
})();
