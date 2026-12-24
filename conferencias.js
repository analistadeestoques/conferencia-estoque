/* Conferências com ID: regras comuns ao computador e ao celular (sem tela). */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined';
  const C = node ? require('./core.js') : root.Core;
  const K = node ? require('./comparar.js') : root.Comparar;

  const idTxt = id => '#' + String(id).padStart(4, '0');
  const grupoTxt = g => { const t = String(g || '').replace(/_/g, ' '); return t.charAt(0) + t.slice(1).toLowerCase(); };
  /* O grupo de uma conferência é a família do sistema (Cervejas, Doses…). Conferências antigas guardavam o grupo do Drive e ainda valem. */
  const casa = (familia, grupo) => C.nomeArq(familia) === grupo || C.grupoDe(familia) === grupo;
  const familias = (empresa, grupo) => empresa.setores.filter(s => casa(s.nome, grupo));
  const itens = (empresa, local, grupo) => empresa.setores.filter(s => !grupo || casa(s.nome, grupo))
    .flatMap(s => s.itens.filter(it => C.localItem(it) === local).map(it => ({ s, it })));
  /* Os itens de uma conferência. A do inventário cíclico (nº 26) traz a lista dos dela em conf.itens; a comum vale o grupo todo. */
  const itensDa = (empresa, conf) => { const l = itens(empresa, conf.local, conf.grupo); return Array.isArray(conf.itens) ? l.filter(x => conf.itens.includes(K.chave(x.it))) : l; };
  /* Quem entra no próximo inventário: um item só volta depois que todos os outros do grupo passarem.
     contados = Map(chave → 'AAAA-MM-DD HHhMM-SS' da última contagem); anterior = { volta, inicio } do último inventário do grupo. */
  function ciclo(chaves, contados, anterior, agora) {
    let volta = (anterior && anterior.volta) || 1, inicio = (anterior && anterior.inicio) || '';
    const quando = k => contados.get(k.chave) || '';
    let fila = chaves.filter(k => !quando(k) || quando(k) <= inicio);
    if (chaves.length && !fila.length) { volta++; inicio = agora; fila = chaves.slice(); }
    fila.sort((a, b) => quando(a).localeCompare(quando(b)) || a.nome.localeCompare(b.nome, 'pt-BR'));
    return { volta, inicio, fila, feitos: chaves.length - fila.length, total: chaves.length };
  }
  const gruposDoLocal = (empresa, local) => [...new Set(itens(empresa, local).map(x => C.nomeArq(x.s.nome)))].sort((a, b) => nomeGrupo(empresa, a).localeCompare(nomeGrupo(empresa, b), 'pt-BR'));
  /* Nome do grupo como aparece na tela: o da família, quando há só uma. */
  function nomeGrupo(empresa, grupo) {
    const f = empresa ? familias(empresa, grupo) : [];
    return f.length === 1 ? f[0].nome : grupoTxt(grupo);
  }
  const empresaDe = (empresas, nome) => empresas.find(e => C.nomeArq(e.nome) === nome);

  /* Datas em que a contagem pode ter sido gravada: do dia da conferência até hoje (no máximo 8). */
  function dias(de, hoje) {
    const lista = [de], d = new Date(de + 'T12:00:00Z');
    while (lista.length < 8 && lista[lista.length - 1] < hoje) { d.setUTCDate(d.getUTCDate() + 1); lista.push(d.toISOString().slice(0, 10)); }
    return lista;
  }
  /* Com ID, vale o ID. Sem ID (aparelho antigo ou contagem avulsa), valem data, setor e grupo. */
  const daConferencia = (conf, contagens) => contagens.filter(c => c && (c.conferencia ? c.conferencia === conf.id
    : c.data === conf.data && (c.familia || c.grupo) === conf.grupo && (!c.local || c.local === conf.local)));

  /* A empresa com o saldo guardado de cada conferência no lugar do saldo de agora, só nos itens dela.
     Item que não tinha saldo quando foi guardado continua sem — é o que mantém o resultado da conferência
     fiel ao momento em que ela foi aberta. Fora de uma conferência (tela por data, sem ID), não há momento
     a respeitar: aí vale apagarFaltantes = false, e o item que o saldo guardado não tem fica com o de agora,
     em vez de aparecer sem saldo. */
  function comSaldoGuardado(empresa, guardados, apagarFaltantes) {
    const l = (guardados || []).filter(g => g && g.itens);
    if (!l.length) return empresa;
    return Object.assign({}, empresa, { setores: empresa.setores.map(s => {
      const meus = l.filter(g => casa(s.nome, g.grupo));
      if (!meus.length) return s;
      const sys = Object.assign({}, s.sys);
      for (const g of meus) for (const it of s.itens) if (C.localItem(it) === g.local) {
        const q = g.itens[K.chave(it)];
        if (typeof q === 'number') sys[it.id] = q; else if (apagarFaltantes !== false) delete sys[it.id];
      }
      return Object.assign({}, s, { sys });
    }) });
  }
  function resultado(empresa, conf, contagens, pedido, guardado) {
    empresa = comSaldoGuardado(empresa, [guardado]);
    const r = K.comparar(empresa, daConferencia(conf, contagens), { data: conf.data, pedido, todas: true });
    const linhas = r.linhas.filter(l => l.local === conf.local && casa(l.familia, conf.grupo) && (!Array.isArray(conf.itens) || conf.itens.includes(l.chave)));
    const resumo = { total: 0, ok: 0, falta: 0, sobra: 0, conflito: 0, nao_contado: 0, sem_saldo: 0 };
    for (const l of linhas) { resumo.total++; resumo[l.tipo]++; }
    return Object.assign(r, { linhas, resumo });
  }
  const emRecontagem = r => r.linhas.filter(l => K.etapa(l) === 'recontagem').length;

  /* Linhas coladas do OMIE: casa cada uma com um item do setor, sem gravar nada. */
  function lerSaldo(empresa, local, texto) {
    let ls = C.linhas(texto), coluna = -1;
    if (ls.length && C.ehCabecalho(ls[0])) { coluna = ls[0].findIndex(c => /^(quantidade|qtde?\.?|saldo)$/.test(C.norm(c))); ls = ls.slice(1); }
    const daqui = itens(empresa, local);
    return ls.map(l => {
      const { q, local: daLinha } = C.saldoDaLinha(l, coluna);
      const x = { linha: l, omie: C.nomeDaLinha(l) || l[0] || '', cod: l[0] || '', nome: C.nomeDaLinha(l) || l[0] || '', un: '', q, s: null, it: null, estado: 'pronto' };
      if (q === null) x.estado = 'invalido';
      else if (daLinha && C.chaveLocal(daLinha) !== C.chaveLocal(local)) { x.estado = 'outro'; x.local = daLinha; }
      else {
        const r = C.casarSaldo(daqui, l);
        x.estado = r.estado; x.candidatos = r.candidatos;
        if (r.achado) Object.assign(x, { s: r.achado.s, it: r.achado.it, cod: r.achado.it.cod || '', nome: r.achado.it.nome, un: r.achado.it.un || '' });
      }
      return x;
    });
  }

  /* Saldo colado dentro de uma requisição: só os itens dela entram, e o mesmo item em duas linhas soma.
     escolhas[n] = id do item escolhido para a linha em dúvida, ou "pular". */
  function saldoDaRequisicao(lidas, chaves, escolhas) {
    const daqui = new Set(chaves), saldos = {};
    const linhas = lidas.map((x, n) => {
      x.n = n;
      if (x.estado === 'confirmar' || x.estado === 'repetido') {
        const c = escolhas[n];
        if (!x.candidatos.some(y => daqui.has(K.chave(y.it)))) x.estado = 'fora';
        else if (c === 'pular') x.estado = 'pulada';
        else if (c !== undefined) {
          const y = x.candidatos.find(k => String(k.it.id) === String(c));
          if (y) Object.assign(x, { s: y.s, it: y.it, cod: y.it.cod || '', nome: y.it.nome, estado: 'pronto', manual: true });
        }
      }
      if (x.estado === 'pronto') {
        const k = K.chave(x.it);
        if (!daqui.has(k)) x.estado = 'fora';
        else { x.chave = k; saldos[k] = C.arred((saldos[k] || 0) + x.q); }
      }
      return x;
    });
    return { linhas, saldos };
  }

  /* Requisitar = soma das colunas preenchidas menos o saldo. */
  function requisitar(ideal, saldo) {
    const v = (ideal || []).filter(n => typeof n === 'number');
    if (!v.length || saldo === null || saldo === undefined) return null;
    return Math.max(0, C.arred(v.reduce((a, b) => a + b, 0) - saldo));
  }

  /* Último resultado visto neste navegador: Início e Conferência mostram na hora e atualizam por trás. */
  const VISTO = 'conferencia-estoque-v1-visto';
  function lerVisto(quem) {
    try { const v = JSON.parse(root.localStorage.getItem(VISTO)); if (v && v.quem === quem) return v; } catch (e) { /* sem memória */ }
    return { quem, conferencias: null, contagens: {}, pedidos: {}, marcas: {} };
  }
  function guardarVisto(v) {
    for (const g of [v.contagens, v.marcas]) for (const k of Object.keys(g).sort((a, b) => a.split('|')[1] < b.split('|')[1] ? 1 : -1).slice(40)) delete g[k];
    try { root.localStorage.setItem(VISTO, JSON.stringify(v)); } catch (e) { /* sem espaço: segue sem memória */ }
  }

  /* Memória rápida do script: um pedido só devolve o que o Google já tem pronto (null no que falta).
     Com o script antigo, não pergunta de novo nesta sessão. Nunca derruba a consulta. */
  const SEM_MEMORIA = 'conferencia-estoque-sem-memoria';
  async function daMemoria(chamar, pedidos) {
    const nada = pedidos.map(() => null);
    try { if (root.sessionStorage.getItem(SEM_MEMORIA)) return nada; } catch (e) { /* sem sessão */ }
    try {
      const r = await chamar('memoria', { pedidos }, undefined);
      return nada.map((x, i) => (r.respostas || [])[i] || null);
    } catch (e) {
      if (/desconhecid/i.test(e.message)) try { root.sessionStorage.setItem(SEM_MEMORIA, '1'); } catch (x) { /* sem sessão */ }
      return nada;
    }
  }

  const api = { comSaldoGuardado, daMemoria, lerVisto, guardarVisto, casa, idTxt, grupoTxt, nomeGrupo, itens, itensDa, ciclo, gruposDoLocal, empresaDe, dias, daConferencia, resultado, emRecontagem, lerSaldo, saldoDaRequisicao, requisitar };
  if (node) module.exports = api; else root.Conf = api;
})(this);
