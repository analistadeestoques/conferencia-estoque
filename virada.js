/* A VIRADA: gravar no banco, e não mais no Google.
   Escrito em 22/12/2026, desenho aprovado no mesmo dia
   (SUPABASE/DESENHO-VIRADA-FINAL.md).

   Até aqui o banco só era lido: quem gravava era o script do Google, e o
   computador copiava a resposta para cá (Etapas 5 a 10, em banco.js). Este
   arquivo faz o outro lado — cada ação que o app mandava ao Google passa a
   acontecer no banco.

   Como entra em cena: o app inteiro fala com o Google por UMA porta só,
   `chamar(acao, dados)` (app.js e tratamento.js). Nessas duas portas entram
   duas linhas: se `Virada.cuidaDe(acao)` disser que sim, quem responde é
   este arquivo; senão nada muda.

   A chavinha é por GRUPO de ações e fica na configuração deste aparelho
   (`cfg.virada`, uma lista de nomes de grupo). Tirar um nome da lista faz
   aquele grupo voltar ao Google na hora, sem publicar nada.

   O QUE NÃO ESTÁ AQUI, de propósito:
   - as planilhas do Drive (faltas, motéis, almoxarifado) e o e-mail: são do
     Google por natureza;
   - o cadastro de pessoas ENTROU em 24/12/2026, no grupo `pessoas`. Ele só
     pode ser ligado quando todos já entram pelo banco, e por isso é também
     ele que desliga as sobras do Google (a ponte e o envio sem passe);
   - gravar requisição: não existe nenhuma cadastrada, então eu nunca vi o
     objeto de verdade. A lição das Etapas 6 a 10 é não desenhar sem ver. */
