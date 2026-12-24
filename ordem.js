/* Ordem da prateleira (sugestão nº 27): cada pessoa conta os itens de um setor na ordem dela, separados por lugar.
   A lista é colada no computador e ajustada no celular em “Organizar”. Mora no banco (tabela ordens) e tem uma cópia
   neste aparelho, para funcionar sem internet. lugares = [{ n: 'Freezer 01', i: [{ c: código, n: nome }] }]. */
(function () {
  'use strict';
  const C = window.Core, CHAVE = 'conferencia-estoque-v1-ordem';
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
  function ler(quem) {
    let v = null;
    try { v = JSON.parse(localStorage.getItem(CHAVE)); } catch (e) { /* começa vazio */ }
    return v && v.quem === quem ? v : { quem, quando: 0, modo: 'minha', o: {} };
  }
  const gravar = v => { try { localStorage.setItem(CHAVE, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const chaveDe = (empresa, local) => C.nomeArq(empresa) + '|' + C.chaveLocal(local);
  const doItem = it => C.chaveCod(it.cod) + '|' + C.norm(it.nome);
  const de = (quem, empresa, local) => { const x = ler(quem).o[chaveDe(empresa, local)]; return x && x.lugares.length ? x.lugares : null; };
  const modo = quem => ler(quem).modo;
  const mudarModo = (quem, m) => gravar(Object.assign(ler(quem), { modo: m }));
  /* sujo = ainda não chegou ao banco. */
  function guardar(quem, empresa, local, lugares) {
    const v = ler(quem); v.o[chaveDe(empresa, local)] = { lugares, sujo: Date.now() }; return gravar(v);
  }

  /* Os itens da tela nos lugares da lista. Quem não está na lista vai para o fim, em “Sem lugar”: nunca some. */
  function arrumar(itens, lugares) {
    const falta = new Map(itens.map(it => [doItem(it), it])), r = [];
    lugares.forEach((l, n) => {
      const daqui = [];
      for (const i of l.i) { const k = C.chaveCod(i.c) + '|' + C.norm(i.n), it = falta.get(k); if (it) { falta.delete(k); daqui.push(it); } }
      if (daqui.length) r.push({ nome: l.n, n, itens: daqui });
    });
    const sobra = [...falta.values()];
    if (sobra.length) r.push({ nome: r.length ? 'Sem lugar' : '', n: -1, itens: sobra });
    return r;
  }
  /* Troca dois itens de posição dentro do lugar. */
  function trocar(lugares, n, a, b) {
    const l = JSON.parse(JSON.stringify(lugares)), pos = it => l[n].i.findIndex(i => C.chaveCod(i.c) + '|' + C.norm(i.n) === doItem(it));
    const x = pos(a), y = pos(b);
    if (x >= 0 && y >= 0) [l[n].i[x], l[n].i[y]] = [l[n].i[y], l[n].i[x]];
    return l;
  }

  const texto = lugares => (lugares || []).map(l => l.n + ':\n' + l.i.map(i => i.n).join('\n')).join('\n\n');
  /* Lê o texto colado. Vale o nome igual, o código, ou palavras que só um item tem (“cola lata”). */
  function lerTexto(t, itens) {
    const lugares = [], ruins = [], usados = new Set();
    const palavras = x => C.norm(x).split(/[^a-z0-9]+/).filter(Boolean);
    const achar = x => {
      const n = C.norm(x), certo = itens.filter(i => C.norm(i.nome) === n);
      if (certo.length) return certo[0];
      const porCod = itens.filter(i => i.cod && C.chaveCod(i.cod) === C.chaveCod(x));
      if (porCod.length === 1) return porCod[0];
      const p = palavras(x), perto = p.length ? itens.filter(i => { const d = palavras(i.nome); return p.every(w => d.includes(w)); }) : [];
      return perto.length === 1 ? perto[0] : null;
    };
    let atual = null;
    for (const bruta of String(t || '').split(/\r?\n/)) {
      const linha = bruta.trim();
      if (!linha) continue;
      if (linha.endsWith(':')) { atual = { n: linha.slice(0, -1).trim().slice(0, 60) || 'Lugar', i: [] }; lugares.push(atual); continue; }
      const it = achar(linha) || linha.split('\t').map(x => x.trim()).filter(Boolean).map(achar).find(Boolean);
      if (!it) { ruins.push(linha); continue; }
      if (usados.has(doItem(it))) { ruins.push(linha + ' (repetido)'); continue; }
      usados.add(doItem(it));
      if (!atual) { atual = { n: 'Primeiro', i: [] }; lugares.push(atual); }
      atual.i.push({ c: it.cod || '', n: it.nome });
    }
    return { lugares: lugares.filter(l => l.i.length), ruins, postos: usados.size };
  }

  /* Manda o que mudou aqui e busca o que mudou em outro aparelho. Sem internet, fica como está. */
  let indo = null;
  function sincronizar(A, jaJa) {
    const quem = A.usuario(), v = ler(quem), sujos = Object.keys(v.o).filter(k => v.o[k].sujo);
    if (!quem || indo || (!jaJa && !sujos.length && Date.now() - v.quando < 600000)) return indo || Promise.resolve(false);
    indo = (async () => {
      for (const k of sujos) {
        const [empresa, local] = k.split('|'), x = v.o[k];
        await A.chamar('salvarOrdem', { auth: A.auth(), empresa, local, lugares: x.lugares });
        const n = ler(quem);
        if (n.o[k] && n.o[k].sujo === x.sujo) { n.o[k].sujo = 0; gravar(n); }
      }
      const r = await A.chamar('ordens', { auth: A.auth() }), n = ler(quem), antes = JSON.stringify(n.o), novo = {};
      for (const x of r.ordens || []) novo[x.empresa + '|' + x.local] = { lugares: x.lugares, sujo: 0 };
      for (const k in n.o) if (n.o[k].sujo) novo[k] = n.o[k];
      n.o = novo; n.quando = Date.now(); gravar(n);
      return JSON.stringify(novo) !== antes;
    })().finally(() => { indo = null; });
    return indo;
  }

  /* Computador: Configurações › Ordem da prateleira. */
  function abrir(A) {
    const quem = A.usuario(), d = el('dialog', 'dOrdem'), topo = el('div', 'row'), emp = el('select'), loc = el('select'), t = el('textarea'), msg = el('p', 'nota'), pe = el('div', 'row');
    emp.setAttribute('aria-label', 'Empresa'); loc.setAttribute('aria-label', 'Setor'); t.setAttribute('aria-label', 'Minha ordem'); msg.setAttribute('role', 'status');
    const por = (s, l, v) => { s.replaceChildren(...l.map(([a, b]) => { const o = el('option', '', b); o.value = a; return o; })); if (l.some(x => x[0] === v)) s.value = v; };
    const e = () => A.empresas().find(x => x.id === emp.value), itens = () => e().setores.flatMap(s => s.itens.filter(i => C.localItem(i) === loc.value));
    const bt = (x, acao, cls) => { const b = el('button', cls || '', x); b.type = 'button'; b.onclick = acao; return b; };
    let salvo = '';
    const conferir = () => { const r = lerTexto(t.value, itens()); msg.textContent = r.postos + ' de ' + itens().length + ' itens com lugar.' + (r.ruins.length ? ' Não encontrei: ' + r.ruins.slice(0, 8).join('; ') + (r.ruins.length > 8 ? ' e mais ' + (r.ruins.length - 8) : '') + '.' : ''); return r; };
    const carregar = () => { t.value = salvo = texto(de(quem, e().nome, loc.value)); conferir(); };
    const largar = () => t.value === salvo || confirm('Você mudou a lista e não salvou. Descartar?');
    const locais = v => por(loc, C.locaisDe(e()).map(x => [x, x]), v);
    let antes = {};
    const lembrar = () => { antes = { e: emp.value, l: loc.value }; };
    por(emp, A.empresas().map(x => [x.id, x.nome]), A.emp().id); locais(A.loc()); lembrar(); carregar();
    emp.onchange = () => { const novo = emp.value; emp.value = antes.e; if (!largar()) return; emp.value = novo; locais(); lembrar(); carregar(); };
    loc.onchange = () => { const novo = loc.value; loc.value = antes.l; if (!largar()) return; loc.value = novo; lembrar(); carregar(); };
    t.oninput = conferir;
    const salvar = bt('Salvar', async () => {
      const r = conferir();
      if (r.ruins.length && !confirm(r.ruins.length + (r.ruins.length === 1 ? ' linha não foi encontrada e fica' : ' linhas não foram encontradas e ficam') + ' de fora. Salvar assim mesmo?')) return;
      if (!guardar(quem, e().nome, loc.value, r.lugares)) return (msg.textContent = 'Sem espaço neste computador.');
      salvar.disabled = true; msg.textContent = 'Salvando…';
      try { await sincronizar(A, true); t.value = salvo = texto(r.lugares); msg.textContent = r.lugares.length ? '✔ Salvo. Os seus aparelhos recebem ao abrir o app.' : '✔ Voltou à ordem de A a Z.'; }
      catch (x) { salvo = t.value; msg.textContent = 'Guardado neste computador. Vai para os outros aparelhos quando houver conexão. ' + (x.message || ''); }
      salvar.disabled = false;
    }, 'p');
    topo.append(emp, loc, bt('Começar com os itens de hoje', () => { if (!t.value.trim() || confirm('Trocar o texto pela lista completa?')) { t.value = 'Lugar 1:\n' + itens().map(i => i.nome).sort((a, b) => a.localeCompare(b, 'pt-BR')).join('\n'); conferir(); t.focus(); } }));
    pe.append(salvar, bt('Fechar', () => { if (largar()) { d.close(); d.remove(); } }));
    d.append(el('h3', '', 'Ordem da prateleira'), el('p', 'nota', 'Uma linha por item, na ordem em que você conta. Linha com dois-pontos no fim começa um lugar novo, como “Freezer 01:”. Vale só para você. Em branco, volta à ordem de A a Z.'), topo, t, msg, pe);
    d.addEventListener('cancel', ev => { if (!largar()) ev.preventDefault(); }); d.addEventListener('close', () => d.remove());
    document.body.append(d); d.showModal();
  }
  window.Ordem = { de, modo, mudarModo, guardar, arrumar, trocar, texto, lerTexto, sincronizar, abrir };
})();
