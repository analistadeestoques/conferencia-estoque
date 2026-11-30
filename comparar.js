/* Junta as contagens dos aparelhos e compara com o saldo do sistema (sem tela). */
(function (root) {
  'use strict';
  const C = typeof module !== 'undefined' ? require('./core.js') : root.Core;

  const chave = it => [C.norm(it.cat), C.chaveCod(it.cod), C.norm(it.nome)].join('|');
  const soma = q => C.arred(q.reduce((a, b) => a + b, 0));
  const momento = c => c.data + ' ' + c.hora;

  /* O que um aparelho contou em um grupo: sem saldo. */
  function contagemDe(estado, empresaId, grupo, local, meta) {
    const empresa = estado.empresas.find(e => e.id === empresaId);
    const itens = [];
    for (const s of empresa.setores) {
      if (C.grupoDe(s.nome) !== grupo) continue;
      for (const it of s.itens) {
        const q = s.cont[it.id];
        if ((local && C.localItem(it) !== local) || !q || !q.length) continue;
        itens.push({ familia: s.nome, cod: it.cod || '', nome: it.nome, un: it.un || '', cat: it.cat || '', q, obs: s.obs[it.id] || '' });
      }
    }
    return Object.assign({ empresa: C.nomeArq(empresa.nome), grupo, local: local || '', itens }, meta);
  }

  const valida = c => c && typeof c.data === 'string' && typeof c.hora === 'string' && Array.isArray(c.itens) &&
    c.itens.every(i => typeof i.nome === 'string' && Array.isArray(i.q) && i.q.every(Number.isFinite));

  /* opc: { data, pedido }. Vale a última contagem de cada aparelho; a recontagem substitui o que veio antes. */
  function comparar(empresa, contagens, opc) {
    const pedido = opc.pedido && opc.pedido.data === opc.data ? opc.pedido : null;
    const usadas = contagens.filter(c => valida(c) && (c.data === opc.data || (pedido && c.recontagem === pedido.id)))
      .sort((a, b) => momento(a).localeCompare(momento(b)));
    const todos = empresa.setores.flatMap(s => s.itens.map(it => ({ s, it })));
    const porChave = new Map(todos.map(x => [chave(x.it), x]));
    const achar = i => porChave.get(chave(i)) ||
      todos.find(x => i.cod && C.chaveCod(x.it.cod) === C.chaveCod(i.cod) && C.norm(x.it.cat) === C.norm(i.cat));
    const lidas = new Map(), fora = new Map();
    for (const c of usadas) for (const i of c.itens) {
      const x = achar(i);
      if (!x) { fora.set(chave(i), { cod: i.cod, nome: i.nome, local: C.localItem(i), quantidade: soma(i.q), quem: c.usuario }); continue; }
      if (!lidas.has(x.it.id)) lidas.set(x.it.id, []);
      const l = lidas.get(x.it.id).filter(o => o.aparelho !== c.aparelho);
      l.push({ aparelho: c.aparelho, usuario: c.usuario, quando: momento(c), total: soma(i.q), obs: i.obs || '' });
      lidas.set(x.it.id, l);
    }
    /* "Não contado" só vale dentro dos grupos e locais que alguém enviou. */
    const noEscopo = (s, it) => usadas.some(c => c.grupo === C.grupoDe(s.nome) && (!c.local || c.local === C.localItem(it)));
    const resumo = { total: 0, ok: 0, falta: 0, sobra: 0, conflito: 0, nao_contado: 0, sem_saldo: 0 };
    const linhas = [];
    for (const { s, it } of todos) {
      let l = lidas.get(it.id) || [];
      if (!l.length && !noEscopo(s, it)) continue;
      let pedidoEm = '', recontado = false;
      if (pedido && pedido.itens.includes(chave(it))) {
        pedidoEm = pedidoDe(pedido, chave(it));
        const depois = l.filter(o => o.quando > pedidoEm);
        if (depois.length) { l = depois; recontado = true; }
      }
      const ultima = l.reduce((m, o) => o.quando > m ? o.quando : m, '');
      const saldo = s.sys[it.id] === undefined ? null : s.sys[it.id];
      const r = { chave: chave(it), familia: s.nome, cod: it.cod || '', nome: it.nome, un: it.un || '', local: C.localItem(it),
        saldo, fisico: null, dif: null, tipo: 'nao_contado', pedidoEm, recontado, ultima,
        quem: l.map(o => o.usuario + ': ' + C.fmt(o.total)).join(' | '), obs: [...new Set(l.map(o => o.obs).filter(Boolean))].join(' | ') };
      if (l.length && new Set(l.map(o => o.total)).size > 1) r.tipo = 'conflito';
      else if (l.length) {
        r.fisico = l[0].total;
        if (saldo === null) r.tipo = 'sem_saldo';
        else {
          r.dif = C.arred(r.fisico - saldo);
          r.tipo = r.dif === 0 ? 'ok' : r.dif > 0 ? 'sobra' : 'falta';
        }
      }
      resumo.total++; resumo[r.tipo]++;
      linhas.push(r);
    }
    linhas.sort((a, b) => (a.familia + '|' + a.local + '|' + a.nome).localeCompare(b.familia + '|' + b.local + '|' + b.nome, 'pt-BR'));
    return { data: opc.data, linhas, resumo, fora: [...fora.values()], enviadas: usadas.length,
      responsaveis: [...new Set(usadas.map(c => c.usuario))] };
  }

  /* Cada item guarda quando a recontagem dele foi pedida. */
  const pedidoDe = (pedido, k) => (pedido.desde || {})[k] || pedido.quando;
  /* Itens que o aparelho ainda não tinha recebido para recontar. */
  const novosPedidos = (antes, depois) => depois.itens.filter(k => !antes || antes.id !== depois.id || !antes.itens.includes(k) || pedidoDe(antes, k) !== pedidoDe(depois, k));

  const tipoDe = (saldo, fisico) => saldo === null ? 'sem_saldo' : C.arred(fisico - saldo) === 0 ? 'ok' : fisico > saldo ? 'sobra' : 'falta';
  /* Observação, correção e "resolvido" feitos na conferência. A contagem original é preservada;
     contagem mais nova que a correção (ou que o "resolvido") passa a valer. */
  function aplicarMarcas(r, marcas) {
    const resumo = { total: 0, ok: 0, falta: 0, sobra: 0, conflito: 0, nao_contado: 0, sem_saldo: 0 };
    const linhas = r.linhas.map(l => {
      const m = (marcas || {})[l.chave] || {}, vale = quando => !!quando && !(l.ultima > quando);
      const x = Object.assign({}, l, { obsConf: m.obs || '', obsPor: m.obsPor || '', contado: l.fisico, corrigido: false, corPor: '', corMotivo: '', resolvido: false });
      if (typeof m.corrigido === 'number' && vale(m.corQuando)) {
        Object.assign(x, { corrigido: true, corPor: m.corPor || '', corMotivo: m.corMotivo || '', fisico: m.corrigido, tipo: tipoDe(l.saldo, m.corrigido), dif: l.saldo === null ? null : C.arred(m.corrigido - l.saldo) });
      }
      x.resolvido = !!m.resolvido && vale(m.resQuando);
      resumo.total++; resumo[x.tipo]++;
      return x;
    });
    return Object.assign({}, r, { linhas, resumo });
  }

  const paraRecontar = r => r.linhas.filter(l => ['falta', 'sobra', 'conflito'].includes(l.tipo)).map(l => l.chave);

  /* No aparelho que vai recontar: apaga só a contagem anterior dos itens pedidos. */
  function limparParaRecontar(estado, nomeEmpresa, chaves) {
    const pedidas = new Set(chaves);
    let n = 0;
    for (const e of estado.empresas) {
      if (C.nomeArq(e.nome) !== C.nomeArq(nomeEmpresa)) continue;
      for (const s of e.setores) for (const it of s.itens) if (pedidas.has(chave(it)) && s.cont[it.id]) { delete s.cont[it.id]; delete s.obs[it.id]; n++; }
    }
    return n;
  }

  /* O que vai para o histórico: só faltas e sobras. */
  const historico = r => ({ data: r.data, itens: r.linhas.filter(l => l.tipo === 'falta' || l.tipo === 'sobra')
    .map(l => Object.assign({ cod: l.cod, nome: l.nome, local: l.local, familia: l.familia, dif: l.dif },
      l.corMotivo || l.obsConf ? { obs: [...new Set([l.corMotivo, l.obsConf].filter(Boolean))].join(' | ') } : {})) });

  /* Faltas do mês ('AAAA-MM'), das que mais se repetem para as que menos. */
  function ranking(resultados, mes) {
    const mapa = new Map();
    for (const r of resultados) {
      if (!String(r.data).startsWith(mes)) continue;
      for (const i of r.itens) {
        if (!(i.dif < 0)) continue;
        const k = [i.local, i.cod, C.norm(i.nome)].join('|');
        const x = mapa.get(k) || { cod: i.cod, nome: i.nome, local: i.local, familia: i.familia, vezes: 0, quantidade: 0 };
        x.vezes++; x.quantidade = C.arred(x.quantidade + i.dif);
        mapa.set(k, x);
      }
    }
    return [...mapa.values()].sort((a, b) => b.vezes - a.vezes || a.quantidade - b.quantidade);
  }

  const ROTULO = { ok: 'OK', falta: 'Falta', sobra: 'Sobra', conflito: 'Conflito', nao_contado: 'Não contado', sem_saldo: 'Sem saldo' };

  const marcacao = l => [l.corrigido && 'Corrigido', l.resolvido && 'Resolvido', l.pedidoEm && (l.recontado ? 'Recontado' : 'Recontagem pedida')].filter(Boolean).join(', ');

  /* Abas do Excel para a Controladoria. */
  function planilha(nomeEmpresa, r) {
    const dataBR = r.data.split('-').reverse().join('/');
    const v = x => x === null ? '' : x;
    const cab = ['Família', 'Local', 'Código', 'Item', 'Unidade', 'Sistema', 'Físico', 'Diferença', 'Situação', 'Contado por', 'Observação', 'Contagem original', 'Corrigido por', 'Motivo da correção', 'Observação da conferência', 'Marcação'];
    const lin = l => [l.familia, l.local, l.cod, l.nome, l.un, v(l.saldo), v(l.fisico), v(l.dif), ROTULO[l.tipo], l.quem, l.obs,
      l.corrigido ? v(l.contado) : '', l.corPor || '', l.corMotivo || '', l.obsConf || '', marcacao(l)];
    const familias = [...new Set(r.linhas.map(l => l.familia))].map(f => {
      const ls = r.linhas.filter(l => l.familia === f), n = t => ls.filter(l => l.tipo === t).length;
      return [f, ls.length, n('ok'), n('falta'), n('sobra'), n('conflito'), n('nao_contado')];
    });
    const s = r.resumo;
    const resumo = [['Conferência de estoque'], ['Empresa', nomeEmpresa], ['Data', dataBR], ['Responsáveis', r.responsaveis.join(', ')], [],
      ['Família', 'Itens', 'OK', 'Faltas', 'Sobras', 'Conflitos', 'Não contados'], ...familias,
      ['TOTAL', s.total, s.ok, s.falta, s.sobra, s.conflito, s.nao_contado], [],
      ['Diferença = físico − sistema.']];
    const abas = [
      { nome: 'Resumo', linhas: resumo, titulos: [0, 5], larguras: [28, 22, 8, 8, 8, 10, 13] },
      { nome: 'Divergências', linhas: [cab, ...r.linhas.filter(l => ['falta', 'sobra', 'conflito'].includes(l.tipo)).map(lin)], titulos: [0] },
      { nome: 'Todos os itens', linhas: [cab, ...r.linhas.map(lin)], titulos: [0] }
    ];
    abas[1].larguras = abas[2].larguras = [20, 18, 10, 36, 8, 10, 10, 11, 12, 28, 28, 16, 20, 28, 28, 22];
    if (r.fora.length) abas.push({ nome: 'Fora do cadastro', titulos: [0], larguras: [10, 36, 18, 12, 20],
      linhas: [['Código', 'Item', 'Local', 'Quantidade', 'Contado por'], ...r.fora.map(f => [f.cod, f.nome, f.local, f.quantidade, f.quem])] });
    return abas;
  }

  const api = { chave, contagemDe, comparar, aplicarMarcas, marcacao, novosPedidos, paraRecontar, limparParaRecontar, historico, ranking, planilha, ROTULO };
  if (typeof module !== 'undefined') module.exports = api; else root.Comparar = api;
})(this);
