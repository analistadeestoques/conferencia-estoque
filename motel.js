/* Conferência por apartamento dos motéis: regras, sem tela. */
(function (root) {
  'use strict';
  const C = typeof module !== 'undefined' ? require('./core.js') : root.Core;
  const chave = empresa => C.nomeArq(empresa.nome);
  /* Os apartamentos dos motéis começam no 101. */
  const numero = n => 100 + Number(n);
  /* A Cozinha vem das contagens do setor Cozinha: vale a última de cada aparelho em cada grupo. */
  function cozinhaDe(contagens, data) {
    const ultimas = new Map();
    for (const c of contagens.filter(c => c && c.tipo !== 'motel' && c.data === data && /cozinha/i.test(c.local || '') && Array.isArray(c.itens))
      .sort((a, b) => String(a.hora).localeCompare(String(b.hora)))) ultimas.set([c.aparelho, c.grupo, c.familia].join('|'), c);
    const r = {};
    for (const c of ultimas.values()) for (const i of c.itens) if (i.cod) {
      const k = C.chaveCod(i.cod);
      r[k] = C.arred((r[k] || 0) + (i.q || []).reduce((a, q) => a + q, 0));
    }
    return ultimas.size ? r : null;
  }
  const num = v => typeof v === 'number' ? v : C.numSistema(String(v === undefined ? '' : v).trim());

  /* Planilha de faltas do motel. A fórmula do PDV, "(22*4)+Cozinha", dá os apartamentos e o kit. */
  function lerPlanilha(linhas) {
    const h = linhas.findIndex(l => l.some(c => C.norm(c) === 'cod') && l.some(c => C.norm(c) === 'descricao'));
    if (h < 0) throw new Error('Não achei as colunas “Cod” e “Descrição”.');
    const cab = linhas[h].map(C.norm), col = nome => cab.findIndex(c => c.startsWith(nome));
    const c = { cod: col('cod'), nome: col('descricao'), grupo: col('grupo'), coz: col('cozinha'), pdv: col('pdv') };
    if (c.pdv < 0) throw new Error('Falta a coluna “PDV”.');
    const regra = l => /\(\s*(\d+)\s*\*\s*(\d+)\s*\)/.exec((l.f && l.f[c.pdv]) || '');
    const corpo = linhas.slice(h + 1).filter(l => String(l[c.cod] === undefined ? '' : l[c.cod]).trim() && String(l[c.nome] || '').trim());
    const primeira = corpo.map(regra).find(Boolean);
    if (!primeira) throw new Error('Não achei a fórmula do kit na coluna PDV, como (22*4).');
    const aptos = +primeira[1];
    const itens = corpo.map(l => {
      const m = regra(l);
      let kit = m ? +m[2] : 0;
      /* Fórmula repetida sem texto: o kit sai do próprio resultado. */
      if (!m && l.f && l.f[c.pdv] !== undefined) {
        const k = ((num(l[c.pdv]) || 0) - (num(l[c.coz]) || 0)) / aptos;
        if (Number.isInteger(k) && k > 0) kit = k;
      }
      return { cod: String(l[c.cod]).trim(), nome: String(l[c.nome]).trim(), grupo: String(l[c.grupo] || '').trim(), kit };
    });
    return { titulo: String((linhas[0] || [])[0] || '').trim(), aptos, itens };
  }

  const novaConf = data => ({ data, apt: {}, coz: {}, cozQuando: '' });

  /* Cadastro pelo computador: os produtos são os do setor PDV; entram no kit os dos grupos marcados. */
  const PDV = 'PDV';
  const codigo = it => String(it.cod || it.nome);
  const produtos = grupo => grupo.itens.filter(i => C.localItem(i) === PDV)
    .map(i => ({ cod: codigo(i), nome: i.nome, grupo: grupo.nome }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  /* O que já está gravado. Cadastro antigo (da planilha) não tinha grupos nem quantidades à parte: saem do kit. */
  function cadastro(estado, empresa) {
    const m = estado.motel && estado.motel[chave(empresa)];
    if (!m) return { aptos: '', grupos: [], quant: {} };
    const noKit = m.itens.filter(i => i.kit > 0);
    const quant = Object.assign({}, m.quant || Object.fromEntries(noKit.map(i => [i.cod, i.kit])));
    const nomes = m.grupos || noKit.map(i => i.grupo);
    const grupos = empresa.setores.map(s => s.nome).filter(n => nomes.some(x => C.norm(x) === C.norm(n)));
    return { aptos: m.aptos, grupos, quant };
  }
  /* Grupo desmarcado sai do kit, mas a quantidade fica guardada para quando voltar. */
  function salvarCadastro(estado, empresaId, dados) {
    const empresa = estado.empresas.find(e => e.id === empresaId);
    estado.motel = estado.motel || {};
    const velho = estado.motel[chave(empresa)] || {};
    const quant = {};
    for (const [k, v] of Object.entries(dados.quant)) { const n = Math.round(num(v) || 0); if (n > 0) quant[k] = n; }
    const itens = empresa.setores.flatMap(s => produtos(s))
      .map(p => Object.assign(p, { kit: dados.grupos.includes(p.grupo) ? quant[p.cod] || 0 : 0 }));
    estado.motel[chave(empresa)] = { aptos: dados.aptos, itens, grupos: dados.grupos.slice(), quant, conf: velho.conf || novaConf(''), sismotel: velho.sismotel || {} };
    return { noKit: itens.filter(i => i.kit).length };
  }

  /* Grava o cadastro do motel na empresa e põe os produtos que faltam no Almoxarifado. */
  function aplicarPlanilha(estado, empresaId, p) {
    const empresa = estado.empresas.find(e => e.id === empresaId);
    estado.motel = estado.motel || {};
    const velho = estado.motel[chave(empresa)] || {};
    estado.motel[chave(empresa)] = { aptos: p.aptos, itens: p.itens, conf: velho.conf || novaConf(''), sismotel: velho.sismotel || {} };
    /* Os produtos entram no Almoxarifado, separados pelo grupo da planilha. */
    const tem = new Set(empresa.setores.flatMap(s => s.itens).filter(i => C.localItem(i) === C.ALMOX).map(i => C.chaveCod(i.cod)));
    const desligado = i => (empresa.desligados || []).concat(empresa.excluidos || []).some(d => (d.tudo || C.localItem(d) === C.ALMOX) && C.chaveCod(d.cod) === C.chaveCod(i.cod));
    const novos = p.itens.filter(i => !tem.has(C.chaveCod(i.cod)) && !desligado(i));
    for (const i of novos) {
      const nome = i.grupo || 'Geral';
      let s = empresa.setores.find(x => C.norm(x.nome) === C.norm(nome));
      if (!s) { s = C.novoSetor(nome); empresa.setores.push(s); }
      C.importarCadastro(s, i.cod + '\t' + i.nome + '\tun');
    }
    if (novos.length) {
      empresa.setores = empresa.setores.filter(s => s.itens.length || s.nome !== 'Geral');
      empresa.setores.sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR'));
    }
    return { empresa: empresa.nome, aptos: p.aptos, produtos: p.itens.length, noKit: p.itens.filter(i => i.kit).length, novos: novos.length };
  }

  /* dif: { código: quantidade a mais (+) ou a menos (-) }. Vazio = completo. pulado = não deu para conferir (ocupado). */
  function marcar(motel, conf, apto, dif, quem, quando, pulado) {
    const limpo = {};
    for (const it of motel.itens) {
      const d = Math.max(-it.kit, Math.round(dif[it.cod] || 0));
      if (it.kit && d) limpo[it.cod] = d;
    }
    conf.apt[apto] = pulado ? { dif: {}, quem, quando, pulado: true } : { dif: limpo, quem, quando };
  }
  const marcados = (motel, conf) => Object.keys(conf.apt).filter(n => +n >= 1 && +n <= motel.aptos).length;

  function totais(motel, conf, sismotel) {
    const todos = Object.keys(conf.apt).map(Number).filter(n => n >= 1 && n <= motel.aptos).sort((a, b) => a - b);
    const naoConferidos = todos.filter(n => conf.apt[n].pulado), aptos = todos.filter(n => !conf.apt[n].pulado);
    const porApto = [];
    for (const n of aptos) for (const it of motel.itens) {
      const d = conf.apt[n].dif[it.cod];
      if (d) porApto.push({ apto: n, cod: it.cod, nome: it.nome, dif: d, quem: conf.apt[n].quem });
    }
    const linhas = motel.itens.map(it => {
      const nos = aptos.reduce((a, n) => a + (it.kit ? it.kit + (conf.apt[n].dif[it.cod] || 0) : 0), 0);
      const coz = conf.coz[it.cod] === undefined ? 0 : conf.coz[it.cod];
      const pdv = C.arred(nos + coz);
      const sis = sismotel && sismotel[it.cod] !== undefined ? sismotel[it.cod] : null;
      const dif = sis === null ? null : C.arred(pdv - sis);
      return { cod: it.cod, nome: it.nome, grupo: it.grupo, aptos: nos, coz, pdv, sismotel: sis, dif };
    });
    const quantos = (l, sinal) => l.filter(x => x.dif * sinal > 0).length;
    return { naoConferidos, marcados: aptos.length, pendentes: motel.aptos - aptos.length, incompletos: aptos.filter(n => Object.keys(conf.apt[n].dif).length).length,
      linhas, porApto, faltaAptos: C.arred(porApto.reduce((a, x) => a + (x.dif < 0 ? -x.dif : 0), 0)), faltas: quantos(linhas, -1), sobras: quantos(linhas, 1) };
  }

  /* Envios de um ou mais aparelhos na mesma data: vale o mais recente de cada apartamento. */
  function juntar(envios, data) {
    const r = novaConf(data);
    for (const e of envios) {
      if (!e || e.tipo !== 'motel' || e.data !== data || !e.apt) continue;
      /* Conferido vale mais que "não conferido"; entre iguais, o mais recente. */
      for (const n in e.apt) {
        const a = r.apt[n], b = e.apt[n];
        if (!a || (!!a.pulado !== !!b.pulado ? a.pulado : String(b.quando) >= String(a.quando))) r.apt[n] = b;
      }
      if (e.cozQuando && e.cozQuando >= r.cozQuando) { r.coz = e.coz || {}; r.cozQuando = e.cozQuando; }
    }
    return r;
  }

  function lerSismotel(texto) {
    const r = {}, ruins = [];
    for (const linha of String(texto).split(/\r?\n/)) {
      if (!linha.trim()) continue;
      const m = /^\s*(\S+?)[\t; ]+(-?[\d.,]+)\s*$/.exec(linha), q = m && C.numSistema(m[2]);
      if (!m || q === null) ruins.push(linha.trim()); else r[m[1]] = q;
    }
    return { saldos: r, ruins };
  }

  function planilha(empresaNome, motel, r, data) {
    const dia = data.split('-').reverse().join('/');
    return [
      { nome: 'Resumo', larguras: [10, 28, 16, 13, 10, 10, 10, 10], titulos: [0, 2], linhas: [
        [empresaNome + ' · ' + dia + ' · ' + r.marcados + ' de ' + motel.aptos + ' apartamentos'], [],
        ['Cod', 'Descrição', 'Grupo', 'Apartamentos', 'Cozinha', 'PDV', 'Sismotel', 'Diferença'],
        ...r.linhas.map(l => [l.cod, l.nome, l.grupo, l.aptos, l.coz, l.pdv, l.sismotel === null ? '' : l.sismotel, l.dif === null ? '' : l.dif])] },
      { nome: 'Por apartamento', larguras: [14, 10, 28, 12, 20], titulos: [0], linhas: [
        ['Apartamento', 'Cod', 'Descrição', 'Diferença', 'Conferido por'],
        ...r.porApto.map(p => [numero(p.apto), p.cod, p.nome, p.dif, p.quem])] }
    ];
  }

  /* O que vai para o Drive: sem o Sismotel. */
  function pacote(empresa, motel, conf, meta) {
    const emp = chave(empresa);
    const nome = [meta.data, meta.hora, 'APARTAMENTOS', emp, C.nomeArq(meta.usuario)].join('_');
    const linhas = [['apartamento', 'situacao', 'codigo', 'produto', 'diferenca', 'conferido por']];
    for (let n = 1; n <= motel.aptos; n++) {
      const a = conf.apt[n];
      if (!a) continue;
      const cods = Object.keys(a.dif);
      if (!cods.length) linhas.push([numero(n), a.pulado ? 'Não conferido' : 'Completo', '', '', '', a.quem]);
      for (const c of cods) linhas.push([numero(n), 'Incompleto', c, (motel.itens.find(i => i.cod === c) || {}).nome || '', a.dif[c], a.quem]);
    }
    for (const it of motel.itens) if (conf.coz[it.cod]) linhas.push(['Cozinha', '', it.cod, it.nome, conf.coz[it.cod], meta.usuario]);
    const celula = v => '"' + String(v).replace(/^([=+\-@])(?=\D)/, "'$1").replace(/"/g, '""') + '"';
    return { id: nome, empresa: emp, grupo: 'APARTAMENTOS', ano: meta.data.slice(0, 4), arquivos: [
      { nome: nome + '.csv', conteudo: '﻿' + linhas.map(l => l.map(celula).join(';')).join('\r\n') },
      { nome: nome + '_contagem.json', conteudo: JSON.stringify(Object.assign({ tipo: 'motel', empresa: emp, apt: conf.apt, coz: conf.coz, cozQuando: conf.cozQuando }, meta)) }
    ] };
  }

  /* Conferência do PDV de um motel: o PDV é o que está nos apartamentos (enviados pelo celular) mais o estoque
     que fica fora deles — a Cozinha do dia e o que o celular contou no próprio PDV. Os três se somam, como na
     fórmula da planilha, "(22*4)+Cozinha". Sem apartamentos, nada muda. */
  function somarNoPdv(empresa, m, conf, contagens, casa) {
    if (!m || !conf || !/pdv/i.test(conf.local || '') || C.norm(conf.local) === C.norm(C.ALMOX)) return contagens;
    const envios = contagens.filter(c => c && c.tipo === 'motel' && c.data === conf.data && c.apt);
    if (!envios.length) return contagens;
    const junta = juntar(envios, conf.data), coz = cozinhaDe(contagens, conf.data);
    if (coz) junta.coz = Object.fromEntries(m.itens.map(i => [i.cod, coz[C.chaveCod(i.cod)]]).filter(x => x[1] !== undefined));
    const todos = empresa.setores.flatMap(s => s.itens.map(it => ({ s, it })));
    /* O que o celular contou no próprio PDV desta conferência: vale a última contagem de cada aparelho. */
    const doPdv = c => c && c.tipo !== 'motel' && (c.conferencia ? c.conferencia === conf.id
      : c.data === conf.data && (c.familia || c.grupo) === conf.grupo && (!c.local || c.local === conf.local));
    const ultima = new Map();
    const momento = c => String(c.data || '') + ' ' + String(c.hora || '');
    for (const c of contagens.filter(doPdv).sort((a, b) => momento(a).localeCompare(momento(b)))) ultima.set(c.aparelho, c);
    const noPdv = new Map();
    for (const c of ultima.values()) for (const i of c.itens || []) {
      if (!i.cod || !(i.q || []).length) continue;
      const k = C.chaveCod(i.cod);
      noPdv.set(k, (noPdv.get(k) || []).concat([{ nome: i.nome || '', q: i.q }]));
    }
    /* A soma só responde pelo que sai do apartamento (kit) ou da cozinha. Produto contado direto no
       PDV e fora do kit — as doses do bar, por exemplo — daria 0 na conta: fica com o que foi contado. */
    const noKit = new Set(m.itens.filter(i => i.kit > 0).map(i => C.chaveCod(i.cod)));
    const itens = [], cobertos = new Set(), somados = totais(m, junta, null);
    for (const l of somados.linhas) {
      if (!noKit.has(C.chaveCod(l.cod)) && !l.coz) continue;
      /* Código repetido no cadastro: a diferença do apartamento é gravada pelo código, então não há como
         saber de qual dos produtos ela é. Ficam os dois fora da soma, e a tela Conferência avisa quais são. */
      const mesmos = todos.filter(y => C.chaveCod(y.it.cod) === C.chaveCod(l.cod) && C.localItem(y.it) === conf.local && casa(y.s.nome, conf.grupo));
      if (mesmos.length !== 1) continue;
      const x = mesmos[0];
      const doCod = x.it.cod ? (noPdv.get(C.chaveCod(x.it.cod)) || []) : [];
      /* Sobra de um cadastro antigo com o mesmo código (produto renomeado, cópia que ficou): vale a linha
         com o nome do produto. Sem nenhuma com o nome, valem as que há — é o caso do produto renomeado
         depois da contagem. */
      const comNome = doCod.filter(z => C.norm(z.nome) === C.norm(x.it.nome));
      const bar = comNome.length ? comNome : doCod;
      /* Dois aparelhos contaram o mesmo produto no PDV: somar escondia o desencontro. Fica fora da soma,
         para a tela mostrar "contagens diferentes" e alguém decidir. */
      if (bar.length > 1) continue;
      itens.push({ familia: x.s.nome, cod: x.it.cod || '', nome: x.it.nome, un: x.it.un || '', cat: x.it.cat || '', q: [l.pdv].concat(bar[0] ? bar[0].q : []), obs: '' });
      if (x.it.cod) cobertos.add(C.chaveCod(x.it.cod));
    }
    if (!itens.length) return contagens;
    const soma = { tipo: 'apartamentos', naoConferidos: somados.naoConferidos.map(numero), conferencia: conf.id, empresa: C.nomeArq(empresa.nome), grupo: conf.grupo, local: conf.local, data: conf.data,
      hora: envios.map(e => e.hora || '').sort().pop() || '00:00', aparelho: 'apartamentos+cozinha',
      usuario: [...new Set(envios.map(e => e.usuario).filter(Boolean))].join(', ') || 'Apartamentos', itens };
    /* Da contagem enviada pelo celular sai só o item que já entrou na soma; o resto continua valendo como foi contado. */
    const resto = contagens.map(c => {
      if (!doPdv(c)) return c;
      const fica = (c.itens || []).filter(i => !(i.cod && cobertos.has(C.chaveCod(i.cod))));
      return fica.length ? Object.assign({}, c, { itens: fica }) : null;
    }).filter(Boolean);
    return resto.concat(soma);
  }
  const api = { somarNoPdv, numero, cozinhaDe, chave, produtos, cadastro, salvarCadastro, lerPlanilha, aplicarPlanilha, novaConf, marcar, marcados, totais, juntar, lerSismotel, planilha, pacote };
  if (typeof module !== 'undefined') module.exports = api; else root.Motel = api;
})(this);
