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

  function resultado(empresa, conf, contagens, pedido) {
    const r = K.comparar(empresa, daConferencia(conf, contagens), { data: conf.data, pedido, todas: true });
    const linhas = r.linhas.filter(l => l.local === conf.local && casa(l.familia, conf.grupo));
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
      const x = { linha: l, cod: l[0] || '', nome: l[1] || l[0] || '', un: '', q, s: null, it: null, estado: 'pronto' };
      if (q === null) x.estado = 'invalido';
      else if (daLinha && C.chaveLocal(daLinha) !== C.chaveLocal(local)) { x.estado = 'outro'; x.local = daLinha; }
      else {
        const porCod = daqui.filter(y => y.it.cod && C.chaveCod(y.it.cod) === C.chaveCod(l[0]));
        const achado = porCod.length === 1 ? porCod[0] : porCod.length ? null : daqui.find(y => C.norm(y.it.nome) === C.norm(l[0]));
        if (achado) Object.assign(x, { s: achado.s, it: achado.it, cod: achado.it.cod || '', nome: achado.it.nome, un: achado.it.un || '' });
        else x.estado = porCod.length ? 'repetido' : 'novo';
      }
      return x;
    });
  }

  /* Requisitar = soma dos três ideais menos o contado. */
  function requisitar(ideal, contado) {
    const v = (ideal || []).filter(n => typeof n === 'number');
    if (!v.length || contado === null || contado === undefined) return null;
    return Math.max(0, C.arred(v.reduce((a, b) => a + b, 0) - contado));
  }

  const api = { casa, idTxt, grupoTxt, nomeGrupo, itens, gruposDoLocal, empresaDe, dias, daConferencia, resultado, emRecontagem, lerSaldo, requisitar };
  if (node) module.exports = api; else root.Conf = api;
})(this);
