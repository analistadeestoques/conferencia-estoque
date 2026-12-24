/* Registro do que foi apagado ou diminuído na contagem: o quê, quanto era, por quê, quem e em qual aparelho.
   Compara as contagens a cada gravação, em vez de esperar que cada botão avise: assim aparece também o que
   sumir por um caminho que ninguém previu. Fica numa fila neste aparelho e sobe para o banco
   (tabela registro_contagem) quando dá. Sem a tabela ou sem internet, nada se perde nem atrapalha a contagem. */
(function () {
  'use strict';
  const KEY = 'conferencia-estoque-v1', FILA = KEY + '-registro', MAX = 300;
  const ler = () => { try { return JSON.parse(localStorage.getItem(FILA)) || []; } catch (e) { return []; } };
  const gravar = l => { try { localStorage.setItem(FILA, JSON.stringify(l.slice(-MAX))); } catch (e) { /* sem espaço: a contagem vale mais que o registro */ } };
  let foto = null, motivo, enviando = null;

  function tirar(estado) {
    const m = new Map();
    for (const e of estado.empresas) for (const s of e.setores) for (const it of s.itens) {
      const c = s.cont[it.id];
      if (c && c.length) m.set(it.id, { empresa: e.nome, local: window.Core.localItem(it), cod: it.cod || '', nome: it.nome, c: c.slice() });
    }
    return m;
  }
  const comeca = (novo, velho) => velho.every((v, i) => novo[i] === v);
  /* Chamado logo antes da mudança. null = não anotar (desfazer, contagem já enviada que sai da tela). */
  const porque = t => { motivo = t; };
  /* A cópia veio de outra janela ou de um backup: só troca o ponto de partida. */
  const adotar = estado => { foto = tirar(estado); motivo = undefined; };
  function conferir(estado) {
    const agora = tirar(estado), antes = foto, porQue = motivo;
    foto = agora; motivo = undefined;
    if (!antes || porQue === null) return;
    const porEmpresa = new Map();
    for (const [id, v] of antes) {
      const n = agora.get(id);
      if (n && comeca(n.c, v.c)) continue;
      if (!porEmpresa.has(v.empresa)) porEmpresa.set(v.empresa, []);
      porEmpresa.get(v.empresa).push({ cod: v.cod, nome: v.nome, local: v.local, era: v.c, ficou: n ? n.c : [] });
    }
    if (!porEmpresa.size) return;
    let aparelho = '', nome = '';
    try { aparelho = (JSON.parse(localStorage.getItem(KEY + '-lista')) || {}).aparelho || ''; nome = localStorage.getItem(KEY + '-apelido') || ''; } catch (e) { /* segue sem */ }
    const novos = [...porEmpresa].map(([empresa, itens]) => ({
      chave: Date.now().toString(36) + Math.random().toString(36).slice(2, 9), quando: new Date().toISOString(), empresa: window.Core.nomeArq(empresa),
      usuario: estado.usuario || '', aparelho, aparelho_nome: nome || (matchMedia('(pointer: coarse)').matches ? 'Celular' : 'Computador'),
      motivo: porQue || 'Sem causa conhecida', itens }));
    gravar(ler().concat(novos));
    enviar();
  }

  const pronto = () => !!(window.Supa && window.Supa.passe && window.Supa.passe() && window.Supa.gravaContagens() && window.Banco && navigator.onLine);
  function enviar() {
    if (enviando || !pronto()) return enviando || Promise.resolve();
    enviando = (async () => {
      const fila = ler().filter(x => !x.subiu);
      if (!fila.length) return;
      const m = await window.Banco.carregar();
      const linhas = fila.filter(x => m.empresas[x.empresa]).map(x => ({ chave: x.chave, quando: x.quando, empresa_id: m.empresas[x.empresa],
        usuario: x.usuario, aparelho: x.aparelho, aparelho_nome: x.aparelho_nome, motivo: x.motivo, itens: x.itens }));
      if (!linhas.length) return;
      await window.Supa.rest('/registro_contagem?on_conflict=chave', { method: 'POST',
        headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: JSON.stringify(linhas) });
      const foram = new Set(linhas.map(x => x.chave));
      gravar(ler().map(x => foram.has(x.chave) ? Object.assign(x, { subiu: true }) : x));
    })().catch(() => { /* fica na fila */ }).finally(() => { enviando = null; });
    return enviando;
  }
  setInterval(enviar, 60000);
  addEventListener('online', enviar);

  /* Para a tela: o banco e, por cima, o que ainda só existe neste aparelho. */
  async function listar(empresa) {
    const daqui = ler().filter(x => x.empresa === empresa);
    let doBanco = [], soDaqui = true;
    if (pronto()) try {
      await enviar();
      const id = (await window.Banco.carregar()).empresas[empresa];
      doBanco = (await window.Supa.rest('/registro_contagem?select=chave,quando,usuario,aparelho_nome,motivo,itens&empresa_id=eq.' + id + '&order=quando.desc&limit=200')) || [];
      soDaqui = false;
    } catch (e) { /* mostra o deste aparelho */ }
    const tem = new Set(doBanco.map(x => x.chave));
    return { soDaqui, linhas: doBanco.concat(daqui.filter(x => !tem.has(x.chave))).sort((a, b) => String(b.quando).localeCompare(String(a.quando))) };
  }

  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
  async function abrir(nomeEmpresa) {
    const C = window.Core, d = el('dialog', 'dRegistro'), corpo = el('div', 'regLista', 'Buscando…'), nota = el('p', 'nota', '');
    const fechar = el('button', '', 'Fechar'), pe = el('div', 'row');
    fechar.type = 'button'; fechar.onclick = () => d.close(); pe.style.justifyContent = 'flex-end'; pe.append(fechar);
    d.addEventListener('close', () => d.remove());
    d.append(el('h3', '', 'O que foi apagado · ' + nomeEmpresa), nota, corpo, pe);
    document.body.append(d); d.showModal();
    const r = await listar(C.nomeArq(nomeEmpresa));
    nota.textContent = r.soDaqui ? 'Mostrando só o que aconteceu neste aparelho.' : 'As últimas 200 anotações de todos os aparelhos.';
    if (!r.linhas.length) return (corpo.textContent = 'Nada foi apagado até agora.');
    const t = el('table', 'tab14'), h = el('tr'), soma = l => l.length ? C.fmt(C.arred(l.reduce((a, b) => a + b, 0))) : '';
    for (const x of ['Quando', 'Item', 'Era', 'Ficou', 'O que houve', 'Quem', 'Aparelho']) h.append(el('th', '', x));
    t.append(h);
    for (const x of r.linhas) for (const i of x.itens || []) {
      const tr = el('tr'), q = new Date(x.quando);
      for (const v of [q.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }), (i.cod ? i.cod + ' · ' : '') + i.nome + (i.local ? ' (' + i.local + ')' : ''),
        soma(i.era || []), soma(i.ficou || []) || '—', x.motivo, x.usuario || '—', x.aparelho_nome || '—']) tr.append(el('td', '', v));
      t.append(tr);
    }
    corpo.replaceChildren(t);
  }
  window.Registro = { conferir, adotar, porque, enviar, listar, abrir };
})();
