/* Junta as contagens dos aparelhos e compara com o saldo do sistema (sem tela). */
(function (root) {
  'use strict';
  const C = typeof module !== 'undefined' ? require('./core.js') : root.Core;

  const chave = it => [C.norm(it.cat), C.chaveCod(it.cod), C.norm(it.nome)].join('|');
  const soma = q => C.arred(q.reduce((a, b) => a + b, 0));
  const momento = c => c.data + ' ' + c.hora;

  /* Controle de validade (pedido de 23/12/2026): só Lanches e Refeições, e só no PDV dos motéis. */
  const temValidade = (empresa, s, it) => /motel/i.test(empresa.nome) && /^(lanche|refei)/.test(C.norm(s.nome)) && C.norm(C.localItem(it)) !== C.norm(C.ALMOX);
  /* [{ d: 'AAAA-MM-DD', q: quantidade ou null }]. Sem quantidade, a data vale para tudo o que foi contado do item. */
  const validadesDe = (estado, id) => ((estado.validades || {})[id] || []).filter(v => v && /^\d{4}-\d\d-\d\d$/.test(v.d));
  /* O que está valendo nas contagens recebidas, do que vence antes para o que vence depois. */
  function validades(contagens) {
    const m = new Map();
    for (const c of contagens.filter(valida).sort((a, b) => momento(a).localeCompare(momento(b)))) for (const i of c.itens) {
      if (!i.q.length || !Array.isArray(i.val)) m.delete(chave(i));
      else m.set(chave(i), i.val.map(v => ({ cod: i.cod, nome: i.nome, local: C.localItem(i), d: v.d, q: Number.isFinite(v.q) ? v.q : i.val.length === 1 ? soma(i.q) : null })));
    }
    return [...m.values()].flat().filter(v => v.d).sort((a, b) => a.d.localeCompare(b.d) || a.nome.localeCompare(b.nome, 'pt-BR'));
  }
  /* [texto, classe] para a data, contando de hoje. */
  function prazo(d, hoje) {
    const n = Math.round((Date.parse(d) - Date.parse(hoje)) / 864e5);
    return n < 0 ? ['Vencido', 'falta'] : n === 0 ? ['Vence hoje', 'falta'] : n <= 7 ? ['Vence em ' + n + (n === 1 ? ' dia' : ' dias'), 'sobra'] : ['', ''];
  }

  /* O que um aparelho contou em um grupo: sem saldo. apagados = chaves que este aparelho já enviou e depois apagou:
     vão com a lista vazia, para o número antigo deixar de valer no computador. */
  function contagemDe(estado, empresaId, grupo, local, meta, apagados) {
    const empresa = estado.empresas.find(e => e.id === empresaId), nomesPontos = meta.nomesPontos;
    meta = Object.assign({}, meta); delete meta.nomesPontos;
    const itens = [];
    for (const s of empresa.setores) {
      if (C.grupoDe(s.nome) !== grupo || (meta.familia && C.nomeArq(s.nome) !== meta.familia)) continue;
      for (const it of s.itens) {
        const q = s.cont[it.id];
        if (local && C.localItem(it) !== local) continue;
        if (!q || !q.length) {
          if ((apagados || []).includes(chave(it))) itens.push({ familia: s.nome, cod: it.cod || '', nome: it.nome, un: it.un || '', cat: it.cat || '', q: [], obs: '' });
          continue;
        }
        const x = { familia: s.nome, cod: it.cod || '', nome: it.nome, un: it.un || '', cat: it.cat || '', q, obs: s.obs[it.id] || '' };
        /* Quanto foi contado em cada ponto (Restaurante, Bar piscina…). Só vai se fechar com a contagem. */
        const pt = ((estado.pontos || {})[it.id] || []).map(v => Array.isArray(v) ? v : v === null ? [] : [v]);
        if (nomesPontos && pt.length === nomesPontos.length && JSON.stringify(pt.flat()) === JSON.stringify(q)) x.pt = pt.map((l, n) => [nomesPontos[n], soma(l), l.length]).filter(p => p[2]).map(p => p.slice(0, 2));
        const mot = C.motivosDe(estado, it.id, meta.data);
        if (mot.length) x.mot = mot;
        const val = temValidade(empresa, s, it) ? validadesDe(estado, it.id) : [];
        if (val.length) x.val = val;
        itens.push(x);
      }
    }
    return Object.assign({ empresa: C.nomeArq(empresa.nome), grupo, local: local || '', itens }, meta);
  }

  const valida = c => c && typeof c.data === 'string' && typeof c.hora === 'string' && Array.isArray(c.itens) &&
    c.itens.every(i => typeof i.nome === 'string' && Array.isArray(i.q) && i.q.every(Number.isFinite));

  /* opc: { data, pedido }. Vale a última contagem de cada aparelho; a recontagem substitui o que veio antes. */
  function comparar(empresa, contagens, opc) {
    const pedido = pedidoDoDia(opc.pedido, opc.data);
    const usadas = contagens.filter(c => valida(c) && (opc.todas || c.data === opc.data || (pedido && c.recontagem === pedido.id)))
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
      if (!i.q.length) { lidas.set(x.it.id, l); continue; }
      l.push({ aparelho: c.aparelho, usuario: c.usuario, quando: momento(c), total: soma(i.q), obs: i.obs || '', pt: Array.isArray(i.pt) ? i.pt.filter(p => Array.isArray(p) && typeof p[0] === 'string' && Number.isFinite(p[1])) : [],
        mot: Array.isArray(i.mot) ? i.mot.filter(m => m && typeof m.m === 'string' && m.q > 0) : [] });
      lidas.set(x.it.id, l);
    }
    /* "Não contado" só vale dentro dos grupos e locais que alguém enviou. */
    const noEscopo = (s, it) => usadas.some(c => (c.familia ? c.familia === C.nomeArq(s.nome) : c.grupo === C.grupoDe(s.nome)) && (!c.local || c.local === C.localItem(it)));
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
        quem: l.map(o => o.usuario + ': ' + C.fmt(o.total)).join(' | '),
        pontos: l.filter(o => o.pt.length).map(o => ({ quem: o.usuario, pt: o.pt })), obs: [...new Set(l.map(o => o.obs).filter(Boolean))].join(' | '),
        motivos: l.slice().sort((a, b) => b.quando.localeCompare(a.quando)).map(o => o.mot || []).find(m => m.length) || [], motPor: '' };
      const comMotivo = l.slice().reverse().find(o => (o.mot || []).length);
      if (comMotivo) r.motPor = comMotivo.usuario;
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

  /* O pedido de recontagem junta itens de contagens de dias diferentes: só os do dia. */
  function pedidoDoDia(p, data) {
    if (!p) return null;
    const itens = p.itens.filter(k => ((p.datas || {})[k] || p.data) === data);
    return itens.length ? Object.assign({}, p, { id: (p.ids || {})[data] || p.id, data, itens }) : null;
  }
  /* Cada item guarda quando a recontagem dele foi pedida. */
  const pedidoDe = (pedido, k) => (pedido.desde || {})[k] || pedido.quando;
  /* Itens que o aparelho ainda não tinha recebido para recontar. */
  const novosPedidos = (antes, depois) => depois.itens.filter(k => !antes || !antes.itens.includes(k) || pedidoDe(antes, k) !== pedidoDe(depois, k));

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
      if (Array.isArray(m.motivos) && vale(m.motQuando)) Object.assign(x, { motivos: m.motivos, motPor: m.motPor || '' });
      x.ajustado = !!m.ajustado && vale(m.ajQuando);
      x.ajPor = x.ajustado ? m.ajPor || '' : '';
      resumo.total++; resumo[x.tipo]++;
      return x;
    });
    return Object.assign({}, r, { linhas, resumo });
  }

  const divergente = l => l.tipo === 'falta' || l.tipo === 'sobra';
  /* Etapa do tratamento de cada item. */
  const ETAPAS = { divergente: 'Divergente', recontagem: 'Em recontagem', justificado: 'Justificado', ajustado: 'Ajustado no sistema', ok: 'OK', nao: 'Não contado' };
  function etapa(l) {
    if (l.pedidoEm && !l.recontado) return 'recontagem';
    if (l.tipo === 'conflito') return 'divergente';
    if (l.tipo === 'nao_contado') return 'nao';
    if (l.ajustado) return 'ajustado';
    if (!divergente(l)) return 'ok';
    if (l.resolvido || ((l.motivos || []).length && C.semMotivo(l.motivos, l.dif) === 0)) return 'justificado';
    return 'divergente';
  }
  /* O que falta lançar no sistema. Fora: conflito, recontagem pendente e o que já foi ajustado. */
  const ajustes = r => r.linhas.filter(l => divergente(l) && ['divergente', 'justificado'].includes(etapa(l)));

  const paraRecontar = r => r.linhas.filter(l => ['falta', 'sobra', 'conflito'].includes(l.tipo)).map(l => l.chave);

  /* No aparelho que vai recontar: apaga só a contagem anterior dos itens pedidos. */
  function limparParaRecontar(estado, nomeEmpresa, chaves) {
    const pedidas = new Set(chaves);
    let n = 0;
    for (const e of estado.empresas) {
      if (C.nomeArq(e.nome) !== C.nomeArq(nomeEmpresa)) continue;
      for (const s of e.setores) for (const it of s.itens) if (pedidas.has(chave(it)) && s.cont[it.id]) { delete s.cont[it.id]; delete s.obs[it.id]; for (const k of ['motivos', 'validades']) if (estado[k]) delete estado[k][it.id]; n++; }
    }
    return n;
  }

  /* O que vai para o histórico: só faltas e sobras. */
  const historico = r => ({ data: r.data, itens: r.linhas.filter(l => l.tipo === 'falta' || l.tipo === 'sobra')
    .map(l => Object.assign({ cod: l.cod, nome: l.nome, local: l.local, familia: l.familia, dif: l.dif },
      (l.motivos || []).length ? Object.assign({ mot: l.motivos }, l.motPor ? { motPor: l.motPor } : {}) : {}, l.ajustado ? { aj: true } : {},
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
    const cab = ['Família', 'Local', 'Código', 'Item', 'Unidade', 'Sistema', 'Físico', 'Diferença', 'Situação', 'Contado por', 'Observação', 'Contagem original', 'Corrigido por', 'Motivo da correção', 'Observação da conferência', 'Marcação', 'Motivos', 'Sem motivo', 'Etapa'];
    const lin = l => [l.familia, l.local, l.cod, l.nome, l.un, v(l.saldo), v(l.fisico), v(l.dif), ROTULO[l.tipo], l.quem, l.obs,
      l.corrigido ? v(l.contado) : '', l.corPor || '', l.corMotivo || '', l.obsConf || '', marcacao(l),
      C.textoMotivos(l.motivos), divergente(l) ? Math.max(0, C.semMotivo(l.motivos, l.dif)) : '', ETAPAS[etapa(l)]];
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
    abas[1].larguras = abas[2].larguras = [20, 18, 10, 36, 8, 10, 10, 11, 12, 28, 28, 16, 20, 28, 28, 22, 40, 12, 20];
    if (r.fora.length) abas.push({ nome: 'Fora do cadastro', titulos: [0], larguras: [10, 36, 18, 12, 20],
      linhas: [['Código', 'Item', 'Local', 'Quantidade', 'Contado por'], ...r.fora.map(f => [f.cod, f.nome, f.local, f.quantidade, f.quem])] });
    return abas;
  }

  /* Dois setores lado a lado, juntando o mesmo produto pelo código. `r` é o resultado já com as correções. */
  function setores(empresa, r, localA, localB) {
    const contadas = new Map();
    for (const l of r.linhas) { if (!contadas.has(l.chave)) contadas.set(l.chave, []); contadas.get(l.chave).push(l); }
    const mapa = new Map(), vistas = new Set();
    for (const s of empresa.setores) for (const it of s.itens) {
      const local = C.localItem(it), lado = local === localA ? 'a' : local === localB ? 'b' : '';
      if (!lado) continue;
      const k = it.cod ? C.chaveCod(it.cod) : 'n:' + C.norm(it.nome);
      if (!mapa.has(k)) mapa.set(k, { cod: it.cod || '', nome: it.nome, un: it.un || '', a: [], b: [] });
      const saldo = s.sys[it.id] === undefined ? null : s.sys[it.id], ls = contadas.get(chave(it)) || [];
      /* O mesmo cadastro em duas famílias tem uma só contagem: não somar de novo. */
      const repetida = vistas.has(chave(it)); vistas.add(chave(it));
      mapa.get(k)[lado].push({ saldo, ls: repetida ? [] : ls, repetida });
    }
    const juntar = partes => {
      if (!partes.length) return null;
      const saldos = partes.map(p => p.saldo).filter(x => x !== null), ls = partes.flatMap(p => p.ls);
      const conflito = ls.some(l => l.tipo === 'conflito');
      const completo = !conflito && ls.length > 0 && ls.every(l => l.fisico !== null) && partes.every(p => p.repetida || p.ls.length);
      const sistema = saldos.length ? soma(saldos) : null, contado = completo ? soma(ls.map(l => l.fisico)) : null;
      return { sistema, contado, dif: sistema === null || contado === null ? null : C.arred(contado - sistema), conflito };
    };
    return [...mapa.values()].map(x => {
      const a = juntar(x.a), b = juntar(x.b);
      return { cod: x.cod, nome: x.nome, un: x.un, a, b, nosDois: !!a && !!b, transferencia: !!a && !!b && a.dif * b.dif < 0 };
    }).sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR'));
  }

  function planilhaSetores(nomeEmpresa, data, localA, localB, linhas) {
    const v = x => x === null ? '' : x;
    const lado = (s, outro) => !s ? ['', '', ''] : [v(s.sistema), s.conflito ? 'Conflito' : s.contado === null ? 'Não contado' : s.contado, v(s.dif)];
    const corpo = linhas.map(l => [l.cod, l.nome, ...lado(l.a), ...lado(l.b), l.transferencia ? 'Possível transferência não lançada' : '']);
    return [{ nome: 'Comparação de setores', titulos: [0, 3, 4], centro: [3], mesclas: ['C4:E4', 'F4:H4'], larguras: [10, 36, 11, 13, 11, 11, 13, 11, 34],
      linhas: [['Comparação de setores'], [nomeEmpresa + ' · ' + data.split('-').reverse().join('/')], [],
        ['', '', localA, '', '', localB, '', '', ''],
        ['Código', 'Produto', 'Sistema', 'Contado', 'Diferença', 'Sistema', 'Contado', 'Diferença', 'Observação'], ...corpo] }];
  }

  const api = { temValidade, validadesDe, validades, prazo, pedidoDoDia, ETAPAS, etapa, ajustes, setores, planilhaSetores, chave, contagemDe, comparar, aplicarMarcas, marcacao, novosPedidos, paraRecontar, limparParaRecontar, historico, ranking, planilha, ROTULO };
  if (typeof module !== 'undefined') module.exports = api; else root.Comparar = api;
})(this);
