/* Etapa 5 da mudança para o Supabase: o ESPELHO das contagens.
   Quem usa este arquivo é só o computador (decisão do usuário em 17/12/2026).

   O que ele faz: pega as contagens que o computador já recebeu do Google e
   grava uma cópia no banco, para dar para comparar os dois lados. A planilha
   continua sendo a verdade; nada aqui pode travar o app. Toda falha é
   contada e mostrada no relatório, nunca jogada na cara da equipe.

   A linha copiada nasce marcada com origem = 'espelho'. A trava da Etapa 4
   continua inteira: contagem de verdade, feita pela pessoa no app, é
   origem = 'app' e só em nome de quem está logado. */
(function () {
  'use strict';
  const KEY = 'conferencia-estoque-v1';
  const C = window.Core, SB = window.Supa;
  const soma = q => C.arred((q || []).reduce((a, b) => a + (Number(b) || 0), 0));
  const estadoApp = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  /* O banco guarda o login (breno.marques); o app guarda o nome (Breno Marques). */
  function loginDe(nome) {
    const e = estadoApp();
    const m = C.loginsDe(e.usuarios || [], e.logins || {});
    return m[nome] || C.loginDe(nome || '') || 'desconhecido';
  }

  /* De-para entre o que o app chama de item e o id do banco. A regra é a
     mesma da Etapa 2: empresa + setor + código sem zeros + nome sem acento. */
  let mapas = null;
  async function carregar(forcar) {
    if (mapas && !forcar && Date.now() - mapas.quando < 600000) return mapas;
    const [empresas, locais, familias, itens] = await Promise.all([
      SB.rest('/empresas?select=id,chave'),
      SB.rest('/locais?select=id,empresa_id,chave'),
      SB.rest('/familias?select=id,empresa_id,chave'),
      SB.rest('/itens?select=id,empresa_id,local_id,situacao,produtos(codigo_chave,nome_chave),locais(chave)&limit=5000')
    ]);
    const m = { quando: Date.now(), empresas: {}, locais: {}, familias: {}, itens: {} };
    for (const e of empresas) m.empresas[e.chave] = e.id;
    for (const l of locais) m.locais[l.empresa_id + '|' + l.chave] = l.id;
    for (const f of familias) m.familias[f.empresa_id + '|' + f.chave] = f.id;
    for (const i of itens) {
      const p = i.produtos || {}, l = i.locais || {};
      m.itens[[i.empresa_id, l.chave, p.codigo_chave || '', p.nome_chave || ''].join('|')] = i.id;
    }
    mapas = m;
    return m;
  }
  const idItem = (m, empresaId, localChave, it) =>
    m.itens[[empresaId, localChave, C.chaveCod(it.cod || ''), C.norm(it.nome || '')].join('|')];

  /* A conferência precisa existir antes das contagens. Quem cria é o
     computador, que tem a marca inventário. */
  const conferencias = {};
  async function idConferencia(m, c, empresaId, localId) {
    const numero = Number(c.conferencia);
    if (conferencias[numero]) return conferencias[numero];
    const achadas = await SB.rest('/conferencias?select=id&numero=eq.' + numero + '&limit=1');
    if (achadas && achadas[0]) return (conferencias[numero] = achadas[0].id);
    const familiaId = m.familias[empresaId + '|' + (c.familia || C.nomeArq(c.grupo || ''))];
    if (!familiaId || !localId) return null;
    const nova = await SB.rest('/conferencias', {
      method: 'POST', headers: { Prefer: 'return=representation' },
      body: JSON.stringify([{ numero, empresa_id: empresaId, local_id: localId, familia_id: familiaId,
        data: c.data, responsavel: c.usuario || '', criada_por: loginDe(c.usuario) }])
    });
    if (nova && nova[0]) return (conferencias[numero] = nova[0].id);
    /* Alguém criou no meio do caminho: lê de novo. */
    const outra = await SB.rest('/conferencias?select=id&numero=eq.' + numero + '&limit=1');
    return outra && outra[0] ? (conferencias[numero] = outra[0].id) : null;
  }

  /* Copia para o banco as contagens de uma empresa num dia.
     Nunca lança erro para cima: devolve o que deu e o que não deu. */
  async function espelhar(empresaChave, data, contagens) {
    const r = { gravadas: 0, conferencias: 0, semId: 0, semItem: [], erros: [] };
    if (!SB.gravaContagens() || !SB.passe()) { r.desligado = true; return r; }
    let m;
    try { m = await carregar(); } catch (e) { r.erros.push('não consegui ler o cadastro do banco: ' + e.message); return r; }
    const empresaId = m.empresas[empresaChave];
    if (!empresaId) { r.erros.push('empresa ' + empresaChave + ' não existe no banco'); return r; }
    const doDia = (contagens || []).filter(c => c && c.data === data && c.empresa === empresaChave);
    for (const c of doDia) {
      if (!c.conferencia) { r.semId++; continue; }
      const localChave = C.chaveLocal(c.local || '');
      const localId = m.locais[empresaId + '|' + localChave];
      let confId = null;
      try { confId = await idConferencia(m, c, empresaId, localId); }
      catch (e) { r.erros.push('conferência ' + c.conferencia + ': ' + e.message); continue; }
      if (!confId) { r.erros.push('conferência ' + c.conferencia + ': não consegui criar no banco'); continue; }
      r.conferencias++;
      const linhas = [];
      for (const it of c.itens || []) {
        if (!it.q || !it.q.length) continue;      /* item apagado depois do envio: não espelha */
        const item = idItem(m, empresaId, localChave, it);
        if (!item) { r.semItem.push((it.cod ? it.cod + ' · ' : '') + it.nome); continue; }
        linhas.push({ conferencia_id: confId, item_id: item, aparelho: c.aparelho || 'sem-aparelho',
          usuario_login: loginDe(c.usuario), quantidade: soma(it.q), partes: it.q,
          observacao: it.obs || '', etapa: c.recontagem ? 'recontagem' : 'contagem', origem: 'espelho' });
      }
      if (!linhas.length) continue;
      try {
        await SB.rest('/contagens?on_conflict=conferencia_id,item_id,aparelho', {
          method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify(linhas)
        });
        r.gravadas += linhas.length;
      } catch (e) { r.erros.push('conferência ' + c.conferencia + ': ' + e.message); }
    }
    return r;
  }

  /* Compara o que está no banco com o que veio do Google, para o dia. */
  async function comparar(empresaChave, data, contagens) {
    const r = { iguais: 0, diferentes: [], soNoGoogle: [], soNoBanco: [], semId: 0, erros: [] };
    let m;
    try { m = await carregar(); } catch (e) { r.erros.push(e.message); return r; }
    const empresaId = m.empresas[empresaChave];
    if (!empresaId) { r.erros.push('empresa ' + empresaChave + ' não existe no banco'); return r; }
    let doBanco = [];
    try {
      doBanco = await SB.rest('/contagens?select=quantidade,aparelho,item_id,conferencias!inner(numero,data,empresa_id)' +
        '&conferencias.data=eq.' + data + '&conferencias.empresa_id=eq.' + empresaId + '&limit=5000');
    } catch (e) { r.erros.push('não consegui ler as contagens do banco: ' + e.message); return r; }
    const noBanco = new Map();
    for (const l of doBanco) noBanco.set([l.conferencias.numero, l.item_id, l.aparelho].join('|'), Number(l.quantidade));
    const vistos = new Set();
    for (const c of (contagens || []).filter(x => x && x.data === data && x.empresa === empresaChave)) {
      if (!c.conferencia) { r.semId++; continue; }
      const localChave = C.chaveLocal(c.local || '');
      for (const it of c.itens || []) {
        if (!it.q || !it.q.length) continue;
        const item = idItem(m, empresaId, localChave, it);
        if (!item) { r.soNoGoogle.push({ conf: c.conferencia, nome: it.nome, motivo: 'item não existe no banco' }); continue; }
        const k = [Number(c.conferencia), item, c.aparelho || 'sem-aparelho'].join('|');
        vistos.add(k);
        const q = soma(it.q), b = noBanco.get(k);
        if (b === undefined) r.soNoGoogle.push({ conf: c.conferencia, nome: it.nome, motivo: 'não chegou ao banco' });
        else if (C.arred(b) !== q) r.diferentes.push({ conf: c.conferencia, nome: it.nome, planilha: q, banco: C.arred(b) });
        else r.iguais++;
      }
    }
    for (const k of noBanco.keys()) if (!vistos.has(k)) r.soNoBanco.push(k.split('|')[0]);
    return r;
  }

  window.Banco = { espelhar, comparar, carregar, esquecer: () => { mapas = null; } };
})();