(function () {
  'use strict';
  const KEY = 'conferencia-estoque-v1';
  const SB = () => window.Supa, BA = () => window.Banco;
  const C = () => window.Core, K = () => window.Comparar, Q = () => window.Conf;

  const estadoApp = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  const usuario = () => estadoApp().usuario || '';
  const agora = () => new Date().toISOString();
  const hoje = () => new Date().toLocaleDateString('sv-SE');
  const loginDe = nome => {
    const e = estadoApp(), m = C().loginsDe(e.usuarios || [], e.logins || {});
    return m[nome] || C().loginDe(nome || '') || '';
  };
  const dia = (data, n) => new Date(Date.parse(data + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);

  /* ---------------------------------------------------------- os grupos */
  const GRUPOS = {
    extras: ['sugestoes', 'sugestao', 'statusSugestao', 'ideais', 'ordens', 'salvarOrdem'],
    conferencias: ['conferencias', 'saldosGuardados', 'criarConferencia', 'concluirConferencia', 'excluirConferencia',
      'enviarConferencias', 'atualizarSaldoConferencia', 'ultimasContagens'],
    dia: ['arquivo', 'contagens', 'recontagem', 'salvarSaldo', 'salvarLista', 'incluirItens', 'lista'],
    agenda: ['agendamentos', 'salvarAgendamento', 'excluirAgendamento'],
    tratamento: ['marcacoes', 'marcar', 'comparacoes', 'salvarComparacao'],
    requisicoes: ['requisicoes', 'salvarRequisicao', 'salvarQuantidades', 'excluirRequisicao'],
    pessoas: ['usuarios', 'salvar', 'excluir', 'codigo', 'recuperar']
  };
  const grupoDa = acao => Object.keys(GRUPOS).find(g => GRUPOS[g].indexOf(acao) >= 0) || '';
  const ligados = () => { const c = SB().cfg(); return (c && Array.isArray(c.virada) && c.virada) || []; };

  /* Só cuida da ação quando o aparelho está conectado, com passe, com a
     chavinha de gravar ligada (as cópias do banco.js que este arquivo
     reaproveita dependem dela) e com o grupo daquela ação ligado aqui.
     Sem passe, a ação continua sendo do banco e falha dizendo "entre de novo":
     ir ao Google mostrava dados parados em 22/12/2026 como se fossem os de
     hoje. Duas exceções: a contagem enviada (`arquivo`), que pode ir ao Google
     porque a ponte a traz para cá, e o aparelho com a chavinha do login
     desligada, que nunca teria passe. */
  /* Com o grupo `pessoas` ligado, quem diz quem é quem é só o banco, e vale
     já na tela de entrada, antes de haver passe. */
  function pessoasNoBanco() {
    try { const c = SB().cfg(); return !!(c && c.url && c.chave && c.login && ligados().indexOf('pessoas') >= 0); }
    catch (e) { return false; }
  }
  function cuidaDe(acao) {
    try {
      const g = grupoDa(acao);
      if (!g || !window.Supa || !window.Banco) return false;
      if (g === 'pessoas') return pessoasNoBanco();
      const c = SB().cfg();
      if (!(c && c.url && c.chave && c.gravar && ligados().indexOf(g) >= 0)) return false;
      return !!SB().passe() || (!!c.login && (acao !== 'arquivo' || pessoasNoBanco()));
    } catch (e) { return false; }
  }

  /* ------------------------------------------------- conversa com o banco */
  const rest = (caminho, opc) => SB().rest(caminho, opc);
  const inserir = (tabela, linhas, conflito) => rest('/' + tabela + (conflito ? '?on_conflict=' + conflito : ''), {
    method: 'POST',
    headers: { Prefer: (conflito ? 'resolution=merge-duplicates,' : '') + 'return=minimal' },
    body: JSON.stringify(linhas)
  });
  /* Quando a regra do banco não deixa, mudar e apagar não dão erro: só não mexem em nenhuma linha. Sem conferir isto, a
     tela dizia "finalizada" ou "excluída" com o banco igual ao que era (30/12/2026). Por isso pedem a linha de volta. */
  const mexeu = (linhas, oQue) => {
    if (Array.isArray(linhas) && linhas.length) return;
    throw new Error('O banco não ' + oQue + '. O seu usuário não tem essa permissão, ou o registro já não existe.');
  };
  const mudar = async (tabela, filtro, dados) => mexeu(await rest('/' + tabela + '?' + filtro + '&select=numero', {
    method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(dados)
  }), 'gravou a mudança');
  const apagar = (tabela, filtro) => rest('/' + tabela + '?' + filtro, {
    method: 'DELETE', headers: { Prefer: 'return=minimal' }
  });
  const apagarNumero = async (tabela, filtro) => mexeu(await rest('/' + tabela + '?' + filtro + '&select=numero', {
    method: 'DELETE', headers: { Prefer: 'return=representation' }
  }), 'excluiu');
  const numeroNovo = alvo => rest('/rpc/proximo_numero_' + alvo, { method: 'POST', body: '{}' });

  /* ====================================================================
     AS CONFERÊNCIAS
     ==================================================================== */
  /* A conferência que o app conhece é o objeto que o Google entregava. Ele
     fica inteiro em `extra` (Etapa 7). Linha sem `extra` — as poucas que a
     cópia das contagens criou — é remontada pelas colunas. */
  const CAMPOS = 'numero,extra,data,responsavel,situacao,motivo,observacao,fechada_em,fechada_por,' +
    'criada_por,empresas(chave),locais(chave),familias(chave)';
  function objetoConf(l) {
    if (l.extra && typeof l.extra === 'object') return l.extra;
    const c = { id: Number(l.numero), empresa: (l.empresas || {}).chave || '', local: (l.locais || {}).chave || '',
      grupo: (l.familias || {}).chave || '', data: l.data, responsavel: l.responsavel || '', criadaPor: l.criada_por || '' };
    if (l.situacao !== 'aberta') {
      c.concluida = l.fechada_em || true; c.concluidaEm = l.fechada_em || ''; c.concluidaPor = l.fechada_por || '';
    }
    if (l.situacao === 'encerrada') { c.encerrada = true; c.motivoEncerramento = l.motivo || ''; }
    if (l.observacao) c.observacao = l.observacao;
    return c;
  }
  /* A lista inteira. As colunas e os três `join` do CAMPOS só servem para
     remontar linha SEM `extra`, e hoje não há nenhuma: por isso vêm só
     `numero,extra`, e as colunas são buscadas depois, apenas para as linhas
     que precisarem. Medido em 23/12/2026: 132.653 bytes com os join, 75.860
     sem eles. */
  async function todasConf() {
    const linhas = (await rest('/conferencias?select=numero,extra&order=numero.desc&limit=5000')) || [];
    const bom = l => l.extra && typeof l.extra === 'object';
    const faltam = linhas.filter(l => !bom(l)).map(l => Number(l.numero)).filter(Boolean);
    if (!faltam.length) return linhas.filter(bom).map(l => l.extra);
    const cru = (await rest('/conferencias?select=' + CAMPOS + '&numero=in.(' + faltam.join(',') + ')&limit=5000')) || [];
    const porNumero = new Map(cru.map(l => [Number(l.numero), objetoConf(l)]));
    return linhas.map(l => bom(l) ? l.extra : porNumero.get(Number(l.numero))).filter(Boolean);
  }

  /* Só as que estão abertas. É o que o sincronismo leva aos aparelhos, de 20
     em 20 segundos: eram as 178 conferências inteiras (132.653 bytes), e são
     4 (2.232 bytes).
     A coluna `situacao` e o `concluida` de dentro do `extra` são sempre
     gravados juntos, mas a lista de quem conta NÃO pode depender disso — uma
     conferência sumida da tela de quem conta é o pior erro possível. Por isso
     a consulta traz também qualquer linha cujo `extra` não diga que foi
     concluída, e o filtro final continua sendo o mesmo de antes. */
  const abertasConf = async () =>
    ((await rest('/conferencias?select=' + CAMPOS + '&or=(situacao.eq.aberta,extra->>concluida.is.null)&order=numero.desc&limit=1000')) || [])
      .map(objetoConf).filter(c => !c.concluida);

  const umaConf = async numero => {
    const r = await rest('/conferencias?select=id,empresa_id,data,' + CAMPOS + '&numero=eq.' + Number(numero) + '&limit=1');
    if (!r || !r[0]) throw new Error('A conferência ' + Q().idTxt(numero) + ' não está no banco.');
    return r[0];
  };

  /* O retrato do saldo de uma conferência, igual ao que o script do Google
     guardava ao concluir (scRetrato, em Correcoes.gs): o saldo que a lista
     deste computador tem AGORA para aquele setor e grupo. */
  function retrato(conf, trocado) {
    const e = (estadoApp().empresas || []).find(x => C().nomeArq(x.nome) === conf.empresa);
    if (!e) return null;
    const itens = {};
    for (const x of Q().itensDa(e, conf)) {
      const q = (x.s.sys || {})[x.it.id];
      if (typeof q === 'number') itens[K().chave(x.it)] = q;
    }
    const r = { empresa: conf.empresa, local: conf.local, grupo: conf.grupo, data: conf.data, quando: agora(), itens: itens };
    if (trocado) r.trocado = true;
    return r;
  }
  async function guardarSaldo(conf, trocado) {
    /* O primeiro vale: finalizar de novo dias depois mandava o saldo daquele momento por cima do guardado.
       Só o botão "Usar o saldo atual" (trocado) substitui. */
    if (!trocado) {
      const ja = await rest('/conferencias?select=numero,saldos_conferencia(item_id)&numero=eq.' + Number(conf.id));
      if (ja && ja[0] && (ja[0].saldos_conferencia || []).length) return true;
    }
    const r = retrato(conf, trocado);
    if (!r) return false;
    const saida = await BA().espelharGuardados(conf.empresa, { [String(conf.id)]: r });
    return !!(saida && saida.conferencias);
  }

  async function criarConferencia(d) {
    const m = await BA().carregar();
    const empresaId = m.empresas[d.empresa];
    if (!empresaId) throw new Error('A empresa desta conferência não está no banco.');
    const localId = m.locais[empresaId + '|' + C().chaveLocal(d.local || '')];
    if (!localId) throw new Error('O setor ' + d.local + ' não está no banco.');
    /* PRIMEIRO confere tudo, DEPOIS tira os números. Número tirado é número
       gasto (`16-numeros.sql`): antes, escolher dois grupos sendo um já
       aberto no dia queimava o número do primeiro e deixava buraco na
       contagem — foi o que aconteceu com a #1012, em 23/12/2026.
       A procura por repetida pergunta só pelo setor e pelo dia, em vez de
       ler as 181 conferências inteiras. */
    const escolhidos = [];
    for (const g of d.grupos || []) {
      const grupo = C().nomeArq(g), familiaId = m.familias[empresaId + '|' + grupo];
      if (!familiaId) throw new Error('O grupo ' + g + ' não está no banco.');
      escolhidos.push({ grupo: grupo, familiaId: familiaId });
    }
    if (!escolhidos.length) throw new Error('Nenhum grupo escolhido.');
    const abertasAqui = (await rest('/conferencias?select=numero,familia_id&empresa_id=eq.' + empresaId +
      '&local_id=eq.' + localId + '&data=eq.' + d.data + '&situacao=eq.aberta&limit=200')) || [];
    for (const x of escolhidos) {
      const repetida = abertasAqui.find(c => String(c.familia_id) === String(x.familiaId));
      if (repetida) throw new Error('Já existe a conferência ' + Q().idTxt(repetida.numero) + ' para este setor, grupo e dia.');
    }
    const linhas = [], ids = [];
    for (const x of escolhidos) {
      const numero = Number(await numeroNovo('conferencia'));
      if (!numero) throw new Error('O banco não deu o número da conferência.');
      const obj = { id: numero, empresa: d.empresa, local: d.local, grupo: x.grupo, data: d.data,
        responsavel: d.responsavel || '', criadaPor: usuario(), criadaEm: agora() };
      /* Inventário cíclico: a conferência é só destes itens. */
      if (Array.isArray(d.itens) && d.itens.length) { obj.itens = d.itens.slice(0, 500); obj.ciclico = d.ciclico || {}; }
      linhas.push({ numero: numero, empresa_id: empresaId, local_id: localId, familia_id: x.familiaId,
        data: d.data, responsavel: d.responsavel || '', situacao: 'aberta', criada_por: usuario(),
        extra: obj, espelhada_em: agora() });
      ids.push(numero);
    }
    await inserir('conferencias', linhas);
    /* NÃO congela o saldo aqui, de propósito. O Google só congela quando a
       conferência é concluída, ou na primeira troca de saldo de um dia
       seguinte. Congelar na criação faria uma correção de saldo feita no
       mesmo dia parar de valer para a conferência aberta -- diferente do
       que acontece hoje, e sem ninguém ter pedido. */
    return { ok: true, conferencias: await todasConf(), ids: ids };
  }

  async function concluirConferencia(d) {
    const linha = await umaConf(d.id), extra = Object.assign({}, objetoConf(linha));
    const quando = agora();
    extra.concluida = quando; extra.concluidaEm = quando; extra.concluidaPor = usuario();
    extra.diferencas = Number(d.diferencas) || 0;
    if (d.resultado) extra.resultado = d.resultado;
    if (d.encerrada) { extra.encerrada = true; extra.motivoEncerramento = d.motivo || ''; }
    if (d.observacao) extra.observacao = d.observacao;
    /* { nome } = foi para a planilha; false = finalizada sem gravar (vira pendência no Início). */
    if (d.planilha !== undefined) extra.planilha = d.planilha;
    if (d.contou) extra.contou = d.contou;
    const motivo = d.encerrada ? (d.motivo || 'Encerrada sem motivo informado') : null;
    await mudar('conferencias', 'numero=eq.' + Number(d.id), {
      situacao: d.encerrada ? 'encerrada' : 'concluida', fechada_em: quando, fechada_por: usuario(),
      motivo: motivo, observacao: d.observacao || null, extra: extra, espelhada_em: quando
    });
    if (d.resultado && Array.isArray(d.resultado.itens)) {
      try {
        await inserir('resultados', [{ conferencia: Number(d.id), empresa_id: linha.empresa_id,
          data: linha.data, itens: d.resultado.itens, gravado_em: quando }], 'conferencia');
      } catch (e) { /* o resultado é cópia; a conferência já está concluída */ }
    }
    try { await guardarSaldo(extra, false); } catch (e) { /* o saldo guardado não segura a conclusão */ }
    return { ok: true, conferencias: await todasConf() };
  }

  async function excluirConferencia(d) {
    const linha = await umaConf(d.id);
    /* contagens, motivos e saldo guardado saem junto (as chaves estrangeiras
       são "on delete cascade"). O resultado não tem chave, então sai aqui. */
    await apagarNumero('conferencias', 'id=eq.' + linha.id);
    try { await apagar('resultados', 'conferencia=eq.' + Number(d.id)); } catch (e) { /* pode não haver */ }
    return { ok: true, conferencias: await todasConf() };
  }

  async function enviarConferencias(d) {
    const ids = (d.ids || []).map(Number).filter(Boolean);
    for (const n of ids) {
      const linha = await umaConf(n), extra = Object.assign({}, objetoConf(linha), { enviada: true });
      await mudar('conferencias', 'numero=eq.' + n, { extra: extra, espelhada_em: agora() });
    }
    return { ok: true, conferencias: await todasConf() };
  }

  async function atualizarSaldoConferencia(d) {
    const conf = objetoConf(await umaConf(d.id));
    if (conf.concluida) throw new Error('Conferência concluída não muda de saldo.');
    if (!(await guardarSaldo(conf, true))) throw new Error('Não encontrei a empresa desta conferência na lista.');
    return { ok: true };
  }

  /* ====================================================================
     O DIA A DIA: contagem, recontagem, saldo e lista
     ==================================================================== */
  /* A contagem que o aparelho mandava ao Google. O backup do aparelho, que
     viaja no mesmo pacote, continua sem vir para o banco (Etapa 8). */
  async function arquivo(d) {
    const arq = (d.arquivos || []).find(a => /_contagem\.json$/.test(a.nome));
    if (!arq) return { ok: true };            /* pacote só com backup: nada a fazer */
    let obj = null;
    try { obj = JSON.parse(arq.conteudo); } catch (e) { throw new Error('A contagem não pôde ser lida.'); }
    const r = await BA().gravarContagem(arq.nome, obj, loginDe(obj.usuario || usuario()));
    if (r && r.semRede) throw Object.assign(new Error('O banco não respondeu.'), { semRede: true });
    if (!r || !r.gravada) throw new Error('A contagem não foi gravada no banco. ' + ((r && r.erros || []).join(' ') || ''));
    return { ok: true };
  }

  /* A PONTE: enquanto um celular ainda mandar a contagem para o Google, o
     computador esvazia aquela caixa sozinho — lê de lá e grava aqui. Não é
     "dois registros": o banco continua sendo o único lugar que as telas
     leem; a ponte só traz o que chegou do outro lado. Sai de cena quando
     todos os aparelhos estiverem no banco. */
  const ponteFeita = {};
  async function ponte(d, google) {
    if (!google || pessoasNoBanco()) return;   /* todos no banco: não há mais o que buscar lá */
    const k = d.empresa + '|' + d.data + '|' + (d.soDia ? '1' : '0');
    if (Date.now() - (ponteFeita[k] || 0) < 60000) return;
    ponteFeita[k] = Date.now();
    let r = null;
    try { r = await google(); } catch (e) { return; }   /* Google fora do ar: o banco responde sozinho */
    const vindos = ((r && r.arquivos) || []).map(t => { try { return JSON.parse(t); } catch (e) { return null; } }).filter(Boolean);
    for (const x of vindos) {
      const nome = x.id ? x.id + '_contagem.json' : '';
      if (!nome) continue;
      try { await BA().gravarContagem(nome, x, loginDe(x.usuario)); } catch (e) { /* tenta de novo na próxima */ }
    }
  }
  /* As contagens do dia, como o Google entregava: uma lista de textos. Sem
     `soDia`, também os 7 dias seguintes, onde pode estar a recontagem
     (mesma regra do Correcoes.gs). */
  async function contagens(d, google) {
    /* A ponte NÃO segura mais a resposta (23/12/2026). Ela roda por trás: o
       que um celular ainda tiver mandado ao Google chega ao banco e aparece
       na atualização seguinte, 20 segundos depois. Antes, cada busca da tela
       esperava até 30 segundos pelo Google mesmo não havendo nada lá — era
       parte da demora de que o usuário reclamou. */
    try { Promise.resolve(ponte(d, google)).catch(() => {}); } catch (e) { /* nunca atrapalha */ }
    const m = await BA().carregar(), empresaId = m.empresas[d.empresa];
    if (!empresaId) throw new Error('A empresa ' + d.empresa + ' não está no banco.');
    const ate = d.soDia ? d.data : dia(d.data, 7);
    const linhas = await rest('/contagens_app?select=arquivo,conteudo&empresa_id=eq.' + empresaId +
      '&data=gte.' + d.data + '&data=lte.' + ate + '&order=arquivo.asc&limit=2000');
    return { ok: true, arquivos: (linhas || []).map(l => JSON.stringify(l.conteudo)) };
  }

  /* O pedido de recontagem, com a mesma regra do script do Google: pedir
     acrescenta, `remover` tira só aqueles, e nenhum dos dois encerra todos
     os pedidos da empresa. O objeto é guardado inteiro. */
  async function recontagem(d) {
    const m = await BA().carregar(), empresaId = m.empresas[d.empresa];
    if (!empresaId) throw new Error('A empresa ' + d.empresa + ' não está no banco.');
    const achado = await rest('/recontagens?select=pedido&empresa_id=eq.' + empresaId + '&limit=1');
    const antes = achado && achado[0] ? achado[0].pedido : null;
    let pedido = null;
    const copiar = serve => {
      const p = { id: antes.id, data: antes.data, quando: antes.quando, itens: (antes.itens || []).filter(serve),
        desde: {}, datas: {}, ids: antes.ids || {} };
      if (!p.ids[antes.data]) p.ids[antes.data] = antes.id;
      for (const k of p.itens) { p.desde[k] = (antes.desde || {})[k] || antes.quando; p.datas[k] = (antes.datas || {})[k] || antes.data; }
      return p;
    };
    if (Array.isArray(d.remover) && d.remover.length) {
      if (antes) pedido = copiar(k => d.remover.map(String).indexOf(k) < 0);
      if (pedido && !pedido.itens.length) pedido = null;
    } else if (d.itens && d.itens.length) {
      const corte = dia(d.data, -10);
      pedido = antes ? copiar(k => ((antes.datas || {})[k] || antes.data) >= corte)
        : { itens: [], desde: {}, datas: {}, ids: {} };
      pedido.ids[d.data] = pedido.ids[d.data] || (Date.now() + '-' + Math.random().toString(16).slice(2));
      if (!antes || antes.data !== d.data) pedido.quando = String(d.quando);
      pedido.id = pedido.ids[d.data]; pedido.data = d.data;
      for (const k of d.itens.slice(0, 2000).map(String)) {
        if (pedido.itens.indexOf(k) < 0) pedido.itens.push(k);
        pedido.desde[k] = String(d.quando); pedido.datas[k] = d.data;
      }
    }
    if (pedido) await inserir('recontagens', [{ empresa_id: empresaId, pedido: pedido, gravado_em: agora() }], 'empresa_id');
    else await apagar('recontagens', 'empresa_id=eq.' + empresaId);
    return { ok: true, pedido: pedido };
  }

  /* O saldo informado num aparelho que não é o dono da lista. Quem grava é o banco (informar_saldo,
     36-saldo-informado-vale-para-todos.sql): em `listas`, de onde todos leem, e em `saldos_sistema`, de uma vez.
     Antes ia só para a segunda, e ninguém recebia. */
  async function salvarSaldo(d) {
    const itens = d.itens || [];
    if (!itens.length) return { ok: true, fora: 0 };
    const r = await rest('/rpc/informar_saldo', { method: 'POST', body: JSON.stringify({ entradas: itens }) });
    return { ok: true, fora: (r && r.fora) || 0 };
  }

  /* Congela, uma vez por dia, o saldo das conferências abertas de dias
     anteriores — o mesmo que congelarSaldos() faz no Google antes de trocar
     o saldo. Sem isto, mudar o saldo mudaria o resultado de uma conferência
     que já estava aberta. */
  async function congelar() {
    const marca = KEY + '-congelado-em';
    if (localStorage.getItem(marca) === hoje()) return;
    /* Só as abertas interessam aqui, e elas já vêm filtradas. */
    for (const c of await abertasConf()) if (c.data < hoje()) { try { await guardarSaldo(c, false); } catch (e) { /* segue */ } }
    try { localStorage.setItem(marca, hoje()); } catch (e) { /* sem espaço */ }
  }

  /* A lista de itens que os celulares recebem. Já existe no banco desde a
     Etapa 6 (tabela `listas`, cópia pronta); aqui ela deixa de ser cópia e
     passa a ser o original. */
  let espelhando = Promise.resolve();
  /* Quem não é administrador e tem "Cadastrar itens" só acrescenta (SQL 49): o banco recusa o resto. */
  async function incluirItens(d) {
    const r = await rest('/rpc/incluir_itens', { method: 'POST', body: JSON.stringify({ entradas: d.entradas || [] }) });
    if (!r) throw new Error('Os itens não foram gravados.');
    return { ok: true, incluidos: Number(r.incluidos) || 0, fora: r.fora || [] };
  }
  async function salvarLista(d) {
    if (!d.lista) throw new Error('Lista vazia.');
    /* salvar_lista (SQL 40): grava tudo de uma vez, e só se este aparelho já viu a versão que está lá. */
    const r = await rest('/rpc/salvar_lista', { method: 'POST', body: JSON.stringify({ lista: d.lista, vista: String(d.vista || ''), aparelho: d.aparelho || '' }) });
    if (r && r.conflito) return { ok: true, conflito: true };
    if (!r || !r.versao) throw new Error('A lista não foi gravada.');
    /* As tabelas de itens (painéis e contagens) vêm atrás, uma cópia por vez, sem segurar a tela. */
    espelhando = espelhando.then(() => BA().espelharLista()).catch(() => { /* entram na próxima */ });
    return { ok: true, versao: r.versao, assumida: true, fora: r.fora || [] };
  }

  /* O pedido que todo aparelho faz a cada 20 segundos: a lista de itens,
     as conferencias abertas, os pedidos de recontagem e o carimbo do saldo.
     E o coracao do que o celular recebe -- por isso, em qualquer duvida do
     banco (`lerLista` devolve nada), a resposta volta a ser a do Google. */
  async function lista(d, google) {
    /* Sem passe o banco.js devolve nada, e o desvio abaixo traria a lista parada do Google. */
    if (!SB().passe()) throw Object.assign(new Error('Sem acesso ao banco. Saia e entre de novo no app.'), { semPasse: true });
    const r = await BA().lerLista(String(d.versao || ''));
    /* A lista do Google parou em 22/12/2026: só serve a quem não lê do banco. Falhou aqui, tenta de novo na próxima volta. */
    if (!r) { if (google && !SB().cfg().lerLista) return google(); throw new Error('O banco nao respondeu a lista.'); }
    const saida = { ok: true, versao: r.versao, origem: r.origem || '', quando: r.quando || '' };
    if (r.saldoEm) saida.saldoEm = r.saldoEm;
    if (!r.mesma && r.lista) saida.lista = r.lista;
    /* As conferencias que o sincronismo leva sao as que ainda estao abertas. */
    try { saida.conferencias = await abertasConf(); } catch (e) { /* sem elas, a tela usa o que ja tem */ }
    /* Os pedidos de recontagem, por empresa, como o Google entrega. */
    try {
      const m = await BA().carregar(), porId = {};
      for (const chave of Object.keys(m.empresas)) porId[m.empresas[chave]] = chave;
      const linhas = await rest('/recontagens?select=empresa_id,pedido&limit=50');
      const pedidos = {};
      for (const l of linhas || []) if (porId[l.empresa_id]) pedidos[porId[l.empresa_id]] = l.pedido;
      saida.recontagens = pedidos;
    } catch (e) { /* sem pedidos novos desta vez */ }
    return saida;
  }

  /* ====================================================================
     AS MARCAÇÕES DA TELA DE CONFERÊNCIA
     ==================================================================== */
  /* Empresa que o banco não conhece é erro, nunca resposta vazia: um mapa
     vazio apagaria da tela as marcações do dia. */
  const empresaDoPedido = async d => {
    const empresaId = (await BA().carregar()).empresas[d.empresa];
    if (!empresaId) throw new Error('A empresa ' + d.empresa + ' não está no banco.');
    return empresaId;
  };
  const lerMarcas = (empresaId, data, filtro) => rest('/marcacoes?select=chave,conteudo&empresa_id=eq.' +
    empresaId + '&data=eq.' + data + filtro);
  async function marcacoes(d) {
    const linhas = await lerMarcas(await empresaDoPedido(d), d.data, '&limit=5000');
    const marcas = {};
    for (const l of linhas || []) marcas[l.chave] = l.conteudo;
    return { ok: true, marcas: marcas };
  }
  /* A tela manda só o campo que mudou, e cada grupo tem o seu carimbo: é
     por ele que o comparar.js (aplicarMarcas) decide se a marca vale. Mexer
     num grupo não pode apagar nem recarimbar os outros. */
  const CARIMBOS = { obs: ['obsPor'], corrigido: ['corPor', 'corQuando'], resolvido: ['resQuando'],
    motivos: ['motPor', 'motQuando'], ajustado: ['ajPor', 'ajQuando'] };
  /* Lê o item no banco (só ele: a tela marca item por item), junta o que
     mudou e grava. Devolve o mapa do dia
     relido, nunca montado na memória: assim aparece também o que foi marcado
     em outro computador. */
  async function marcar(d) {
    const empresaId = await empresaDoPedido(d);
    /* a chave tem `&` e `|`: sem codificar, o endereço quebra */
    const linha = await lerMarcas(empresaId, d.data, '&chave=eq.' + encodeURIComponent(d.item));
    const antes = linha && linha[0] && linha[0].conteudo;
    const campos = d.campos || {}, conteudo = Object.assign({}, antes, campos);
    /* Atenção: `agora()` daqui é ISO, e o vale() do comparar.js compara o formato da tela (dia e hora). Hoje quem chama sempre manda `quando`. */
    const quando = d.quando || agora();
    for (const campo of Object.keys(CARIMBOS)) {
      if (!(campo in campos)) continue;
      for (const k of CARIMBOS[campo]) conteudo[k] = /Por$/.test(k) ? usuario() : quando;
    }
    /* O motivo de uma correção anterior não pode ficar ao lado da nova. */
    if ('corrigido' in campos) delete conteudo.corMotivo;
    /* `corrigido: null` é "voltar à contagem original": some a correção toda. */
    if (campos.corrigido === null) for (const k of ['corrigido'].concat(CARIMBOS.corrigido)) delete conteudo[k];
    await inserir('marcacoes', [{ empresa_id: empresaId, data: d.data, chave: d.item,
      conteudo: conteudo, gravado_em: agora() }], 'empresa_id,data,chave');
    return marcacoes(d);
  }

  /* ====================================================================
     OS RESULTADOS GUARDADOS
     ==================================================================== */
  /* São duas tabelas: `resultados`, das conferências com número, e
     `resultados_dia`, do caminho Sem ID (por data), que vem com
     `conferencia: null`. */
  async function comparacoes(d) {
    const filtro = '&empresa_id=eq.' + await empresaDoPedido(d) +
      '&data=gte.' + d.ano + '-01-01&data=lte.' + d.ano + '-12-31&limit=5000';
    const comNumero = (await rest('/resultados?select=conferencia,data,itens' + filtro)) || [];
    const semNumero = (await rest('/resultados_dia?select=data,itens' + filtro)) || [];
    return { ok: true, resultados: comNumero.map(l => ({ conferencia: Number(l.conferencia), data: l.data, itens: l.itens }))
      .concat(semNumero.map(l => ({ conferencia: null, data: l.data, itens: l.itens }))) };
  }
  /* A tela só chama este quando NÃO há número de conferência (com número, o
     caminho é concluirConferencia). Um resultado por empresa e dia: guardar o
     mesmo dia de novo substitui. */
  async function salvarComparacao(d) {
    const r = d.resultado;
    await inserir('resultados_dia', [{ empresa_id: await empresaDoPedido(d), data: r.data,
      itens: r.itens, gravado_em: agora() }], 'empresa_id,data');
    return { ok: true };
  }

  /* ====================================================================
     AS REQUISIÇÕES
     ==================================================================== */
  /* Fechamento da Etapa 10, em 23/12/2026
     (SUPABASE/DESENHO-ETAPA10-FECHAMENTO.md). A lista já vinha do banco
     desde a versão 151; gravar continuava no Google, e isso fazia dois
     defeitos na tela: a quantidade digitada voltava ao que era, e a
     requisição excluída reaparecia. Os dois somem quando o banco é também
     quem grava.

     O objeto inteiro mora em `extra`, como nas outras tabelas. As colunas
     `local` e `grupos` existem só para dar para procurar. */
  const listaRequisicoes = async () =>
    ((await rest('/requisicoes?select=numero,extra&order=numero.asc&limit=2000')) || [])
      .map(l => l.extra).filter(Boolean);
  const requisicoes = async () => ({ ok: true, requisicoes: await listaRequisicoes() });

  const umaRequisicao = async numero => {
    const l = await rest('/requisicoes?select=extra&numero=eq.' + Number(numero) + '&limit=1');
    return (l && l[0] && l[0].extra) || null;
  };
  /* Grava o objeto e devolve a lista relida, para a tela ver também o que
     foi criado em outro computador. */
  const gravarRequisicao = async (numero, empresaId, obj) => {
    await inserir('requisicoes', [{ numero: numero, empresa_id: empresaId,
      local: obj.local || '', grupos: (obj.grupos || []).map(g => C().nomeArq(g)),
      extra: obj, espelhada_em: agora() }], 'numero');
  };

  /* A tela manda a definição (empresa, setor, grupos e colunas). Ela manda
     `valores` só ao criar: ao editar vem sem, e aí os valores que já estão
     guardados TÊM de ficar. */
  async function salvarRequisicao(d) {
    const r = d.requisicao || {};
    if (!r.empresa || !r.local) throw new Error('Escolha a empresa e o setor.');
    if (!r.grupos || !r.grupos.length) throw new Error('Marque pelo menos um grupo.');
    const empresaId = await empresaDoPedido({ empresa: r.empresa });
    let numero = Number(r.id) || 0;
    const antes = numero ? await umaRequisicao(numero) : null;
    /* Editar uma requisição que o banco não tem seria criar outra com o
       mesmo número e SEM as quantidades. Melhor parar e dizer. */
    if (numero && !antes) throw new Error('A requisição #' + numero + ' não está no banco.');
    if (!numero) numero = Number(await numeroNovo('requisicao'));
    const colunas = r.colunas || [];
    /* Coluna excluída leva junto as quantidades dela — é o que a pergunta
       na tela promete ("e as quantidades dela?"). */
    const ids = colunas.map(c => c.id), valores = {};
    const guardados = d.valores || (antes && antes.valores) || {};
    for (const chave of Object.keys(guardados)) {
      const antigo = guardados[chave] || {}, novo = {};
      for (const c of ids) if (typeof antigo[c] === 'number') novo[c] = antigo[c];
      if (Object.keys(novo).length) valores[chave] = novo;
    }
    const obj = { id: numero, empresa: r.empresa, local: r.local,
      grupos: r.grupos, colunas: colunas, valores: valores };
    await gravarRequisicao(numero, empresaId, obj);
    return { ok: true, id: numero, requisicoes: await listaRequisicoes() };
  }

  /* A fila de digitação. A tela manda só os itens que mudaram, e é por isso
     que aqui é ler-juntar-gravar: duas pessoas digitando itens diferentes da
     mesma requisição não podem apagar o número uma da outra. Item com `null`
     é campo esvaziado. */
  async function salvarQuantidades(d) {
    const numero = Number(d.id);
    const obj = await umaRequisicao(numero);
    if (!obj) throw new Error('A requisição #' + numero + ' não está no banco.');
    const empresaId = await empresaDoPedido({ empresa: obj.empresa });
    const valores = Object.assign({}, obj.valores);
    for (const [chave, v] of Object.entries(d.itens || {})) {
      if (v) valores[chave] = v; else delete valores[chave];
    }
    obj.valores = valores;
    await gravarRequisicao(numero, empresaId, obj);
    return { ok: true };
  }

  async function excluirRequisicao(d) {
    await apagarNumero('requisicoes', 'numero=eq.' + Number(d.id));
    return { ok: true, requisicoes: await listaRequisicoes() };
  }

  /* ====================================================================
     AS REGRAS DE AGENDAMENTO
     ==================================================================== */
  async function salvarAgendamento(d) {
    const a = d.agendamento || {}, m = await BA().carregar();
    const empresaId = m.empresas[a.empresa];
    if (!empresaId) throw new Error('A empresa desta regra não está no banco.');
    const localId = m.locais[empresaId + '|' + C().chaveLocal(a.local || '')];
    if (!localId) throw new Error('O setor desta regra não está no banco.');
    let numero = Number(a.id) || 0;
    if (!numero) {
      const ultimas = await rest('/agendamentos?select=numero&order=numero.desc&limit=1');
      numero = ((ultimas && ultimas[0] && Number(ultimas[0].numero)) || 0) + 1;
    }
    const obj = Object.assign({}, a, { id: numero, dono: a.dono || usuario() });
    delete obj.auth;   /* a senha embaralhada de quem salvou era para o gatilho do Google; não se guarda no banco */
    await inserir('agendamentos', [{ numero: numero, empresa_id: empresaId, local_id: localId,
      responsavel: a.responsavel || '', grupos: a.grupos || [], dias: (a.dias || []).map(Number),
      horario: a.horario || '06:00', ativo: a.ativo !== false, extra: obj, espelhada_em: agora() }], 'numero');
    return { ok: true, agendamentos: await listaAgendamentos() };
  }
  async function excluirAgendamento(d) {
    await apagarNumero('agendamentos', 'numero=eq.' + Number(d.id));
    return { ok: true, agendamentos: await listaAgendamentos() };
  }
  const agendamentos = async () => ({ ok: true, agendamentos: await listaAgendamentos() });
  const listaAgendamentos = async () =>
    ((await rest('/agendamentos?select=numero,extra&order=numero.asc&limit=500')) || [])
      .map(l => l.extra).filter(Boolean);

  /* ====================================================================
     SUGESTÕES AO DEV E QUANTIDADES IDEAIS
     ==================================================================== */
  const sugestoes = async () => ({ ok: true, sugestoes:
    ((await rest('/sugestoes?select=extra&order=numero.desc&limit=2000')) || []).map(l => l.extra).filter(Boolean) });

  async function sugestao(d) {
    const numero = Number(await numeroNovo('sugestao'));
    const obj = { numero: numero, quando: new Date().toLocaleString('pt-BR'), usuario: usuario(),
      aba: d.abaTexto || d.aba || '', texto: String(d.texto || '').slice(0, 2000), status: 'Recebida', retorno: '' };
    /* Foto da tela (sugestão nº 20): fica no `extra`, que é o objeto inteiro. O caminho aponta
       para o espaço "sugestoes" do Storage; a imagem em si nunca passa pela planilha do Google. */
    if (d.foto) obj.foto = String(d.foto).slice(0, 300);
    await inserir('sugestoes', [{ numero: numero, quando: obj.quando, usuario: obj.usuario, aba: d.aba || '',
      aba_texto: d.abaTexto || '', texto: obj.texto, status: 'Recebida', retorno: '', extra: obj }]);
    return { ok: true, numero: numero };
  }
  async function statusSugestao(d) {
    const achado = await rest('/sugestoes?select=extra&numero=eq.' + Number(d.numero) + '&limit=1');
    if (!achado || !achado[0]) throw new Error('Sugestão não encontrada.');
    const extra = Object.assign({}, achado[0].extra);
    if (d.status !== undefined) extra.status = d.status;
    if (d.retorno !== undefined) extra.retorno = d.retorno;
    await mudar('sugestoes', 'numero=eq.' + Number(d.numero), {
      status: extra.status || 'Recebida', retorno: extra.retorno || '', extra: extra });
    return { ok: true };
  }

  /* A ordem da prateleira de quem está usando: a regra do banco só entrega e só aceita a própria. */
  async function ordens() {
    const m = await BA().carregar(), porId = {};
    for (const k of Object.keys(m.empresas)) porId[m.empresas[k]] = k;
    const l = await rest('/ordens?select=empresa_id,local,lugares&limit=500');
    return { ok: true, ordens: (l || []).filter(x => porId[x.empresa_id]).map(x => ({ empresa: porId[x.empresa_id], local: x.local, lugares: x.lugares })) };
  }
  async function salvarOrdem(d) {
    await inserir('ordens', [{ empresa_id: await empresaDoPedido(d), local: d.local, lugares: d.lugares || [], atualizada_em: agora() }], 'usuario_id,empresa_id,local');
    return { ok: true };
  }
  /* Quando cada item do grupo foi contado pela última vez (39-ordem-da-prateleira-e-ciclico.sql). */
  async function ultimasContagens(d) {
    const l = await rest('/rpc/ultimas_contagens', { method: 'POST', body: JSON.stringify({ emp: d.empresa, setor: d.local, grupo: d.grupo }) });
    return { ok: true, itens: l || [] };
  }

  /* Só leitura. A tabela é enchida pela cópia de quando o Google ainda
     respondia (espelharIdeais, abaixo). */
  async function ideais(d) {
    const m = await BA().carregar(), empresaId = m.empresas[d.empresa];
    if (!empresaId) return { ok: true, ideais: {} };
    const linhas = await rest('/ideais?select=chave,valores&empresa_id=eq.' + empresaId + '&limit=5000');
    const saida = {};
    for (const l of linhas || []) saida[l.chave] = l.valores;
    return { ok: true, ideais: saida };
  }
  /* Chamada com a resposta do Google, enquanto ele ainda responde, para a
     tabela nascer cheia. */
  async function espelharIdeais(empresaChave, dados) {
    if (!dados || !Object.keys(dados).length) return { gravadas: 0 };
    const m = await BA().carregar(), empresaId = m.empresas[empresaChave];
    if (!empresaId) return { gravadas: 0 };
    const linhas = Object.keys(dados).map(k => ({ empresa_id: empresaId, chave: k, valores: dados[k], gravado_em: agora() }));
    await inserir('ideais', linhas, 'empresa_id,chave');
    return { gravadas: linhas.length };
  }
  /* O mesmo para as sugestões e para o pedido de recontagem que o Google
     ainda tem: copiar uma vez, antes de virar a chavinha. */
  async function espelharSugestoes(lista) {
    const linhas = (lista || []).filter(s => s && s.numero).map(s => ({ numero: Number(s.numero),
      quando: s.quando || '', usuario: s.usuario || '', aba: s.aba || '', aba_texto: s.abaTexto || '',
      texto: s.texto || '', status: s.status || 'Recebida', retorno: s.retorno || '', extra: s }));
    if (!linhas.length) return { gravadas: 0 };
    await inserir('sugestoes', linhas, 'numero');
    return { gravadas: linhas.length };
  }
  async function espelharRecontagem(empresaChave, pedido) {
    const m = await BA().carregar(), empresaId = m.empresas[empresaChave];
    if (!empresaId || !pedido) return { gravadas: 0 };
    await inserir('recontagens', [{ empresa_id: empresaId, pedido: pedido, gravado_em: agora() }], 'empresa_id');
    return { gravadas: 1 };
  }

  /* ====================================================================
     A CONFIGURAÇÃO VEM DO BANCO (22/12/2026)
     ====================================================================
     O celular não tem tela de configuração: até aqui, mudar qualquer coisa
     nele exigia o administrador gerar um link novo e a pessoa abrir. Agora
     o aparelho pergunta ao banco, a cada minuto, o que ele deve usar.

     O que NUNCA vem do banco: o endereço, a chave e a chavinha do login.
     Se viessem, uma configuração errada deixaria o aparelho sem conseguir
     nem ler a configuração para se consertar. */
  const DO_BANCO = ['gravar', 'lerSaldo', 'lerLista', 'lerConf', 'contagem', 'virada'];
  const igual = (a, b) => JSON.stringify(a === undefined ? null : a) === JSON.stringify(b === undefined ? null : b);

  /* Os ajustes que valem para este aparelho: a linha dele manda por cima da
     linha geral ('*'). Devolve null quando não há nada para aplicar. */
  async function ajustesDoBanco(aparelho) {
    const alvos = '("' + String(aparelho || '').replace(/"/g, '') + '","*")';
    let linhas;
    try { linhas = await rest('/configuracao?select=aparelho,ajustes&aparelho=in.' + encodeURIComponent(alvos)); }
    catch (e) { return null; }
    if (!linhas || !linhas.length) return null;
    const geral = (linhas.find(l => l.aparelho === '*') || {}).ajustes || {};
    const meu = (linhas.find(l => l.aparelho !== '*') || {}).ajustes || {};
    const saida = {};
    for (const k of DO_BANCO) {
      if (k in meu) saida[k] = meu[k];
      else if (k in geral) saida[k] = geral[k];
    }
    return Object.keys(saida).length ? saida : null;
  }

  /* Aplica no aparelho. Só mexe no que o banco mandou e no que é permitido;
     o resto fica como está. Devolve o que mudou, para o registro. */
  async function aplicarConfig(aparelho) {
    if (!window.Supa || !SB().passe()) return null;
    const ajustes = await ajustesDoBanco(aparelho);
    if (!ajustes) return null;
    const c = SB().cfg() || {}, novo = Object.assign({}, c), mudou = [];
    for (const k of DO_BANCO) {
      if (!(k in ajustes)) continue;
      const valor = k === 'virada' ? (Array.isArray(ajustes[k]) ? ajustes[k] : []) : !!ajustes[k];
      if (!igual(c[k], valor)) { novo[k] = valor; mudou.push(k); }
    }
    if (!mudou.length) return { mudou: [] };
    SB().gravarCfg(novo);
    return { mudou: mudou, ajustes: ajustes };
  }

  /* O aparelho se anuncia: quem está usando, que versão e o que ele está
     usando do banco. É o que deixa o computador enxergar os celulares. */
  async function registrarAparelho(aparelho, versao) {
    if (!window.Supa || !SB().passe()) return null;
    const e = estadoApp(), c = SB().cfg() || {};
    const login = loginDe(e.usuario || '');
    if (!login) return null;
    const ajustes = {};
    for (const k of DO_BANCO) ajustes[k] = k === 'virada' ? (c[k] || []) : !!c[k];
    const linha = { id: aparelho, usuario_login: login, versao: String(versao || ''),
      apelido: (typeof document !== 'undefined' && document.body && document.body.hasAttribute('data-pc')) ? 'Computador' : 'Celular',
      ajustes: ajustes, ultimo_acesso: agora() };
    try { await inserir('aparelhos', [linha], 'id'); } catch (x) { return null; }
    return linha;
  }

  /* Chamado pelo sincronismo. Não atrapalha nada: qualquer erro é silêncio,
     e o aparelho continua com o que já tinha. */
  let ultimaConfig = 0, ultimoRegistro = 0, ultimoEstado = null;
  async function manterConfig(aparelho, versao) {
    const t = Date.now();
    if (t - ultimaConfig > 60000) {
      ultimaConfig = t;
      try { const r = await aplicarConfig(aparelho); if (r && r.mudou.length) ultimoEstado = r; } catch (e) { /* fica como está */ }
    }
    if (t - ultimoRegistro > 600000) {
      ultimoRegistro = t;
      try { await registrarAparelho(aparelho, versao); } catch (e) { /* tenta na próxima */ }
    }
    return ultimoEstado;
  }

  /* Para a tela do administrador. */
  const listarAparelhos = () => rest('/aparelhos?select=id,usuario_login,apelido,versao,ajustes,ultimo_acesso&order=ultimo_acesso.desc&limit=50');
  async function salvarConfig(ajustes, quem, aparelho) {
    const limpo = {};
    for (const k of DO_BANCO) if (k in (ajustes || {})) limpo[k] = ajustes[k];
    await inserir('configuracao', [{ aparelho: aparelho || '*', ajustes: limpo,
      atualizada_em: agora(), atualizada_por: quem || '' }], 'aparelho');
    return limpo;
  }
  const lerConfigGravada = () => rest('/configuracao?select=aparelho,ajustes,atualizada_em,atualizada_por');

  /* ====================================================================
     O SALDO GUARDADO DE CADA CONFERÊNCIA (24/12/2026)
     ====================================================================
     O banco é o dono. Só as conferências de até 22/12/2026, dia da virada,
     podem ter o saldo guardado apenas no Google: para elas, e só enquanto
     não vieram, ainda se pergunta lá, e o que vem fica gravado aqui. */
  const DIA_DA_VIRADA = '2026-12-22', PRIMEIRO_SALDO = '2026-12-14';
  const conferencias = async () => ({ ok: true, conferencias: await todasConf() });
  async function saldosGuardados(d, google) {
    const saldos = {}, faltam = new Set(), datas = [];
    for (const data of d.datas || []) {
      const r = await BA().lerGuardados(d.empresa, data, true);
      Object.assign(saldos, r.saldos);
      if (r.faltam.length && data >= PRIMEIRO_SALDO && data <= DIA_DA_VIRADA) { datas.push(data); r.faltam.forEach(n => faltam.add(n)); }
    }
    if (faltam.size && google && !pessoasNoBanco()) {
      const antigos = {}, vindos = (await google()).saldos || {};
      for (const n of Object.keys(vindos)) if (faltam.has(Number(n))) antigos[n] = saldos[n] = vindos[n];
      if (Object.keys(antigos).length) BA().espelharGuardados(d.empresa, antigos).catch(() => {});
    }
    return { ok: true, saldos: saldos };
  }
  /* Traz de uma vez o saldo guardado que só o Google tem. Chamado pelo
     computador do administrador; `pedir(empresa, datas)` fala com o Google.
     Devolve quantas vieram e quantas o Google também não tem. */
  async function copiarSaldosAntigos(pedir) {
    const m = await BA().carregar(), chaveDe = {};
    for (const k of Object.keys(m.empresas)) chaveDe[m.empresas[k]] = k;
    const linhas = (await rest('/conferencias?select=numero,data,empresa_id,saldo_data&data=gte.' + PRIMEIRO_SALDO +
      '&data=lte.' + DIA_DA_VIRADA + '&limit=1000')) || [];
    const porEmpresa = {}, r = { copiadas: 0, semSaldo: 0, erros: [] };
    for (const l of linhas) if (!l.saldo_data && chaveDe[l.empresa_id]) (porEmpresa[chaveDe[l.empresa_id]] = porEmpresa[chaveDe[l.empresa_id]] || []).push(l);
    for (const emp of Object.keys(porEmpresa)) {
      const vindos = await pedir(emp, [...new Set(porEmpresa[emp].map(l => l.data))].sort()), so = {};
      for (const l of porEmpresa[emp]) if (vindos[l.numero]) so[l.numero] = vindos[l.numero]; else r.semSaldo++;
      if (!Object.keys(so).length) continue;
      const s = await BA().espelharGuardados(emp, so);
      if (s.desligado) throw new Error('A gravação no banco está desligada.');
      r.copiadas += s.conferencias; r.erros.push(...s.erros);
    }
    return r;
  }

  /* ====================================================================
     AS PESSOAS (24/12/2026)
     ====================================================================
     Ler a equipe é uma função do banco (41-pessoas-no-banco.sql). Criar,
     excluir e trocar a senha de OUTRA pessoa exige a chave secreta, que
     nunca pode estar no app: quem faz é a função `pessoas` do Supabase, que
     confere no banco se quem pediu é o administrador. */
  async function usuarios() {
    const l = (await rest('/rpc/equipe', { method: 'POST', body: '{}' })) || [];
    if (!l.length) throw new Error('Este cadastro está inativo ou não tem acesso ao app.');
    const r = { ok: true, usuarios: [], logins: {}, definida: {}, permissoes: {}, visiveis: {}, admin: '' };
    for (const p of l) {
      r.usuarios.push(p.nome); r.logins[p.nome] = p.login; r.definida[p.nome] = !!p.senha_definida;
      if (p.admin) r.admin = p.nome;
      if ((p.permissoes || []).length) r.permissoes[p.nome] = p.permissoes;
      if ((p.empresas || []).length) r.visiveis[p.nome] = p.empresas;
    }
    return r;
  }
  const funcao = dados => SB().funcao('pessoas', dados);
  async function salvar(d) {
    if (d.permissoes && !d.permissoes.length) throw new Error('Marque pelo menos uma permissão. Para tirar todo o acesso, exclua o usuário.');
    await funcao({ acao: 'salvar', loginAntigo: d.loginAntigo || '', nome: d.nome, login: d.login, senha: d.senha || '',
      permissoes: d.permissoes, empresas: d.visiveis && d.visiveis.map(n => C().nomeArq(n)) });
    return usuarios();
  }
  async function excluir(d) { await funcao({ acao: 'excluir', login: d.login }); return usuarios(); }
  const codigo = async d => { await funcao({ acao: 'codigo', codigo: d.codigo }); return { ok: true }; };
  const recuperar = async d => { await funcao({ acao: 'recuperar', login: d.login, codigo: d.codigo, senha: d.senha }); return { ok: true }; };

  /* Antes de ligar o grupo: o que o cadastro do Google tem de diferente do
     banco, e quem ainda não criou a senha. Nada é mudado aqui. */
  async function conferirPessoas(e) {
    await funcao({ acao: 'ola' });
    const b = await usuarios(), logins = C().loginsDe(e.usuarios || [], e.logins || {}), porLogin = {};
    for (const n of b.usuarios) porLogin[b.logins[n]] = n;
    const r = { fora: [], semSenha: [], mudar: [], sobram: [] }, junto = l => (l || []).map(x => C().norm(x)).sort().join('|');
    for (const n of e.usuarios || []) {
      const nb = porLogin[logins[n]];
      if (!nb) { r.fora.push(n); continue; }
      delete porLogin[logins[n]];
      if (!b.definida[nb]) r.semSenha.push(n);
      if (n === e.admin) continue;
      const p = (e.permissoes || {})[n], v = (e.visiveis || {})[n] || [];
      const difP = !!p && junto(p) !== junto(b.permissoes[nb] || C().PADRAO), difV = junto(v) !== junto(b.visiveis[nb]);
      if (nb !== n || difP || difV) r.mudar.push({ loginAntigo: logins[n], nome: n, login: logins[n], permissoes: difP ? p : undefined, visiveis: difV ? v : undefined });
    }
    r.sobram = Object.keys(porLogin).map(l => porLogin[l]);
    return r;
  }

  /* ==================================================================== */
  const ACOES = { conferencias, saldosGuardados, agendamentos, usuarios, salvar, excluir, codigo, recuperar,
    criarConferencia, concluirConferencia, excluirConferencia, enviarConferencias,
    atualizarSaldoConferencia, arquivo, contagens, recontagem, salvarSaldo, salvarLista, incluirItens,
    salvarAgendamento, excluirAgendamento, sugestoes, sugestao, statusSugestao, ideais, lista, ordens, salvarOrdem, ultimasContagens,
    marcacoes, marcar, comparacoes, salvarComparacao,
    requisicoes, salvarRequisicao, salvarQuantidades, excluirRequisicao };

  /* `google` é a função que faria o pedido ao Google. Só a ponte das
     contagens a usa; as outras ações não falam mais com ele. */
  async function acao(nome, dados, google) {
    if (!ACOES[nome]) throw new Error('A ação ' + nome + ' não é do banco.');
    return ACOES[nome](dados || {}, google);
  }

  window.Virada = { pessoasNoBanco, conferirPessoas, salvarPessoa: salvar, copiarSaldosAntigos, cuidaDe, acao, GRUPOS, ligados,
    espelharIdeais, espelharSugestoes, espelharRecontagem,
    manterConfig, aplicarConfig, registrarAparelho, listarAparelhos, salvarConfig, lerConfigGravada, DO_BANCO };
})();
