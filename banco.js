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
    const [empresas, locais, familias, produtos, itens] = await Promise.all([
      SB.rest('/empresas?select=id,chave'),
      SB.rest('/locais?select=id,empresa_id,chave'),
      SB.rest('/familias?select=id,empresa_id,chave'),
      SB.rest('/produtos?select=id,empresa_id,codigo_chave,nome_chave&limit=5000'),
      SB.rest('/itens?select=id,empresa_id,local_id,produto_id,situacao,nome,unidade,produtos(codigo_chave,nome_chave),locais(chave)&limit=5000')
    ]);
    const m = { quando: Date.now(), empresas: {}, locais: {}, familias: {}, produtos: {}, porCodigo: {}, itens: {} };
    for (const e of empresas) m.empresas[e.chave] = e.id;
    for (const l of locais) m.locais[l.empresa_id + '|' + l.chave] = l.id;
    for (const f of familias) m.familias[f.empresa_id + '|' + f.chave] = f.id;
    for (const p of produtos) {
      m.produtos[[p.empresa_id, p.codigo_chave || '', p.nome_chave || ''].join('|')] = p.id;
      /* Quem tem código é reconhecido por ele: renomear no app não cria produto novo. */
      if (p.codigo_chave) m.porCodigo[p.empresa_id + '|' + p.codigo_chave] = { id: p.id, nome_chave: p.nome_chave || '' };
    }
    for (const i of itens) {
      const l = i.locais || {};
      m.itens[[i.empresa_id, l.chave, i.produto_id].join('|')] = { id: i.id, situacao: i.situacao, nome: i.nome, unidade: i.unidade };
    }
    mapas = m;
    return m;
  }

  /* O produto do banco: pelo código, quando existe; senão pelo nome. */
  function idProduto(m, empresaId, it) {
    const cod = C.chaveCod(it.cod || ''), nome = C.norm(it.nome || '');
    if (cod && m.porCodigo[empresaId + '|' + cod]) return m.porCodigo[empresaId + '|' + cod].id;
    return m.produtos[[empresaId, cod, nome].join('|')];
  }
  const chaveItem = (m, empresaId, localChave, it) => {
    const p = idProduto(m, empresaId, it);
    return p ? [empresaId, localChave, p].join('|') : '';
  };
  const idItem = (m, empresaId, localChave, it) => (m.itens[chaveItem(m, empresaId, localChave, it)] || {}).id;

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
    let nova = null;
    try {
      nova = await SB.rest('/conferencias', {
        method: 'POST', headers: { Prefer: 'return=representation' },
        body: JSON.stringify([{ numero, empresa_id: empresaId, local_id: localId, familia_id: familiaId,
          data: c.data, responsavel: c.usuario || '', criada_por: loginDe(c.usuario) }])
      });
    } catch (e) { /* o número já existe, ou outra cópia criou agora: lê de novo */ }
    if (nova && nova[0]) return (conferencias[numero] = nova[0].id);
    /* Alguém criou no meio do caminho: lê de novo. */
    const outra = await SB.rest('/conferencias?select=id&numero=eq.' + numero + '&limit=1');
    return outra && outra[0] ? (conferencias[numero] = outra[0].id) : null;
  }

  /* Vale a ÚLTIMA contagem de cada aparelho para cada item, como no
     computador: quando alguém conta de novo (correção ou recontagem), o
     número antigo deixa de valer. Sem isto, o banco e a planilha divergem
     por causa de uma versão velha. */
  function ultimas(contagens, empresaChave, data) {
    const doDia = (contagens || []).filter(c => c && c.data === data && c.empresa === empresaChave && c.conferencia);
    doDia.sort((x, y) => ((x.data + ' ' + x.hora) < (y.data + ' ' + y.hora) ? -1 : 1));
    const linhas = new Map();
    for (const c of doDia) {
      for (const it of c.itens || []) {
        const k = [Number(c.conferencia), C.chaveCod(it.cod || ''), C.norm(it.nome || ''), c.aparelho || 'sem-aparelho'].join('|');
        /* Lista vazia = item apagado depois do envio: a versão nova manda, e ela é "não contado". */
        if (!it.q || !it.q.length) linhas.delete(k); else linhas.set(k, { c, it });
      }
    }
    return { linhas: [...linhas.values()], semId: (contagens || []).filter(c => c && c.data === data && c.empresa === empresaChave && !c.conferencia).length };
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
    const { linhas: valem, semId } = ultimas(contagens, empresaChave, data);
    r.semId = semId;
    /* Uma viagem por conferência, com as linhas que valem. */
    const porConf = new Map();
    for (const x of valem) {
      const n = Number(x.c.conferencia);
      if (!porConf.has(n)) porConf.set(n, []);
      porConf.get(n).push(x);
    }
    for (const [numero, itens] of porConf) {
      const c = itens[0].c, localChave = C.chaveLocal(c.local || '');
      const localId = m.locais[empresaId + '|' + localChave];
      let confId = null;
      try { confId = await idConferencia(m, c, empresaId, localId); }
      catch (e) { r.erros.push('conferência ' + numero + ': ' + e.message); continue; }
      if (!confId) { r.erros.push('conferência ' + numero + ': não consegui criar no banco'); continue; }
      r.conferencias++;
      const linhas = [];
      for (const { c: cx, it } of itens) {
        const item = idItem(m, empresaId, C.chaveLocal(cx.local || ''), it);
        if (!item) { r.semItem.push((it.cod ? it.cod + ' · ' : '') + it.nome); continue; }
        linhas.push({ conferencia_id: confId, item_id: item, aparelho: cx.aparelho || 'sem-aparelho',
          usuario_login: loginDe(cx.usuario), quantidade: soma(it.q), partes: it.q,
          observacao: it.obs || '', etapa: cx.recontagem ? 'recontagem' : 'contagem', origem: 'espelho' });
      }
      if (!linhas.length) continue;
      try {
        await SB.rest('/contagens?on_conflict=conferencia_id,item_id,aparelho', {
          method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify(linhas)
        });
        r.gravadas += linhas.length;
      } catch (e) { r.erros.push('conferência ' + numero + ': ' + e.message); }
    }
    return r;
  }

  /* ---------- o cadastro e o saldo ----------
     Mantém no banco a mesma lista de itens que o app tem, e o saldo do dia.
     Só o administrador consegue: as regras do banco exigem isso.
     Item que sumiu do app NÃO é apagado, é marcado como desligado — as
     contagens antigas continuam apontando para algo que existe. */
  const KSALDOEM = KEY + '-saldo-em';
  const diaDoSaldo = (empresaId, local, grupoChave) => {
    try {
      const m = JSON.parse(localStorage.getItem(KSALDOEM)) || {};
      return m[[empresaId, local, grupoChave].join('|')] || '';
    } catch (e) { return ''; }
  };
  const hojeData = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };

  async function criar(caminho, linha, mapa, chave) {
    const r = await SB.rest(caminho, { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify([linha]) });
    if (r && r[0]) { mapa[chave] = r[0].id; return r[0].id; }
    return null;
  }

  async function espelharLista() {
    const r = { locais: 0, familias: 0, produtos: 0, renomeados: 0, rotulos: 0, itens: 0, desligados: 0, reativados: 0, saldos: 0, erros: [], semEmpresa: [] };
    if (!SB.gravaContagens() || !SB.passe()) { r.desligado = true; return r; }
    const estado = estadoApp();
    if (!estado.empresas || !estado.empresas.length) { r.erros.push('este computador não tem a lista de itens'); return r; }
    let m;
    try { m = await carregar(true); } catch (e) { r.erros.push('não consegui ler o cadastro do banco: ' + e.message); return r; }
    const lista = C.listaItens(estado), vistos = new Set(), saldos = [];
    for (let n = 0; n < lista.empresas.length; n++) {
      const e = lista.empresas[n], empresaId = m.empresas[C.nomeArq(e.nome)];
      if (!empresaId) { r.semEmpresa.push(e.nome); continue; }
      const idApp = (estado.empresas[n] || {}).id;
      /* Mesmo codigo com dois nomes na mesma lista e DE PROPOSITO: nos
         moteis a garrafa (Almoxarifado) e a dose (PDV) compartilham o
         codigo, porque a planilha junta as duas numa linha so. Sem esta
         conta, o renomear abaixo troca o nome do produto duas vezes por
         sincronismo, uma para cada lado. */
      const nomesDoCodigo = {};
      for (const s of e.setores) for (const it of s.itens) {
        const c = C.chaveCod(it.cod || '');
        if (c) (nomesDoCodigo[c] = nomesDoCodigo[c] || new Set()).add(C.norm(it.nome || ''));
      }
      for (const s of e.setores) {
        const familiaChave = C.nomeArq(s.nome);
        let familiaId = m.familias[empresaId + '|' + familiaChave];
        for (const it of s.itens) {
          const local = C.localItem(it), localChave = C.chaveLocal(local);
          try {
            if (!familiaId) { familiaId = await criar('/familias', { empresa_id: empresaId, nome: s.nome, chave: familiaChave }, m.familias, empresaId + '|' + familiaChave); r.familias++; }
            let localId = m.locais[empresaId + '|' + localChave];
            if (!localId) { localId = await criar('/locais', { empresa_id: empresaId, nome: local, chave: localChave }, m.locais, empresaId + '|' + localChave); r.locais++; }
            const codigoChave = C.chaveCod(it.cod || ''), nomeChave = C.norm(it.nome || '');
            const chaveProd = [empresaId, codigoChave, nomeChave].join('|');
            let produtoId = idProduto(m, empresaId, it);
            const porCod = codigoChave ? m.porCodigo[empresaId + '|' + codigoChave] : null;
            const codigoPartilhado = codigoChave && (nomesDoCodigo[codigoChave] || { size: 0 }).size > 1;
            if (produtoId && porCod && porCod.nome_chave !== nomeChave && !codigoPartilhado) {
              /* Mesmo código, nome novo: foi renomeado no app. Atualiza, não cria outro.
                 Código partilhado (garrafa e dose do motel) fica de fora: ali os
                 dois nomes são certos, e quem guarda cada um é o item. */
              await SB.rest('/produtos?id=eq.' + produtoId, { method: 'PATCH', headers: { Prefer: 'return=minimal' },
                body: JSON.stringify({ nome: it.nome, nome_chave: nomeChave, unidade: it.un || '' }) });
              porCod.nome_chave = nomeChave;
              m.produtos[chaveProd] = produtoId;
              r.renomeados++;
            }
            if (!produtoId) {
              produtoId = await criar('/produtos', { empresa_id: empresaId, codigo: it.cod || '', codigo_chave: codigoChave,
                nome: it.nome, nome_chave: nomeChave, unidade: it.un || '' }, m.produtos, chaveProd);
              if (produtoId && codigoChave) m.porCodigo[empresaId + '|' + codigoChave] = { id: produtoId, nome_chave: nomeChave };
              r.produtos++;
            }
            if (!produtoId) { r.erros.push((it.cod ? it.cod + ' · ' : '') + it.nome + ': não consegui criar o produto'); continue; }
            const chave = [empresaId, localChave, produtoId].join('|');
            let item = m.itens[chave];
            /* O nome e a unidade DESTE item, e nao os do produto: o produto e
               por codigo, e a dose e a garrafa do motel partilham o codigo. E
               daqui que os paineis tiram o rotulo. */
            const unItem = it.un || '';
            if (!item) {
              const id = await criar('/itens', { empresa_id: empresaId, produto_id: produtoId, local_id: localId,
                familia_id: familiaId, situacao: 'ativo', nome: it.nome, unidade: unItem }, {}, '');
              if (id) { item = m.itens[chave] = { id, situacao: 'ativo', nome: it.nome, unidade: unItem }; r.itens++; }
            } else {
              const mudou = {};
              if (item.situacao === 'desligado') mudou.situacao = 'ativo';
              if (item.nome !== it.nome) mudou.nome = it.nome;
              if (item.unidade !== unItem) mudou.unidade = unItem;
              if (Object.keys(mudou).length) {
                await SB.rest('/itens?id=eq.' + item.id, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(mudou) });
                if (mudou.situacao) { item.situacao = 'ativo'; r.reativados++; }
                if ('nome' in mudou || 'unidade' in mudou) { item.nome = it.nome; item.unidade = unItem; r.rotulos = (r.rotulos || 0) + 1; }
              }
            }
            if (!item) continue;
            vistos.add(chave);
            /* O saldo do sistema, com o dia que o app carimbou para o grupo. */
            if (it.sys !== undefined && it.sys !== null) {
              const dia = diaDoSaldo(idApp, local, familiaChave) || hojeData();
              saldos.push({ item_id: item.id, data: dia, quantidade: it.sys, origem: 'app' });
            }
          } catch (x) { r.erros.push((it.cod ? it.cod + ' · ' : '') + it.nome + ': ' + x.message); }
          if (r.erros.length > 20) { r.erros.push('… parei de listar os erros'); return r; }
        }
      }
    }
    /* O saldo vai em lotes: uma viagem por 500 itens, não uma por item. */
    for (let i = 0; i < saldos.length; i += 500) {
      const lote = saldos.slice(i, i + 500);
      try {
        await SB.rest('/saldos_sistema?on_conflict=item_id,data', {
          method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify(lote)
        });
        r.saldos += lote.length;
      } catch (x) { r.erros.push('saldo: ' + x.message); }
    }

    /* O que o banco tem e o app não tem mais: desliga, nunca apaga.
       TRAVA: se fosse desligar muita coisa de uma vez, é sinal de que esta
       lista está incompleta (sincronização pela metade, por exemplo). Nesse
       caso não desliga nada e avisa — desligar em massa estraga o histórico
       e dá trabalho para desfazer. */
    const aDesligar = Object.entries(m.itens).filter(([chave, item]) => !vistos.has(chave) && item.situacao !== 'desligado');
    const ativosNoBanco = Object.values(m.itens).filter(i => i.situacao !== 'desligado').length;
    if (aDesligar.length > 10 && aDesligar.length > ativosNoBanco * 0.1) {
      r.erros.push('não desliguei nada: seriam ' + aDesligar.length + ' itens de uma vez, de ' + ativosNoBanco + '. Confira a lista deste computador.');
      return r;
    }
    for (const [chave, item] of aDesligar) {
      if (vistos.has(chave) || item.situacao === 'desligado') continue;
      try {
        await SB.rest('/itens?id=eq.' + item.id, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ situacao: 'desligado' }) });
        item.situacao = 'desligado'; r.desligados++;
      } catch (x) { r.erros.push('não consegui desligar um item: ' + x.message); }
    }
    return r;
  }

  /* ---------- o saldo congelado de cada conferência ----------
     O computador pede ao Google, a cada busca, o saldo que ficou guardado
     na conferência (a trava da versão 130: saldo novo não muda conferência
     aberta ontem). É outra coisa do saldo diário, então tem tabela própria
     e é copiado tal como está. A chave de cada item é a mesma que o app usa
     (K.chave), montada a partir do que este computador tem. */
  const itensDoApp = (estado, empresaNome, local, grupo) => {
    const K = window.Comparar, Q = window.Conf;
    const e = (estado.empresas || []).find(x => C.norm(x.nome) === C.norm(empresaNome));
    if (!e) return [];
    const r = [];
    for (const s of e.setores || []) {
      if (grupo && !Q.casa(s.nome, grupo)) continue;
      for (const it of s.itens || []) {
        if (local && C.localItem(it) !== local) continue;
        r.push({ it, chave: K.chave(it), local: C.localItem(it) });
      }
    }
    return r;
  };
  const idDaConferencia = async numero => {
    if (conferencias[numero]) return conferencias[numero];
    const r = await SB.rest('/conferencias?select=id&numero=eq.' + Number(numero) + '&limit=1');
    return r && r[0] ? (conferencias[numero] = r[0].id) : null;
  };

  /* Copia para o banco o saldo congelado que o Google entregou. */
  async function espelharGuardados(empresaChave, guardados) {
    const r = { conferencias: 0, linhas: 0, erros: [] };
    if (!SB.gravaContagens() || !SB.passe()) { r.desligado = true; return r; }
    const estado = estadoApp();
    let m;
    try { m = await carregar(); } catch (e) { r.erros.push(e.message); return r; }
    const empresaId = m.empresas[empresaChave];
    if (!empresaId) { r.erros.push('empresa ' + empresaChave + ' não existe no banco'); return r; }
    const nomeEmpresa = ((estado.empresas || []).find(x => C.nomeArq(x.nome) === empresaChave) || {}).nome || '';
    for (const numero of Object.keys(guardados || {})) {
      const g = guardados[numero];
      if (!g || !g.itens || !g.data) continue;
      let confId = null;
      try { confId = await idDaConferencia(numero); } catch (e) { r.erros.push('conferência ' + numero + ': ' + e.message); continue; }
      if (!confId) continue;           /* ainda não espelhada: entra na próxima */
      const linhas = [], montar = () => {
        let faltou = false; linhas.length = 0;
        for (const { it, local } of itensDoApp(estado, nomeEmpresa, g.local, g.grupo)) {
          const q = g.itens[window.Comparar.chave(it)];
          if (typeof q !== 'number') continue;
          const item = idItem(m, empresaId, C.chaveLocal(local), it);
          if (item) linhas.push({ conferencia_id: confId, item_id: item, quantidade: q }); else faltou = true;
        }
        return faltou;
      };
      /* Item cadastrado há poucos minutos em outro aparelho: o de-para daqui ainda não o tem, e o saldo dele sumia da
         conferência depois de finalizada (a falta virava OK). Lê de novo antes de desistir. */
      if (montar()) { try { m = await carregar(true); montar(); } catch (e) { /* segue com os que tem */ } }
      try {
        if (linhas.length) {
          await SB.rest('/saldos_conferencia?on_conflict=conferencia_id,item_id', {
            method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
            body: JSON.stringify(linhas)
          });
          r.linhas += linhas.length;
        }
        await SB.rest('/conferencias?id=eq.' + confId, { method: 'PATCH', headers: { Prefer: 'return=minimal' },
          body: JSON.stringify({ saldo_data: g.data, saldo_trocado: !!g.trocado, saldo_quando: g.quando || null }) });
        r.conferencias++;
      } catch (e) { r.erros.push('conferência ' + numero + ': ' + e.message); }
    }
    return r;
  }

  /* Lê do banco o saldo congelado, na mesma forma que o Google entrega.
     Devolve null quando não dá para confiar: aí o computador usa o Google. */
  /* `original` (24/12/2026): o banco é o dono do saldo guardado. Aí não há Google atrás para corrigir: erro sobe,
     item que saiu do cadastro só fica de fora, e a resposta diz quais conferências ainda não têm saldo aqui. */
  async function lerGuardados(empresaChave, data, original) {
    if (!original && (!SB.cfg() || !SB.cfg().lerSaldo || !SB.passe())) return null;
    let m, linhas;
    const comecou = Date.now();
    try {
      m = await carregar();
      const empresaId = m.empresas[empresaChave];
      if (!empresaId) { if (original) throw new Error('A empresa ' + empresaChave + ' não está no banco.'); return null; }
      linhas = await SB.rest('/conferencias?select=numero,saldo_data,saldo_trocado,saldo_quando,locais(nome),familias(chave),saldos_conferencia(item_id,quantidade)' +
        '&empresa_id=eq.' + empresaId + '&data=eq.' + data + '&limit=500');
    } catch (e) { if (original) throw e; return null; }
    if (!linhas || !linhas.length) return original ? { saldos: {}, faltam: [] } : null;
    const estado = estadoApp();
    const nomeEmpresa = ((estado.empresas || []).find(x => C.nomeArq(x.nome) === empresaChave) || {}).nome || '';
    const empresaId = m.empresas[empresaChave];
    /* De item do banco para a chave que o app entende. */
    const porId = {};
    for (const { it, local } of itensDoApp(estado, nomeEmpresa, '', '')) {
      const id = idItem(m, empresaId, C.chaveLocal(local), it);
      if (id) porId[id] = window.Comparar.chave(it);
    }
    const r = {}, faltam = [];
    for (const c of linhas) {
      if (!c.saldo_data) { faltam.push(Number(c.numero)); continue; }
      const itens = {};
      let achou = 0, perdidos = 0;
      for (const l of c.saldos_conferencia || []) {
        const chave = porId[l.item_id];
        if (!chave) { perdidos++; continue; }
        itens[chave] = Number(l.quantidade); achou++;
      }
      /* Trava: se parte dos itens não casar com este computador, não dá para
         confiar neste saldo — melhor o Google, que é a verdade de hoje. */
      if (perdidos && !original) return null;
      if (!achou) continue;
      r[c.numero] = { data: c.saldo_data, grupo: (c.familias || {}).chave || '', local: (c.locais || {}).nome || '',
        trocado: !!c.saldo_trocado, quando: c.saldo_quando || '', itens: itens };
    }
    ultimaLeitura = { de: 'banco', ms: Date.now() - comecou, conferencias: Object.keys(r).length };
    if (original) return { saldos: r, faltam: faltam };
    return Object.keys(r).length ? r : null;
  }
  let ultimaLeitura = null;
  const comoVeio = () => ultimaLeitura;
  const marcarGoogle = ms => { ultimaLeitura = { de: 'Google', ms: ms, conferencias: 0 }; };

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
    const { linhas: valem, semId } = ultimas(contagens, empresaChave, data);
    r.semId = semId;
    for (const { c, it } of valem) {
      const item = idItem(m, empresaId, C.chaveLocal(c.local || ''), it);
      if (!item) { r.soNoGoogle.push({ conf: c.conferencia, nome: it.nome, motivo: 'item não existe no banco' }); continue; }
      const k = [Number(c.conferencia), item, c.aparelho || 'sem-aparelho'].join('|');
      vistos.add(k);
      const q = soma(it.q), b = noBanco.get(k);
      if (b === undefined) r.soNoGoogle.push({ conf: c.conferencia, nome: it.nome, motivo: 'não chegou ao banco' });
      else if (C.arred(b) !== q) r.diferentes.push({ conf: c.conferencia, nome: it.nome, planilha: q, banco: C.arred(b) });
      else r.iguais++;
    }
    for (const k of noBanco.keys()) if (!vistos.has(k)) r.soNoBanco.push(k.split('|')[0]);
    return r;
  }

  /* ---------- a lista de itens pronta (Etapa 6) ----------
     O computador guarda no banco uma CÓPIA da mesma lista que manda ao
     Google, uma linha por empresa, e o celular aplica exatamente como aplica
     a do Google. Não é montada das tabelas de propósito: a lista carrega
     também os locais, os vínculos e, nos motéis, o kit do apartamento, e
     vínculo e kit não existem nas tabelas (Etapa 10). Montar das tabelas
     entregaria os itens certos e faria "Conferir apartamentos" sumir no
     celular — erro silencioso, que é o que mais queremos evitar.

     As tabelas de itens continuam em dia (espelharLista): são elas que vão
     servir os painéis. Esta linha é só o caminho rápido de entrega. */
  const contaItens = e => (e.setores || []).reduce((a, s) => a + ((s.itens || []).length), 0);

  async function espelharListaPronta(lista, versao) {
    const r = { empresas: 0, erros: [], semEmpresa: [] };
    if (!SB.gravaContagens() || !SB.passe()) { r.desligado = true; return r; }
    let m;
    try { m = await carregar(); } catch (e) { r.erros.push('não consegui ler o cadastro do banco: ' + e.message); return r; }
    const linhas = [];
    for (const e of (lista && lista.empresas) || []) {
      const empresaId = m.empresas[C.nomeArq(e.nome || '')];
      if (!empresaId) { r.semEmpresa.push(e.nome); continue; }
      const itens = contaItens(e);
      /* Empresa sem item nenhum não sobrescreve a cópia boa que já está lá. */
      if (!itens) { r.erros.push(e.nome + ': lista vazia, não copiei'); continue; }
      linhas.push({ empresa_id: empresaId, versao: String(versao || ''), itens: itens, conteudo: e, gravado_em: new Date().toISOString() });
    }
    if (!linhas.length) return r;
    try {
      await SB.rest('/listas?on_conflict=empresa_id', {
        method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(linhas)
      });
      r.empresas = linhas.length;
    } catch (e) { r.erros.push(e.message); }
    return r;
  }

  /* Lê a lista do banco, na mesma forma que o Google entrega.
     Devolve null em qualquer dúvida: aí vale o Google, como sempre. */
  async function lerLista(versaoAtual) {
    const c = SB.cfg();
    if (!c || !c.lerLista || !SB.passe()) return null;
    const comecou = Date.now();
    let linhas;
    try { linhas = await SB.rest('/listas?select=empresa_id,versao,itens,conteudo,saldo_em,origem,gravado_em&limit=50'); }
    catch (e) { return null; }
    if (!linhas || !linhas.length) return null;
    /* Versões diferentes entre empresas = cópia pela metade. Descarta. */
    const versao = String(linhas[0].versao || '');
    if (!versao || linhas.some(l => String(l.versao || '') !== versao)) return null;
    if (versaoAtual && versao === versaoAtual) return { mesma: true, versao: versao,
      saldoEm: (linhas.find(l => l.saldo_em) || {}).saldo_em || null,
      origem: (linhas.find(l => l.origem) || {}).origem || '',
      quando: linhas.map(l => l.gravado_em || '').sort().pop() || '' };
    const estado = estadoApp();
    const empresas = [];
    for (const l of linhas) {
      const e = l.conteudo;
      if (!e || typeof e.nome !== 'string' || !Array.isArray(e.setores)) return null;
      /* TRAVA contra cópia incompleta: a conta de itens gravada junto tem de bater. Antes comparava com os itens deste
         aparelho, e um item tirado no computador fazia o celular recusar a lista certa. */
      if (!contaItens(e) || (l.itens && contaItens(e) !== Number(l.itens))) return null;
      empresas.push(e);
    }
    /* Empresa que este aparelho tem e o banco não trouxe (a regra de acesso
       mostra só as empresas da pessoa) continua exatamente como está. */
    const nomes = new Set(empresas.map(e => C.norm(e.nome)));
    const doApp = C.listaItens(estado).empresas.filter(e => !nomes.has(C.norm(e.nome)));
    ultimaLista = { de: 'banco', ms: Date.now() - comecou, empresas: empresas.length, itens: empresas.reduce((a, e) => a + contaItens(e), 0) };
    /* O carimbo do saldo importado do OMIE vinha na resposta do Google
       (saldoEm). Com a importacao gravando no banco, ele vem daqui, e a
       tela continua dizendo de quando e o saldo de cada grupo. */
    const carimbo = (linhas.find(l => l.saldo_em) || {}).saldo_em || null;
    const dono = (linhas.find(l => l.origem) || {}).origem || '';
    const quando = linhas.map(l => l.gravado_em || '').sort().pop() || '';
    return { lista: { saldo: true, empresas: empresas.concat(doApp) }, versao: versao, ms: ultimaLista.ms,
      doBanco: empresas.length, saldoEm: carimbo, origem: dono, quando: quando };
  }
  let ultimaLista = null;
  const comoVeioLista = () => ultimaLista;
  const marcarListaGoogle = ms => { ultimaLista = { de: 'Google', ms: ms, empresas: 0, itens: 0 }; };

  /* ---------- as conferências (Etapa 7) ----------
     As telas do computador pedem a lista de conferências ao Google várias
     vezes por dia (Tratamento, Nova conferência). Aqui ela passa a vir do
     banco. Gravar — criar, concluir, excluir — CONTINUA no Google, que é
     quem dá o número da conferência; o banco só recebe a cópia.

     A conferência do Google carrega mais campos do que as colunas da tabela
     (enviada, concluidaPor, concluidaEm, diferencas, encerrada…), então ela
     é guardada inteira em `extra` e devolvida igual, sem reconstruir nada.
     As colunas continuam preenchidas: são elas que vão servir os painéis. */
  const KLISTA = KEY + '-lista';
  const KCONF = KEY + '-conf-espelho';
  const infoDoAparelho = () => { try { return JSON.parse(localStorage.getItem(KLISTA)) || {}; } catch (e) { return {}; } };
  const marcaConf = () => { try { return JSON.parse(localStorage.getItem(KCONF)) || null; } catch (e) { return null; } };
  /* O banco é o ORIGINAL das conferências quando a virada desse grupo está
     ligada neste aparelho: criar, concluir e excluir já acontecem lá, e a
     lista do Google parou no dia da virada. */
  const ehOriginal = () => { try { return !!(window.Virada && window.Virada.cuidaDe('criarConferencia')); } catch (e) { return false; } };
  const quandoValido = x => { const t = Date.parse(x); return isFinite(t) ? new Date(t).toISOString() : null; };

  function linhaConferencia(m, c, agora) {
    const empresaId = m.empresas[c.empresa];
    if (!empresaId || !c.id || !c.data) return null;
    const localId = m.locais[empresaId + '|' + C.chaveLocal(c.local || '')];
    const familiaId = m.familias[empresaId + '|' + C.nomeArq(c.grupo || '')];
    if (!localId || !familiaId) return null;
    const motivo = c.motivo || c.motivoEncerramento || '';
    /* Igual ao que a tela mostra: concluída com motivo é "Cancelada". */
    const situacao = c.concluida ? (motivo ? 'encerrada' : 'concluida') : 'aberta';
    const fechada = situacao === 'aberta' ? null
      : (quandoValido(c.concluidaEm) || quandoValido(c.concluida) || agora);
    return { numero: Number(c.id), empresa_id: empresaId, local_id: localId, familia_id: familiaId,
      data: c.data, responsavel: c.responsavel || '', situacao: situacao,
      motivo: motivo || null, observacao: c.observacao || null,
      fechada_em: fechada, fechada_por: situacao === 'aberta' ? null : (c.concluidaPor || ''),
      criada_por: c.criadaPor || '', extra: c, espelhada_em: agora };
  }

  /* Guarda no banco a lista de conferências que o Google entregou.
     completa = é a lista inteira (e não só as abertas do sincronismo). */
  async function espelharConferencias(lista, completa) {
    const r = { gravadas: 0, fora: 0, erros: [] };
    if (!SB.gravaContagens() || !SB.passe()) { r.desligado = true; return r; }
    if (!lista || !lista.length) return r;
    let m;
    try { m = await carregar(); } catch (e) { r.erros.push('não consegui ler o cadastro do banco: ' + e.message); return r; }
    const agora = new Date().toISOString(), linhas = [];
    for (const c of lista) {
      const l = linhaConferencia(m, c, agora);
      if (!l) { r.fora++; continue; } else linhas.push(l);
    }
    /* Uma conferência que não coube (local ou grupo que o banco ainda não
       tem) faz a cópia inteira deixar de valer: melhor o Google do que uma
       lista com um buraco. */
    if (r.fora) for (const l of linhas) l.espelhada_em = null;
    if (!linhas.length) return r;
    try {
      await SB.rest('/conferencias?on_conflict=numero', {
        method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(linhas)
      });
      r.gravadas = linhas.length;
      if (completa && !r.fora) {
        try { localStorage.setItem(KCONF, JSON.stringify({ quando: Date.now(), total: linhas.length })); } catch (e) { /* sem espaço */ }
      }
    } catch (e) { r.erros.push(e.message); }
    return r;
  }

  /* Lê as conferências do banco, no mesmo formato do Google.
     Devolve null em qualquer dúvida — aí a tela pede ao Google, como hoje. */
  async function lerConferencias() {
    const c = SB.cfg();
    if (!c || !c.lerConf || !SB.passe()) return null;
    /* Só vale se a lista INTEIRA já foi copiada alguma vez por este
       computador: copiar só as abertas deixaria o histórico de fora.
       Depois da virada (22/12/2026) o banco deixou de ser cópia: a
       conferência nasce nele, e é a lista do Google que está incompleta.
       Aí não há marca de cópia a esperar. */
    const original = ehOriginal();
    const marca = marcaConf();
    if (!original && (!marca || !marca.total || Date.now() - marca.quando > 86400000)) return null;
    const comecou = Date.now();
    /* Esta leitura se repete a cada 20 ou 30 segundos enquanto a Início
       estiver aberta, e trazia as 178 conferências inteiras toda vez
       (75.860 bytes, medidos em 23/12/2026). Agora vem primeiro só o número
       e a hora da última gravação de cada uma (11.499 bytes); as inteiras só
       são buscadas quando alguma coisa mudou. `espelhada_em` muda em toda
       gravação (criar, concluir, encerrar, enviar) e a linha some ao
       excluir, então essa assinatura pega qualquer mudança. */
    let leves;
    try { leves = await SB.rest('/conferencias?select=numero,espelhada_em&extra=not.is.null&espelhada_em=not.is.null&order=numero.desc&limit=5000'); }
    catch (e) { return null; }
    if (!leves || (!original && leves.length < marca.total)) return null;
    const assinatura = leves.map(l => l.numero + ':' + l.espelhada_em).join('|');
    let r, releu = true;
    if (guardadaConf && guardadaConf.assinatura === assinatura) {
      /* Reler o texto guardado dá objetos novos a cada chamada, como antes:
         ninguém recebe o mesmo objeto para mexer sem querer. */
      try { r = JSON.parse(guardadaConf.texto); releu = false; } catch (e) { r = null; releu = true; }
    }
    if (!r) {
      let linhas;
      try { linhas = await SB.rest('/conferencias?select=numero,extra&extra=not.is.null&espelhada_em=not.is.null&order=numero.desc&limit=5000'); }
      catch (e) { return null; }
      if (!linhas) return null;
      r = [];
      for (const l of linhas) {
        const x = l.extra;
        if (!x || typeof x !== 'object' || Number(x.id) !== Number(l.numero)) return null;
        r.push(x);
      }
      if (r.length) { try { guardadaConf = { assinatura: assinatura, texto: JSON.stringify(r) }; } catch (e) { guardadaConf = null; } }
    }
    /* TRAVA: as conferências abertas que o último sincronismo trouxe (no
       máximo 20 segundos atrás) têm de estar todas aqui, e no mesmo estado.
       É o que impede uma conferência criada agora de ficar invisível. */
    const porId = new Map(r.map(x => [Number(x.id), x]));
    for (const a of infoDoAparelho().conferencias || []) {
      const x = porId.get(Number(a.id));
      /* Com o banco sendo o original, "concluída" ou "excluída" no banco é a notícia mais nova: quem está
         atrasada é a lista do aparelho. Recusar aqui deixava o Início com a situação velha logo após finalizar. */
      if (original ? !!a.concluida && !!x && !x.concluida : !x || !!x.concluida !== !!a.concluida) return null;
    }
    /* Lista VAZIA é dúvida, não resposta (23/12/2026). `espelharConferencias`
       apaga `espelhada_em` de todas as linhas quando uma só não encaixa, e aí
       esta consulta devolveria zero — a tela mostraria "nenhuma conferência
       nesta data" com o banco cheio. Nada a devolver = devolve nada. */
    if (!r.length) return null;
    ultimaConf = { de: 'banco', ms: Date.now() - comecou, conferencias: r.length, releu: releu };
    return r;
  }
  let ultimaConf = null, guardadaConf = null;
  const comoVeioConf = () => ultimaConf;
  const esquecerConf = () => { guardadaConf = null; try { localStorage.removeItem(KCONF); } catch (e) { /* nada a fazer */ } };

  /* ---------- as regras de agendamento (Etapa 7, parte 2) ----------
     Mesma receita das conferências: o computador copia a lista que o Google
     entrega, a tela lê do banco, e criar, mudar e excluir continuam indo ao
     Google. A regra inteira fica em `extra`; as colunas (grupos, dias,
     horário, ativo) foram corrigidas em 21/12 para caber nela. */
  const KAG = KEY + '-ag-espelho';
  async function espelharAgendamentos(lista) {
    const r = { gravadas: 0, fora: 0, erros: [] };
    if (!SB.gravaContagens() || !SB.passe()) { r.desligado = true; return r; }
    let m;
    try { m = await carregar(); } catch (e) { r.erros.push('não consegui ler o cadastro do banco: ' + e.message); return r; }
    const agora = new Date().toISOString(), linhas = [];
    for (const a of lista || []) {
      const empresaId = m.empresas[a.empresa];
      const localId = empresaId && m.locais[empresaId + '|' + C.chaveLocal(a.local || '')];
      if (!empresaId || !localId || !a.id) { r.fora++; continue; }
      linhas.push({ numero: Number(a.id), empresa_id: empresaId, local_id: localId,
        grupos: (a.grupos || []).map(g => C.nomeArq(g)), dias: (a.dias || []).map(Number),
        horario: /^[0-2]\d:[0-5]\d$/.test(a.horario || '') ? a.horario : '06:00',
        responsavel: a.responsavel || '', ativo: !!a.ativo,
        ultimo_erro: a.ultimoErro || null, ultima_execucao: a.ultimaExecucao || null,
        extra: a, espelhada_em: agora });
    }
    /* Regra que não coube derruba a cópia inteira: lista pela metade, não. */
    if (r.fora) for (const l of linhas) l.espelhada_em = null;
    if (!linhas.length) return r;
    try {
      await SB.rest('/agendamentos?on_conflict=numero', {
        method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(linhas)
      });
      r.gravadas = linhas.length;
      if (!r.fora) { try { localStorage.setItem(KAG, JSON.stringify({ quando: Date.now(), total: linhas.length })); } catch (e) { /* sem espaço */ } }
    } catch (e) { r.erros.push(e.message); }
    return r;
  }

  async function lerAgendamentos() {
    const c = SB.cfg();
    if (!c || !c.lerConf || !SB.passe()) return null;
    /* Dez minutos, e não um dia como nas conferências: regra criada em
       outro computador não aparece aqui sozinha (não há sincronismo que
       avise), então a cada dez minutos a tela volta a perguntar ao Google
       uma vez e a cópia se refaz. */
    let marca = null;
    try { marca = JSON.parse(localStorage.getItem(KAG)); } catch (e) { marca = null; }
    if (!marca || !marca.total || Date.now() - marca.quando > 600000) return null;
    const comecou = Date.now();
    let linhas;
    try { linhas = await SB.rest('/agendamentos?select=numero,extra&extra=not.is.null&espelhada_em=not.is.null&limit=1000'); }
    catch (e) { return null; }
    if (!linhas || linhas.length < marca.total) return null;
    const r = [];
    for (const l of linhas) {
      const x = l.extra;
      if (!x || typeof x !== 'object' || Number(x.id) !== Number(l.numero)) return null;
      r.push(x);
    }
    ultimoAg = { de: 'banco', ms: Date.now() - comecou, regras: r.length };
    return r;
  }
  let ultimoAg = null;
  const comoVeioAg = () => ultimoAg;

  /* ---------- a contagem gravada pelo próprio aparelho (Etapa 8) ----------
     O arquivo de contagem é guardado inteiro, do mesmo jeito que vai para o
     Google, porque é ele que o computador entrega ao comparar.js. Assim ler
     pelo banco dá exatamente o mesmo resultado que ler pelo Google.

     REGRA DURA: isto nunca atrapalha a contagem. A fila do aparelho e o
     Google continuam sendo o caminho de verdade; se aqui falhar, ninguém
     fica sabendo e nada se perde. */
  async function gravarContagem(arquivo, contagem, login) {
    const r = { gravada: false, erros: [] };
    const c = SB.cfg();
    if (!c || !c.contagem || !SB.passe() || !arquivo || !contagem) { r.desligado = true; return r; }
    let m;
    try { m = await carregar(); } catch (e) { r.erros.push(e.message); r.semRede = !!e.semRede; return r; }
    const empresaId = m.empresas[contagem.empresa];
    if (!empresaId) { r.erros.push('empresa ' + contagem.empresa + ' não existe no banco'); return r; }
    try {
      await SB.rest('/contagens_app?on_conflict=arquivo', {
        method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify([{ arquivo: arquivo, empresa_id: empresaId, data: contagem.data,
          usuario_login: login || loginDe(contagem.usuario), aparelho: contagem.aparelho || '',
          conferencia: contagem.conferencia ? Number(contagem.conferencia) : null,
          conteudo: contagem, gravado_em: new Date().toISOString() }])
      });
      r.gravada = true;
    } catch (e) { r.erros.push(e.message); r.semRede = !!e.semRede; }
    return r;
  }

  /* As contagens de uma empresa num dia, como o Google entrega (uma lista de
     arquivos de contagem já abertos). Devolve null em qualquer dúvida. */
  async function lerContagens(empresaChave, data) {
    const c = SB.cfg();
    if (!c || !c.contagem || !SB.passe()) return null;
    const comecou = Date.now();
    let m, linhas;
    try {
      m = await carregar();
      const empresaId = m.empresas[empresaChave];
      if (!empresaId) return null;
      linhas = await SB.rest('/contagens_app?select=arquivo,conteudo&empresa_id=eq.' + empresaId +
        '&data=eq.' + data + '&order=gravado_em.asc&limit=2000');
    } catch (e) { return null; }
    if (!linhas) return null;
    const r = [];
    for (const l of linhas) {
      const x = l.conteudo;
      if (!x || typeof x !== 'object' || !Array.isArray(x.itens) || x.empresa !== empresaChave || x.data !== data) return null;
      r.push(x);
    }
    ultimaContagem = { de: 'banco', ms: Date.now() - comecou, contagens: r.length };
    return r;
  }
  let ultimaContagem = null;
  const comoVeioContagem = () => ultimaContagem;
  const marcarContagemGoogle = ms => { ultimaContagem = { de: 'Google', ms: ms, contagens: 0 }; };


  /* ---------- marcacoes e resultados (Etapa 9) ----------
     As duas ultimas coisas que a tela de Tratamento pedia so ao Google.
     Guardadas como vem. Desde 23/12/2026 (Etapa 9), com a chavinha
     `tratamento` ligada, gravar e no banco (virada.js); desligada, continua
     no Google e isto aqui e so a copia. A planilha de faltas continua sendo
     do Google. */
  async function espelharMarcacoes(empresaChave, data, marcas) {
    const r = { gravadas: 0, erros: [] };
    const c = SB.cfg();
    if (!c || !c.lerConf || !SB.passe() || !marcas) { r.desligado = true; return r; }
    let m;
    try { m = await carregar(); } catch (e) { r.erros.push(e.message); return r; }
    const empresaId = m.empresas[empresaChave];
    if (!empresaId) { r.erros.push('empresa ' + empresaChave + ' nao existe no banco'); return r; }
    const agora = new Date().toISOString();
    const linhas = Object.keys(marcas).map(k => ({ empresa_id: empresaId, data: data, chave: k, conteudo: marcas[k], gravado_em: agora }));
    marcaGuardada(empresaChave, data, linhas.length);
    if (!linhas.length) return r;
    try {
      await SB.rest('/marcacoes?on_conflict=empresa_id,data,chave', {
        method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(linhas)
      });
      r.gravadas = linhas.length;
    } catch (e) { r.erros.push(e.message); }
    return r;
  }
  const KMAR = KEY + '-marcas-espelho';
  const marcaGuardada = (empresa, data, total) => {
    try { localStorage.setItem(KMAR, JSON.stringify({ empresa: empresa, data: data, total: total, quando: Date.now() })); } catch (e) { /* sem espaco */ }
  };
  /* Marcacao e coisa de minutos: a copia vale 2 minutos. Marcacao perdida
     apareceria como "item ainda a ajustar", e isso nao pode acontecer por
     causa de cache. */
  async function lerMarcacoes(empresaChave, data) {
    const c = SB.cfg();
    if (!c || !c.lerConf || !SB.passe()) return null;
    let marca = null;
    try { marca = JSON.parse(localStorage.getItem(KMAR)); } catch (e) { marca = null; }
    if (!marca || marca.empresa !== empresaChave || marca.data !== data || Date.now() - marca.quando > 120000) return null;
    let m, linhas;
    try {
      m = await carregar();
      const empresaId = m.empresas[empresaChave];
      if (!empresaId) return null;
      linhas = await SB.rest('/marcacoes?select=chave,conteudo&empresa_id=eq.' + empresaId + '&data=eq.' + data + '&limit=5000');
    } catch (e) { return null; }
    if (!linhas || linhas.length < marca.total) return null;
    const r = {};
    for (const l of linhas) {
      if (!l.chave || !l.conteudo || typeof l.conteudo !== 'object') return null;
      r[l.chave] = l.conteudo;
    }
    return r;
  }

  async function espelharResultados(empresaChave, resultados) {
    const r = { gravados: 0, erros: [] };
    const c = SB.cfg();
    if (!c || !c.lerConf || !SB.passe() || !resultados) { r.desligado = true; return r; }
    let m;
    try { m = await carregar(); } catch (e) { r.erros.push(e.message); return r; }
    const empresaId = m.empresas[empresaChave];
    if (!empresaId) { r.erros.push('empresa ' + empresaChave + ' nao existe no banco'); return r; }
    const agora = new Date().toISOString(), linhas = [];
    for (const x of resultados) {
      if (!x || !x.conferencia || !x.data || !Array.isArray(x.itens)) continue;
      linhas.push({ conferencia: Number(x.conferencia), empresa_id: empresaId, data: x.data, itens: x.itens, gravado_em: agora });
    }
    marcaResultados(empresaChave, linhas.length);
    if (!linhas.length) return r;
    try {
      await SB.rest('/resultados?on_conflict=conferencia', {
        method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(linhas)
      });
      r.gravados = linhas.length;
    } catch (e) { r.erros.push(e.message); }
    return r;
  }
  const KRES = KEY + '-resultados-espelho';
  const marcaResultados = (empresa, total) => {
    try { localStorage.setItem(KRES, JSON.stringify({ empresa: empresa, total: total, quando: Date.now() })); } catch (e) { /* sem espaco */ }
  };
  /* Resultado guardado nao muda depois de gravado: a copia vale 1 hora. */
  async function lerResultados(empresaChave, ano) {
    const c = SB.cfg();
    if (!c || !c.lerConf || !SB.passe()) return null;
    let marca = null;
    try { marca = JSON.parse(localStorage.getItem(KRES)); } catch (e) { marca = null; }
    if (!marca || marca.empresa !== empresaChave || Date.now() - marca.quando > 3600000) return null;
    let m, linhas;
    try {
      m = await carregar();
      const empresaId = m.empresas[empresaChave];
      if (!empresaId) return null;
      linhas = await SB.rest('/resultados?select=conferencia,data,itens&empresa_id=eq.' + empresaId +
        '&data=gte.' + ano + '-01-01&data=lte.' + ano + '-12-31&limit=5000');
    } catch (e) { return null; }
    if (!linhas || linhas.length < marca.total) return null;
    const r = [];
    for (const l of linhas) {
      if (!l.conferencia || !Array.isArray(l.itens)) return null;
      r.push({ conferencia: Number(l.conferencia), data: l.data, itens: l.itens });
    }
    return r;
  }

  /* A prova das contagens (Etapa 8), aqui para o app e o Tratamento usarem a
     MESMA regra: so le do banco depois de os dois lados baterem, e reprova o
     dia inteiro na primeira diferenca. `doGoogle` e quem sabe pedir ao Google
     em cada pagina. */
  let prova = { empresa: '', data: '', vale: false, quando: 0 };
  const mesmasContagens = (a, b) => {
    const chave = l => [...(l || [])].map(c => JSON.stringify([c.conferencia || '', c.aparelho || '', c.hora || '',
      (c.itens || []).map(i => [i.cod, i.nome, (i.q || []).join('+')].join('~')).join(';')])).sort().join('|');
    return chave(a) === chave(b);
  };
  async function contagensDoDia(empresaChave, data, doGoogle) {
    const c = SB.cfg();
    if (!c || !c.contagem || !SB.passe()) return doGoogle();
    const mesmoDia = prova.empresa === empresaChave && prova.data === data;
    if (mesmoDia && prova.vale && Date.now() - prova.quando < 300000) {
      let doBanco = null;
      try { doBanco = await lerContagens(empresaChave, data); } catch (e) { doBanco = null; }
      if (doBanco) return doBanco;
    }
    const google = await doGoogle();
    if (mesmoDia && !prova.vale && prova.quando) return google;   /* ja reprovou hoje */
    let doBanco = null;
    try { doBanco = await lerContagens(empresaChave, data); } catch (e) { doBanco = null; }
    prova = { empresa: empresaChave, data: data, vale: !!doBanco && mesmasContagens(doBanco, google), quando: Date.now() };
    return google;
  }
  const comoVaiAProva = () => prova;


  /* ---------- as requisicoes (Etapa 10) ----------
     Mesma receita: a lista vem do banco, e criar/gravar continua no Google.
     A fila de digitacao das quantidades NAO foi tocada -- e o unico lugar do
     app com gravacao continua, e o ganho ali seria zero. */
  const KREQ = KEY + '-req-espelho';
  async function espelharRequisicoes(lista) {
    const r = { gravadas: 0, fora: 0, erros: [] };
    const c = SB.cfg();
    if (!c || !c.lerConf || !SB.passe() || !lista) { r.desligado = true; return r; }
    let m;
    try { m = await carregar(); } catch (e) { r.erros.push(e.message); return r; }
    const agora = new Date().toISOString(), linhas = [];
    for (const x of lista) {
      const empresaId = x && m.empresas[x.empresa];
      if (!empresaId || !x.id) { r.fora++; continue; }
      linhas.push({ numero: Number(x.id), empresa_id: empresaId, local: x.local || '',
        grupos: (x.grupos || []).map(g => C.nomeArq(g)), extra: x, espelhada_em: agora });
    }
    if (r.fora) for (const l of linhas) l.espelhada_em = null;
    try { localStorage.setItem(KREQ, JSON.stringify({ total: linhas.length, quando: Date.now(), ok: !r.fora })); } catch (e) { /* sem espaco */ }
    if (!linhas.length) return r;
    try {
      await SB.rest('/requisicoes?on_conflict=numero', {
        method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(linhas)
      });
      r.gravadas = linhas.length;
    } catch (e) { r.erros.push(e.message); }
    return r;
  }
  /* Dez minutos, como os agendamentos: requisicao criada em outro computador
     nao tem sincronismo que avise. */
  async function lerRequisicoes() {
    const c = SB.cfg();
    if (!c || !c.lerConf || !SB.passe()) return null;
    let marca = null;
    try { marca = JSON.parse(localStorage.getItem(KREQ)); } catch (e) { marca = null; }
    if (!marca || !marca.ok || Date.now() - marca.quando > 600000) return null;
    let linhas;
    try { linhas = await SB.rest('/requisicoes?select=numero,extra&espelhada_em=not.is.null&limit=2000'); }
    catch (e) { return null; }
    if (!linhas || linhas.length < marca.total) return null;
    const r = [];
    for (const l of linhas) {
      const x = l.extra;
      if (!x || typeof x !== 'object' || Number(x.id) !== Number(l.numero)) return null;
      r.push(x);
    }
    return r;
  }

  /* ultimas() fica exposto para dar para conferir a regra sem mexer no banco. */
  /* idDeItem fica exposto para o virada.js achar o item do banco com a
     MESMA regra daqui (código primeiro, depois nome), sem copiá-la. */
  window.Banco = { idDeItem: idItem,
    espelhar, espelharLista, espelharGuardados, lerGuardados, comoVeio, marcarGoogle,
    espelharListaPronta, lerLista, comoVeioLista, marcarListaGoogle,
    espelharConferencias, lerConferencias, comoVeioConf, esquecerConf,
    espelharAgendamentos, lerAgendamentos, comoVeioAg,
    gravarContagem, lerContagens, comoVeioContagem, marcarContagemGoogle,
    espelharMarcacoes, lerMarcacoes, espelharResultados, lerResultados,
    espelharRequisicoes, lerRequisicoes,
    contagensDoDia, comoVaiAProva,
    comparar, carregar, ultimas, esquecer: () => { mapas = null; guardadaConf = null; } };
})();
