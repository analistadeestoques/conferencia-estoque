/* Tela Perdas (sugestão nº 24), só no computador: o que se perdeu no mês, pelos motivos informados na contagem.
   Lê os resultados guardados das conferências finalizadas; não grava nada. */
(function () {
  'use strict';
  const P = window.PC, A = window.App, C = window.Core;
  if (!P) return;
  const el = P.el, PERDA = ['perda', 'vencido', 'congelada', 'choca'];
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const dia = d => d.slice(8) + '/' + d.slice(5, 7);
  /* O mês das planilhas de faltas: do dia 29 do anterior ao dia 28. */
  function mesDe(data) { let [a, m, d] = data.split('-').map(Number); if (d >= 29 && ++m > 12) { m = 1; a++; } return a + '-' + String(m).padStart(2, '0'); }
  const antes = (mes, n) => { const [a, m] = mes.split('-').map(Number), t = a * 12 + m - 1 - n; return Math.floor(t / 12) + '-' + String(t % 12 + 1).padStart(2, '0'); };
  const faixa = mes => { const a = antes(mes, 1), fim = mes + '-28'; const u = new Date(Date.UTC(+a.slice(0, 4), +a.slice(5), 0)).getUTCDate(); return [u >= 29 ? a + '-29' : mes + '-01', fim]; };
  const nomeMes = mes => { const n = MESES[+mes.slice(5) - 1]; return n.charAt(0).toUpperCase() + n.slice(1) + ' de ' + mes.slice(0, 4); };

  /* resultados = [{ empresa, data, conferencia, itens }] → linhas de perda e quantas faltas ficaram sem motivo. */
  function somar(resultados, mes, quemDe) {
    const linhas = []; let sem = 0;
    for (const r of resultados) {
      if (mesDe(r.data) !== mes) continue;
      for (const i of r.itens || []) {
        if (!(i.dif < 0)) continue;
        const mot = i.mot || [];
        if (C.semMotivo(mot, i.dif) > 0) sem++;
        for (const m of mot) if (PERDA.includes(m.m) && m.q > 0) linhas.push({ data: r.data, empresa: r.empresa, local: i.local || '', nome: i.nome, cod: i.cod || '', motivo: m.m, q: m.q, quem: (quemDe && quemDe(r)) || i.motPor || '' });
      }
    }
    linhas.sort((a, b) => b.data.localeCompare(a.data) || a.nome.localeCompare(b.nome, 'pt-BR'));
    return { linhas, sem };
  }

  /* Conferência que não chegou a ser contada: foi encerrada dizendo o motivo. */
  const naoFeita = c => !!(c.concluida && (c.encerrada || c.motivoEncerramento || c.motivo));
  /* Itens que faltaram em mais dias. `de` = em quantos dias aquele grupo foi conferido no setor, para 9 de 11 não parecer
     menos que 10 de 16. Resultado sem conferência (o antigo, por data) conta só o dia da falta. */
  function repetidas(resultados, confs, mes) {
    const porId = new Map(confs.map(c => [c.id, c])), itens = new Map(), dias = new Map();
    const junta = (m, k, v) => { if (!m.has(k)) m.set(k, new Set()); m.get(k).add(v); };
    for (const c of confs) if (c.concluida && !naoFeita(c) && mesDe(c.data) === mes) junta(dias, c.empresa + '|' + c.local + '|' + c.grupo, c.data);
    for (const r of resultados) {
      if (mesDe(r.data) !== mes) continue;
      const c = porId.get(r.conferencia);
      for (const i of r.itens || []) {
        if (!(i.dif < 0)) continue;
        const k = [r.empresa, i.local || '', C.norm(i.nome)].join('|');
        if (!itens.has(k)) itens.set(k, { empresa: r.empresa, local: i.local || '', nome: i.nome, por: new Map(), grupos: new Set() });
        const x = itens.get(k), antes = x.por.get(r.data);
        if (!antes || (r.conferencia || 0) >= antes.id) x.por.set(r.data, { id: r.conferencia || 0, dif: i.dif });
        if (c) x.grupos.add(c.empresa + '|' + c.local + '|' + c.grupo);
      }
    }
    return [...itens.values()].map(x => {
      const todos = new Set(x.por.keys());
      for (const g of x.grupos) for (const d of dias.get(g) || []) todos.add(d);
      const datas = [...x.por.keys()].sort().reverse();
      return { empresa: x.empresa, local: x.local, nome: x.nome, dias: x.por.size, de: todos.size, ultimas: datas.slice(0, 4).map(d => ({ data: d, dif: x.por.get(d).dif })) };
    }).filter(x => x.dias > 1).sort((a, b) => b.dias - a.dias || b.dias / b.de - a.dias / a.de || a.nome.localeCompare(b.nome, 'pt-BR'));
  }
  /* O que ficou sem contar no mês, por setor e por dia da semana. */
  function naoFeitas(confs, mes) {
    const setores = new Map(), semana = Array.from({ length: 7 }, () => ({ nao: 0, de: 0 }));
    for (const c of confs) {
      if (!c.concluida || mesDe(c.data) !== mes) continue;
      const k = c.empresa + '|' + c.local, dn = new Date(c.data + 'T12:00:00').getDay();
      if (!setores.has(k)) setores.set(k, { empresa: c.empresa, local: c.local, nao: 0, de: 0 });
      for (const x of [setores.get(k), semana[dn]]) { x.de++; if (naoFeita(c)) x.nao++; }
    }
    return { setores: [...setores.values()].filter(x => x.nao).sort((a, b) => b.nao - a.nao || b.nao / b.de - a.nao / a.de), semana };
  }

  const tela = { mes: '', emp: '', dados: {}, confs: null, erro: '', aba: 'rep' };
  const ABAS = [['rep', 'Faltas repetidas'], ['nao', 'Não feitas'], ['perdas', 'Perdas']];
  async function buscarConfs() {
    if (tela.confs) return;
    tela.confs = { l: null };
    try { tela.confs.l = (await A.chamar('conferencias', { auth: A.auth() })).conferencias || []; }
    catch (e) { tela.confs = null; tela.erro = 'Não consegui buscar as conferências. ' + e.message; }
  }
  const barra = (parte, alta, media) => { const b = el('div', 'barraP'), i = el('i', parte >= alta ? 'alta' : parte >= media ? 'media' : ''); i.style.width = Math.round(100 * parte) + '%'; b.append(i); return b; };
  const quanto = (a, b, resto) => { const d = el('div', 'quantoP'); d.append(el('b', '', String(a)), ' de ' + b + (resto || '')); return d; };
  const nomeP = (t, sub) => { const d = el('div', 'nomeP', t); if (sub) d.append(el('small', '', sub)); return d; };
  async function buscar(empresa, ano) {
    const k = empresa.nome + '|' + ano;
    if (tela.dados[k]) return;
    tela.dados[k] = { l: null };
    try { tela.dados[k].l = (await A.chamar('comparacoes', { auth: A.auth(), empresa: C.nomeArq(empresa.nome), ano })).resultados || []; tela.erro = ''; }
    catch (e) { delete tela.dados[k]; tela.erro = 'Não consegui buscar as perdas. ' + e.message; }
  }
  function telaRepetidas(raiz, l) {
    const cx = el('div', 'caixa');
    if (!l.length) cx.append(el('p', 'nota', 'Nenhum item faltou em mais de um dia neste mês.'));
    cx.append(...l.slice(0, 40).map((x, n) => {
      const lin = el('div', 'linhaP rep'), v = el('div', 'ultP');
      v.append(...x.ultimas.map(u => { const e = el('span', '', C.sinal(u.dif)); e.title = dia(u.data); return e; }));
      lin.append(el('span', 'lugarP' + (n < 3 ? ' alta' : ''), String(n + 1)), nomeP(x.nome, x.empresa + ' · ' + x.local), barra(x.dias / x.de, .65, .5), quanto(x.dias, x.de, ' dias'), v);
      return lin;
    }));
    raiz.append(cx);
  }
  const DIAS_P = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  function telaNaoFeitas(raiz, r) {
    const duas = el('div', 'duasP'), bloco = (t, linhas, vazio) => { const s = el('section'), c = el('div', 'caixa'); c.append(...(linhas.length ? linhas : [el('p', 'nota', vazio)])); s.append(el('h2', '', t), c); return s; };
    const linha = (nome, sub, x) => { const d = el('div', 'linhaP'); d.append(nomeP(nome, sub), barra(x.nao / x.de, .35, .2), quanto(x.nao, x.de)); return d; };
    duas.append(bloco('Por setor', r.setores.map(x => linha(x.local, x.empresa, x)), 'Nenhuma conferência ficou sem fazer neste mês.'),
      bloco('Por dia da semana', [1, 2, 3, 4, 5, 6, 0].filter(d => r.semana[d].de).map(d => linha(DIAS_P[d], '', r.semana[d])), 'Nenhuma conferência neste mês.'));
    raiz.append(duas);
  }
  P.telas.perdas = raiz => {
    const topo = el('div', 'topoPc'); topo.append(el('h1', '', 'Perdas'));
    const abas = el('div', 'abasP'); abas.setAttribute('role', 'group'); abas.setAttribute('aria-label', 'O que mostrar');
    abas.append(...ABAS.map(([k, t]) => { const b = P.botao(t, () => { tela.aba = k; P.pintar(); }, ''); b.setAttribute('aria-pressed', tela.aba === k); return b; }));
    if (!A.pode('perdas')) return raiz.replaceChildren(topo, el('p', 'nota', 'As perdas não estão liberadas para o seu usuário.'));
    if (!tela.mes) tela.mes = mesDe(A.hoje());
    const atual = mesDe(A.hoje()), empresas = A.empresas().filter(e => !tela.emp || e.nome === tela.emp), anos = [...new Set(faixa(tela.mes).map(d => +d.slice(0, 4)))];
    const partes = empresas.flatMap(e => anos.map(a => ({ e, d: tela.dados[e.nome + '|' + a], a })));
    const filtros = el('div', 'topoPc linha');
    filtros.append(P.filtro('Empresa', [['', 'Todas as empresas'], ...A.empresas().map(e => [e.nome, e.nome])], tela.emp, v => { tela.emp = v; P.pintar(); }),
      P.filtro('Mês', Array.from({ length: 12 }, (_, n) => antes(atual, n)).map(m => [m, nomeMes(m)]), tela.mes, v => { tela.mes = v; P.pintar(); }),
      P.botao('Atualizar', () => { tela.dados = {}; tela.confs = null; P.pintar(); }, 'btn'));
    raiz.replaceChildren(topo, abas, filtros);
    if (tela.erro) { raiz.append(el('p', 'nota', tela.erro)); tela.erro = ''; return; }
    const faltam = tela.aba === 'nao' ? [] : partes.filter(x => !x.d || !x.d.l), semConfs = tela.aba !== 'perdas' && !(tela.confs && tela.confs.l);
    if (faltam.length || semConfs) {
      raiz.append(window.Espera(el('p', 'nota', 'Buscando…')));
      if (faltam.some(x => !x.d) || semConfs && !tela.confs) Promise.all([...faltam.map(x => buscar(x.e, x.a)), ...(semConfs ? [buscarConfs()] : [])]).then(() => { if (P.pagina() === 'perdas') P.pintar(); });
      return;
    }
    if (tela.aba !== 'perdas') {
      const porChave = new Map(empresas.map(e => [C.nomeArq(e.nome), e.nome]));
      const daqui = tela.confs.l.filter(c => porChave.has(c.empresa)).map(c => Object.assign({}, c, { empresa: porChave.get(c.empresa) }));
      return tela.aba === 'rep' ? telaRepetidas(raiz, repetidas(partes.flatMap(x => x.d.l.map(y => Object.assign({ empresa: x.e.nome }, y))), daqui, tela.mes)) : telaNaoFeitas(raiz, naoFeitas(daqui, tela.mes));
    }
    const confs = new Map(((window.Conf.lerVisto(A.usuario()).conferencias) || []).map(c => [c.id, c]));
    const r = somar(partes.flatMap(x => x.d.l.map(y => Object.assign({ empresa: x.e.nome }, y))), tela.mes, y => { const c = confs.get(y.conferencia); return c ? (c.contou || []).join(', ') || c.responsavel || '' : ''; });
    const [de, ate] = faixa(tela.mes), por = {};
    for (const l of r.linhas) por[l.motivo] = C.arred((por[l.motivo] || 0) + l.q);
    const cx = el('div', 'caixa'), tot = el('div', 'totPerdas');
    for (const [t, v] of [['Total perdido', C.arred(r.linhas.reduce((a, l) => a + l.q, 0))], ...PERDA.filter(m => por[m]).map(m => [C.nomeMotivo(m), por[m]])]) { const b = el('div'); b.append(el('strong', '', C.fmt(v)), el('span', 'nota', t)); window.Pele.situacao(b, t); tot.append(b); }
    cx.append(tot);
    if (r.linhas.length) {
      const t = el('table', 'tab14'), h = el('tr');
      ['Data', 'Empresa', 'Setor', 'Produto', 'Motivo', 'Quantidade', 'Quem contou'].forEach((x, n) => h.append(el('th', n === 5 ? 'n' : '', x)));
      t.append(h, ...r.linhas.map(l => { const tr = el('tr'); [dia(l.data), l.empresa, l.local, l.nome, C.nomeMotivo(l.motivo), C.fmt(l.q), l.quem || '—'].forEach((x, n) => tr.append(el('td', n === 5 ? 'n' : '', x))); window.Pele.produto(tr.children[3], l.nome, ''); window.Pele.situacao(tr.children[4], C.nomeMotivo(l.motivo)); return tr; }));
      const mais = {}; for (const l of r.linhas) mais[l.nome] = (mais[l.nome] || 0) + l.q;
      const [nome, q] = Object.entries(mais).sort((a, b) => b[1] - a[1])[0];
      P.frase = nome + ' foi o que mais se perdeu neste mês: ' + C.fmt(C.arred(q)) + '.';
      const rol = el('div', 'rolar'); rol.append(t); cx.append(rol);
      filtros.append(P.botao('Baixar Excel', () => {
        const a = el('a'); a.href = URL.createObjectURL(new Blob([window.gerarXlsx([{ nome: 'Perdas', titulos: [0], larguras: [12, 18, 20, 10, 36, 20, 12, 24],
          linhas: [['Data', 'Empresa', 'Setor', 'Código', 'Produto', 'Motivo', 'Quantidade', 'Quem contou'], ...r.linhas.map(l => [l.data.split('-').reverse().join('/'), l.empresa, l.local, l.cod, l.nome, C.nomeMotivo(l.motivo), l.q, l.quem])] }])], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
        a.download = tela.mes.slice(5) + '.' + tela.mes.slice(2, 4) + '_PERDAS' + (tela.emp ? '_' + C.nomeArq(tela.emp) : '') + '.xlsx'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      }, 'btn'));
    } else cx.append(el('p', 'nota', 'Nenhuma perda informada neste mês.'));
    if (r.sem) raiz.append(el('p', 'avisoPerdas', r.sem + (r.sem === 1 ? ' falta deste mês está sem motivo informado e não entra' : ' faltas deste mês estão sem motivo informado e não entram') + ' nas perdas. O motivo é informado na contagem, nos três pontinhos do item, ou ao finalizar no computador.'));
    raiz.append(cx, el('p', 'nota', 'Conferências finalizadas de ' + dia(de) + ' a ' + dia(ate) + ', o mesmo mês das planilhas de faltas. Entram: ' + PERDA.map(m => C.nomeMotivo(m).toLowerCase()).join(', ') + '.'));
  };
  window.Perdas = { repetidas, naoFeitas, somar, mesDe, faixa, antes };
})();
