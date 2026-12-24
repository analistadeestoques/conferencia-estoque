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
        for (const m of mot) if (PERDA.includes(m.m) && m.q > 0) linhas.push({ data: r.data, empresa: r.empresa, local: i.local || '', nome: i.nome, cod: i.cod || '', motivo: m.m, q: m.q, quem: i.motPor || (quemDe ? quemDe(r) : '') });
      }
    }
    linhas.sort((a, b) => b.data.localeCompare(a.data) || a.nome.localeCompare(b.nome, 'pt-BR'));
    return { linhas, sem };
  }

  const tela = { mes: '', emp: '', dados: {}, erro: '' };
  async function buscar(empresa, ano) {
    const k = empresa.nome + '|' + ano;
    if (tela.dados[k]) return;
    tela.dados[k] = { l: null };
    try { tela.dados[k].l = (await A.chamar('comparacoes', { auth: A.auth(), empresa: C.nomeArq(empresa.nome), ano })).resultados || []; tela.erro = ''; }
    catch (e) { delete tela.dados[k]; tela.erro = 'Não consegui buscar as perdas. ' + e.message; }
  }
  P.telas.perdas = raiz => {
    const topo = el('div', 'topoPc'); topo.append(el('h1', '', 'Perdas'));
    if (!A.pode('consulta')) return raiz.replaceChildren(topo, el('p', 'nota', 'As perdas não estão liberadas para o seu usuário.'));
    if (!tela.mes) tela.mes = mesDe(A.hoje());
    const atual = mesDe(A.hoje()), empresas = A.empresas().filter(e => !tela.emp || e.nome === tela.emp), anos = [...new Set(faixa(tela.mes).map(d => +d.slice(0, 4)))];
    const partes = empresas.flatMap(e => anos.map(a => ({ e, d: tela.dados[e.nome + '|' + a], a })));
    const filtros = el('div', 'topoPc linha');
    filtros.append(P.filtro('Empresa', [['', 'Todas as empresas'], ...A.empresas().map(e => [e.nome, e.nome])], tela.emp, v => { tela.emp = v; P.pintar(); }),
      P.filtro('Mês', Array.from({ length: 12 }, (_, n) => antes(atual, n)).map(m => [m, nomeMes(m)]), tela.mes, v => { tela.mes = v; P.pintar(); }),
      P.botao('Atualizar', () => { tela.dados = {}; P.pintar(); }, 'btn'));
    raiz.replaceChildren(topo, filtros);
    if (tela.erro) { raiz.append(el('p', 'nota', tela.erro)); tela.erro = ''; return; }
    const faltam = partes.filter(x => !x.d || !x.d.l);
    if (faltam.length) {
      raiz.append(el('p', 'nota', 'Buscando…'));
      if (faltam.some(x => !x.d)) Promise.all(faltam.map(x => buscar(x.e, x.a))).then(() => { if (P.pagina() === 'perdas') P.pintar(); });
      return;
    }
    const confs = new Map(((window.Conf.lerVisto(A.usuario()).conferencias) || []).map(c => [c.id, c]));
    const r = somar(partes.flatMap(x => x.d.l.map(y => Object.assign({ empresa: x.e.nome }, y))), tela.mes, y => { const c = confs.get(y.conferencia); return c ? (c.contou || []).join(', ') || c.responsavel || '' : ''; });
    const [de, ate] = faixa(tela.mes), por = {};
    for (const l of r.linhas) por[l.motivo] = C.arred((por[l.motivo] || 0) + l.q);
    const cx = el('div', 'caixa'), tot = el('div', 'totPerdas');
    for (const [t, v] of [['Total perdido', C.arred(r.linhas.reduce((a, l) => a + l.q, 0))], ...PERDA.filter(m => por[m]).map(m => [C.nomeMotivo(m), por[m]])]) { const b = el('div'); b.append(el('strong', '', C.fmt(v)), el('span', 'nota', t)); tot.append(b); }
    cx.append(tot);
    if (r.linhas.length) {
      const t = el('table', 'tab14'), h = el('tr');
      ['Data', 'Empresa', 'Setor', 'Produto', 'Motivo', 'Quantidade', 'Quem contou'].forEach((x, n) => h.append(el('th', n === 5 ? 'n' : '', x)));
      t.append(h, ...r.linhas.map(l => { const tr = el('tr'); [dia(l.data), l.empresa, l.local, l.nome, C.nomeMotivo(l.motivo), C.fmt(l.q), l.quem || '—'].forEach((x, n) => tr.append(el('td', n === 5 ? 'n' : '', x))); return tr; }));
      const rol = el('div', 'rolar'); rol.append(t); cx.append(rol);
      filtros.append(P.botao('Baixar Excel', () => {
        const a = el('a'); a.href = URL.createObjectURL(new Blob([window.gerarXlsx([{ nome: 'Perdas', titulos: [0], larguras: [12, 18, 20, 10, 36, 20, 12, 24],
          linhas: [['Data', 'Empresa', 'Setor', 'Código', 'Produto', 'Motivo', 'Quantidade', 'Quem contou'], ...r.linhas.map(l => [l.data.split('-').reverse().join('/'), l.empresa, l.local, l.cod, l.nome, C.nomeMotivo(l.motivo), l.q, l.quem])] }])], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
        a.download = tela.mes.slice(5) + '.' + tela.mes.slice(2, 4) + '_PERDAS' + (tela.emp ? '_' + C.nomeArq(tela.emp) : '') + '.xlsx'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      }, 'btn'));
    } else cx.append(el('p', 'nota', 'Nenhuma perda informada neste mês.'));
    if (r.sem) raiz.append(el('p', 'avisoPerdas', r.sem + (r.sem === 1 ? ' falta deste mês está sem motivo informado e não entra' : ' faltas deste mês estão sem motivo informado e não entram') + ' nas perdas. O motivo é informado na contagem, nos três pontinhos do item.'));
    raiz.append(cx, el('p', 'nota', 'Conferências finalizadas de ' + dia(de) + ' a ' + dia(ate) + ', o mesmo mês das planilhas de faltas. Entram: ' + PERDA.map(m => C.nomeMotivo(m).toLowerCase()).join(', ') + '.'));
  };
  window.Perdas = { somar, mesDe, faixa, antes };
})();
