/* Planilha de faltas do mês: qual arquivo, qual linha e o que gravar (sem tela). */
(function (root) {
  'use strict';
  const K = typeof module !== 'undefined' ? require('./comparar.js') : root.Comparar;
  const limpo = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const exato = s => limpo(s).replace(/[^a-z0-9]/g, '');
  /* Sem a medida (50mL, 55G), sem as palavras que as planilhas costumam omitir e com VINHO igual a V. */
  const curto = s => exato(limpo(s).replace(/\b\d+\s*(ml|g)\b/g, ' ').replace(/\b(de|xarope)\b/g, ' ').replace(/\bvinho\b/g, 'v'));
  /* Filtro da escolha de linha: todas as palavras digitadas, em qualquer ordem. */
  const filtrar = (nomes, texto) => { const p = limpo(texto).split(/\s+/).map(exato).filter(Boolean); return nomes.filter(n => p.every(x => exato(n).includes(x))); };

  const sufixo = empresa => ({ portalab: 'PORTAL_BEACH', portalbeach: 'PORTAL_BEACH', shangrila: 'SHANGRILA' })[exato(empresa)] || '';
  /* O setor do app nem sempre tem o nome do bloco da planilha: no Shangrila, "Bar & Restaurante" vai para "Bar da Piscina". */
  const setorPlanilha = (empresa, local) => sufixo(empresa) === 'SHANGRILA' && exato(local) === 'barrestaurante' ? 'Bar da Piscina' : local;
  const temPlanilha = (empresa, local) => !!sufixo(empresa) && ['bardapiscina', 'cozinha', 'recepcao'].includes(exato(setorPlanilha(empresa, local)));

  /* Planilha única STATUS_MOTEL/DIAMOND_MOTEL: Sistema/Contado/Diferença por dia, Almoxarifado e PDV. */
  const motelSufixo = empresa => ({ statusmotel: 'STATUS_MOTEL', diamondmotel: 'DIAMOND_MOTEL' })[exato(empresa)] || '';
  const ehMotel = empresa => !!motelSufixo(empresa);

  /* O mês vai do dia 29 do anterior ao dia 28: data 'AAAA-MM-DD'. */
  function arquivo(empresa, data) {
    let [a, m, d] = data.split('-').map(Number);
    if (d >= 29 && ++m > 12) { m = 1; a++; }
    return String(m).padStart(2, '0') + '.' + String(a % 100).padStart(2, '0') + '_FALTAS_PDVS_' + sufixo(empresa);
  }

  /* itens: linhas da conferência; linhas: [{l, nome, atual}] da planilha; pares: escolhas já feitas {nome no app: nome na planilha}. */
  function casar(itens, linhas, pares) {
    const gravar = [], semPar = [], fora = [], zerados = [], usadas = new Set(), pendentes = [];
    for (const i of itens) {
      const etapa = K.etapa(i);
      /* Saldo 0 e ninguém contou: não há diferença, vai 0. Com saldo, continua fora: pode ter sido esquecido. */
      if (etapa === 'nao' && i.saldo === 0) { zerados.push(i); pendentes.push(i); continue; }
      if (etapa === 'recontagem' || !['ok', 'falta', 'sobra'].includes(i.tipo)) { fora.push(i.nome); continue; }
      pendentes.push(i);
    }
    const passo = (acha, escolha) => {
      for (let n = pendentes.length - 1; n >= 0; n--) {
        const i = pendentes[n], alvo = acha(i);
        if (!alvo || usadas.has(alvo.l)) continue;
        usadas.add(alvo.l); pendentes.splice(n, 1);
        gravar.push({ l: alvo.l, nome: alvo.nome, item: i.nome, valor: zerados.includes(i) ? 0 : i.dif, atual: alvo.atual, escolha: !!escolha });
      }
    };
    const unica = (lista, f) => { const x = lista.filter(f); return x.length === 1 ? x[0] : null; };
    passo(i => (pares || {})[i.nome] && unica(linhas, r => r.nome === pares[i.nome]), true);
    passo(i => unica(linhas, r => exato(r.nome) === exato(i.nome)));
    /* Sem a medida só vale quando não há dúvida dos dois lados. */
    passo(i => unica(itens, o => curto(o.nome) === curto(i.nome)) && unica(linhas, r => curto(r.nome) === curto(i.nome)));
    /* Zerado que não tem linha na planilha não precisa de escolha. */
    for (const i of pendentes.reverse()) if (!zerados.includes(i)) semPar.push({ item: i.nome, valor: i.dif });
    gravar.sort((a, b) => a.l - b.l);
    return { gravar, semPar, fora, zerados: gravar.filter(g => zerados.some(i => i.nome === g.item)).map(g => g.item), livres: linhas.filter(r => !usadas.has(r.l)).map(r => r.nome),
      trocados: gravar.filter(g => g.atual !== '' && Number(String(g.atual).replace(',', '.')) !== g.valor).length };
  }

  /* A gravação ficou sem resposta: a planilha já tem todos os números enviados? */
  const gravou = (linhas, itens) => itens.every(x => linhas.some(r => r.l === x.l && r.nome === x.nome &&
    String(r.atual).trim() !== '' && Number(String(r.atual).replace(',', '.')) === x.valor));

  const idDoLink = t => { const m = String(t || '').match(/\/d\/([\w-]{20,})/); return m ? m[1] : ''; };
  /* ---------- Almoxarifado (Portal e Shangrila): uma planilha nova por conferência, com o nome 24.12_SHANGRILA_GRUPO.
     O servidor confere esse mesmo formato (gerarPlanilhaAlmox, em Correcoes.gs): mudou aqui, mudar lá. ---------- */
  const PASTAS = ['01_JANEIRO', '02_FEVEREIRO', '03_MARÇO', '04_ABRIL', '05_MAIO', '06_JUNHO', '07_JULHO', '08_AGOSTO', '09_SETEMBRO', '10_OUTUBRO', '11_NOVEMBRO', '12_DEZEMBRO'];
  const ehAlmox = (empresa, local) => !!sufixo(empresa) && exato(local) === 'almoxarifado';
  /* ciclico: a planilha é só dos itens do inventário, e o nome diz isso. */
  function almox(empresa, grupo, data, ciclico) {
    const [mes, ano] = arquivo(empresa, data).split('_')[0].split('.');
    return { ano: 2000 + Number(ano), mes: PASTAS[Number(mes) - 1],
      nome: data.slice(8) + '.' + data.slice(5, 7) + '_' + sufixo(empresa) + '_' + (grupo === 'CEREAIS_DIVERSOS' ? 'CEREAIS_E_DIVERSOS' : grupo) + (ciclico ? '_CICLICO' : '') };
  }
  /* Cód, Produto, Und, Conferência, OMIE, Falta, Sobra, Obs. Sem diferença: 0 em Falta e em Sobra. */
  function linhasAlmox(itens, textoMotivos) {
    const n = v => (typeof v === 'number' ? v : '');
    return itens.map(i => [i.cod, i.nome, i.un, n(i.fisico), n(i.saldo), i.tipo === 'falta' ? i.dif : i.tipo === 'ok' ? 0 : '', i.tipo === 'sobra' ? i.dif : i.tipo === 'ok' ? 0 : '',
      [{ nao_contado: 'Não contado', sem_saldo: 'Sem saldo', conflito: 'Conflito' }[i.tipo], textoMotivos(i.motivos), i.obs].filter(Boolean).join(' · ')]);
  }

  const api = { setorPlanilha, gravou, arquivo, temPlanilha, casar, idDoLink, ehAlmox, almox, linhasAlmox, filtrar, ehMotel, motelAba: motelSufixo };
  if (typeof module !== 'undefined') module.exports = api; else root.Faltas = api;
})(this);
