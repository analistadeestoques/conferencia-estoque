/* Regras da Conferência de Estoque (sem tela). */
(function (root) {
  'use strict';
  let seq = 0;
  const novoId = () => Date.now().toString(36) + (seq++).toString(36) + Math.random().toString(36).slice(2, 6);
  const arred = n => Math.round(n * 1000) / 1000;
  const fmt = n => String(arred(n)).replace('.', ',');
  const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  /* "BAR/RESTAURANTE" do Omie é o mesmo setor que "Bar & Restaurante" do app. */
  const chaveLocal = s => norm(s).replace(/\be\b/g, '').replace(/[^a-z0-9]/g, '');
  const chaveCod = c => String(c || '').trim().toLowerCase().replace(/^0+(?=.)/, '');

  /* Sistema de gestão da empresa: os motéis usam o Sismotel; as demais, o OMIE. */
  const sistemaDe = nome => /motel/i.test(String(nome || '')) ? 'Sismotel' : 'OMIE';

  const novoSetor = nome => ({ id: novoId(), nome, itens: [], cont: {}, sys: {}, obs: {}, resp: '', data: '', cego: false });
  const novaEmpresa = (nome, setores) => ({ id: novoId(), nome, setores: setores.map(novoSetor) });
  const ORDEM = ['Portal A&B', 'Portal Beach', 'Shangrila', 'Status Motel', 'Diamond Motel'];
  /* Setor = onde o estoque está (Cozinha, Bar, PDV). Almoxarifado é o padrão de toda empresa.
     Grupo (família) é a lista interna "setores" de cada empresa. */
  const ALMOX = 'Almoxarifado';
  function estadoInicial() {
    const cozinha = ['Cereais diversos', 'Frios e embutidos', 'Proteínas', 'Uso e consumo', 'Limpeza'];
    const motel = () => Object.assign(novaEmpresa('', ['Geral']), { locais: ['PDV'] });
    const comNome = nome => Object.assign(motel(), { nome });
    const empresas = [novaEmpresa('Portal A&B', ['Geral']), novaEmpresa('Portal Beach', cozinha), novaEmpresa('Shangrila', cozinha),
      comNome('Status Motel'), comNome('Diamond Motel')];
    return { app: 'conferencia-estoque', v: 1, empresasSeparadas: true, empresas, sel: { emp: empresas[0].id, set: empresas[0].setores[0].id } };
  }

  /* Leva um item, com contagem, saldo e observação, para o setor de mesmo nome em outra empresa. */
  function colocar(destino, origem, it) {
    let d = destino.setores.find(s => s.nome === origem.nome);
    if (!d) { d = Object.assign(novoSetor(origem.nome), { resp: origem.resp, data: origem.data, cego: origem.cego }); destino.setores.push(d); }
    d.itens.push(it);
    for (const k of ['cont', 'sys', 'obs']) if (origem[k][it.id] !== undefined) d[k][it.id] = origem[k][it.id];
  }
  const porNomeSetor = (x, y) => x.nome.localeCompare(y.nome, 'pt-BR');
  /* Setores que só tinham itens de outra empresa somem; toda empresa fica com ao menos um. */
  function arrumar(e) {
    if (e.setores.some(s => s.itens.length)) e.setores = e.setores.filter(s => s.itens.length).sort(porNomeSetor);
    if (!e.setores.length) e.setores = [novoSetor('Geral')];
  }

  /* Atualiza dados antigos: "Portal Beach" vira Portal Beach + Portal A&B; "Motéis" vira os dois motéis. */
  function separarEmpresas(estado) {
    if (estado.empresasSeparadas) return false;
    const achar = n => estado.empresas.find(e => e.nome === n);
    const pb = achar('Portal Beach');
    let ab = achar('Portal A&B');
    if (!ab) { ab = novaEmpresa('Portal A&B', []); estado.empresas.push(ab); }
    if (pb) {
      for (const s of [...pb.setores]) {
        const sai = s.itens.filter(i => (i.cat || '').startsWith('A&B - '));
        if (!sai.length) continue;
        sai.forEach(it => colocar(ab, s, it));
        const ids = new Set(sai.map(i => i.id));
        s.itens = s.itens.filter(i => !ids.has(i.id));
        for (const k of ['cont', 'sys', 'obs']) ids.forEach(id => delete s[k][id]);
        if (!s.itens.length) pb.setores = pb.setores.filter(x => x !== s);
      }
      arrumar(pb);
    }
    arrumar(ab);
    const moteis = achar('Motéis');
    if (moteis && !moteis.setores.some(s => s.itens.length)) estado.empresas = estado.empresas.filter(e => e !== moteis);
    for (const n of ['Status Motel', 'Diamond Motel']) if (!achar(n)) estado.empresas.push(Object.assign(novaEmpresa(n, ['Geral']), { locais: ['PDV'] }));
    const pos = e => { const i = ORDEM.indexOf(e.nome); return i < 0 ? ORDEM.length : i; };
    estado.empresas.sort((x, y) => pos(x) - pos(y));
    estado.empresasSeparadas = true;
    return true;
  }

  /* A exportação do Portal traz Hotel e A&B juntos: junta as duas, importa e separa de novo. */
  function importarExcel(estado, empresaId, linhasPlan) {
    const atual = estado.empresas.find(e => e.id === empresaId);
    const pb = estado.empresas.find(e => e.nome === 'Portal Beach'), ab = estado.empresas.find(e => e.nome === 'Portal A&B');
    const doPortal = lerPosicao(linhasPlan).some(r => /^(Hotel|A&B) - /.test(r.cat));
    if (!pb || !ab || !(doPortal || atual === pb || atual === ab)) {
      /* Fora do Portal, a planilha é da empresa aberta e o setor é o local de estoque. */
      const propria = !doPortal && !/^Portal /.test(atual.nome);
      return Object.assign(importarPosicao(atual, linhasPlan, propria), { destino: atual.nome, propria });
    }

    const junta = { nome: 'Portal', setores: [], desligados: [pb, ab].flatMap(e => e.desligados || []), ajustes: [pb, ab].flatMap(e => e.ajustes || []), excluidos: [pb, ab].flatMap(e => e.excluidos || []) }, eraAB = new Set();
    for (const e of [pb, ab]) for (const s of e.setores) for (const it of s.itens) { colocar(junta, s, it); if (e === ab) eraAB.add(it.id); }
    const r = importarPosicao(junta, linhasPlan);
    const novoPB = { setores: [] }, novoAB = { setores: [] };
    for (const s of junta.setores) for (const it of s.itens) {
      const paraAB = (it.cat || '').startsWith('A&B - ') || (!(it.cat || '').startsWith('Hotel - ') && eraAB.has(it.id));
      colocar(paraAB ? novoAB : novoPB, s, it);
    }
    for (const [e, novo] of [[pb, novoPB], [ab, novoAB]]) {
      for (const s of novo.setores) {
        const velho = e.setores.find(x => x.nome === s.nome);
        Object.assign(s, velho ? { id: velho.id, resp: velho.resp, data: velho.data, cego: velho.cego } : { resp: '', data: '', cego: false });
      }
      e.setores = novo.setores;
      arrumar(e);
    }
    return Object.assign(r, { destino: 'Portal Beach e Portal A&B' });
  }

  /* Saldo vindo do sistema/planilha: "1.500" é mil e quinhentos. */
  function numSistema(s) {
    s = String(s == null ? '' : s).replace(/\s/g, '');
    if (!s) return null;
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    return /^-?(\d+(\.\d*)?|\.\d+)$/.test(s) ? Number(s) : null;
  }
  /* Digitação no tablet: ponto ou vírgula são decimais; vários valores separados por espaço, + ou ; */
  function numsContagem(s) {
    const p = String(s).trim().split(/[\s+;]+/).filter(Boolean).map(x => x.replace(',', '.'));
    if (!p.length || !p.every(x => /^(\d+(\.\d*)?|\.\d+)$/.test(x))) return null;
    return p.map(Number);
  }

  /* "1.500" digitado na contagem: pode ser mil e quinhentos ou um e meio. Devolve os trechos em dúvida. */
  const duvidaMilhar = s => String(s).trim().split(/[\s+;]+/).filter(x => /^[1-9]\d{0,2}\.\d{3}$/.test(x));

  /* Colagem do Excel (tab) ou CSV com ponto e vírgula, com aspas. */
  function linhas(texto) {
    texto = String(texto || '').replace(/^\ufeff/, '');
    const sep = texto.includes('\t') ? '\t' : ';';
    const out = [];
    let lin = [], cel = '', aspas = false;
    for (let i = 0; i < texto.length; i++) {
      const c = texto[i];
      if (aspas) {
        if (c === '"' && texto[i + 1] === '"') { cel += '"'; i++; }
        else if (c === '"') aspas = false;
        else cel += c;
      } else if (c === '"' && cel === '') aspas = true;
      else if (c === sep) { lin.push(cel.trim()); cel = ''; }
      else if (c === '\n') { lin.push(cel.trim()); out.push(lin); lin = []; cel = ''; }
      else if (c !== '\r') cel += c;
    }
    lin.push(cel.trim()); out.push(lin);
    return out.filter(l => l.some(x => x !== ''));
  }
  const TITULO = /^(cod(igo)?\.?( interno| produto| do produto)?|item|produto|descricao|nome|saldo( sistema| atual)?|quantidade|qtde?\.?|unidade|un\.?|und\.?|categoria|grupo)$/;
  /* Também vale quando só a primeira coluna é título ("Cod | Uso e consumo"). */
  const ehCabecalho = l => (l.filter(c => TITULO.test(norm(c))).length >= Math.min(2, l.length) || (l.length > 1 && TITULO.test(norm(l[0])))) && !l.some(c => numSistema(c) !== null);

  function achar(setor, cod, nome) {
    if (cod) { const k = chaveCod(cod); const i = setor.itens.find(x => x.cod && chaveCod(x.cod) === k); if (i) return i; }
    if (nome) { const n = norm(nome); return setor.itens.find(x => norm(x.nome) === n && (!cod || !x.cod)); }
  }
  const apagarDados = (setor, id) => { delete setor.cont[id]; delete setor.sys[id]; delete setor.obs[id]; };

  /* Itens que o administrador desligou ou editou: valem também nas próximas importações. */
  const igualCod = (a, b) => a.cod && b.cod ? chaveCod(a.cod) === chaveCod(b.cod) : norm(a.nome) === norm(b.nome);
  /* Sem local de estoque, o mesmo produto em setores diferentes são cadastros diferentes. */
  const mesmoItem = (a, b) => (a.cat || '') === (b.cat || '') && (!!a.cat || a.setor === b.setor) && igualCod(a, b);
  const retrato = (s, i) => ({ cod: i.cod || '', nome: i.nome, un: i.un || '', cat: i.cat || '', setor: s.nome });
  function procurar(empresa, id) {
    for (const s of empresa.setores) { const it = s.itens.find(i => i.id === id); if (it) return { s, it }; }
    throw new Error('Item não encontrado.');
  }
  const setorDe = (empresa, nome) => {
    let s = empresa.setores.find(x => x.nome === nome);
    if (!s) { s = novoSetor(nome); empresa.setores.push(s); }
    return s;
  };
  function desligarItem(empresa, id) {
    const { s, it } = procurar(empresa, id);
    const d = retrato(s, it);
    empresa.desligados = (empresa.desligados || []).concat(d);
    s.itens = s.itens.filter(i => i !== it);
    apagarDados(s, id);
  }
  function reativarItem(empresa, indice) {
    const d = (empresa.desligados || [])[indice];
    if (!d) return;
    empresa.desligados.splice(indice, 1);
    const s = setorDe(empresa, d.setor);
    if (s.itens.some(i => mesmoItem(retrato(s, i), d))) return;
    const it = { id: novoId(), cod: d.cod, nome: d.nome, un: d.un, cat: d.cat };
    s.itens.push(it);
  }
  /* Excluídos não voltam na importação. "tudo" = o produto saiu da empresa, em qualquer local. */
  const dono = cat => (cat || '').split(' - ')[0];
  const mesmoProduto = (a, b) => igualCod(a, b) && norm(a.nome) === norm(b.nome);
  const bloqueia = (d, r) => d.tudo ? mesmoProduto(d, r) && (!d.cat || !r.cat || dono(d.cat) === dono(r.cat)) : mesmoItem(d, r);
  function excluirItem(empresa, id) {
    const { s, it } = procurar(empresa, id);
    empresa.excluidos = (empresa.excluidos || []).concat(retrato(s, it));
    s.itens = s.itens.filter(i => i !== it);
    apagarDados(s, id);
  }
  function excluirDesligado(empresa, d) {
    if (!(empresa.desligados || []).includes(d)) return;
    empresa.desligados = empresa.desligados.filter(x => x !== d);
    empresa.excluidos = (empresa.excluidos || []).concat(d);
  }
  /* Tira o grupo só deste setor. Com manter, o grupo continua lá, vazio. */
  function excluirGrupoNoLocal(empresa, grupo, local, manter) {
    const lista = grupo.itens.filter(i => localItem(i) === local);
    manterLocal(empresa, local);
    lista.forEach(it => excluirItem(empresa, it.id));
    if (!manter) (empresa.desligados || []).filter(d => d.setor === grupo.nome && localItem(d) === local).forEach(d => excluirDesligado(empresa, d));
    vincular(empresa, local, grupo.nome, !!manter);
    /* Some da empresa só quando não resta em setor nenhum. */
    const usado = grupo.itens.length || Object.values(empresa.vinculos || {}).some(g => g.includes(grupo.nome)) || (empresa.desligados || []).some(d => d.setor === grupo.nome);
    if (!manter && !usado && empresa.setores.length > 1) empresa.setores = empresa.setores.filter(s => s !== grupo);
    return lista.length;
  }
  /* Passa os itens marcados para outro grupo, com contagem, saldo e observação. */
  function moverParaGrupo(empresa, ids, destino) {
    const conflitos = [];
    let movidos = 0;
    for (const id of ids) {
      const { s, it } = procurar(empresa, id);
      if (s.nome === destino) continue;
      try { editarItem(empresa, id, { setor: destino }); movidos++; }
      catch (e) { conflitos.push(it.nome); }
    }
    return { movidos, conflitos };
  }
  /* Setores em que o item aparece: cria a cópia nos marcados e tira dos desmarcados (com saldo e contagem do setor tirado). */
  function controlarEm(empresa, id, locais) {
    if (!locais.length) throw new Error('Marque pelo menos um setor.');
    const { s, it } = procurar(empresa, id), p = retrato(s, it), r = { adicionados: [], removidos: [] };
    const modelo = { cod: it.cod || '', nome: it.nome, un: it.un || '' };
    for (const l of locaisDe(empresa)) {
      const achados = empresa.setores.flatMap(x => x.itens.filter(i => localItem(i) === l && mesmoProduto(retrato(x, i), p)));
      if (locais.includes(l)) {
        if (achados.length || (empresa.desligados || []).some(d => localItem(d) === l && mesmoProduto(d, p))) continue;
        s.itens.push(Object.assign({ id: novoId(), cat: catPara(empresa, l) }, modelo)); r.adicionados.push(l);
      } else for (const i of achados) { desligarItem(empresa, i.id); r.removidos.push(l); }
    }
    return r;
  }

  /* Copia os itens para outro setor, no mesmo grupo. Saldo e contagem não vão: a cópia começa zerada. */
  function copiarParaSetor(empresa, ids, local) {
    const r = { copiados: 0, conflitos: [] };
    for (const id of ids) {
      const { s, it } = procurar(empresa, id), p = retrato(s, it);
      const existe = empresa.setores.some(x => x.itens.some(i => localItem(i) === local && mesmoProduto(retrato(x, i), p)))
        || (empresa.desligados || []).some(d => localItem(d) === local && mesmoProduto(d, p));
      if (localItem(it) === local || existe) { r.conflitos.push(it.nome); continue; }
      s.itens.push({ id: novoId(), cod: it.cod || '', nome: it.nome, un: it.un || '', cat: catPara(empresa, local) });
      r.copiados++;
    }
    return r;
  }
  /* Locais em que o produto aparece na empresa, contando os desativados. */
  function locaisDoProduto(empresa, id) {
    const { s, it } = procurar(empresa, id), p = retrato(s, it);
    const todos = empresa.setores.flatMap(x => x.itens.map(i => retrato(x, i))).concat(empresa.desligados || []);
    return [...new Set(todos.filter(x => mesmoProduto(x, p)).map(localItem))];
  }
  function excluirProduto(empresa, id) {
    const { s, it } = procurar(empresa, id), p = retrato(s, it);
    for (const x of empresa.setores) for (const i of x.itens.filter(i => mesmoProduto(retrato(x, i), p))) excluirItem(empresa, i.id);
    for (const d of (empresa.desligados || []).filter(d => mesmoProduto(d, p))) excluirDesligado(empresa, d);
    /* Um registro só, para a empresa toda. */
    empresa.excluidos = empresa.excluidos.filter(d => !mesmoProduto(d, p)).concat(Object.assign({}, p, { tudo: true }));
  }

  const CAMPOS = ['cod', 'nome', 'un', 'cat', 'setor'];
  const iguais = (a, b) => CAMPOS.every(k => a[k] === b[k]);
  function editarItem(empresa, id, dados) {
    const { s, it } = procurar(empresa, id);
    const antes = retrato(s, it), depois = {};
    for (const k of CAMPOS) depois[k] = String(dados[k] === undefined ? antes[k] : dados[k]).trim();
    if (!depois.nome) throw new Error('Informe o nome do item.');
    if (!depois.setor) depois.setor = antes.setor;
    for (const x of empresa.setores) for (const i of x.itens) if (i !== it && mesmoItem(retrato(x, i), depois)) {
      throw new Error('Já existe “' + i.nome + '” com esse ' + (depois.cod ? 'código' : 'nome') + ' nesse local.');
    }
    if (iguais(antes, depois)) return;
    /* Guarda o cadastro do sistema ("de") para a importação reconhecer o item editado. */
    const ajustes = empresa.ajustes || [];
    const k = ajustes.findIndex(a => iguais(a.para, antes));
    const de = k < 0 ? antes : ajustes[k].de;
    if (k >= 0) ajustes.splice(k, 1);
    if (!iguais(de, depois)) ajustes.push({ de, para: depois });
    empresa.ajustes = ajustes;
    Object.assign(it, { cod: depois.cod, nome: depois.nome, un: depois.un, cat: depois.cat });
    if (depois.setor !== s.nome) {
      const d = setorDe(empresa, depois.setor);
      for (const c of ['cont', 'sys', 'obs']) if (s[c][id] !== undefined) d[c][id] = s[c][id];
      apagarDados(s, id);
      s.itens = s.itens.filter(i => i !== it);
      d.itens.push(it);
    }
  }

  /* Edita o produto em TODOS os setores em que ele está e acerta os setores marcados. Mudando só um deles, a cópia do
     outro setor ficava com o nome antigo e nascia uma segunda (24/12/2026). Dose e garrafa do motel têm o mesmo código e
     nomes diferentes: são produtos separados e uma não mexe na outra. */
  function editarProduto(empresa, id, dados, locais) {
    const fazer = e => {
      const { s, it } = procurar(e, id), p = retrato(s, it), muda = {};
      for (const k of ['cod', 'nome', 'un', 'setor']) if (dados[k] !== undefined && String(dados[k]).trim() !== p[k]) muda[k] = dados[k];
      const ids = e.setores.flatMap(x => x.itens.filter(i => mesmoProduto(retrato(x, i), p)).map(i => i.id));
      for (const i of ids) editarItem(e, i, muda);
      return controlarEm(e, id, locais);
    };
    fazer(JSON.parse(JSON.stringify(empresa))); /* recusado em um setor: nada muda em nenhum */
    return fazer(empresa);
  }

  /* Colunas: Código | Item | Unidade | Categoria. Uma coluna só = nome do item. */
  function importarCadastro(setor, texto, opc = {}) {
    /* Com setor escolhido, só os itens dele são procurados ou removidos. */
    const doLocal = i => !opc.local || localItem(i) === opc.local;
    const ls = linhasCadastro(texto);
    const vistos = new Set();
    let novos = 0, atualizados = 0;
    const ignorados = [];
    for (const l of ls) {
      const [cod, nome, terceira, coluna] = l.length === 1 ? ['', l[0]] : l;
      /* Linha copiada do Omie traz a quantidade nesta posição: número não é unidade. */
      const un = numSistema(terceira) === null ? String(terceira || '').toUpperCase() : '';
      /* Com setor escolhido na tela, é ele que vale, não a 4ª coluna da lista. */
      const cat = opc.local ? '' : coluna;
      if (!nome) { ignorados.push(l.join(' | ')); continue; }
      let it = achar({ itens: setor.itens.filter(doLocal) }, cod, nome);
      if (!it && (opc.desligados || []).some(d => (opc.local ? localItem(d) === opc.local : cat || opc.cat ? d.cat === (cat || opc.cat) : d.setor === setor.nome) && igualCod(d, { cod, nome }))) {
        ignorados.push(l.join(' | ') + ' (item desligado)'); continue;
      }
      /* Colar o item de novo desfaz a exclusão dele. */
      if (opc.excluidos) for (let k = opc.excluidos.length - 1; k >= 0; k--) {
        const d = opc.excluidos[k];
        const onde = cat || opc.cat;
        const aqui = d.tudo || (opc.local ? localItem(d) === opc.local : onde ? d.cat === onde : d.setor === setor.nome);
        if (aqui && igualCod(d, { cod, nome })) opc.excluidos.splice(k, 1);
      }
      if (it && vistos.has(it.id)) { ignorados.push(l.join(' | ') + ' (repetido)'); continue; }
      if (it) atualizados++;
      else { it = { id: novoId(), cod: '', nome: '', un: '', cat: '' }; setor.itens.push(it); novos++; }
      it.nome = nome; if (cod) it.cod = cod; if (un) it.un = un; else if (numSistema(it.un) !== null) it.un = ''; if (cat) it.cat = cat; else if (!it.cat && opc.cat) it.cat = opc.cat;
      vistos.add(it.id);
    }
    let removidos = 0;
    if (opc.removerAusentes && vistos.size) {
      setor.itens = setor.itens.filter(i => { if (vistos.has(i.id) || !doLocal(i)) return true; apagarDados(setor, i.id); removidos++; return false; });
    }
    return { novos, atualizados, removidos, ignorados };
  }

  /* Linhas coladas já sem o título. Aceita também a lista de linhas já separadas. */
  function linhasCadastro(texto) {
    if (Array.isArray(texto)) return texto;
    const ls = linhas(texto);
    return ls.length && ehCabecalho(ls[0]) ? ls.slice(1) : ls;
  }
  /* Prévia do Colar itens: o que a gravação vai fazer com cada linha, com a mesma procura dela.
     "outro" = não está no grupo escolhido, mas o nome ou o código já está em outro grupo deste setor. */
  function previaCadastro(empresa, setor, local, texto) {
    const doLocal = i => localItem(i) === local;
    const itens = setor.itens.filter(doLocal).map(i => Object.assign({}, i)), vistos = new Set();
    return linhasCadastro(texto).map(l => {
      const [cod, nome, terceira] = l.length === 1 ? ['', l[0]] : l;
      const x = { l, cod: cod || '', nome: nome || '', un: numSistema(terceira) === null ? terceira || '' : '' };
      const diz = (estado, mais) => Object.assign(x, { estado }, mais);
      if (!nome) return diz('invalido');
      let it = achar({ itens }, cod, nome);
      if (it) {
        /* de = a linha que criaria o item; se ela for recusada, a repetida também não entra. */
        if (vistos.has(it.id)) return diz('repetido', { de: it.origem });
        it.nome = nome; if (cod) it.cod = cod; vistos.add(it.id);
        return diz('existe');
      }
      if ((empresa.desligados || []).some(d => localItem(d) === local && igualCod(d, { cod, nome }))) return diz('desligado');
      it = { id: 'previa' + itens.length, cod: cod || '', nome, origem: x }; itens.push(it); vistos.add(it.id);
      const n = norm(nome), k = cod ? chaveCod(cod) : '';
      for (const s of empresa.setores) {
        const outro = s.id !== setor.id && s.itens.find(i => doLocal(i) && (norm(i.nome) === n || (k && i.cod && chaveCod(i.cod) === k)));
        if (outro) return diz('outro', { grupo: s.nome, outro: outro.nome });
      }
      return diz('novo');
    });
  }

  /* Primeira coluna = código (ou nome); última coluna = saldo. Substitui o saldo anterior. */
  /* De qual coluna sai o saldo. Linhas copiadas do Omie têm "R$ custo" logo depois da quantidade,
     e depois dele o local de estoque e a família. */
  function saldoDaLinha(l, coluna) {
    const custo = l.findIndex(c => /^\s*-?\s*R\$/.test(c));
    const local = custo > 1 ? (l[custo + 1] || '').trim() : '';
    let i = coluna;
    /* Sem coluna indicada, a quantidade é a última célula PREENCHIDA: relatórios como o do
       Sismotel terminam a linha com ";", e a célula vazia depois dele passava por "sem quantidade". */
    let ultima = l.length - 1;
    while (ultima > 0 && !String(l[ultima] || '').trim()) ultima--;
    if (!(i > 0)) i = custo > 1 ? custo - 1 : ultima;
    return { q: l.length > 1 && i < l.length ? numSistema(l[i]) : null, local };
  }
  /* Títulos da coluna do saldo. "Saldo total" fica de fora: em alguns relatórios é valor em dinheiro. */
  const TIT_SALDO = /^((quantidade|qtde?\.?|saldo)( (atual|disponivel|fisico|sistema|em estoque))?|estoque atual)$/;
  const TIT_LOCAL = /^local( de estoque)?$/;
  const numUnid = c => { const m = /^\s*(-?[\d.,]+)\s*(un|und|unid|kg|g|l|lt|ml|cx|pc|pct|ds|gf|fd)\.?\s*$/i.exec(String(c || '')); return m ? numSistema(m[1]) : null; };
  /* Texto colado → [{ l, q, local }], sem as linhas de título. A tabela do e-mail do OMIE traz o saldo no meio
     (Código, Descrição, Und, Saldo, Local, Família): com título vale a coluna dele; sem título, o único número da linha
     depois do nome. Com dois números e sem título não adivinha: q fica null. locais = setores da empresa. */
  function lerColado(texto, locais) {
    const ls = linhas(texto), out = [], temTitulo = ls.some(ehCabecalho), daCasa = new Set((locais || []).map(chaveLocal));
    let cab = null, colSaldo = -1, colLocal = -1;
    for (const l of ls) {
      if (ehCabecalho(l)) {
        const t = l.map(norm);
        cab = l; colSaldo = t.findIndex(c => TIT_SALDO.test(c)); colLocal = t.findIndex(c => TIT_LOCAL.test(c));
        continue;
      }
      if (temTitulo && !cab && l.filter(Boolean).length === 1) continue; /* texto antes da tabela */
      const alinhada = cab && l.length === cab.length, x = saldoDaLinha(l, cab ? colSaldo : -1);
      let { q, local } = x;
      if (q === null && l.length > 1 && !(alinhada && colSaldo > 0)) {
        const resto = l.slice(nomeDaLinha(l) ? 2 : 1), nums = ler => resto.map(ler).filter(v => v !== null);
        let n = nums(numSistema);
        if (!n.length) n = nums(numUnid);
        if (n.length === 1) q = n[0];
      }
      if (alinhada && colLocal > 0) local = (l[colLocal] || '').trim();
      else if (!local) local = l.slice(2).find(c => c && daCasa.has(chaveLocal(c))) || '';
      out.push({ l, q, local });
    }
    return out;
  }

  /* ---- Saldo colado: casa pelo NOME; o código é só uma pista ---- */
  const FRACAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'a', 'o', 'mineral', 'un', 'und', 'unid', 'unidade']);
  const MEDIDA = /(\d+(?:[.,]\d+)?)\s*(ml|cl|lts?|l|litros?|kg|gr?)(?![a-z])/g;
  function fichaNome(t) {
    let s = ' ' + norm(t).replace(/\bs\/\s*/g, 'sem ').replace(/\bc\/\s*/g, 'com ') + ' ';
    const tam = new Set();
    s = s.replace(MEDIDA, (_, n, u) => {
      const v = parseFloat(n.replace(',', '.'));
      tam.add(/^(l|lts?|litros?)$/.test(u) ? Math.round(v * 1000) + 'ml' : u === 'cl' ? Math.round(v * 10) + 'ml' : u === 'kg' ? Math.round(v * 1000) + 'g' : u === 'ml' ? Math.round(v) + 'ml' : Math.round(v) + 'g');
      return ' ';
    });
    const toks = s.replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean), cont = [], qual = new Set();
    for (let i = 0; i < toks.length; i++) {
      const w = toks[i];
      if ((w === 'sem' || w === 'com') && toks[i + 1]) { qual.add(w + ':' + toks[i + 1]); i++; }
      else if (w === 'zero' || w === 'light' || w === 'diet') qual.add(w);
      else if (!FRACAS.has(w)) cont.push(w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w);
    }
    return { cont, qual, tam };
  }
  /* 0 a 1: quanto dois nomes de produto se parecem. "sem gás" x "com gás", "zero" e tamanhos diferentes zeram. */
  function parecido(a, b) {
    if (norm(a) === norm(b)) return 1;
    const x = fichaNome(a), y = fichaNome(b);
    for (const q of x.qual) { if (/^(zero|light|diet)$/.test(q) && !y.qual.has(q)) return 0; const [k, v] = q.split(':'); if (v && y.qual.has((k === 'sem' ? 'com' : 'sem') + ':' + v)) return 0; }
    for (const q of y.qual) if (/^(zero|light|diet)$/.test(q) && !x.qual.has(q)) return 0;
    if (x.tam.size && y.tam.size && ![...x.tam].some(t => y.tam.has(t))) return 0;
    if (!x.cont.length || !y.cont.length) return 0;
    const usados = new Set(); let inter = 0;
    for (const w of x.cont) {
      const j = y.cont.findIndex((v, k) => !usados.has(k) && (v === w || (Math.min(v.length, w.length) >= 4 && (v.startsWith(w) || w.startsWith(v)))));
      if (j >= 0) { usados.add(j); inter++; }
    }
    let p = 2 * inter / (x.cont.length + y.cont.length);
    p -= 0.25 * [...x.qual].filter(q => !y.qual.has(q)).length + 0.25 * [...y.qual].filter(q => !x.qual.has(q)).length;
    if ((x.tam.size === 0) !== (y.tam.size === 0)) p -= 0.15;
    return Math.max(0, Math.round(p * 100) / 100);
  }
  /* O nome vem logo depois do código; sem nome, só vale o código (ou o nome na primeira coluna). */
  function nomeDaLinha(l) {
    const c = (l[1] || '').trim();
    return c && numSistema(c) === null && !/^\s*-?\s*R\$/.test(c) ? c : '';
  }
  /* cands = [{ it, … }]. Devolve { estado: pronto | confirmar | novo | repetido, achado, candidatos }. */
  function casarSaldo(cands, l) {
    const cod = (l[0] || '').trim(), nome = nomeDaLinha(l);
    const porCod = cod ? cands.filter(y => y.it.cod && chaveCod(y.it.cod) === chaveCod(cod)) : [];
    if (!nome) {
      if (porCod.length === 1) return { estado: 'pronto', achado: porCod[0], candidatos: [] };
      if (porCod.length > 1) return { estado: 'repetido', achado: null, candidatos: porCod };
      const igual = cands.filter(y => norm(y.it.nome) === norm(l[0]));
      return igual.length === 1 ? { estado: 'pronto', achado: igual[0], candidatos: [] } : { estado: igual.length ? 'confirmar' : 'novo', achado: null, candidatos: igual };
    }
    const ordem = cands.map(y => ({ y, p: parecido(nome, y.it.nome) })).filter(r => r.p > 0).sort((a, b) => b.p - a.p);
    const codOk = porCod.length === 1 ? porCod[0] : null, topo = ordem[0];
    const lista = ordem.slice(0, 5).map(r => r.y);
    if (codOk && !lista.includes(codOk)) lista.push(codOk);
    if (!topo || topo.p < 0.5) return codOk ? { estado: 'confirmar', achado: null, candidatos: lista } : { estado: ordem.length ? 'confirmar' : 'novo', achado: null, candidatos: lista };
    const unico = !ordem[1] || topo.p - ordem[1].p >= 0.1;
    if (unico && topo.p === 1 && (!codOk || codOk === topo.y)) return { estado: 'pronto', achado: topo.y, candidatos: [] };
    if (unico && topo.p >= 0.8 && codOk === topo.y) return { estado: 'pronto', achado: topo.y, candidatos: [] };
    return { estado: 'confirmar', achado: null, candidatos: lista };
  }
  /* Grava o saldo de pares { id, q } nos itens deste local do grupo; substitui o saldo anterior dos itens do local. */
  function gravarSaldoPares(setor, local, pares) {
    const itens = setor.itens.filter(i => !local || localItem(i) === local), meus = new Set(itens.map(i => i.id)), sys = {};
    for (const p of pares) if (meus.has(p.id)) sys[p.id] = p.id in sys ? arred(sys[p.id] + p.q) : p.q;
    if (Object.keys(sys).length) setor.sys = Object.assign(Object.fromEntries(Object.entries(setor.sys).filter(([id]) => !meus.has(id))), sys);
    return Object.keys(sys).length;
  }
  function importarSaldo(setor, texto, local, locais) {
    const itens = setor.itens.filter(i => !local || localItem(i) === local);
    const sys = {}, naoEncontrados = [], invalidos = [], somados = [];
    for (const { l, q, local: daLinha } of lerColado(texto, locais)) {
      if (q === null) { invalidos.push(l.join(' | ')); continue; }
      if (local && daLinha && chaveLocal(daLinha) !== chaveLocal(local)) { naoEncontrados.push(l.join(' | ') + ' (é do setor ' + daLinha + ')'); continue; }
      const r = casarSaldo(itens.map(it => ({ it })), l);
      if (r.estado === 'repetido') { naoEncontrados.push(l.join(' | ') + ' (código repetido no setor: use Importar Excel do sistema)'); continue; }
      if (r.estado === 'confirmar') { naoEncontrados.push(l.join(' | ') + ' (nome em dúvida: use a tela Informar saldo no computador)'); continue; }
      const it = r.achado && r.achado.it;
      if (!it) { naoEncontrados.push(l.join(' | ')); continue; }
      if (it.id in sys) { somados.push(it.nome); sys[it.id] = arred(sys[it.id] + q); }
      else sys[it.id] = q;
    }
    const casados = Object.keys(sys).length;
    if (casados) {
      /* Substitui o saldo só do que foi tratado agora. */
      const meus = new Set(itens.map(i => i.id));
      setor.sys = Object.assign(Object.fromEntries(Object.entries(setor.sys).filter(([id]) => !meus.has(id))), sys);
    }
    return { casados, semSaldo: itens.filter(i => !(i.id in setor.sys)).length, naoEncontrados, invalidos, somados };
  }

  /* Exportação "Posição de Estoque": setor = família; categoria = empresa e local.
     Mantém contagens e observações dos itens já existentes. */
  const FAMILIAS = { 'BEBIDAS ALCOOLICAS': 'Bebidas alcoólicas', 'BEBIDAS NAO ALCOOLICAS': 'Bebidas não alcoólicas', 'CEREAIS E DIVERSOS': 'Cereais diversos',
    'ESCRITORIO E ASSEMELHADOS': 'Escritório e assemelhados', 'FRIOS E EMBUTIDOS': 'Frios e embutidos', 'MATERIAL DE LIMPEZA': 'Material de limpeza',
    'PORCOES': 'Porções', 'PROTEINAS': 'Proteínas', 'VINHO E ESPUMANTES': 'Vinhos e espumantes',
    'SOBREMESA': 'Di Pietra', 'SOBREMESAS': 'Di Pietra' };
  const EMPRESAS = { 'PORTAL BEACH HOTEL': 'Hotel', 'PORTAL A & B SERVICOS E EVENTOS': 'A&B' };
  const inicial = t => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();

  function lerPosicao(linhasPlan) {
    const h = linhasPlan.findIndex(l => l.some(c => norm(c) === 'codigo do produto'));
    if (h < 0) throw new Error('Não achei a coluna “Código do Produto”.');
    const cab = linhasPlan[h].map(norm);
    const achaCol = nome => cab.findIndex(c => c.startsWith(nome));
    const col = nome => { const i = achaCol(nome); if (i < 0) throw new Error('Falta a coluna “' + nome + '” na exportação.'); return i; };
    const c = { cod: col('codigo do produto'), nome: col('descricao do produto'), un: achaCol('unidade'), qtd: col('quantidade'), fam: col('familia'), emp: achaCol('minha empresa'), local: col('local de estoque') };
    const mapa = new Map();
    for (const l of linhasPlan.slice(h + 1)) {
      const t = i => String(l[i] === undefined ? '' : l[i]).trim();
      const q = typeof l[c.qtd] === 'number' ? l[c.qtd] : numSistema(t(c.qtd));
      if (!t(c.cod) || !t(c.nome) || q === null) continue;
      const empresa = t(c.emp).toUpperCase(), familia = t(c.fam).toUpperCase();
      const r = { cod: t(c.cod), nome: t(c.nome), un: t(c.un), q: arred(q), setor: FAMILIAS[familia] || inicial(familia || 'Sem família'),
        local: inicial(t(c.local)), cat: empresa ? (EMPRESAS[empresa] || t(c.emp)) + ' - ' + inicial(t(c.local)) : '' };
      const k = (r.cat || r.local) + '|' + chaveCod(r.cod);
      if (mapa.has(k)) mapa.get(k).q = arred(mapa.get(k).q + r.q); else mapa.set(k, r);
    }
    if (!mapa.size) throw new Error('Nenhum item encontrado na planilha.');
    return [...mapa.values()];
  }

  /* Sem a coluna "Minha Empresa", descobre a empresa pelos itens já cadastrados.
     Na dúvida não atribui: o mesmo código pode ser outro produto na outra empresa. */
  function descobrirEmpresa(empresa, r) {
    const doLocal = [];
    for (const s of empresa.setores) for (const it of s.itens) {
      const cat = [it.cat, s.nome].find(x => x && x.endsWith(' - ' + r.local));
      if (cat) doLocal.push({ it, cat, familia: cat === it.cat ? s.nome : it.cat });
    }
    const cod = doLocal.filter(x => chaveCod(x.it.cod) === chaveCod(r.cod));
    const nome = x => norm(x.it.nome) === norm(r.nome);
    let c = cod.filter(nome);
    if (!c.length) c = doLocal.filter(nome);
    if (!c.length) c = cod.filter(x => x.familia === r.setor);
    return c.length === 1 ? c[0].cat : '';
  }

  function importarPosicao(empresa, linhasPlan, propria) {
    /* Item do Almoxarifado cadastrado à mão não tem categoria: ganha o nome do setor para casar com a planilha. */
    if (propria) {
      const comNome = x => { if (x && !x.cat) x.cat = ALMOX; };
      empresa.setores.forEach(s => s.itens.forEach(comNome));
      for (const k of ['desligados', 'excluidos']) (empresa[k] || []).forEach(comNome);
      (empresa.ajustes || []).forEach(a => { comNome(a.de); comNome(a.para); });
    }
    const naoIdentificados = [], ajustes = empresa.ajustes || [], bloqueados = (empresa.desligados || []).concat(empresa.excluidos || []);
    let ignorados = 0;
    const regs = lerPosicao(linhasPlan).filter(r => {
      if (propria) {
        r.local = locaisDe(empresa).find(l => chaveLocal(l) === chaveLocal(r.local)) || r.local;
        r.cat = catPara(empresa, r.local) || ALMOX;
      }
      if (!r.cat) {
        /* Sem a empresa na planilha: um item desligado naquele local não é reclamado. */
        r.cat = descobrirEmpresa(empresa, r);
        if (!r.cat && bloqueados.some(d => d.cat.endsWith(' - ' + r.local) && igualCod(d, r))) { ignorados++; return false; }
      }
      const a = r.cat && ajustes.find(x => mesmoItem(x.de, r));
      if (a) Object.assign(r, a.para, { un: a.para.un || r.un });
      if (r.cat && bloqueados.some(d => bloqueia(d, r))) { ignorados++; return false; }
      if (!r.cat) naoIdentificados.push(r.cod + ' ' + r.nome + ' (' + r.local + ')');
      return !!r.cat;
    });
    if (!regs.length) throw new Error('Não consegui identificar a empresa de nenhum item. Exporte com a coluna “Minha Empresa”.');
    const rotulos = new Set(regs.map(r => r.cat));
    /* Itens atuais, em qualquer organização anterior (local como categoria ou como setor). */
    const atuais = [];
    for (const s of empresa.setores) for (const it of s.itens) {
      const local = rotulos.has(it.cat) ? it.cat : rotulos.has(s.nome) ? s.nome : null;
      atuais.push({ s, it, local, usado: false });
    }
    const porCod = new Map(), porNome = new Map();
    const guardar = (m, k, a) => { if (!m.has(k)) m.set(k, []); m.get(k).push(a); };
    for (const a of atuais) if (a.local) { guardar(porCod, a.local + '|' + chaveCod(a.it.cod), a); guardar(porNome, a.local + '|' + norm(a.it.nome), a); }
    const pares = regs.map(r => ({ r, a: null }));
    for (const p of pares) {
      const a = (porCod.get(p.r.cat + '|' + chaveCod(p.r.cod)) || []).find(x => !x.usado && norm(x.it.nome) === norm(p.r.nome));
      if (a) { a.usado = true; p.a = a; }
    }
    /* Código ou descrição mudou no sistema: aceita se sobrar um único candidato. */
    for (const p of pares) if (!p.a) {
      for (const lista of [porNome.get(p.r.cat + '|' + norm(p.r.nome)), porCod.get(p.r.cat + '|' + chaveCod(p.r.cod))]) {
        const livres = (lista || []).filter(x => !x.usado);
        if (livres.length === 1) { livres[0].usado = true; p.a = livres[0]; break; }
      }
    }
    const setores = new Map();
    const pegar = nome => {
      if (!setores.has(nome)) {
        const velho = empresa.setores.find(s => s.nome === nome), s = novoSetor(nome);
        if (velho) Object.assign(s, { id: velho.id, resp: velho.resp, data: velho.data, cego: velho.cego });
        setores.set(nome, s);
      }
      return setores.get(nome);
    };
    const mover = (a, s) => { for (const k of ['cont', 'obs']) if (a.s[k][a.it.id] !== undefined) s[k][a.it.id] = a.s[k][a.it.id]; };
    let novos = 0, atualizados = 0;
    for (const { r, a } of pares) {
      const s = pegar(r.setor), id = a ? a.it.id : novoId();
      if (a) { mover(a, s); atualizados++; } else novos++;
      const novo = { id, cod: r.cod, nome: r.nome, un: r.un || (a ? a.it.un : ''), cat: r.cat };
      s.itens.push(novo);
      s.sys[id] = r.q;
    }
    /* O que não veio na exportação permanece, com o saldo que tinha. */
    let fora = 0;
    for (const a of atuais) if (!a.usado) {
      const s = pegar(a.s.nome);
      s.itens.push(a.it); mover(a, s); fora++;
      if (a.s.sys[a.it.id] !== undefined) s.sys[a.it.id] = a.s.sys[a.it.id];
    }
    for (const s of setores.values()) s.itens.sort((x, y) => (x.cat + '|' + x.nome).localeCompare(y.cat + '|' + y.nome, 'pt-BR'));
    empresa.setores = [...setores.values()].sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR'));
    return { total: regs.length, novos, atualizados, fora, naoIdentificados, desligados: ignorados, setores: empresa.setores.length };
  }

  /* Converte a organização antiga (setor = empresa e local) para setor = família. */
  function reorganizarPorFamilia(estado) {
    const antigo = /^(Hotel|A&B) - /;
    let mudou = false;
    for (const e of estado.empresas) {
      if (!e.setores.some(s => antigo.test(s.nome) && s.itens.length)) continue;
      const novos = new Map();
      const pegar = nome => { if (!novos.has(nome)) novos.set(nome, novoSetor(nome)); return novos.get(nome); };
      for (const s of e.setores) for (const it of s.itens) {
        const velho = antigo.test(s.nome);
        const d = pegar(velho ? (it.cat === 'Limpeza' ? 'Material de limpeza' : it.cat || 'Sem família') : s.nome);
        if (!d.itens.length) Object.assign(d, { resp: s.resp, data: s.data, cego: s.cego });
        d.itens.push(velho ? Object.assign({}, it, { cat: s.nome }) : it);
        for (const k of ['cont', 'sys', 'obs']) if (s[k][it.id] !== undefined) d[k][it.id] = s[k][it.id];
      }
      for (const s of novos.values()) s.itens.sort((x, y) => (x.cat + '|' + x.nome).localeCompare(y.cat + '|' + y.nome, 'pt-BR'));
      e.setores = [...novos.values()].sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR'));
      mudou = true;
    }
    return mudou;
  }

  function situacao(setor, it) {
    const v = setor.cont[it.id], s = setor.sys[it.id];
    const fisico = v && v.length ? arred(v.reduce((a, b) => a + b, 0)) : null;
    const saldo = s === undefined ? null : s;
    if (fisico === null) return { tipo: 'nao_contado', fisico, saldo, dif: null };
    if (saldo === null) return { tipo: 'sem_saldo', fisico, saldo, dif: null };
    const dif = arred(fisico - saldo);
    return { tipo: dif === 0 ? 'ok' : dif > 0 ? 'sobra' : 'falta', fisico, saldo, dif };
  }
  const ROTULO = { nao_contado: 'Não contado', sem_saldo: 'Sem saldo', ok: 'OK', sobra: 'Sobra', falta: 'Falta' };
  function resumo(setor) {
    const r = { total: setor.itens.length, contados: 0, nao_contado: 0, sem_saldo: 0, ok: 0, sobra: 0, falta: 0 };
    for (const it of setor.itens) { const t = situacao(setor, it).tipo; r[t]++; if (t !== 'nao_contado') r.contados++; }
    return r;
  }
  const dataBR = d => d ? d.split('-').reverse().join('/') : '';
  const sinal = n => (n > 0 ? '+' : '') + fmt(n);

  function relatorio(empresa, setor, soDivergencias) {
    const r = resumo(setor), out = [];
    out.push('RELATÓRIO DE CONFERÊNCIA', 'Empresa: ' + empresa, ...(setor.local ? ['Setor: ' + setor.local] : []), 'Grupo: ' + setor.nome, 'Data: ' + dataBR(setor.data), 'Responsável: ' + setor.resp, '',
      'Itens: ' + r.total + ' | Contados: ' + r.contados + ' | OK: ' + r.ok,
      'Faltas: ' + r.falta + ' | Sobras: ' + r.sobra + ' | Sem saldo: ' + r.sem_saldo, 'Não contados: ' + r.nao_contado, '');
    let n = 0;
    for (const it of setor.itens) {
      const s = situacao(setor, it);
      const diverge = s.tipo === 'falta' || s.tipo === 'sobra';
      if (soDivergencias && !diverge) continue;
      const un = it.un ? ' ' + it.un : '';
      const corpo = diverge ? sinal(s.dif) + un + ' (' + ROTULO[s.tipo].toLowerCase() + ') — físico ' + fmt(s.fisico) + ', sistema ' + fmt(s.saldo)
        : s.tipo === 'sem_saldo' ? 'físico ' + fmt(s.fisico) + un + ' (sem saldo)' : ROTULO[s.tipo];
      const obs = setor.obs[it.id] ? ' | Obs: ' + setor.obs[it.id] : '';
      out.push(it.nome + ': ' + corpo + obs); n++;
    }
    if (!n) out.push(soDivergencias ? 'Sem divergências nos itens contados com saldo.' : 'Sem itens.');
    out.push('', 'Diferença = físico − sistema (+ sobra / − falta)');
    return out.join('\n');
  }

  function celula(v) {
    if (v === null || v === undefined) v = '';
    if (typeof v === 'number') return fmt(v);
    v = String(v);
    if (/^[=+\-@\t\r]/.test(v)) v = "'" + v;
    return '"' + v.replace(/"/g, '""') + '"';
  }
  function csv(empresa, setor) {
    const cab = ['Empresa', 'Grupo', 'Data', 'Responsável', 'Código', 'Item', 'Unidade', 'Setor', 'Contagens', 'Contagem Física', 'Saldo Sistema', 'Diferença', 'Situação', 'Observação'];
    const ls = setor.itens.map(it => {
      const s = situacao(setor, it);
      return [empresa, setor.nome, dataBR(setor.data), setor.resp, it.cod, it.nome, it.un, localItem(it), (setor.cont[it.id] || []).map(fmt).join(' + '),
        s.fisico, s.saldo, s.dif, ROTULO[s.tipo], setor.obs[it.id] || ''].map(celula).join(';');
    });
    return [cab.join(';'), ...ls].join('\r\n');
  }

  const backup = estado => JSON.stringify(Object.assign({}, estado, { chaves: undefined }));
  function lerBackup(texto) {
    const o = JSON.parse(texto);
    const obj = x => x && typeof x === 'object' && !Array.isArray(x);
    const ok = o && o.app === 'conferencia-estoque' && obj(o.sel) && Array.isArray(o.empresas) && o.empresas.length &&
      o.empresas.every(e => e.id && typeof e.nome === 'string' && Array.isArray(e.setores) && e.setores.length &&
        e.setores.every(s => s.id && Array.isArray(s.itens) && obj(s.cont) && obj(s.sys) && obj(s.obs) &&
          Object.values(s.cont).every(v => Array.isArray(v) && v.every(Number.isFinite)) && Object.values(s.sys).every(Number.isFinite)));
    if (!ok) throw new Error('Arquivo de backup inválido');
    return o;
  }

  /* Login: nome.sobrenome (ou nome.setor), minúsculo e sem acentos. */
  const normLogin = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const loginValido = l => l.length <= 40 && /^[a-z0-9]+(\.[a-z0-9]+)*$/.test(l);
  const partes = nome => normLogin(nome).split(/[^a-z0-9]+/).filter(Boolean);
  const cortar = l => l.slice(0, 40).replace(/\.$/, '');
  function loginDe(nome) {
    const p = partes(nome);
    return cortar(p.length > 1 ? p[0] + '.' + p[p.length - 1] : p[0] || 'usuario');
  }
  /* Quem ainda não tem login (cadastros antigos) recebe um a partir do nome. */
  function loginsDe(usuarios, logins) {
    const r = {}, usados = new Set();
    for (const n of usuarios || []) if (logins && logins[n]) { r[n] = logins[n]; usados.add(logins[n]); }
    for (const n of usuarios || []) {
      if (r[n]) continue;
      let l = loginDe(n);
      if (usados.has(l)) l = cortar(partes(n).join('.')) || l;
      for (let i = 2, base = l; usados.has(l); i++) l = base + i;
      r[n] = l; usados.add(l);
    }
    return r;
  }

  /* Arquivo para levar os usuários (com senhas embaralhadas) a outro aparelho. */
  const CHAVES_USU = ['visiveis', 'usuarios', 'pins', 'sais', 'admin', 'recuperacao', 'logins', 'definida', 'permissoes'];
  function arquivoUsuarios(estado) {
    const o = { app: 'conferencia-estoque', tipo: 'usuarios' };
    for (const k of CHAVES_USU) if (estado[k] !== undefined) o[k] = estado[k];
    return JSON.stringify(o);
  }
  function lerUsuarios(texto) {
    const o = JSON.parse(texto);
    const ok = o && o.app === 'conferencia-estoque' && o.tipo === 'usuarios' && Array.isArray(o.usuarios) && o.usuarios.length &&
      o.usuarios.every(n => typeof n === 'string' && n.trim());
    if (!ok) throw new Error('Arquivo de usuários inválido');
    const r = {};
    for (const k of CHAVES_USU) if (o[k] !== undefined) r[k] = o[k];
    return r;
  }

  /* Grupos de contagem no Drive: cada um junta famílias do sistema. */
  const GRUPOS = {
    BEBIDAS_E_PORCOES: ['bebidas alcoolicas', 'bebidas nao alcoolicas', 'cervejas', 'vinho e espumantes', 'vinhos e espumantes', 'doses', 'porcoes'],
    PROTEINAS_FRIOS_E_EMBUTIDOS: ['proteinas', 'frios e embutidos', 'polpas'],
    CEREAIS_E_DIVERSOS: ['cereais e diversos', 'cereais diversos'],
    LIMPEZA_USO_E_CONSUMO: ['material de limpeza', 'limpeza', 'uso e consumo'],
    ESCRITORIO_E_LAZER: ['escritorio e assemelhados', 'esporte e lazer'],
    SOBREMESAS_E_PALETITAS: ['sobremesa', 'sobremesas', 'di pietra', 'paletitas']
  };
  const nomeArq = t => norm(t).toUpperCase().replace(/[^A-Z0-9&]+/g, '_').replace(/^_+|_+$/g, '') || 'SEM_NOME';
  /* Família fora da tabela vira um grupo com o próprio nome. */
  const grupoDe = familia => Object.keys(GRUPOS).find(g => GRUPOS[g].includes(norm(familia))) || nomeArq(familia);
  const gruposDe = empresa => [...new Set(empresa.setores.filter(s => s.itens.length).map(s => grupoDe(s.nome)))].sort();
  const localItem = it => (it.cat || '').replace(/^(Hotel|A&B) - /, '') || ALMOX;
  function locaisDe(empresa) {
    const todos = empresa.setores.flatMap(s => s.itens.map(localItem)).concat(empresa.locais || []);
    return [ALMOX, ...[...new Set(todos)].filter(l => l !== ALMOX).sort((x, y) => x.localeCompare(y, 'pt-BR'))];
  }
  const temItens = (grupo, local) => grupo.itens.some(i => localItem(i) === local);
  const vinculado = (empresa, local, grupo) => ((empresa.vinculos || {})[local] || []).includes(grupo);
  const gruposNoLocal = (empresa, local) => empresa.setores.filter(s => temItens(s, local) || vinculado(empresa, local, s.nome));
  function vincular(empresa, local, grupo, ligado) {
    const v = empresa.vinculos = empresa.vinculos || {};
    v[local] = (v[local] || []).filter(g => g !== grupo).concat(ligado ? [grupo] : []);
    if (!v[local].length) delete v[local];
  }
  function nomeLivre(empresa, nome, fora) {
    nome = String(nome || '').replace(/\s+/g, ' ').trim();
    if (!nome) throw new Error('Informe o nome do setor.');
    if (locaisDe(empresa).some(l => l !== fora && norm(l) === norm(nome))) throw new Error('Já existe o setor “' + nome + '”.');
    return nome;
  }
  function criarLocal(empresa, nome) {
    nome = nomeLivre(empresa, nome);
    empresa.locais = (empresa.locais || []).concat(nome);
    return nome;
  }
  /* O setor continua existindo mesmo que fique sem nenhum produto. */
  function manterLocal(empresa, local) {
    if (local !== ALMOX && !(empresa.locais || []).includes(local)) empresa.locais = (empresa.locais || []).concat(local);
  }
  const doGrupoNoLocal = (grupo, local) => grupo.itens.filter(i => localItem(i) === local);
  /* Leva os produtos do grupo para outro setor, com contagem e saldo. Quem já existe lá fica onde está. */
  function moverGrupoDeSetor(empresa, grupo, de, para) {
    if (de === para) throw new Error('Escolha um setor diferente.');
    const cat = catPara(empresa, para), conflitos = [];
    let movidos = 0;
    manterLocal(empresa, de);
    for (const it of doGrupoNoLocal(grupo, de)) {
      if (empresa.setores.some(s => s.itens.some(i => localItem(i) === para && igualCod(i, it)))) { conflitos.push(it.nome); continue; }
      editarItem(empresa, it.id, { cat });
      movidos++;
    }
    if (!conflitos.length) vincular(empresa, de, grupo.nome, false);
    return { movidos, conflitos };
  }
  function desativarGrupoNoLocal(empresa, grupo, local) {
    const lista = doGrupoNoLocal(grupo, local);
    manterLocal(empresa, local);
    lista.forEach(it => desligarItem(empresa, it.id));
    vincular(empresa, local, grupo.nome, false);
    return lista.length;
  }
  /* Setor que veio dos produtos tem o nome do sistema: só muda quando estiver vazio. */
  function conferirVazio(empresa, local) {
    if (local === ALMOX) throw new Error('O Almoxarifado é o padrão de toda empresa.');
    if (empresa.setores.some(s => temItens(s, local))) throw new Error('Este setor tem produtos. Para renomear ou excluir o setor, antes mova, desative ou exclua os produtos dele em Cadastros › Itens.');
  }
  function excluirLocal(empresa, local) {
    conferirVazio(empresa, local);
    empresa.locais = (empresa.locais || []).filter(l => l !== local);
    if (empresa.vinculos) delete empresa.vinculos[local];
  }
  function renomearLocal(empresa, de, para) {
    conferirVazio(empresa, de);
    para = nomeLivre(empresa, para, de);
    empresa.locais = (empresa.locais || []).filter(l => l !== de).concat(para);
    if (empresa.vinculos && empresa.vinculos[de]) { empresa.vinculos[para] = empresa.vinculos[de]; delete empresa.vinculos[de]; }
  }
  function renomearGrupo(empresa, grupo, nome) {
    for (const g of Object.values(empresa.vinculos || {})) g.forEach((x, i) => { if (x === grupo.nome) g[i] = nome; });
    grupo.nome = nome;
  }
  /* A família "Sobremesa(s)" passou a se chamar "Di Pietra", como na planilha dos picolés. */
  function renomearFamilias(estado) {
    let mudou = false;
    for (const e of estado.empresas) {
      const s = e.setores.find(x => /^sobremesas?$/.test(norm(x.nome)));
      if (!s || e.setores.some(x => norm(x.nome) === 'di pietra')) continue;
      renomearGrupo(e, s, 'Di Pietra');
      e.setores.sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR'));
      mudou = true;
    }
    return mudou;
  }
  /* Categoria gravada num item novo daquele setor: segue o formato já usado na empresa. */
  function catPara(empresa, local) {
    for (const s of empresa.setores) for (const i of s.itens) if (i.cat && localItem(i) === local) return i.cat;
    const prefixo = { 'Portal Beach': 'Hotel - ', 'Portal A&B': 'A&B - ' }[empresa.nome];
    return prefixo ? prefixo + local : local === ALMOX ? '' : local;
  }
  /* Versões anteriores gravavam a quantidade como unidade ao colar linhas do Omie. */
  function limparUnidades(estado) {
    let mudou = false;
    for (const e of estado.empresas) for (const s of e.setores) for (const it of s.itens)
      if (numSistema(it.un) !== null) { it.un = ''; mudou = true; }
      else if (it.un && it.un !== it.un.toUpperCase()) { it.un = it.un.toUpperCase(); mudou = true; } /* "un" e "UN" são a mesma unidade */
    return mudou;
  }
  /* O app compara só quantidades: apaga custos e preços gravados por versões anteriores. */
  function tirarValores(estado) {
    let mudou = false;
    const tirar = (lista, campo) => { for (const x of lista || []) if (x[campo] !== undefined) { delete x[campo]; mudou = true; } };
    for (const e of estado.empresas) {
      for (const s of e.setores) tirar(s.itens, 'custo');
      for (const k of ['desligados', 'ajustes', 'excluidos']) tirar(e[k], 'custo');
    }
    for (const m of Object.values(estado.motel || {})) tirar(m.itens, 'valor');
    return mudou;
  }
  /* Cadastros antigos tinham "Almoxarifado" e "PDV" como grupos: viram setores. */
  function ajustarSetores(estado) {
    let mudou = false;
    for (const e of estado.empresas) {
      const velhos = e.setores.filter(s => s.nome === ALMOX || s.nome === 'PDV');
      if (!velhos.length) continue;
      mudou = true;
      for (const s of velhos) {
        if (s.nome === 'PDV' && !(e.locais || []).includes('PDV')) e.locais = (e.locais || []).concat('PDV');
        if (s.itens.length) {
          let g = e.setores.find(x => x.nome === 'Geral');
          if (!g) { g = novoSetor('Geral'); e.setores.push(g); }
          for (const it of s.itens) {
            if (!it.cat && s.nome === 'PDV') it.cat = 'PDV';
            g.itens.push(it);
            for (const k of ['cont', 'sys', 'obs']) if (s[k][it.id] !== undefined) g[k][it.id] = s[k][it.id];
          }
        }
        e.setores = e.setores.filter(x => x !== s);
      }
      if (!e.setores.length) e.setores = [novoSetor('Geral')];
    }
    return mudou;
  }

  const CHAVES_PRIVADAS = ['visiveis', 'usuarios', 'pins', 'sais', 'admin', 'recuperacao', 'logins', 'definida', 'permissoes', 'usuario', 'chaves'];
  function backupSemPins(estado) {
    const o = Object.assign({}, estado);
    for (const k of CHAVES_PRIVADAS) delete o[k];
    return JSON.stringify(o);
  }
  /* Monta o que vai para o Drive ao finalizar um grupo. local '' = todos. */
  function finalizacao(estado, empresaId, grupo, local, usuario, data, hora, familia, so) {
    const empresa = estado.empresas.find(e => e.id === empresaId);
    const setores = empresa.setores.filter(s => grupoDe(s.nome) === grupo && (!familia || nomeArq(s.nome) === familia))
      .map(s => Object.assign({}, s, { itens: s.itens.filter(i => (!local || localItem(i) === local) && (!so || so.has(i.id))), data, resp: s.resp || usuario }))
      .filter(s => s.itens.length);
    const total = { total: 0, contados: 0, nao_contado: 0, sem_saldo: 0, ok: 0, sobra: 0, falta: 0 };
    for (const s of setores) { const r = resumo(s); for (const k in total) total[k] += r[k]; }
    const linhas = setores.flatMap((s, i) => csv(empresa.nome, s).split('\r\n').slice(i ? 1 : 0));
    const pasta = nomeArq(empresa.nome);
    const nome = [data, hora, local ? nomeArq(local) : 'TODOS_LOCAIS', pasta, grupo].concat(familia && familia !== grupo ? [familia] : [], nomeArq(usuario)).join('_');
    return {
      total,
      pacote: { id: nome, empresa: pasta, grupo, ano: data.slice(0, 4), arquivos: [
        { nome: nome + '.csv', conteudo: '\ufeff' + linhas.join('\r\n') },
        { nome: nome + '_backup.json', conteudo: backupSemPins(estado) }
      ] }
    };
  }

  /* Lista de itens para os outros aparelhos: com o saldo do sistema; sem contagem, observação ou usuários. */
  const listaItens = estado => ({ saldo: true, empresas: estado.empresas.map(e => {
    const r = { nome: e.nome, setores: e.setores.map(s => ({ nome: s.nome, itens: s.itens.map(i => {
      const x = { cod: i.cod || '', nome: i.nome, un: i.un || '', cat: i.cat || '' };
      if (s.sys[i.id] !== undefined) x.sys = s.sys[i.id];
      return x;
    }) })) };
    if (e.locais) r.locais = e.locais.slice();
    if (e.vinculos) r.vinculos = JSON.parse(JSON.stringify(e.vinculos));
    /* Inativos, excluídos e ajustes de nome vão junto: sem eles, o item tirado num computador voltava pela importação feita no outro. */
    const so = d => Object.assign({ cod: d.cod || '', nome: d.nome, un: d.un || '', cat: d.cat || '', setor: d.setor || '' }, d.tudo ? { tudo: true } : {});
    r.desligados = (e.desligados || []).map(so);
    r.excluidos = (e.excluidos || []).map(so);
    r.ajustes = (e.ajustes || []).map(a => ({ de: so(a.de), para: so(a.para) }));
    /* Motel: o kit por apartamento acompanha a lista; o Sismotel não. */
    const m = estado.motel && estado.motel[nomeArq(e.nome)];
    /* liberado: dia (aaaa-mm-dd) em que o computador liberou "Conferir apartamentos" nos celulares. */
    if (m) r.motel = { aptos: m.aptos, itens: m.itens.map(i => ({ cod: i.cod, nome: i.nome, grupo: i.grupo, kit: i.kit })), liberado: m.liberado || '' };
    return r;
  }) });
  const contarItens = l => l.empresas.reduce((t, e) => t + e.setores.reduce((n, s) => n + s.itens.length, 0), 0);
  /* A lista sem o saldo: diz se o cadastro mudou. */
  const soCadastro = l => JSON.stringify(l, (k, v) => k === 'sys' || k === 'saldoEm' || k === 'saldo' ? undefined : v);
  /* Dois computadores mudaram o cadastro: junta as duas mudanças. base = a última lista que este computador viu;
     minha = a dele agora; deles = a do banco. Vale a do banco, com o que foi posto e tirado aqui. O saldo é o do banco. */
  function juntarListas(base, minha, deles) {
    const juntar = (b, m, d, chave) => {
      const B = new Set((b || []).map(chave)), M = new Set((m || []).map(chave)), D = new Set((d || []).map(chave));
      return (d || []).filter(x => M.has(chave(x)) || !B.has(chave(x))).concat((m || []).filter(x => !B.has(chave(x)) && !D.has(chave(x))));
    };
    const igual = x => x, porNome = x => norm(x.nome), texto = JSON.stringify;
    const nomeIgual = (l, x) => (l || []).find(y => norm(y.nome) === norm(x.nome));
    const mudou = (a, b) => texto(a) !== texto(b);
    return { saldo: true, empresas: juntar(base.empresas, minha.empresas, deles.empresas, porNome).map(x => {
      const b = nomeIgual(base.empresas, x), m = nomeIgual(minha.empresas, x), d = nomeIgual(deles.empresas, x);
      if (!m || !d) return m || d;
      const v = b || { nome: x.nome, setores: [] };
      const r = Object.assign({}, d, { nome: b && b.nome !== m.nome ? m.nome : d.nome });
      const plano = e => e.setores.flatMap(s => s.itens.map(i => ({ g: s.nome, i })));
      const chave = z => [norm(z.g), z.i.cat || '', z.i.cod || '', z.i.nome, z.i.un || ''].join('|');
      const codigo = z => chaveCod(z.i.cod) ? (z.i.cat || '') + '|' + chaveCod(z.i.cod) : '';
      const meus = plano(m), noB = new Set(plano(v).map(chave)), noM = new Set(meus.map(chave));
      const postos = new Set(meus.filter(z => !noB.has(chave(z))).map(codigo).filter(Boolean));
      /* O mesmo item mudado nos dois lados: fica como está aqui, sem aparecer duas vezes. */
      const itens = juntar(plano(v), meus, plano(d), chave).filter(z => noM.has(chave(z)) || !postos.has(codigo(z)));
      const grupos = juntar(v.setores, m.setores, d.setores, porNome).map(s => (nomeIgual(m.setores, s) || s).nome);
      for (const z of itens) if (!grupos.some(g => norm(g) === norm(z.g))) grupos.push(z.g);
      r.setores = grupos.map(g => ({ nome: g, itens: itens.filter(z => norm(z.g) === norm(g)).map(z => z.i) }));
      if (m.locais || d.locais) r.locais = juntar(v.locais, m.locais, d.locais, igual);
      if (m.vinculos || d.vinculos) {
        const V = v.vinculos || {}, N = m.vinculos || {}, E = d.vinculos || {};
        r.vinculos = {};
        for (const l of juntar(Object.keys(V), Object.keys(N), Object.keys(E), igual)) r.vinculos[l] = juntar(V[l], N[l], E[l], igual);
      }
      if (m.motel && (!d.motel || mudou(v.motel, m.motel))) r.motel = m.motel;
      const ativo = z => itens.some(y => mesmoItem(Object.assign({ setor: y.g }, y.i), z));
      for (const k of ['desligados', 'excluidos']) r[k] = juntar(v[k], m[k], d[k], texto).filter(z => z.tudo || !ativo(z));
      r.ajustes = juntar(v.ajustes, m.ajustes, d.ajustes, texto);
      const meusDe = new Set((m.ajustes || []).filter(a => !(v.ajustes || []).some(y => !mudou(y, a))).map(a => texto(a.de)));
      r.ajustes = r.ajustes.filter(a => !meusDe.has(texto(a.de)) || (m.ajustes || []).some(y => !mudou(y, a)));
      return r;
    }) };
  }
  /* Devolve um novo estado com os itens da lista. O que já foi contado neste aparelho não se perde. */
  function aplicarLista(estado, lista) {
    const nomeado = x => x && typeof x.nome === 'string';
    if (!(lista && Array.isArray(lista.empresas) && lista.empresas.length && lista.empresas.every(e => nomeado(e) && Array.isArray(e.setores) &&
      e.setores.every(s => nomeado(s) && Array.isArray(s.itens) && s.itens.every(nomeado))))) throw new Error('Lista de itens inválida.');
    const copia = JSON.parse(JSON.stringify(estado));
    const contado = a => !!(a.s.cont[a.it.id] && a.s.cont[a.it.id].length);
    const levar = (a, destino) => { for (const k of ['cont', 'sys', 'obs']) if (a.s[k][a.it.id] !== undefined) destino[k][a.it.id] = a.s[k][a.it.id]; };
    const CHAVES = [i => [i.cat, chaveCod(i.cod), norm(i.nome)], i => i.cod && [i.cat, chaveCod(i.cod)], i => [i.cat, norm(i.nome)]];
    const empresas = lista.empresas.map(le => {
      const velha = copia.empresas.find(e => norm(e.nome) === norm(le.nome));
      const atuais = velha ? velha.setores.flatMap(s => s.itens.map(it => ({ s, it, usado: false }))) : [];
      const pares = le.setores.map(ls => {
        const v = velha && velha.setores.find(s => norm(s.nome) === norm(ls.nome)), s = novoSetor(ls.nome);
        if (v) Object.assign(s, { id: v.id, resp: v.resp, data: v.data, cego: v.cego });
        return { s, itens: ls.itens.map(i => ({ i, a: null })) };
      });
      /* Primeiro os pares exatos; depois, código ou nome iguais. */
      for (const chave of CHAVES) {
        const mapa = new Map();
        for (const a of atuais) if (!a.usado) { const k = chave(a.it); if (k) { const t = k.join('|'); if (!mapa.has(t)) mapa.set(t, []); mapa.get(t).push(a); } }
        for (const p of pares) for (const par of p.itens) if (!par.a) {
          const k = chave(par.i), a = k && (mapa.get(k.join('|')) || []).find(x => !x.usado);
          if (a) { a.usado = true; par.a = a; }
        }
      }
      for (const p of pares) for (const { i, a } of p.itens) {
        const id = a ? a.it.id : novoId();
        p.s.itens.push({ id, cod: String(i.cod || ''), nome: i.nome, un: String(i.un || ''), cat: String(i.cat || '') });
        if (a) levar(a, p.s);
        /* Lista com saldo: vale o saldo do computador, inclusive quando ele não tem. */
        if (lista.saldo) { if (Number.isFinite(i.sys)) p.s.sys[id] = i.sys; else delete p.s.sys[id]; }
      }
      const setores = pares.map(p => p.s);
      for (const a of atuais) if (!a.usado && contado(a)) {
        let s = setores.find(x => norm(x.nome) === norm(a.s.nome));
        if (!s) { s = Object.assign(novoSetor(a.s.nome), { id: a.s.id, resp: a.s.resp, data: a.s.data, cego: a.s.cego }); setores.push(s); }
        s.itens.push(a.it); levar(a, s);
      }
      if (!setores.length) setores.push(novoSetor('Geral'));
      const nova = { id: velha ? velha.id : novoId(), nome: le.nome, setores };
      for (const k of ['desligados', 'ajustes', 'excluidos']) if (Array.isArray(le[k])) nova[k] = JSON.parse(JSON.stringify(le[k])); else if (velha && velha[k]) nova[k] = velha[k];
      for (const k of ['locais', 'vinculos']) if (le[k]) nova[k] = JSON.parse(JSON.stringify(le[k]));
      return nova;
    });
    /* Empresa que saiu da lista só fica se tiver contagem. */
    const nomes = new Set(lista.empresas.map(e => norm(e.nome)));
    for (const e of copia.empresas) if (!nomes.has(norm(e.nome)) && e.setores.some(s => Object.values(s.cont).some(v => v.length))) empresas.push(e);
    copia.empresas = empresas;
    for (const le of lista.empresas) {
      const m = le.motel;
      if (!m || !(m.aptos > 0 && m.aptos <= 500) || !Array.isArray(m.itens) || !m.itens.every(nomeado)) continue;
      copia.motel = copia.motel || {};
      const k = nomeArq(le.nome), velho = copia.motel[k] || {};
      copia.motel[k] = { aptos: m.aptos, itens: m.itens.map(i => ({ cod: String(i.cod), nome: i.nome, grupo: String(i.grupo || ''), kit: i.kit > 0 ? Math.round(i.kit) : 0 })),
        conf: velho.conf || { data: '', apt: {}, coz: {}, cozQuando: '' }, sismotel: velho.sismotel || {}, liberado: /^\d{4}-\d{2}-\d{2}$/.test(m.liberado || '') ? m.liberado : '' };
      if (velho.quant) Object.assign(copia.motel[k], { quant: velho.quant, grupos: velho.grupos });
    }
    return copia;
  }

  /* O que o administrador libera para cada usuário: ver, fazer e finalizar separados, tela a tela (30/12/2026).
     A permissão vale para o que a pessoa faz, não para o botão que ela usa. As mesmas marcas estão no banco (SQL 50):
     mexeu numa, mexa na outra. Restaurar backup e mudar o que já está cadastrado são só do administrador.
     [chave, nome, o que libera] */
  const GRUPOS_PERM = [
    ['Contagem', [['contar', 'Contar', 'Contar e enviar'], ['criar', 'Criar conferência', 'Criar, enviar para o celular e encerrar a que ninguém contou'],
      ['importar', 'Informar saldo', 'Atualizar o saldo dos itens, colando ou pelo Excel']]],
    ['Conferência', [['ver', 'Ver conferência', 'Abrir a Conferência e o Comparar setores, sem mudar nada'], ['recontagem', 'Pedir recontagem', 'Mandar o item de volta para o celular'],
      ['ajustar', 'Ajustar diferença', 'Corrigir quantidade, dar o motivo e marcar como ajustado'], ['finalizar', 'Finalizar', 'Fechar a conferência e gravar na planilha'],
      ['perdas', 'Ver perdas', 'Abrir a tela Perdas']]],
    ['Cadastros', [['agenda', 'Requisição e agenda', 'Montar requisição, agendamento e dias sem conferência'],
      ['cadastrar', 'Cadastrar itens', 'Incluir item novo: colando a lista, pelo Excel ou em “+ Novo item”']]],
    ['Cuidado', [['excluir', 'Excluir conferência', 'Apaga a conferência e as contagens dela'], ['inventario', 'Zerar saldos', 'Apaga contagens e saldo']]]];
  const PERMISSOES = GRUPOS_PERM.flatMap(g => g[1]);
  /* Fazer exige ver. */
  const EXIGE = { recontagem: ['ver'], ajustar: ['ver'], finalizar: ['ver', 'ajustar'], inventario: ['importar'] };
  /* Excluir e Zerar não entram em nenhum perfil: marca-se de propósito. */
  const PERFIS = [['Contador', ['contar']], ['Conferente', ['contar', 'criar', 'importar', 'ver', 'recontagem']],
    ['Supervisor', ['contar', 'criar', 'importar', 'ver', 'recontagem', 'ajustar', 'finalizar', 'perdas', 'agenda', 'cadastrar']],
    ['Só consulta', ['ver', 'perdas']]];
  /* Quem não teve marcas definidas. */
  const PADRAO = PERFIS[1][1];
  /* Aparelho com a lista de antes traz “conferir” e “tratamento”. Só valem quando não há nenhuma marca nova: o banco
     também devolve os nomes antigos, para o app que ainda não atualizou. */
  function marcasNovas(l) {
    const m = new Set(l || []);
    if (!['contar', 'criar', 'ver', 'ajustar', 'finalizar', 'perdas', 'agenda'].some(x => m.has(x))) {
      if (m.has('conferir')) for (const x of ['contar', 'criar', 'agenda', 'ver']) m.add(x);
      if (m.has('tratamento')) for (const x of ['ver', 'ajustar', 'finalizar', 'perdas']) m.add(x);
    }
    for (let k = 0; k < 2; k++) for (const x of [...m]) for (const y of EXIGE[x] || []) m.add(y);
    return PERMISSOES.map(p => p[0]).filter(x => m.has(x));
  }
  /* Marca ou desmarca uma, levando junto o que ela exige ou o que depende dela. */
  function trocarMarca(l, p, liga) {
    const m = new Set(l);
    const poe = x => { m.add(x); (EXIGE[x] || []).forEach(poe); };
    const tira = x => { m.delete(x); for (const y in EXIGE) if (m.has(y) && EXIGE[y].includes(x)) tira(y); };
    (liga ? poe : tira)(p);
    return PERMISSOES.map(x => x[0]).filter(x => m.has(x));
  }
  const nomePerfil = l => { const m = marcasNovas(l).join(), p = PERFIS.find(x => marcasNovas(x[1]).join() === m); return p ? p[0] : 'Personalizado'; };
  function permitido(estado, usuario, p) {
    /* Enviar saldo é de todos: não é permissão que se marca. */
    if (!estado.admin || usuario === estado.admin || p === 'enviar') return true;
    const marcas = (estado.permissoes || {})[usuario];
    return (marcas ? marcasNovas(marcas) : PADRAO).includes(p);
  }
  /* Quais telas do menu a pessoa abre. As outras não aparecem. */
  function podeTela(estado, usuario, tela) {
    const um = (...l) => l.some(p => permitido(estado, usuario, p));
    return tela === 'conf' || tela === 'comp' ? um('ver') : tela === 'perdas' ? um('perdas')
      : tela === 'req' ? um('agenda', 'criar', 'importar') : tela === 'cad' ? um('agenda', 'cadastrar') : true;
  }

  /* Empresas que o usuário enxerga. Sem marcas (ou administrador), todas. É só o que aparece na tela: os dados continuam no aparelho. */
  function empresasVisiveis(estado, usuario) {
    const marcas = estado.admin && usuario && usuario !== estado.admin && (estado.visiveis || {})[usuario];
    if (!marcas || !marcas.length) return estado.empresas;
    const nomes = new Set(marcas.map(norm)), minhas = estado.empresas.filter(e => nomes.has(norm(e.nome)));
    return minhas.length ? minhas : estado.empresas;
  }

  /* Saldo enviado por quem não é a origem da lista: vai só o saldo, item por item. */
  const chaveSaldo = x => [norm(x.e), norm(x.s), x.cat || '', chaveCod(x.cod), norm(x.nome)].join('|');
  function fotoSaldo(estado) {
    const m = new Map();
    for (const e of estado.empresas) for (const s of e.setores) for (const i of s.itens) {
      const x = { e: e.nome, s: s.nome, cat: i.cat || '', cod: i.cod || '', nome: i.nome, sys: s.sys[i.id] === undefined ? null : s.sys[i.id] };
      m.set(chaveSaldo(x), x);
    }
    return m;
  }
  /* O que mudou, mais o que veio na importação (mesmo que o número seja o mesmo daqui). */
  function mudancasSaldo(antes, depois, vindos) {
    const r = [];
    for (const [k, x] of depois) {
      const a = antes.get(k);
      if ((vindos && vindos.has(k)) || (a ? a.sys !== x.sys : x.sys !== null)) r.push(x);
    }
    return r;
  }
  function aplicarSaldo(estado, entradas) {
    let mudou = false;
    for (const x of entradas || []) {
      const e = estado.empresas.find(v => norm(v.nome) === norm(x.e)), s = e && e.setores.find(v => norm(v.nome) === norm(x.s));
      if (!s) continue;
      const cod = chaveCod(x.cod), doCat = s.itens.filter(i => (i.cat || '') === (x.cat || ''));
      const i = doCat.find(v => chaveCod(v.cod) === cod && norm(v.nome) === norm(x.nome)) || (cod ? doCat.find(v => chaveCod(v.cod) === cod) : null);
      if (!i) continue;
      if (Number.isFinite(x.sys)) { if (s.sys[i.id] !== x.sys) { s.sys[i.id] = x.sys; mudou = true; } }
      else if (s.sys[i.id] !== undefined) { delete s.sys[i.id]; mudou = true; }
    }
    return mudou;
  }

  /* Link de conexão (endereço do script + chave, depois do "#").
     Etapa 6: o link leva TAMBÉM o endereço e a chave publicável do Supabase
     (campos sb/sc), para ninguém precisar digitar chave em celular. A chave
     publicável sozinha não abre nada: todas as tabelas têm regra de acesso e,
     sem login, não devolvem uma linha. Link antigo, sem esses campos,
     continua valendo. */
  const enderecoValido = u => /^(https:\/\/script\.google\.com\/.+\/exec|http:\/\/localhost[:/].*)$/.test(u);
  const enderecoSupabase = u => /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(u || '');
  function linkConexao(base, cfg, supa) {
    const d = cfg && cfg.url ? { u: cfg.url, c: cfg.chave } : {};
    if (supa && enderecoSupabase(supa.url) && supa.chave) {
      d.sb = supa.url; d.sc = supa.chave;
      /* Etapa 8: o celular nao tem menu -- toda configuracao chega por este
         link. Se o computador que gera o link ja grava as contagens no
         banco, o link leva isso junto. */
      if (supa.contagem) d.ct = 1;
      /* Virada (22/12/2026): o celular nao tem tela de configuracao, entao os
         grupos que ja gravam no banco viajam no link, como o ct acima. */
      if (Array.isArray(supa.virada) && supa.virada.length) d.vr = supa.virada.join(',');
    }
    const t = btoa(JSON.stringify(d)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return base + '#conectar=' + t;
  }
  function lerLink(hash) {
    try {
      const d = JSON.parse(atob(String(hash).replace(/^#conectar=/, '').replace(/-/g, '+').replace(/_/g, '/')));
      /* Link sem Google (24/12/2026): só vale se trouxer o banco com as pessoas nele. */
      const semGoogle = d.u === undefined && d.c === undefined && enderecoSupabase(d.sb) && !!d.sc && String(d.vr || '').split(',').includes('pessoas');
      if (!semGoogle && !(typeof d.u === 'string' && typeof d.c === 'string' && d.c && enderecoValido(d.u))) return null;
      const r = semGoogle ? { url: '', chave: '' } : { url: d.u, chave: d.c };
      if (typeof d.sb === 'string' && typeof d.sc === 'string' && d.sc && enderecoSupabase(d.sb)) {
        r.supa = { url: d.sb, chave: d.sc, contagem: !!d.ct,
          virada: String(d.vr || '').split(',').filter(Boolean) };
      }
      return r;
    } catch (e) { return null; }
  }

  /* Motivos da diferença. Quem conta informa; o administrador pode corrigir na tela de tratamento. */
  const MOTIVOS = [['perda', 'Perda ou quebra'], ['vencido', 'Vencido'], ['consumo', 'Consumo não lançado'],
    ['transf', 'Transferência não lançada'], ['lanc', 'Erro de lançamento'],
    /* Sugestão nº 13: bebida que se perdeu sem quebrar — congelou e estourou, ou perdeu o gás. */
    ['congelada', 'Congelada'], ['choca', 'Choca'],
    ['nid', 'Não identificado']];
  const nomeMotivo = id => (MOTIVOS.find(m => m[0] === id) || ['', id])[1];
  /* Sobra só tem os motivos de lançamento: produto perdido (perda, vencido, consumo, congelada, choca) nunca faz sobrar. */
  const motivosPara = dif => !dif ? [] : dif < 0 ? MOTIVOS : MOTIVOS.filter(m => ['transf', 'lanc', 'nid'].includes(m[0]));
  /* Quanto da diferença ainda não tem motivo; negativo = motivos somam mais que a diferença. */
  const semMotivo = (lista, dif) => arred(Math.abs(dif || 0) - (lista || []).reduce((t, x) => t + x.q, 0));
  const textoMotivos = lista => (lista || []).map(x => nomeMotivo(x.m) + ': ' + fmt(x.q)).join('; ');
  /* O motivo vale só no dia em que foi informado. */
  const motivosDe = (estado, id, data) => { const m = (estado.motivos || {})[id]; return m && m.data === data ? m.l : []; };

  const api = { sistemaDe, controlarEm, editarProduto, copiarParaSetor, renomearFamilias, excluirGrupoNoLocal, moverParaGrupo, PERMISSOES, GRUPOS_PERM, PERFIS, PADRAO, marcasNovas, trocarMarca, nomePerfil, podeTela, permitido, empresasVisiveis, chaveSaldo, fotoSaldo, mudancasSaldo, aplicarSaldo, MOTIVOS, nomeMotivo, motivosPara, semMotivo, textoMotivos, motivosDe, ALMOX, moverGrupoDeSetor, desativarGrupoNoLocal, locaisDe, duvidaMilhar, gruposNoLocal, vincular, criarLocal, excluirLocal, renomearLocal, renomearGrupo, catPara, ajustarSetores, limparUnidades, tirarValores, temItens, excluirItem, excluirDesligado, excluirProduto, locaisDoProduto, desligarItem, reativarItem, editarItem, mesmoItem, normLogin, loginValido, loginDe, loginsDe, chaveCod, chaveLocal, linhas, ehCabecalho, saldoDaLinha, lerColado, arred, localItem, listaItens, soCadastro, juntarListas, contarItens, aplicarLista, enderecoValido, linkConexao, lerLink, grupoDe, gruposDe, nomeArq, backupSemPins, finalizacao, arquivoUsuarios, lerUsuarios, novoSetor, novaEmpresa, estadoInicial, numSistema, numsContagem, previaCadastro, importarCadastro, importarSaldo, casarSaldo, gravarSaldoPares, parecido, nomeDaLinha, importarPosicao, reorganizarPorFamilia, separarEmpresas, importarExcel, situacao, resumo, relatorio, csv, backup, lerBackup, apagarDados, fmt, norm, sinal, ROTULO };
  if (typeof module !== 'undefined') module.exports = api; else root.Core = api;
})(this);
