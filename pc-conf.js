/* Telas do computador ligadas às conferências: Início, Informar saldo e Requisição (a aba e o cadastro dela). */
(function () {
  'use strict';
  const A = window.App, C = window.Core, K = window.Comparar, Q = window.Conf, P = window.PC;
  const { el, botao, filtro } = P;
  const $ = id => document.getElementById(id);
  const dataBR = d => d ? d.split('-').reverse().join('/') : '';
  const curta = d => dataBR(d).slice(0, 5);
  const nomeArq = () => C.nomeArq(A.emp().nome);
  const pode = () => A.identificado() && A.pode('criar');
  const podeAgenda = () => A.identificado() && A.pode('agenda');
  const liberado = id => !$(id).hidden && !$(id).closest('section').hidden;

  /* ---------- dados do Google ---------- */
  const dados = { conferencias: null, contagens: {}, saldos: {}, erro: '', quando: 0, quem: '' };
  let buscando = null;
  /* A VIRADA (22/12/2026): o que o banco já faz não se pergunta mais ao
     Google. A planilha dele parou naquele dia, então a resposta dela é
     "não tem nada" — e essa resposta vazia apagava a tela. */
  const noBanco = acao => { try { return !!(window.Virada && window.Virada.cuidaDe(acao)); } catch (e) { return false; } };
  /* Quem mexe na lista avisa aqui. Uma busca que começou ANTES da mexida não
     pode sobrescrever o resultado dela (a tela Conferência já faz assim, com
     o contador `vez`): era o que fazia a conferência recém-criada sumir. */
  let mexida = 0;
  const guardarLista = l => { dados.conferencias = l; mexida++; };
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
    if (!voando[k]) voando[k] = A.chamar('contagens', { auth: A.auth(), empresa, data: d, soDia: true })
      .then(r => { dados.contagens[k] = { quando: Date.now(), l: lerContagens(r) }; })
      .finally(() => { delete voando[k]; });
    return voando[k];
  }
  /* Etapa 7: a lista de conferências pode vir do banco, com a chavinha
     "Ler as conferências do banco". Em qualquer dúvida o banco.js devolve
     nada e a tela pede ao Google. Criar, concluir e excluir continuam indo
     só ao Google, que é quem dá o número; o banco recebe a cópia depois.
     Depois da virada (22/12/2026) quem dá o número é o banco, e a conferência
     do dia NASCE lá — o relógio das 6h roda dentro do Postgres. Por isso o
     banco vem primeiro e o Google só entra quando o banco não responde:
     `doGoogle` é a resposta que já veio junto no pedido da memória, e ela não
     tem as conferências de hoje.
     23/12/2026: sendo o banco o ORIGINAL, o Google deixa de ser plano B.
     Cair para a planilha parada é pior do que não ler: a tela ficava calma e
     errada, mostrando conferências que não existem mais e escondendo as de
     hoje. Agora, em vez disso, a busca falha, a tela diz por quê e MANTÉM o
     que já estava nela. */
  async function listaConferencias(auth, doGoogle) {
    const original = noBanco('criarConferencia');
    if (window.Banco) {
      try { const r = await window.Banco.lerConferencias(); if (r) return { conferencias: r, doBanco: true }; }
      catch (e) { if (original) throw e; /* senão, vale o Google */ }
    }
    if (original) throw new Error('Não consegui ler as conferências do banco agora. A tela continua mostrando o que já tinha; toque em atualizar (↻) daqui a pouco.');
    return doGoogle || A.chamar('conferencias', { auth });
  }
  /* A cópia só existe enquanto o Google é o dono. Depois da virada o banco é
     o original: escrever a lista de volta nele seria a cópia por cima do
     original — e basta uma conferência não encaixar para `espelharConferencias`
     apagar a marca de TODAS e a tela ficar vazia. */
  const copiarConf = l => { try { if (window.Banco && l && !noBanco('criarConferencia')) window.Banco.espelharConferencias(l, true).catch(() => {}); } catch (e) { /* nunca atrapalha */ } };
  /* A lista do Google parou em 22/12/2026. Sem esta trava, ela era copiada por cima do banco a cada dez minutos de
     tela aberta: a regra alterada voltava ao que era e a excluída renascia (achado em 24/12/2026). */
  const copiarAg = l => { try { if (window.Banco && l && !noBanco('agendamentos')) window.Banco.espelharAgendamentos(l).catch(() => {}); } catch (e) { /* nunca atrapalha */ } };
  const copiarReq = l => { try { if (window.Banco && l && !noBanco('requisicoes')) window.Banco.espelharRequisicoes(l).catch(() => {}); } catch (e) { /* nunca atrapalha */ } };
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
  /* O saldo congelado de cada conferência. Quem grava agora é o banco
     (virada.js, `guardarSaldo` e `congelar`), então é lá que se pergunta
     primeiro — como a tela Conferência já fazia. O Google continua valendo
     para as conferências abertas ANTES da virada, cujo saldo foi congelado
     lá e nunca veio para cá. */
  async function saldosGuardados(empresa, datas, auth) {
    if (noBanco('saldosGuardados')) return (await A.chamar('saldosGuardados', { auth, empresa, datas })).saldos;
    const junta = {}, faltam = [];
    for (const d of datas) {
      let r = null;
      if (window.Banco) { try { r = await window.Banco.lerGuardados(empresa, d); } catch (e) { r = null; } }
      if (r) Object.assign(junta, r); else faltam.push(d);
    }
    if (faltam.length) {
      try { Object.assign(junta, (await A.chamar('saldosGuardados', { auth, empresa, datas: faltam })).saldos || {}); }
      catch (e) { /* script antigo ou sem resposta: vale o que veio do banco */ }
    }
    return Object.keys(junta).length ? junta : dados.saldos;
  }
  function carregar(forcar) {
    if (buscando || !A.servidor() || !A.identificado()) return buscando;
    const quem = A.usuario() + '|' + nomeArq();
    if (!forcar && dados.quem === quem && Date.now() - dados.quando < 20000) return null;
    if (dados.quem !== quem) lembrar();
    dados.quem = quem; dados.quando = Date.now();
    const vezLista = mexida;
    buscando = (async () => {
      try {
        const empresa = nomeArq(), auth = A.auth(), paraContar = c => c.empresa === empresa && c.enviada && !c.concluida;
        const dias = [...new Set((dados.conferencias || []).filter(paraContar).flatMap(c => Q.dias(c.data, A.hoje())))]
          .filter(d => vencida(empresa + '|' + d, d, forcar));
        /* O pedido "memória" junta várias perguntas numa viagem só — e essa
           viagem é AO GOOGLE (`memoria` não está nos grupos da virada). Então
           só entram nele as perguntas que ainda são do Google. Isto é o que
           estava quebrado: desde a virada nenhuma contagem vai para o Drive,
           o Google respondia "nenhuma contagem hoje", a tela guardava essa
           lista vazia por 20 segundos e NUNCA chegava a perguntar ao banco —
           a conferência contada ficava em "No celular" para sempre. */
        const temConf = !noBanco('criarConferencia'), temCont = !noBanco('contagens');
        const pedidos = [];
        if (temConf) pedidos.push({ acao: 'conferencias', auth });
        if (temCont) for (const d of dias) pedidos.push({ acao: 'contagens', auth, empresa, data: d, soDia: true });
        const prontos = pedidos.length ? await Q.daMemoria(A.chamar, pedidos) : [];
        if (temCont) dias.forEach((d, i) => {
          const p = prontos[i + (temConf ? 1 : 0)];
          if (p) dados.contagens[empresa + '|' + d] = { quando: Date.now(), l: lerContagens(p) };
        });
        const r = await listaConferencias(auth, temConf ? prontos[0] : null);
        if (vezLista !== mexida) return;   /* criaram, enviaram ou excluíram enquanto isto vinha */
        dados.conferencias = r.conferencias; dados.erro = '';
        P.depois(); /* a lista aparece já; as contagens completam a situação em seguida */
        await Promise.all(r.conferencias.filter(paraContar).map(c => contagensDe(c, forcar)));
        /* Conferência de outro dia: vale o saldo guardado dela. */
        const velhos = [...new Set(r.conferencias.filter(paraContar).map(c => c.data).filter(d => d < A.hoje()))];
        if (velhos.length) dados.saldos = await saldosGuardados(empresa, velhos, auth);
        if (vezLista !== mexida) return;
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
    return !!quando && quando >= desde && Q.itensDa(e, c).some(x => x.s.sys[x.it.id] !== undefined);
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
    const conferir = texto => A.pode('ver') ? botao(texto, () => { location.href = 'tratamento.html?id=' + ver; }, 'btn fixo') : null;
    const saldo = (texto, cls) => A.pode('importar') ? botao(texto, () => abrirSaldo(c), cls) : null;
    if (c.concluida) return c.encerrada || c.motivoEncerramento || c.motivo ? { texto: 'Cancelada', cls: 'cancelada', acao: conferir('Ver'), dica: c.motivo || c.motivoEncerramento } : { texto: 'Concluída', cls: 'ok', acao: conferir('Ver') };
    if (!c.enviada) {
      return temSaldo(c) ? { texto: 'Pronto para enviar', cls: 'pronto', acao: saldo('Ver saldo', 'btn fixo') }
        : { texto: 'Falta o saldo', cls: 'falta', acao: saldo('Informar saldo', 'btn fixo p') };
    }
    const r = Q.resultado(e, c, window.Motel.somarNoPdv(e, (A.estado().motel || {})[nomeArq()], c, contagensGuardadas(c), Q.casa), pedidoDe(c), dados.saldos[c.id]);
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
    obs.placeholder = 'Observação (opcional)'; obs.setAttribute('aria-label', 'Observação'); obs.style.cssText = 'width:100%;height:64px;min-height:64px;margin:8px 0;font:inherit';
    const radios = MOTIVOS_ENC.map(t => {
      const l = el('label', ''), r = document.createElement('input'); r.type = 'radio'; r.name = 'encMot'; r.value = t;
      l.style.cssText = 'display:flex;gap:10px;align-items:center;padding:10px 12px;border:1px solid var(--bd-2);border-radius:10px;margin:0 0 8px;cursor:pointer';
      l.append(r, el('span', '', t)); return l;
    });
    const ok = botao('Encerrar conferência', async () => {
      const marcado = d.querySelector('input[name=encMot]:checked');
      if (!marcado) return (msgEl.textContent = 'Escolha o motivo.');
      const motivo = marcado.value, observacao = obs.value.trim();
      const quando = A.hoje() + ' ' + new Date().toTimeString().slice(0, 5);
      ok.disabled = true; msgEl.textContent = 'Encerrando…';
      try {
        guardarLista((await A.chamar('concluirConferencia', { auth: A.auth(), id: c.id, diferencas: 0, encerrada: true, motivo, observacao,
          resultado: { data: c.data, itens: [], encerramento: { motivo, observacao, por: A.usuario(), quando } } })).conferencias);
        copiarConf(dados.conferencias);
        avisoInicio = 'Conferência ' + Q.idTxt(c.id) + ' encerrada. Motivo: ' + motivo + '.';
        fechar(); P.pintar();
      } catch (e) { msgEl.textContent = e.message; ok.disabled = false; }
    }, 'btn p');
    const topo = el('h3', '', 'Encerrar conferência ' + Q.idTxt(c.id));
    const sub = el('p', 'nota', c.local + ' · ' + Q.nomeGrupo(Q.empresaDe(A.empresas(), c.empresa) || A.emp(), c.grupo) + '. Diga por que ela não foi concluída:');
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
  const atraso = d => { const n = Math.round((Date.parse(A.hoje()) - Date.parse(d)) / 864e5); return n === 1 ? 'Aberta desde ontem' : 'Aberta há ' + n + ' dias'; };
  const doDia = () => daEmpresa().filter(c => c.data === dia || !c.concluida && c.data < dia && dia === A.hoje()).sort((a, b) => b.id - a.id);

  /* Sem `uma`, vão todas as conferências novas do dia; com `uma`, só aquela (opção da linha).
     O saldo e a lista de itens vão junto nos dois casos: eles valem para o aparelho inteiro. */
  async function enviar(botaoEnviar, uma) {
    const novas = uma ? [uma] : doDia().filter(c => !c.concluida && !c.enviada);
    if (!novas.length && !confirm('Não há conferência nova nesta lista. Enviar só o saldo aos aparelhos?')) return;
    const semSaldo = novas.filter(c => !temSaldo(c));
    if (semSaldo.length && !confirm(semSaldo.map(c => Q.idTxt(c.id)).join(', ') + (semSaldo.length === 1 ? ' está' : ' estão') + ' sem saldo informado. Enviar mesmo assim?')) return;
    if (botaoEnviar) botaoEnviar.disabled = true;
    avisoInicio = '';
    try {
      /* Antes de sincronizar, que também esvazia a fila: a mensagem precisa saber se o saldo foi. */
      /* Saldo recusado não segura a conferência: vai o aviso junto. */
      let erroSaldo = '';
      const mandar = () => A.mandarSaldos().then(r => !!r, e => { erroSaldo = recusa(e); return false; });
      let saldoFoi = await mandar();
      await A.sincronizar();
      if (A.podeEditar() && A.pendente()) await A.enviarLista(true);
      if (!saldoFoi) saldoFoi = await mandar();
      if (novas.length) guardarLista((await A.chamar('enviarConferencias', { auth: A.auth(), ids: novas.map(c => c.id) })).conferencias);
      avisoInicio = (novas.length ? novas.length + (novas.length === 1 ? ' conferência enviada.' : ' conferências enviadas.') : '') +
        (erroSaldo ? ' O saldo NÃO foi: ' + erroSaldo : saldoFoi ? ' Saldo enviado.' : '');
    } catch (e) { avisoInicio = 'Não foi possível enviar. ' + recusa(e); }
    P.pintar();
  }

  /* ---------- Motéis: liberar os apartamentos na Início ---------- */
  const motelAqui = () => (A.estado().motel || {})[nomeArq()];
  async function liberarAptos(sim, b) {
    if (!sim && !confirm('Cancelar a liberação? "Conferir apartamentos" some dos celulares (o que já foi marcado neles fica guardado).')) return;
    b.disabled = true;
    try {
      await A.liberarApartamentos(nomeArq(), sim);
      avisoInicio = sim ? 'Apartamentos liberados. O celular recebe ao abrir o app com internet (ou ao tocar em atualizar).' : 'Liberação dos apartamentos cancelada.';
    } catch (e) { avisoInicio = 'Não foi possível ' + (sim ? 'liberar' : 'cancelar') + '. ' + recusa(e); }
    P.pintar();
  }
  /* Botão ao lado de "Enviar para o celular" (só motéis): libera os apartamentos nos celulares. O resultado fica na conferência do PDV. */
  function botaoAptos(m) {
    const liberado = m.liberado === dia && dia === A.hoje();
    if (!pode() || dia !== A.hoje()) return null;
    const b = botao(liberado ? '✔ Aptos liberados · cancelar' : 'Liberar aptos para conferência', () => liberarAptos(!liberado, b), 'btn');
    b.id = 'pcLiberarAptos';
    if (liberado) b.title = 'Os celulares já mostram "Conferir apartamentos". Toque para cancelar a liberação.';
    return b;
  }

  /* Finalizadas sem ir para a planilha, de todas as empresas liberadas. `planilha: false` é gravado ao finalizar
     sem gravar; conferência antiga não tem o campo e não entra, porque não há como saber. */
  function faltaGravar() {
    if (!A.pode('finalizar')) return null;
    const l = (dados.conferencias || []).filter(c => c.concluida && !c.encerrada && c.planilha === false && Q.empresaDe(A.empresas(), c.empresa)).sort((a, b) => a.id - b.id);
    if (!l.length) return null;
    const cx = el('section', 'faltaGravar');
    cx.append(el('b', '', l.length === 1 ? '1 conferência finalizada não está na planilha' : l.length + ' conferências finalizadas não estão na planilha'), ...l.map(c => {
      const lin = el('div'), e = Q.empresaDe(A.empresas(), c.empresa);
      lin.append(el('span', '', Q.idTxt(c.id) + ' ' + e.nome + ' · ' + c.local + ' · ' + Q.nomeGrupo(e, c.grupo) + ' · ' + curta(c.data)));
      const b = botao('Gravar agora', () => { location.href = 'tratamento.html?id=' + c.id + '&gravar=1'; }, 'btn p');
      b.setAttribute('aria-label', 'Gravar agora a conferência ' + Q.idTxt(c.id));
      lin.append(b); return lin;
    }));
    return cx;
  }

  /* Conferências abertas de dias anteriores, de todas as empresas liberadas: um aviso pequeno ao lado do título (24/12/2026). */
  const esquecidas = () => (dados.conferencias || []).filter(c => !c.concluida && c.data < A.hoje() && Q.empresaDe(A.empresas(), c.empresa)).sort((a, b) => a.data.localeCompare(b.data) || a.id - b.id);
  function avisoEsquecidas() {
    const n = esquecidas().length;
    if (!n) return null;
    const b = botao('', verEsquecidas, 'pilulaEsq');
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 17V11a6 6 0 0 1 12 0v6l1.5 2h-15zM10 21h4"/></svg>';
    b.append(n + (n === 1 ? ' esquecida' : ' esquecidas')); b.title = 'Conferências abertas de dias anteriores';
    return b;
  }
  function verEsquecidas() {
    const d = el('dialog', 'dEsq'), corpo = el('div'), aviso = el('p', 'nota'); aviso.setAttribute('role', 'status');
    d.dataset.icone = 'sino';
    const desenhar = () => {
      const l = esquecidas();
      if (!l.length) return d.close();
      corpo.replaceChildren(...l.map(c => {
        const e = Q.empresaDe(A.empresas(), c.empresa), cx = el('div', 'cartaoJ'), bt = el('div', 'acoesJ');
        const botaoDe = (t, faz, cls) => { const b = botao(t, faz, cls || ''); b.setAttribute('aria-label', t + ' a conferência ' + Q.idTxt(c.id)); return b; };
        cx.append(el('b', '', c.local + ' · ' + Q.nomeGrupo(e, c.grupo)), el('div', 'nota', e.nome + ' · ' + Q.idTxt(c.id) + ' · ' + atraso(c.data).toLowerCase()));
        bt.append(botaoDe('Abrir', () => { d.close(); dia = A.hoje(); dados.quando = 0; A.irPara(e.id, c.local); P.ir('inicio'); }));
        if (pode()) bt.append(botaoDe('Encerrar', async () => {
          aviso.textContent = 'Vendo se há contagem…';
          try {
            const r = await A.chamar('contagens', { auth: A.auth(), empresa: c.empresa, data: c.data });
            if (Q.daConferencia(c, lerContagens(r)).length) return (aviso.textContent = 'A ' + Q.idTxt(c.id) + ' já tem contagem recebida. Abra para conferir e finalizar.');
          } catch (x) { return (aviso.textContent = recusa(x)); }
          d.close(); encerrarSemContagem(c);
        }));
        if (A.pode('excluir')) bt.append(botaoDe('Excluir', async () => { await excluir(c); desenhar(); }, 'x'));
        cx.append(bt); return cx;
      }));
    };
    d.append(el('h3', '', 'Conferências esquecidas'), corpo, aviso);
    d.addEventListener('close', () => { d.remove(); P.depois(); });
    document.body.append(d); d.showModal(); desenhar();
  }

  P.atualizar = () => { dados.quando = 0; dados.contagens = {}; P.pintar(); };
  /* Uma frase com o que falta fazer nas conferências do dia, na ordem em que o trabalho anda. */
  function fraseDoDia(lista) {
    const n = {}; for (const c of lista) { const s = situacao(c).texto; n[s] = (n[s] || 0) + 1; }
    const q = (k, um, mais) => n[k] === 1 ? um : n[k] + ' ' + mais;
    if (n['Falta o saldo'] && A.pode('importar')) return q('Falta o saldo', 'Falta o saldo de 1 grupo.', 'grupos sem saldo.') + ' Informe para liberar a contagem.';
    if (n['Pronto para enviar'] && pode()) return q('Pronto para enviar', '1 conferência pronta.', 'conferências prontas.') + ' Envie para o celular.';
    if (n['Contagem recebida'] && A.pode('ver')) return q('Contagem recebida', '1 contagem chegou.', 'contagens chegaram.') + ' Toque em Conferir.';
    if (n['Em recontagem']) return q('Em recontagem', '1 grupo em recontagem.', 'grupos em recontagem.') + ' Espere voltar do celular.';
    if (n['No celular']) return q('No celular', '1 grupo esperando a contagem no celular.', 'grupos esperando a contagem no celular.');
    return lista.every(c => c.concluida) ? 'Tudo concluído neste dia.' : '';
  }
  P.telas.inicio = raiz => {
    /* O menu ⋮ aberto fica: esta tela se redesenha sozinha a cada atualização, e ele fechava no meio da escolha. */
    if (!dia) dia = A.hoje();
    const data = el('input'); data.type = 'date'; data.value = dia;
    data.onchange = () => { dia = data.value || A.hoje(); P.pintar(); };
    const rotulo = el('label', 'filtro', 'Data'); rotulo.append(data);
    const acoes = el('div', 'acoesPc');
    const bAtualizar = el('button', 'icone'); bAtualizar.type = 'button'; bAtualizar.title = 'Atualizar'; bAtualizar.setAttribute('aria-label', 'Atualizar');
    bAtualizar.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.5-5.8"/><path d="M20 4v5h-5"/></svg>';
    bAtualizar.onclick = () => P.atualizar();
    const topo = cabecaAcao(dia === A.hoje() ? 'Conferências de hoje' : 'Conferências de ' + dataBR(dia), avisoEsquecidas(), false, diaLongo(dia) + ' · ' + A.emp().nome);
    const filtrosInicio = el('div', 'topoPc linha'); filtrosInicio.append(rotulo, empresaFiltro(() => { dados.quando = 0; avisoInicio = ''; }), bAtualizar, acoes);
    raiz.replaceChildren(topo, filtrosInicio);
    if (!A.servidor()) { semServidor(raiz); return; }
    if (pode()) {
      const bNova = botao('Nova conferência', nova, 'btn'); bNova.id = 'pcNova';
      const bEnviar = botao('Enviar para o celular', () => enviar(bEnviar), 'btn p');
      bEnviar.id = 'pcEnviar';
      acoes.append(bNova, bEnviar);
      if (doAlmox().length) acoes.append(botao('Inventário cíclico', inventario, 'btn'));
      const mo = motelAqui(), bAptos = mo && botaoAptos(mo);
      if (bAptos) acoes.append(bAptos);
    }
    carregar();
    if (dados.erro) { const p = el('p', 'nota', dados.erro); p.setAttribute('role', 'alert'); raiz.append(p); }
    else if (dados.antigo) raiz.append(el('p', 'nota', 'Mostrando o último resultado. Atualizando…'));
    if (avisoInicio) { const p = el('p', 'nota', avisoInicio); p.setAttribute('role', 'status'); raiz.append(p); }
    { const f = faltaGravar(); if (f) raiz.append(f); }
    const caixa = el('div', 'caixa rolar doDia'), lista = doDia(), e = A.emp();
    if (!dados.conferencias) caixa.append(dados.erro ? el('p', 'nota', 'Nada para mostrar.') : esperando());
    else if (!lista.length) caixa.append(el('p', 'nota', 'Nenhuma conferência nesta data.' + (pode() ? ' Toque em Nova conferência.' : '')));
    else {
      P.frase = fraseDoDia(lista);
      caixa.append(tabela(['ID', 'Local', 'Grupo', 'Data', 'Responsável', { t: 'Itens', cls: 'n' }, 'Última conferência', 'Situação', ''], lista.map(c => {
        const tr = el('tr'), s = situacao(c);
        celula(tr, Q.idTxt(c.id), 'id');
        celula(tr, c.local, 'neg'); { const g = celula(tr, Q.nomeGrupo(e, c.grupo), 'semi'); window.Pele.grupo(g, Q.nomeGrupo(e, c.grupo)); if (c.ciclico) g.append(el('small', 'nota tagCiclo', 'Inventário cíclico')); } { const td = celula(tr, diaCurto(c.data), 'sem-quebra'); if (!c.concluida && c.data < A.hoje()) { tr.classList.add('atrasada'); td.append(el('div', 'semSaldo', atraso(c.data))); } }
        celula(tr, c.responsavel || (s.r && s.r.responsaveis.join(', ')) || (c.concluida ? c.concluidaPor : '') || '—');
        celula(tr, Q.itensDa(e, c).length, 'n');
        celula(tr, ultima(c));
        { const sp = el('span', 'sit pilula ' + s.cls, s.texto); if (s.dica) sp.title = 'Motivo: ' + s.dica; window.Pele.situacao(celula(tr, sp), s.texto); tr.dataset.sit = s.cls; }
        const td = celula(tr, '', 'acoes'), cel = el('div', 'acaoCel');
        if (s.acao) cel.append(s.acao);
        const opcoesLinha = [];
        if (!c.concluida) {
          /* Sugestão nº 23: mandar uma conferência sozinha, sem esperar as outras do dia ficarem prontas. */
          if (!c.enviada && pode()) opcoesLinha.push(['Enviar esta para o celular', () => enviar(null, c)]);
          if (A.identificado() && A.pode('contar') && (!s.r || !s.r.enviadas || Q.emRecontagem(s.r))) opcoesLinha.push(['Contar aqui', () => P.contarAqui(c)]);
          /* Antes do envio o saldo tem botão na linha; depois, fica aqui para atualizar. */
          if (c.enviada && A.identificado() && A.pode('importar')) opcoesLinha.push(['Informar saldo', () => abrirSaldo(c)]);
          if (s.encerrar) opcoesLinha.push(['Encerrar', () => encerrarSemContagem(c)]);
          if (A.identificado() && A.pode('excluir')) opcoesLinha.push(['Excluir', () => excluir(c)]);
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
    if (!confirm('Excluir a conferência ' + Q.idTxt(c.id) + ' (' + c.local + ' · ' + Q.nomeGrupo(Q.empresaDe(A.empresas(), c.empresa) || A.emp(), c.grupo) + ')? O número não será usado de novo.')) return;
    try { guardarLista((await A.chamar('excluirConferencia', { auth: A.auth(), id: c.id })).conferencias); copiarConf(dados.conferencias); }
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
    $('nGrupos').replaceChildren(...nos); contarNova();
  }
  function locaisDaNova(local) {
    const e = A.empresas().find(x => x.id === $('nEmp').value), lista = C.locaisDe(e);
    opcoes('nLoc', lista.map(x => [x, x]), lista.includes(local) ? local : lista[0]);
    gruposDaNova();
  }
  function nova() {
    opcoes('nEmp', A.empresas().map(x => [x.id, x.nome]), A.emp().id);
    locaisDaNova(A.loc());
    /* Pedido do usuário: quem não é o administrador cria a conferência no próprio nome, sem
       escolher outra pessoa. O administrador continua com a lista inteira e o "Quem contar".
       Sem administrador definido no aparelho, ninguém fica preso: vale a lista inteira. */
    const souEu = !!A.estado().admin && !A.souAdmin() && A.usuario();
    if (souEu) opcoes('nResp', [[souEu, souEu]], souEu);
    else opcoes('nResp', [['', 'Quem contar'], ...(A.estado().usuarios || []).map(n => [n, n])], '');
    $('nResp').disabled = !!souEu;
    $('nRespOpc').hidden = !!souEu;
    $('nRespEu').hidden = !souEu;
    $('nData').value = dia || A.hoje(); $('nMsg').textContent = ''; $('nOk').disabled = false;
    $('dNova').showModal();
  }
  /* ---------- Inventário cíclico (sugestão nº 26) ----------
     Sem agendamento, a pedido do usuário: ele gera quando consegue fazer. O app escolhe os itens do Almoxarifado que ainda
     não foram conferidos nesta volta (Q.ciclo). A volta fica guardada na própria conferência, em c.ciclico. */
  const doAlmox = () => A.empresas().filter(e => Q.itens(e, C.ALMOX).length);
  function inventario() {
    const d = el('dialog', 'dCiclo'), emp = el('select'), gr = el('select'), qt = el('select'), trilho = el('div', 'trilhoCiclo'), i = el('i'), info = el('p', 'nota'), msg = el('p', 'nota'), rol = el('div', 'rolar'), pe = el('div', 'row');
    emp.setAttribute('aria-label', 'Empresa'); gr.setAttribute('aria-label', 'Grupo'); qt.setAttribute('aria-label', 'Quantos itens hoje'); msg.setAttribute('role', 'status'); trilho.append(i);
    const por = (s, l, v) => { s.replaceChildren(...l.map(([a, b]) => { const o = el('option', '', b); o.value = a; return o; })); if (l.some(x => x[0] === v)) s.value = v; };
    const rot = (t, s) => { const l = el('label', '', t); l.append(s); return l; };
    const e = () => A.empresas().find(x => x.id === emp.value);
    let vez = 0, atual = null;
    const fechar = () => { vez++; d.close(); d.remove(); };
    const escolhidos = () => atual ? atual.c.fila.slice(0, +qt.value) : [];
    function pintar() {
      const l = escolhidos(), c = atual && atual.c;
      gerar.disabled = !l.length || !!atual.aberta;
      rol.replaceChildren(); i.style.width = c ? 100 * c.feitos / c.total + '%' : '0';
      if (!c) return;
      const n = Math.ceil(c.fila.length / +qt.value);
      info.textContent = 'Volta ' + c.volta + ': ' + c.feitos + ' de ' + c.total + ' conferidos. ' + (n === 1 ? 'Este inventário completa o grupo.' : 'Faltam ' + n + ' inventários deste tamanho.');
      msg.textContent = atual.aberta ? 'A conferência ' + Q.idTxt(atual.aberta.id) + ' deste grupo ainda está aberta. Finalize ou encerre antes de gerar outra.' : '';
      rol.append(tabela(['Itens que vão entrar (' + l.length + ')', 'Última contagem'], l.map(x => { const tr = el('tr'); celula(tr, x.nome, 'semi'); celula(tr, x.quando ? dataBR(x.quando.slice(0, 10)) : 'Nunca contado'); return tr; })));
    }
    async function buscar() {
      const v = ++vez, em = e(), g = gr.value; atual = null; pintar(); info.textContent = ''; msg.textContent = 'Vendo o que já foi conferido…'; gerar.disabled = true;
      try {
        const r = await A.chamar('ultimasContagens', { auth: A.auth(), empresa: C.nomeArq(em.nome), local: C.ALMOX, grupo: g }), por = new Map();
        const lista = (await listaConferencias(A.auth())).conferencias || [];
        if (v !== vez) return;
        for (const x of r.itens || []) por.set(C.chaveCod(x.cod) + '|' + C.norm(x.nome), x.quando);
        const itens = Q.itens(em, C.ALMOX, g).map(x => ({ chave: K.chave(x.it), nome: x.it.nome, quando: por.get(C.chaveCod(x.it.cod) + '|' + C.norm(x.it.nome)) || '' }));
        const minhas = lista.filter(c => c.empresa === C.nomeArq(em.nome) && c.local === C.ALMOX && c.grupo === g), ultimo = minhas.filter(c => c.ciclico).sort((a, b) => b.id - a.id)[0];
        atual = { c: Q.ciclo(itens, new Map(itens.filter(x => x.quando).map(x => [x.chave, x.quando])), ultimo && ultimo.ciclico, A.hoje() + ' ' + A.agora()), aberta: minhas.find(c => !c.concluida) };
        pintar();
      } catch (x) { if (v === vez) msg.textContent = 'Não consegui ver o que já foi conferido. ' + recusa(x); }
    }
    const gerar = botao('Gerar agora', async () => {
      const l = escolhidos(), em = e(), g = gr.value, c = atual.c;
      gerar.disabled = true; msg.textContent = 'Gerando…';
      try {
        const r = await A.chamar('criarConferencia', { auth: A.auth(), empresa: C.nomeArq(em.nome), local: C.ALMOX, grupos: [g], data: A.hoje(), responsavel: '', itens: l.map(x => x.chave), ciclico: { volta: c.volta, inicio: c.inicio } });
        guardarLista(r.conferencias); copiarConf(r.conferencias); dia = A.hoje(); fechar();
        if (em.id !== A.emp().id) A.irPara(em.id, C.ALMOX);
        const nova = dados.conferencias.find(x => (r.ids || []).map(Number).includes(Number(x.id)));
        avisoInicio = 'Inventário ' + (nova ? Q.idTxt(nova.id) : '') + ' criado com ' + l.length + (l.length === 1 ? ' item.' : ' itens.'); P.pintar();
        if (nova) { const antes = avisoInicio; await enviar(null, nova); avisoInicio = avisoInicio && avisoInicio !== antes ? antes + ' ' + avisoInicio.trim() : antes + ' Ainda não foi enviado: use ⋮ › Enviar esta para o celular.'; P.pintar(); }
      } catch (x) { msg.textContent = recusa(x); gerar.disabled = false; }
    }, 'btn p');
    const grupos = () => por(gr, Q.gruposDoLocal(e(), C.ALMOX).map(g => [g, Q.nomeGrupo(e(), g) + ' (' + Q.itens(e(), C.ALMOX, g).length + ')']));
    por(emp, doAlmox().map(x => [x.id, x.nome]), A.emp().id); por(qt, [5, 10, 15, 20, 30].map(n => [String(n), String(n)]), '10'); grupos();
    emp.onchange = () => { grupos(); buscar(); }; gr.onchange = buscar; qt.onchange = pintar;
    const linha = el('div', 'linhaCiclo'); linha.append(rot('Empresa', emp), rot('Grupo do Almoxarifado', gr), rot('Quantos itens hoje', qt));
    pe.append(gerar, botao('Fechar', fechar, 'btn'));
    d.append(el('h3', '', 'Inventário cíclico'), el('p', 'nota', 'O app escolhe quem ainda não foi conferido. Um item só volta depois que todos os outros do grupo passarem.'), linha, trilho, info, msg, rol, pe);
    d.addEventListener('close', () => { vez++; d.remove(); });
    document.body.append(d); d.showModal(); buscar();
  }
  $('nEmp').onchange = () => locaisDaNova($('nLoc').value);
  $('nLoc').onchange = gruposDaNova;
  /* O botão diz quantas conferências vai criar: uma para cada grupo marcado. */
  const contarNova = () => { const n = $('nGrupos').querySelectorAll('input[data-g]:checked').length; $('nOk').textContent = n > 1 ? 'Criar ' + n + ' conferências' : 'Criar conferência'; };
  $('nGrupos').addEventListener('change', contarNova);
  $('nForm').onsubmit = async ev => {
    ev.preventDefault();
    const e = A.empresas().find(x => x.id === $('nEmp').value), local = $('nLoc').value;
    const grupos = [...$('nGrupos').querySelectorAll('input[data-g]:checked')].map(x => x.dataset.g);
    if (!grupos.length) { $('nMsg').textContent = 'Marque pelo menos um grupo.'; return; }
    $('nOk').disabled = true; $('nMsg').textContent = 'Criando…';
    try {
      const r = await A.chamar('criarConferencia', { auth: A.auth(), empresa: C.nomeArq(e.nome), local, grupos, data: $('nData').value, responsavel: $('nResp').value });
      guardarLista(r.conferencias); copiarConf(r.conferencias); dia = $('nData').value; avisoInicio = '';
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
        celula(tr, x.cod); const tdNome = window.Pele.produto(celula(tr, x.nome, 'semi'), x.nome, x.s ? x.s.nome : ''); tdNome.classList.add('quebra'); celula(tr, x.un);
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
      if (todas.some(x => x.estado === 'invalido' && x.linha.filter(Boolean).length > 2)) nos.push(el('p', 'nota', 'Sem quantidade: copie a tabela junto com a linha de títulos (Código, Descrição, Saldo…).'));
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
    /* Quem só inclui não muda o que já existe. */
    const entra = x => x.estado === 'novo' || (x.estado === 'existe' && !A.soInclui()) || (x.estado === 'outro' && ci.escolhas[x.marca] === 'criar');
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
      bGravar.disabled = duvidas > 0 || !todas.some(entra) || !A.podeCadastrar();
      const SIT = { novo: 'Item novo', existe: A.soInclui() ? 'Já existe (não muda)' : 'Já existe (atualiza)', invalido: 'Sem nome', repetido: 'Repetido (não entra)', desligado: 'Desligado (não entra)' };
      caixa.replaceChildren(tabela(['Cód.', 'Item', 'Unid.', 'Situação'], todas.map(x => {
        const tr = el('tr'); celula(tr, x.cod); const tdNome = celula(tr, x.nome, 'semi'); celula(tr, x.un);
        if (x.estado !== 'outro') { celula(tr, el('span', 'sit' + (x.estado === 'novo' ? ' ok' : ' pilula falta'), SIT[x.estado])); return tr; }
        tdNome.append(el('div', 'avisoSoma', 'Já está no grupo ' + x.grupo + (C.norm(x.outro) !== C.norm(x.nome) ? ' como “' + x.outro + '”' : '')));
        const sel = el('select'); sel.setAttribute('aria-label', 'O que fazer com ' + x.nome);
        for (const [v, t] of [['', 'Escolha…'], ['nao', 'Não criar (fica em ' + x.grupo + ')'], ['criar', 'Criar também em ' + grupo.nome]]) { const o = el('option', '', t); o.value = v; sel.append(o); }
        sel.value = ci.escolhas[x.marca] || '';
        sel.onchange = () => { ci.escolhas[x.marca] = sel.value; const topoAntes = caixa.scrollTop; desenhar(); caixa.scrollTop = topoAntes; };
        celula(tr, sel); return tr;
      })), el('p', 'nota', 'Vai para ' + e.nome + ' › ' + local + (grupo ? ' › ' + grupo.nome : '') + (A.soInclui() ? '. Só os itens novos entram; o que já existe não muda.' : '. Itens que já existem neste grupo só têm o nome, a unidade e o código atualizados; o saldo e a contagem ficam.')));
    }
    bGravar.onclick = async () => {
      if (!grupo || !ci.texto.trim() || bGravar.disabled) return;
      const todas = lidas(), recusada = x => x.estado === 'outro' && !entra(x), fora = todas.filter(recusada).length;
      /* As repetidas, sem nome e desligadas seguem para a gravação, que as lista como ignoradas. */
      const vao = A.soInclui() ? todas.filter(entra) : todas.filter(x => !recusada(x) && !(x.de && recusada(x.de)));
      bGravar.disabled = true;
      let r; try { r = await A.colarItens(e.id, local, grupo.id, vao.map(x => x.l)); }
      catch (x) { bGravar.disabled = false; return alert('Os itens não foram gravados. ' + x.message); }
      ci.texto = ''; ci.escolhas = {};
      alert(r.novos + (r.novos === 1 ? ' item novo' : ' itens novos') + ', ' + r.atualizados + (r.atualizados === 1 ? ' atualizado' : ' atualizados') + (fora ? ', ' + fora + (fora === 1 ? ' não criado (já está em outro grupo)' : ' não criados (já estão em outro grupo)') : '') + '.' + (r.ignorados.length ? '\n\nLinhas ignoradas (' + r.ignorados.length + '):\n' + r.ignorados.slice(0, 20).join('\n') : '') + (A.soInclui() ? '' : '\n\nA lista vai sozinha para os outros aparelhos.'));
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

  /* ---------- Requisição pré-definida ----------
     As quantidades se montam em Cadastros › Requisição; na aba Requisição entra só o saldo colado,
     que fica na memória desta tela: não é gravado nem muda o saldo das conferências. */
  const rq = { lista: null, erro: '', quando: 0, quem: '', antigo: false, buscando: false, id: '', pendentes: {}, saldos: {}, colar: null, aviso: '' };
  const LEMBRA = 'conferencia-estoque-v1-requisicao';
  const OCULTAR = 'conferencia-estoque-v1-req-ocultar-zeradas';
  const IGNORADOS = 'conferencia-estoque-v1-req-ignorados';
  const lembrada = () => { try { return localStorage.getItem(LEMBRA) || ''; } catch (e) { return ''; } };
  const escolherReq = id => { rq.id = String(id); rq.colar = null; rq.grupo = null; rq.aviso = ''; try { localStorage.setItem(LEMBRA, rq.id); } catch (e) { /* sem memória: segue */ } };
  /* "Ocultar zeradas" vale para o computador (não por requisição); "ignorados" é por requisição e por item. */
  const ocultarZeradas = () => { try { return localStorage.getItem(OCULTAR) === '1'; } catch (e) { return false; } };
  const marcarOcultar = v => { try { localStorage.setItem(OCULTAR, v ? '1' : '0'); } catch (e) { /* sem memória: segue */ } };
  const lerIgnorados = () => { try { return JSON.parse(localStorage.getItem(IGNORADOS)) || {}; } catch (e) { return {}; } };
  const ignoradosDe = r => (lerIgnorados()[r.id] || []);
  const ignorado = (r, k) => ignoradosDe(r).includes(k);
  function marcarIgnorado(r, k, v) {
    const todos = lerIgnorados(), lista = new Set(todos[r.id] || []);
    if (v) lista.add(k); else lista.delete(k);
    todos[r.id] = [...lista];
    try { localStorage.setItem(IGNORADOS, JSON.stringify(todos)); } catch (e) { /* sem memória: segue */ }
  }
  /* O que ainda não chegou ao Google continua na tela. */
  function receber(lista) {
    for (const r of lista) for (const [k, v] of Object.entries(rq.pendentes[r.id] || {})) { if (v) r.valores[k] = v; else delete r.valores[k]; }
    rq.lista = lista;
  }
  async function carregarReqs() {
    const quem = A.usuario() || '';
    if (rq.buscando || (rq.quem === quem && Date.now() - rq.quando < 20000)) return;
    if (rq.quem && rq.quem !== quem) { rq.saldos = {}; rq.colar = null; }
    Object.assign(rq, { buscando: true, quem, quando: Date.now() });
    try {
      /* Etapa 10: a lista vem do banco. Com o grupo `requisicoes` ligado, o
         banco também grava, e aí a cópia do banco.js não serve mais: ela só
         é refeita quando o Google responde, e por isso escondia a quantidade
         recém-digitada e trazia de volta a requisição excluída
         (SUPABASE/DESENHO-ETAPA10-FECHAMENTO.md). Ligado o grupo, quem
         responde é o próprio `chamar`, e um erro do banco sobe para a tela em
         vez de virar lista velha. */
      const original = noBanco('requisicoes');
      let doBanco = null;
      if (!original) { try { if (window.Banco) doBanco = await window.Banco.lerRequisicoes(); } catch (e) { doBanco = null; } }
      const lista = doBanco || (await A.chamar('requisicoes', { auth: A.auth() })).requisicoes;
      if (!doBanco) copiarReq(lista);
      receber(lista); rq.antigo = false; rq.erro = '';
    }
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
    copiarReq(r.requisicoes);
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
    empresa.replaceChildren(...A.empresas().map(x => opcao(x.id, x.nome))); empresa.dataset.emBotoes = setor.dataset.emBotoes = '';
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
      if (!r) { const velhos = await aproveitarIdeais(emp(), setor.value, grupos); def.colunas = velhos.colunas; valores = velhos.valores;
        /* Só doses e nada aproveitado: já nasce com garrafas × doses por garrafa. */
        if (!def.colunas.length && grupos.every(g => /^DOSES?$/.test(g))) def.colunas = [{ id: 'c1', nome: 'Garrafas' }, { id: 'c2', nome: 'Doses por garrafa' }];
      }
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
    try { receber((await A.chamar('excluirRequisicao', { auth: A.auth(), id: r.id })).requisicoes); delete rq.pendentes[r.id]; delete rq.saldos[r.id]; rq.erro = ''; }
    catch (e) { rq.erro = recusa(e); }
    P.pintar();
  }

  const doReq = () => (rq.lista || []).filter(empDe).sort((a, b) => rotuloReq(a).localeCompare(rotuloReq(b), 'pt-BR'));
  function reqAtual(todas) {
    const achar = id => todas.find(x => String(x.id) === id);
    const r = achar(rq.id) || achar(lembrada()) || todas.find(x => x.empresa === nomeArq()) || todas[0];
    rq.id = String(r.id);
    return r;
  }
  /* Os itens dos grupos da requisição, sem repetir o mesmo item. */
  function itensDaReq(r) {
    const e = empDe(r), m = new Map();
    for (const g of r.grupos) for (const x of Q.itens(e, r.local, g)) if (!m.has(K.chave(x.it))) m.set(K.chave(x.it), x.it);
    return [...m].map(([k, it]) => ({ k, it })).sort((a, b) => a.it.nome.localeCompare(b.it.nome, 'pt-BR'));
  }
  /* Saldo de hoje que já está no app (do e-mail do OMIE ou de Informar saldo): não precisa colar de novo.
     Vale só o grupo informado hoje; saldo de outro dia não entra. */
  function saldoDoApp(r) {
    const e = empDe(r), m = A.saldoEm(), info = A.saldoInfo(), q = {}, vistos = [];
    for (const g of r.grupos) {
      const k = [e.id, r.local, g].join('|');
      if (m[k] !== A.hoje()) continue;
      for (const x of Q.itens(e, r.local, g)) if (x.s.sys[x.it.id] !== undefined) q[K.chave(x.it)] = x.s.sys[x.it.id];
      vistos.push(info[k] && info[k].dia === m[k] ? info[k] : {});
    }
    if (!Object.keys(q).length) return null;
    const antigo = vistos.sort((a, b) => String(a.hora || '').localeCompare(String(b.hora || '')))[0];
    return { q, app: true, dia: A.hoje(), hora: antigo.hora || '', por: antigo.por || '' };
  }
  /* Doses: com as colunas "Garrafas" e "Doses" (ou "Doses por garrafa"), o ideal é uma vezes a outra, em doses.
     As outras colunas ficam fora da conta. Faltando uma das duas quantidades, ainda não há ideal. */
  function porGarrafa(r) {
    const achar = re => r.colunas.find(c => re.test(C.norm(c.nome)));
    const g = achar(/^garrafas?$/), d = achar(/^doses?( por garrafa)?$/);
    return g && d ? { g, d } : null;
  }
  /* Quantidade ideal = soma das colunas preenchidas (ou garrafas × doses por garrafa). */
  const colunasDe = (r, k) => {
    const v = r.valores[k] || {}, pg = porGarrafa(r);
    if (!pg) return r.colunas.map(c => v[c.id]);
    const g = v[pg.g.id], d = v[pg.d.id];
    return typeof g === 'number' && typeof d === 'number' ? [C.arred(g * d)] : [];
  };
  const idealDe = (r, k) => Q.requisitar(colunasDe(r, k), 0);
  const traco = v => v === null || v === undefined ? '—' : C.fmt(v);
  /* O que impede de mostrar a lista; null quando está tudo pronto. */
  /* Texto de espera com a caminhada do mundo.js, que só entra se demorar. */
  const esperando = () => window.Espera(el('p', 'nota', 'Buscando…'));
  function semLista() {
    if (!A.servidor()) return [el('p', 'nota', 'Este computador ainda não está conectado ao Google.'), botao('Conectar ao Google', () => $('mServ').click(), 'botao p')];
    carregarReqs();
    if (rq.antigo) return [el('p', 'nota', 'Para usar as requisições, falta atualizar o script do Google.')];
    if (!rq.lista) return [rq.erro ? el('p', 'nota', rq.erro) : esperando()];
    return null;
  }

  /* Cadastros › Requisição: quanto cada lugar precisa ter. */
  P.novaRequisicao = () => {
    if (!podeAgenda() || !A.servidor()) return null;
    carregarReqs();
    return rq.lista ? () => janelaRequisicao() : null;
  };
  P.cadRequisicao = () => {
    const falta = semLista();
    if (falta) return falta;
    const nos = rq.erro ? [el('p', 'nota', rq.erro)] : [];
    const todas = doReq();
    if (!todas.length) return [...nos, el('p', 'nota', 'Nenhuma requisição criada. Use “+ Nova requisição” para escolher a empresa, o setor e os grupos.')];
    const r = reqAtual(todas);
    const topo = el('div', 'topoPc linha');
    const sel = filtro('Requisição', todas.map(x => [String(x.id), rotuloReq(x)]), rq.id, v => { escolherReq(v); P.pintar(); });
    sel.classList.add('seletorReq');
    topo.append(sel);
    if (podeAgenda()) {
      const tres = tresPontos('req' + r.id, [['Editar requisição', () => janelaRequisicao(r)], ['Excluir requisição', () => excluirReq(r)]]);
      tres.setAttribute('aria-label', 'Opções da requisição'); tres.classList.add('tresReq');
      topo.append(tres);
    }
    const salvo = el('span', 'nota'); salvo.setAttribute('role', 'status'); salvo.id = 'pcSalvoReq';
    const avisar = t => { salvo.textContent = t; };
    const pg = porGarrafa(r), naConta = c => !pg || c === pg.g || c === pg.d;
    const dica = el('div', 'lote plano');
    dica.append(el('span', 'nota', pg ? 'Garrafas que ficam no PDV × doses que cada garrafa rende = total em doses. Salva sozinho ao digitar.' : r.colunas.length ? 'Quanto cada lugar precisa ter. Salva sozinho ao digitar.' : 'Use o + da tabela para criar a primeira coluna.'), salvo);

    const itens = itensDaReq(r), mais = podeAgenda() && !pg && r.colunas.length < 12;
    const t = el('table', 'tabReq'), h = el('tr');
    h.append(el('th', '', 'Produto'));
    for (const c of r.colunas) {
      const th = el('th', 'n', pg && c === pg.d ? 'Doses por garrafa' : c.nome);
      if (!naConta(c)) th.append(el('small', 'foraConta', 'não entra na conta'));
      /* As duas colunas da conta têm nome fixo: trocar o nome mudaria o cálculo. */
      if (podeAgenda() && (!pg || !naConta(c))) { const b = botao('✎', () => janelaColuna(r, c), 'lapis'); b.setAttribute('aria-label', 'Renomear ou excluir a coluna ' + c.nome); th.append(b); }
      h.append(th);
    }
    if (mais) {
      const th = el('th', 'c colMais'), b = botao('+', () => janelaColuna(r), 'maisCol');
      b.setAttribute('aria-label', 'Nova coluna'); th.append(b); h.append(th);
    }
    h.append(el('th', 'n', pg ? 'Total em doses' : 'Total'));
    t.append(h);
    for (const l of itens) {
      const tr = el('tr');
      celula(tr, l.it.nome, 'semi');
      const campos = r.colunas.map(col => {
        const c = el('input', 'ideal'), v = (r.valores[l.k] || {})[col.id];
        c.inputMode = 'decimal'; c.autocomplete = 'off'; c.value = typeof v === 'number' ? C.fmt(v) : '';
        c.disabled = !podeAgenda() || !naConta(col); c.setAttribute('aria-label', col.nome + ': ' + l.it.nome);
        celula(tr, c, 'n');
        return c;
      });
      if (mais) celula(tr, '');
      const total = celula(tr, traco(idealDe(r, l.k)), 'n total');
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
          total.textContent = traco(idealDe(r, l.k)); gravarQuantidades(r.id, avisar);
        };
      });
      t.append(tr);
    }
    const caixa = el('div', 'caixa rolar');
    caixa.append(t);
    if (!itens.length) caixa.append(el('p', 'nota', 'Nenhum item nesses grupos.'));
    return [...nos, topo, dica, caixa];
  };

  /* Aba Requisição › Informar saldo: mesma conferência de linhas do Início, sem gravar. */
  const SIT_REQ = { pronto: '✓ Pronto', novo: 'Item novo', outro: 'É de outro setor', invalido: 'Sem quantidade', repetido: 'Código repetido', confirmar: 'Confirmar', fora: 'Fora desta requisição', pulada: 'Não usada' };
  const horaAgora = () => new Date().toTimeString().slice(0, 5).replace(':', 'h');
  const quandoSaldo = s => (s.dia === A.hoje() ? 'às ' : 'em ' + curta(s.dia) + ' às ') + s.hora;
  function informarSaldo(raiz, r) {
    const e = empDe(r), local = r.local, sis = C.sistemaDe(e.nome), col = rq.colar, itens = itensDaReq(r);
    const bUsar = botao('Usar este saldo', null, 'btn p'); bUsar.id = 'pcUsar';
    const cab = el('div', 'cabPc'), tit = el('div');
    tit.append(botao('← Requisição', () => { rq.colar = null; P.pintar(); }, 'liga volta'), el('h1', '', 'Informar saldo · ' + local), el('div', 'sub', rotuloReq(r)));
    const acoes = el('div', 'acoesPc'); acoes.append(bUsar);
    cab.append(tit, acoes);
    const faixa = el('div', 'faixa'), caixa = el('div', 'caixa rolar');
    const topo = filtros(filtro('Mostrar', [['todos', 'Todas as linhas'], ['pronto', 'Só prontas'], ['fora', 'Só as que não entram']], col.mostrar, v => { col.mostrar = v; desenhar(); }));
    const ler = () => Q.saldoDaRequisicao(Q.lerSaldo(e, local, col.texto), itens.map(x => x.k), col.escolhas);
    function desenhar() {
      if (!col.texto.trim()) {
        const t = el('textarea'); t.id = 'pcColarReq'; t.placeholder = 'Copie as linhas no ' + sis + ' e cole aqui (Ctrl+V)'; t.setAttribute('aria-label', 'Linhas copiadas do ' + sis);
        t.oninput = () => { if (t.value.trim()) { col.texto = t.value; col.escolhas = {}; desenhar(); } };
        faixa.replaceChildren(t);
        bUsar.disabled = true; topo.hidden = true;
        return caixa.replaceChildren(el('p', 'nota', 'Nada colado ainda. Valem duas colunas (código e quantidade) ou as linhas copiadas do ' + sis + '.'));
      }
      topo.hidden = false;
      const { linhas, saldos } = ler();
      const prontas = linhas.filter(x => x.estado === 'pronto');
      const duvidas = linhas.filter(x => x.estado === 'confirmar' || x.estado === 'repetido').length;
      const faltam = itens.filter(x => saldos[x.k] === undefined);
      const resumo = el('span');
      resumo.append(el('strong', '', linhas.length + (linhas.length === 1 ? ' linha colada' : ' linhas coladas') + ' do ' + sis),
        el('span', 'nota', ' · ' + prontas.length + (prontas.length === 1 ? ' pronta' : ' prontas') +
          (faltam.length ? ' · ' + faltam.length + (faltam.length === 1 ? ' item da requisição não veio' : ' itens da requisição não vieram') : '') + ' · para trocar, aperte Ctrl+V'));
      const somas = {};
      for (const x of prontas) somas[x.chave] = (somas[x.chave] || 0) + 1;
      const repetidos = Object.values(somas).filter(n => n > 1).length;
      if (repetidos) resumo.append(el('strong', 'avisoSoma', ' · ' + repetidos + (repetidos === 1 ? ' item repetido: os saldos serão somados' : ' itens repetidos: os saldos serão somados')));
      if (duvidas) resumo.append(el('strong', 'nota', ' · ' + duvidas + (duvidas === 1 ? ' linha para confirmar' : ' linhas para confirmar')));
      faixa.replaceChildren(resumo, botao('Limpar', () => { col.texto = ''; col.escolhas = {}; desenhar(); }, 'btn peq'));
      bUsar.disabled = !prontas.length || duvidas > 0;

      /* Primeiro o que é da requisição; o resto do que foi colado vai para o fim. */
      const resto = x => x.estado === 'fora' || x.estado === 'novo' || x.estado === 'outro';
      const todas = [...linhas.filter(x => !resto(x)), ...faltam.map(x => ({ estado: 'naoVeio', chave: x.k, cod: x.it.cod || '', nome: x.it.nome, q: null })), ...linhas.filter(resto)];
      const ver = todas.filter(x => col.mostrar === 'todos' || (col.mostrar === 'pronto') === (x.estado === 'pronto'));
      caixa.replaceChildren(tabela(['Cód.', 'Produto', { t: 'Quantidade ideal', cls: 'n' }, { t: 'Saldo', cls: 'n' }, 'Situação'], ver.map(x => {
        const tr = el('tr');
        celula(tr, x.cod); const tdNome = celula(tr, x.nome, 'semi');
        if (x.it && x.omie && C.norm(x.omie) !== C.norm(x.nome) && C.norm(x.omie) !== C.norm(x.linha[0])) tdNome.append(el('div', 'nota', 'No ' + sis + ': ' + x.omie));
        if (x.estado === 'pronto' && somas[x.chave] > 1) tdNome.append(el('div', 'avisoSoma', 'Repetido em ' + somas[x.chave] + ' linhas: vale a soma, ' + C.fmt(saldos[x.chave])));
        celula(tr, x.chave ? traco(idealDe(r, x.chave)) : '', 'n');
        celula(tr, x.q === null ? '—' : C.fmt(x.q), 'n');
        const sit = celula(tr, '');
        if (x.estado === 'confirmar' || x.estado === 'repetido') {
          const s = el('select'); s.setAttribute('aria-label', 'Qual item é: ' + x.nome);
          s.append(new Option('Escolha o item…', ''));
          for (const y of x.candidatos) s.append(new Option(y.it.nome + (y.it.cod ? ' (' + y.it.cod + ')' : '') + ' · ' + y.s.nome, y.it.id));
          s.append(new Option('Não usar esta linha', 'pular'));
          s.onchange = () => { if (s.value) col.escolhas[x.n] = s.value; else delete col.escolhas[x.n]; desenhar(); };
          sit.append(s);
        } else {
          sit.append(el('span', 'sit' + (x.estado === 'pronto' ? ' ok' : ' pilula falta'),
            x.estado === 'naoVeio' ? 'Não veio' : x.estado === 'outro' ? 'É do setor ' + x.local : SIT_REQ[x.estado]));
          if (x.manual || x.estado === 'pulada') sit.append(' ', botao('Mudar', () => { delete col.escolhas[x.n]; desenhar(); }, 'btn peq'));
        }
        return tr;
      })));
    }
    bUsar.onclick = () => {
      const { saldos } = ler();
      if (!Object.keys(saldos).length) return;
      rq.saldos[r.id] = { q: saldos, dia: A.hoje(), hora: horaAgora() };
      rq.colar = null; P.pintar(); scrollTo(0, 0);
    };
    desenhar();
    raiz.replaceChildren(cab, faixa, topo, caixa);
  }

  P.telas.req = raiz => {
    const cab = cabecaAcao('Requisição', null, true);
    const falta = semLista();
    if (falta) return raiz.replaceChildren(cab, ...falta);
    const todas = doReq();
    if (!todas.length) {
      raiz.replaceChildren(cab, el('p', 'nota', 'Nenhuma requisição criada. Monte a primeira em Cadastros › Requisição.'));
      if (podeAgenda()) raiz.append(botao('Ir para Cadastros', () => P.verCadRequisicao(), 'btn p'));
      return;
    }
    const r = reqAtual(todas);
    if (rq.colar && rq.colar.id === r.id) return informarSaldo(raiz, r);
    rq.colar = null;

    const cartoes = el('div', 'cartoesReq');
    for (const x of todas) {
      const e = empDe(x), b = botao('', () => { escolherReq(x.id); P.pintar(); }, 'cartaoReq' + (x === r ? ' on' : ''));
      b.setAttribute('aria-pressed', x === r ? 'true' : 'false');
      b.append(el('strong', '', e.nome + ' · ' + x.local), el('small', '', x.grupos.map(g => Q.nomeGrupo(e, g)).join(', ')));
      cartoes.append(b);
    }

    const itens = itensDaReq(r), saldo = rq.saldos[r.id] || saldoDoApp(r);
    /* Sugestão nº 31: ver um grupo por vez. Só muda o que aparece; vale para esta requisição, enquanto a tela está aberta. */
    const doGrupo = g => itensDaReq(Object.assign({}, r, { grupos: [g] })), nomeG = g => Q.nomeGrupo(empDe(r), g);
    const gruposReq = r.grupos.map(g => [g, doGrupo(g).length]).filter(x => x[1]);
    const grupo = rq.grupo && rq.grupo.id === r.id && gruposReq.length > 1 && gruposReq.some(x => x[0] === rq.grupo.g) ? rq.grupo.g : '';
    const mostrados = grupo ? doGrupo(grupo) : itens;
    const saldoDe = k => saldo && saldo.q[k] !== undefined ? saldo.q[k] : null;
    const pedirDe = k => Q.requisitar(colunasDe(r, k), saldoDe(k));
    const resumo = el('strong'), info = el('span', 'nota');
    resumo.id = 'pcResumo';
    const bSaldo = botao(saldo && saldo.app ? 'Informar outro saldo' : 'Informar saldo', () => { rq.colar = { id: r.id, texto: '', mostrar: 'todos', escolhas: {} }; P.pintar(); scrollTo(0, 0); }, saldo ? 'btn' : 'btn p');
    bSaldo.id = 'pcInformarReq'; bSaldo.disabled = !itens.length;
    /* Itens ignorados (não serão pedidos) saem da contagem e do pedido, mas continuam na lista, marcados. */
    const pedir = mostrados.filter(l => !ignorado(r, l.k)), quantosPedir = ls => ls.filter(l => !ignorado(r, l.k) && pedirDe(l.k) > 0).length;
    const esq = el('div', 'resumoReq');
    if (saldo) {
      const n = quantosPedir(mostrados), sem = pedir.filter(l => saldoDe(l.k) === null && idealDe(r, l.k) !== null).length;
      resumo.textContent = 'Requisitar ' + n + (n === 1 ? ' item' : ' itens') + (grupo ? ' de ' + nomeG(grupo) : '') + ' no HITS PMS';
      info.textContent = saldo.app ? 'Saldo de hoje, ' + (saldo.hora ? 'às ' + saldo.hora : 'já gravado no app') + (saldo.por ? ' · ' + saldo.por : '') : 'Saldo informado ' + quandoSaldo(saldo);
      esq.append(resumo, info);
      if (grupo) { const t = quantosPedir(itens); esq.append(el('span', 'nota', 'Todos os grupos: ' + t + (t === 1 ? ' item' : ' itens'))); }
      if (sem) esq.append(el('strong', 'semSaldo', sem + (sem === 1 ? ' item sem saldo' : ' itens sem saldo')));
    } else {
      info.textContent = mostrados.length + (mostrados.length === 1 ? ' item' : ' itens') + (grupo ? ' de ' + nomeG(grupo) : '') + ' · saldo ainda não informado';
      esq.append(info);
    }
    const chk = el('label', 'ocultarZeradas'), cx = el('input'); cx.type = 'checkbox'; cx.checked = ocultarZeradas();
    cx.onchange = () => { marcarOcultar(cx.checked); P.pintar(); };
    chk.append(cx, document.createTextNode(' Ocultar zeradas'));
    const barra = el('div', 'barraReq'); const acoes = el('div', 'acoesPc'); 
    if (gruposReq.length > 1) {
      const sel = el('select', 'grupoReq' + (grupo ? ' on' : ''));
      sel.id = 'pcGrupoReq'; sel.setAttribute('aria-label', 'Grupo');
      sel.append(...[['', 'Todos os grupos (' + itens.length + ')'], ...gruposReq.map(([g, n]) => [g, nomeG(g) + ' (' + n + ')'])].map(([v, t]) => { const o = el('option', '', t); o.value = v; return o; }));
      sel.value = grupo;
      sel.onchange = () => { rq.grupo = { id: r.id, g: sel.value }; P.pintar(); $('pcGrupoReq').focus(); };
      acoes.append(sel);
    }
    acoes.append(chk, bSaldo); barra.append(esq, acoes);

    /* Sugestão nº 14: o PDV é controlado em dose, mas a requisição no HITS é feita em garrafa.
       Onde a requisição tem as colunas Garrafas × Doses por garrafa, o que falta em dose vira
       garrafa inteira (sempre para cima: não dá para pedir meia garrafa). A dose fica embaixo,
       em letra menor, para conferir. Item sem "doses por garrafa" continua mostrando a dose. */
    const pgReq = porGarrafa(r);
    const dosesPorGarrafa = k => {
      if (!pgReq) return null;
      const v = (r.valores[k] || {})[pgReq.d.id];
      return typeof v === 'number' && v > 0 ? v : null;
    };
    const celulaPedido = (k, q) => {
      const dpg = dosesPorGarrafa(k);
      if (!dpg) return el('strong', 'pedirN', C.fmt(q));
      const gf = Math.ceil(q / dpg), caixa = el('span', 'pedirGf');
      caixa.append(el('strong', 'pedirN', C.fmt(gf) + (gf === 1 ? ' garrafa' : ' garrafas')),
        el('small', 'nota', C.fmt(q) + (q === 1 ? ' dose' : ' doses')));
      return caixa;
    };
    const visiveis = mostrados.filter(l => !ocultarZeradas() || !saldo || ignorado(r, l.k) || pedirDe(l.k) !== 0);
    const caixa = el('div', 'caixa rolar');
    const tabReqDia = tabela(['Produto', { t: 'Quantidade ideal', cls: 'n' }, { t: 'Saldo', cls: 'n' }, { t: 'Requisitar', cls: 'n' }, ''], visiveis.map(l => {
      const tr = el('tr', ignorado(r, l.k) ? 'ignorado' : ''), q = pedirDe(l.k), s = saldoDe(l.k);
      window.Pele.produto(celula(tr, l.it.nome, 'semi'), l.it.nome, r.grupos.length === 1 ? r.grupos[0] : ''); celula(tr, traco(idealDe(r, l.k)), 'n total');
      celula(tr, !saldo ? '—' : s === null ? el('span', 'semSaldo', 'sem saldo') : C.fmt(s), 'n');
      celula(tr, ignorado(r, l.k) ? el('span', 'semSaldo', 'Ignorado') : !saldo ? '—' : q === null ? '' : q > 0 ? celulaPedido(l.k, q) : el('span', 'zero', C.fmt(q)), 'n pedir');
      celula(tr, botao(ignorado(r, l.k) ? 'Reativar' : 'Ignorar', () => { marcarIgnorado(r, l.k, !ignorado(r, l.k)); P.pintar(); }, 'mini'));
      return tr;
    }));
    /* Sugestão nº 16: as linhas da Requisição são sempre finas, para caber mais item na tela.
       Era uma caixinha "Modo compacto", tirada em 23/12/2026: ninguém usava o modo largo. */
    tabReqDia.classList.add('tabReqDia', 'compacta');
    caixa.append(tabReqDia);
    if (!itens.length) caixa.append(el('p', 'nota', 'Nenhum item nesses grupos.'));
    else if (itens.every(l => idealDe(r, l.k) === null)) caixa.append(el('p', 'nota', 'Preencha as quantidades em Cadastros › Requisição.'));
    else if (!visiveis.length) caixa.append(el('p', 'nota', 'Nenhum item com requisição a fazer' + (grupo ? ' em ' + nomeG(grupo) : '') + '. Desmarque "Ocultar zeradas" para ver todos.'));
    { const n = saldo ? quantosPedir(mostrados) : 0; P.frase = !saldo ? 'Informe o saldo de hoje e veja quanto pedir.' : n ? (n === 1 ? '1 item para pedir.' : n + ' itens para pedir.') : 'Nada para pedir com o saldo de hoje.'; }
    raiz.replaceChildren(cab, ...(rq.erro ? [el('p', 'nota', rq.erro)] : []), cartoes, barra, caixa);
  };
  /* Quem clica em Requisição no menu volta para a lista, mesmo que estivesse colando saldo. */
  document.querySelector('#lado button[data-secao="req"]').addEventListener('click', () => { rq.colar = null; }, true);
  /* Ctrl+V fora de um campo também vale. */
  addEventListener('paste', ev => {
    if (!P.desk() || P.pagina() !== 'req' || !rq.colar || /INPUT|TEXTAREA|SELECT/.test(ev.target.tagName) || document.querySelector('dialog[open]')) return;
    const t = ev.clipboardData && ev.clipboardData.getData('text');
    if (t && t.trim()) { ev.preventDefault(); rq.colar.texto = t; rq.colar.escolhas = {}; P.pintar(); }
  });

  /* ---------- Agendamentos (geração automática de conferência) ----------
     Regra cadastrada aqui dispara sozinha, no dia da semana e horário marcados: gera a
     conferência e já envia para o celular, sem ninguém abrir o computador. Quem roda isso
     é um gatilho do Apps Script, por isso a regra guarda o "auth" de quem salvou — como se
     fosse essa pessoa clicando em Nova conferência e Enviar para o celular. */
  const ag = { lista: null, erro: '', antigo: false, quando: 0, quem: '', buscando: false };
  async function carregarAgendamentos() {
    const quem = A.usuario() || '';
    if (ag.buscando || (ag.quem === quem && Date.now() - ag.quando < 20000)) return;
    Object.assign(ag, { buscando: true, quem, quando: Date.now() });
    try {
      /* Etapa 7: a mesma chavinha das conferências vale aqui. Em qualquer
         dúvida o banco.js devolve nada e a tela pergunta ao Google. */
      let doBanco = null;
      try { if (window.Banco && !noBanco('agendamentos')) doBanco = await window.Banco.lerAgendamentos(); } catch (e) { doBanco = null; }
      ag.lista = doBanco || (await A.chamar('agendamentos', { auth: A.auth() })).agendamentos;
      if (!doBanco) copiarAg(ag.lista);
      ag.erro = ''; ag.antigo = false;
    }
    catch (e) { if (/desconhecid/i.test(e.message)) ag.antigo = true; else ag.erro = recusa(e); }
    ag.buscando = false; P.depois();
  }
  const DIAS_UTEIS = [1, 2, 3, 4, 5];
  function diasTexto(dias) {
    if (dias.length === 7) return 'todos os dias';
    if (dias.length === 5 && DIAS_UTEIS.every(d => dias.includes(d))) return 'dias úteis (seg a sex)';
    return dias.slice().sort().map(d => SEM[d]).join(', ');
  }
  function rotuloAg(r) {
    const e = empDe(r), nomes = r.grupos.map(g => Q.nomeGrupo(e, g));
    return e.nome + ' · ' + r.local + ' · ' + (nomes.length > 2 ? nomes[0] + ' e mais ' + (nomes.length - 1) : nomes.join(', '));
  }
  function janelaAgendamento(r) {
    const empresa = el('select'), setor = el('select'), caixa = el('fieldset'), resp = el('select'), ativo = el('input');
    empresa.replaceChildren(...A.empresas().map(x => opcao(x.id, x.nome))); empresa.dataset.emBotoes = setor.dataset.emBotoes = '';
    empresa.value = (r ? empDe(r) : A.emp()).id;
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
    resp.replaceChildren(opcao('', 'Ninguém (fica em branco)'), ...(A.estado().usuarios || []).map(n => opcao(n, n)));
    resp.value = r ? (r.responsavel || '') : '';
    ativo.type = 'checkbox'; ativo.checked = r ? !!r.ativo : true;
    const campoAtivo = el('label', 'marcaCad'); campoAtivo.append(ativo, document.createTextNode(' Ativa'));

    const diasCaixa = el('div', 'diasSemana');
    const marcadosDias = new Set(r ? r.dias : DIAS_UTEIS);
    SEM.forEach((nome, i) => {
      const l = el('label'), c = el('input'); c.type = 'checkbox'; c.checked = marcadosDias.has(i);
      c.onchange = () => { if (c.checked) marcadosDias.add(i); else marcadosDias.delete(i); };
      l.title = nome; l.append(c, document.createTextNode(nome[0])); diasCaixa.append(l);
    });
    const horario = el('input'); horario.type = 'time'; horario.required = true; horario.value = r ? r.horario : '06:00';

    const ladoALado = el('div', 'duoJ'); ladoALado.append(campoReq('Horário', horario), campoReq('Responsável', resp));
    janela(r ? 'Editar regra de agendamento' : 'Nova regra de agendamento',
      [campoReq('Empresa', empresa), campoReq('Setor', setor), caixa, campoReq('Dias', diasCaixa), ladoALado, campoAtivo],
      r ? 'Salvar' : 'Criar regra', async () => {
        const grupos = [...caixa.querySelectorAll('input:checked')].map(c => c.value);
        if (!grupos.length) return 'Marque pelo menos um grupo.';
        if (!marcadosDias.size) return 'Marque pelo menos um dia da semana.';
        const agendamento = {
          id: r ? r.id : 0, empresa: C.nomeArq(emp().nome), local: setor.value, grupos,
          dias: [...marcadosDias].sort(), horario: horario.value, responsavel: resp.value, ativo: ativo.checked, auth: A.auth(),
        };
        ag.lista = (await A.chamar('salvarAgendamento', { auth: A.auth(), agendamento })).agendamentos; copiarAg(ag.lista);
      },
      r ? ['Excluir regra', 'Excluir a regra de ' + rotuloAg(r) + '?', async () => {
        ag.lista = (await A.chamar('excluirAgendamento', { auth: A.auth(), id: r.id })).agendamentos; copiarAg(ag.lista);
      }] : null);
  }

  /* Dias sem conferência (24/12/2026): nesses dias o banco não cria a conferência agendada (gerar_agendamentos, no
     42-dias-sem-conferencia.sql). Sem empresa = vale para todas. */
  const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  const rest = (caminho, opc) => window.Supa.rest('/dias_sem_conferencia' + caminho, opc);
  async function janelaDias() {
    const d = el('dialog', 'dDias'), mes = el('div', 'mesJ'), cal = el('div', 'calJ'), vale = el('select'), aviso = el('p', 'nota', 'Buscando…'), rotulo = el('label', 'nota', 'Vale para');
    const hoje = A.hoje(), nomeMes = el('span'); nomeMes.setAttribute('aria-live', 'polite');
    let ano = +hoje.slice(0, 4), m = +hoje.slice(5, 7) - 1, antes = null, agora = null, ids = {};
    d.dataset.icone = 'calendario'; aviso.setAttribute('role', 'status');
    vale.dataset.emBotoes = ''; vale.replaceChildren(...(A.souAdmin() ? [opcao('', 'Todas')] : []), ...A.empresas().map(e => opcao(C.nomeArq(e.nome), e.nome)));
    vale.onchange = () => desenhar(); rotulo.append(vale);
    const chave = dia => dia + '|' + vale.value, andar = n => { m += n; if (m < 0) { m = 11; ano--; } if (m > 11) { m = 0; ano++; } desenhar(); };
    const seta = (t, n, r) => { const b = botao(t, () => andar(n), ''); b.setAttribute('aria-label', r); return b; };
    mes.append(seta('‹', -1, 'Mês anterior'), nomeMes, seta('›', 1, 'Próximo mês'));
    const ok = botao('Salvar', salvar, 'btn p'), pe = el('div'); ok.disabled = true; pe.append(ok);
    function desenhar() {
      nomeMes.textContent = MESES[m] + ' de ' + ano;
      const vazios = new Date(ano, m, 1).getDay(), dias = new Date(ano, m + 1, 0).getDate();
      cal.replaceChildren(...SEM.map(x => el('small', '', x[0])), ...Array.from({ length: vazios }, () => el('span')), ...Array.from({ length: dias }, (_, i) => {
        const dia = ano + '-' + String(m + 1).padStart(2, '0') + '-' + String(i + 1).padStart(2, '0'), geral = !!agora && !!vale.value && agora.has(dia + '|');
        const b = botao(String(i + 1), () => { const k = chave(dia); if (agora.has(k)) agora.delete(k); else agora.add(k); desenhar(); }, dia === hoje ? 'hojeJ' : '');
        b.disabled = !agora || dia < hoje || geral; b.setAttribute('aria-pressed', !!agora && (geral || agora.has(chave(dia)))); b.setAttribute('aria-label', dataBR(dia));
        if (geral) b.title = 'Marcado para todas as empresas';
        return b;
      }));
    }
    async function salvar() {
      const novas = [...agora].filter(k => !antes.has(k)), saem = [...antes.keys()].filter(k => !agora.has(k));
      if (!novas.length && !saem.length) return d.close();
      ok.disabled = true; aviso.textContent = 'Salvando…';
      try {
        if (novas.length) await rest('', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(novas.map(k => { const [dia, emp] = k.split('|'); return { dia, empresa_id: emp ? ids[emp] : null, criado_por: A.usuario() }; })) });
        if (saem.length) await rest('?id=in.(' + saem.map(k => antes.get(k)).join(',') + ')', { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
        d.close();
      } catch (e) { aviso.textContent = 'Não consegui salvar. ' + e.message; await ler().catch(() => {}); ok.disabled = !agora; }
    }
    async function ler() {
      ids = (await window.Banco.carregar()).empresas;
      const nome = Object.fromEntries(Object.entries(ids).map(([k, v]) => [v, k])), l = await rest('?select=id,dia,empresa_id&dia=gte.' + hoje + '&limit=1000');
      antes = new Map((l || []).map(x => [x.dia + '|' + (x.empresa_id ? nome[x.empresa_id] : ''), x.id])); agora = new Set(antes.keys()); desenhar();
    }
    d.append(el('h3', '', 'Dias sem conferência'), mes, cal, rotulo, aviso, pe);
    d.addEventListener('close', () => { d.remove(); P.depois(); });
    document.body.append(d); d.showModal(); desenhar();
    try { await ler(); aviso.textContent = ''; ok.disabled = false; }
    catch (e) { aviso.textContent = 'Não consegui buscar os dias. ' + e.message; }
  }

  /* Cadastros › Agendamentos: regras de geração automática, para quem pode conferir. */
  P.novoAgendamento = () => {
    if (!podeAgenda() || !A.servidor()) return null;
    carregarAgendamentos();
    return ag.lista ? () => janelaAgendamento() : null;
  };
  P.cadAgendamentos = () => {
    if (!A.servidor()) return [el('p', 'nota', 'Este computador ainda não está conectado ao Google.'), botao('Conectar ao Google', () => $('mServ').click(), 'botao p')];
    carregarAgendamentos();
    if (ag.antigo) return [el('p', 'nota', 'Para usar os agendamentos, falta atualizar o script do Google.')];
    if (!ag.lista) return [ag.erro ? el('p', 'nota', ag.erro) : esperando()];
    const nos = ag.erro ? [el('p', 'nota', ag.erro)] : [];
    if (window.Supa.passe() && noBanco('agendamentos') && podeAgenda()) { const l = el('div', 'topoPc linha'); l.append(botao('Dias sem conferência', janelaDias, 'btn')); nos.push(l); }
    /* Regra de empresa que este usuário não vê, ou que foi renomeada ou excluída. */
    const regras = ag.lista.filter(empDe), semEmpresa = ag.lista.length - regras.length;
    if (semEmpresa) nos.push(el('p', 'nota', semEmpresa + (semEmpresa === 1 ? ' regra é' : ' regras são') + ' de empresa que não aparece para o seu usuário.'));
    if (semEmpresa && !regras.length) return nos;
    if (!ag.lista.length) return [...nos, el('p', 'nota', 'Nenhuma regra criada. Use “+ Nova regra” para gerar e enviar a conferência sozinha, no dia e horário marcados.')];
    const caixa = el('div', 'caixa rolar');
    caixa.append(tabela(['Empresa', 'Setor', 'Grupo(s)', 'Dias', 'Horário', 'Responsável', 'Situação', ''], regras.map(r => {
      const tr = el('tr'), e = empDe(r);
      celula(tr, e.nome); celula(tr, r.local, 'neg');
      celula(tr, r.grupos.map(g => Q.nomeGrupo(e, g)).join(', '), 'semi');
      celula(tr, diasTexto(r.dias)); celula(tr, r.horario); celula(tr, r.responsavel || '—');
      const tdSit = celula(tr, '');
      tdSit.append(el('span', 'sit pilula ' + (r.ativo ? 'ok' : 'nada'), r.ativo ? 'Ativa' : 'Inativa'));
      if (r.ultimoErro) { const sp = el('div', 'semSaldo', 'Falhou: ' + r.ultimoErro); sp.title = 'Última tentativa' + (r.ultimaExecucao ? ' em ' + dataBR(r.ultimaExecucao) : '') + '.'; tdSit.append(sp); }
      celula(tr, botao('Editar', () => janelaAgendamento(r), 'mini'));
      return tr;
    })));
    return [...nos, caixa];
  };

  /* A tela Início se atualiza sozinha enquanto está aberta. */
  setInterval(() => {
    if (document.visibilityState === 'visible' && P.desk() && P.pagina() === 'inicio' && !document.querySelector('dialog[open]') && A.identificado()) carregar(true);
  }, 30000);
  P.pintar();
})();
