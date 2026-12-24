/* Relatório de faltas e sobras para print e WhatsApp: mostra a lista inteira, sem rolagem, e salva como imagem.
   dados = { titulo, sub, secoes: [{ titulo, itens: [{ nome, tipo: 'falta' | 'sobra', dif }] }], notas: [texto] } */
(function () {
  'use strict';
  const C = window.Core, $ = id => document.getElementById(id);
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
  const CORES = { falta: '#b00020', sobra: '#854D0E' };
  const valor = i => (i.tipo === 'falta' ? 'Falta ' : 'Sobra ') + C.sinal(i.dif);
  const quantos = (d, tipo) => d.secoes.reduce((n, s) => n + s.itens.filter(i => i.tipo === tipo).length, 0);
  const cheias = d => d.secoes.filter(s => s.itens.length);
  let aberto = null, visto = null;

  /* Sugestão nº 19: itens que não interessam no relatório (água de coco, por exemplo) ficam de fora
     do print. A marca é por nome, vale para todos os relatórios e mora só neste computador —
     nada vai para o Google. O rodapé sempre diz quais estão ocultos, para ninguém se enganar. */
  const OCULTOS = 'conferencia-estoque-v1-rel-ocultos';
  const lerOcultos = () => { try { return JSON.parse(localStorage.getItem(OCULTOS)) || []; } catch (e) { return []; } };
  const gravarOcultos = l => { try { localStorage.setItem(OCULTOS, JSON.stringify(l)); } catch (e) { /* sem memória: segue */ } };
  const oculto = nome => lerOcultos().some(x => C.norm(x) === C.norm(nome));
  const ocultar = nome => { if (!oculto(nome)) gravarOcultos(lerOcultos().concat(nome)); };
  /* Os nomes ocultos que apareceriam neste relatório, para o rodapé e para o botão de voltar atrás. */
  const ocultadosAqui = d => [...new Set(d.secoes.flatMap(s => s.itens.filter(i => oculto(i.nome)).map(i => i.nome)))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const semOcultos = d => Object.assign({}, d, { secoes: d.secoes.map(s => Object.assign({}, s, { itens: s.itens.filter(i => !oculto(i.nome)) })) });

  function abrir(d) {
    aberto = d;
    d = visto = semOcultos(d);
    $('relTit').textContent = d.titulo; $('relInfo').textContent = d.sub;
    $('relResumo').replaceChildren(...[['Faltas', 'falta', 'f'], ['Sobras', 'sobra', 's']].map(([t, k, cls]) => { const e = el('span', '', t + ' '); e.append(el('strong', cls, String(quantos(d, k)))); return e; }));
    const nos = cheias(d).flatMap(s => [...(s.titulo ? [el('h4', '', s.titulo)] : []), ...s.itens.map(i => {
      const l = el('div', 'relL'), q = el('b', '', valor(i));
      q.style.color = i.tipo === 'falta' ? 'var(--erro-tx)' : 'var(--tx-sobra)'; /* na tela segue o tema; CORES é só da imagem salva */
      const x = el('button', 'relX', '✕');
      x.type = 'button'; x.title = 'Não mostrar este item no relatório';
      x.setAttribute('aria-label', 'Ocultar ' + i.nome + ' do relatório');
      x.onclick = () => { ocultar(i.nome); abrir(aberto); };
      l.append(el('span', '', i.nome), q, x); return l;
    })]);
    $('relDif').replaceChildren(...(nos.length ? nos : [el('b', '', 'Nenhum item com falta ou sobra.')]));
    const escondidos = ocultadosAqui(aberto);
    const rodape = (d.notas || []).map(t => el('p', 'nota', t));
    if (escondidos.length) {
      const p = el('p', 'nota', 'Fora do relatório: ' + escondidos.join(', ') + '. ');
      const b = el('button', 'liga', 'Mostrar todos');
      b.type = 'button'; b.onclick = () => { gravarOcultos([]); abrir(aberto); };
      p.append(b); rodape.push(p);
    }
    $('relNotas').replaceChildren(...rodape);
    $('relMsg').textContent = '';
    if (!$('dRel').open) $('dRel').showModal();
    caber();
  }
  /* Mais colunas e, se ainda faltar espaço, letra menor: a lista inteira fica à vista para o print. */
  function caber() {
    const j = $('dRel'), l = $('relDif'), maximo = Math.max(1, Math.min(4, Math.floor(innerWidth * .96 / 340)));
    for (const letra of [15, 13, 12, 11]) for (let col = 1; col <= maximo; col++) {
      j.style.width = 'min(' + (col === 1 ? 560 : col * 400) + 'px,96vw)';
      l.style.columnCount = col; l.style.fontSize = letra + 'px'; l.classList.toggle('justo', letra <= 12);
      if (j.scrollHeight <= j.clientHeight + 1) return;
    }
    $('relMsg').textContent = 'A lista não cabe inteira nesta tela. Use Salvar imagem para ter todos os itens.';
  }
  addEventListener('resize', () => { if ($('dRel').open) { $('relMsg').textContent = ''; caber(); } });

  /* A imagem leva todos os itens, qualquer que seja o tamanho da tela. */
  function desenhar(d) {
    const L = 620, M = 28, ALT = 34, F = 'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';
    const cv = document.createElement('canvas'), g = cv.getContext('2d');
    const quebrar = (texto, fonte, largura) => {
      g.font = fonte; const ls = []; let l = '';
      for (const p of texto.split(' ')) { const t = l ? l + ' ' + p : p; if (l && g.measureText(t).width > largura) { ls.push(l); l = p; } else l = t; }
      return ls.concat(l || []);
    };
    const linhas = cheias(d).flatMap(s => [...(s.titulo ? [{ titulo: s.titulo }] : []), ...s.itens]);
    const col = Math.min(3, Math.max(1, Math.ceil(linhas.length / 32)));
    /* Título de seção não fica sozinho no pé da coluna. */
    const porCol = Math.ceil(linhas.length / col) + (col > 1 ? 1 : 0), colunas = [[]];
    linhas.forEach((x, n) => {
      let c = colunas[colunas.length - 1];
      if (c.length >= porCol || (x.titulo && c.length >= porCol - 1 && n < linhas.length - 1)) colunas.push(c = []);
      c.push(x);
    });
    const W = colunas.length * L + (colunas.length + 1) * M, util = W - 2 * M;
    const sub = quebrar(d.sub, '17px ' + F, util), notas = (d.notas || []).flatMap(t => quebrar(t, '15px ' + F, util));
    const topo = M + 34 + sub.length * 24 + 40, corpo = Math.max(1, ...colunas.map(c => c.length)) * ALT, H = topo + corpo + (notas.length ? 16 + notas.length * 22 : 0) + M;
    /* Escala 2 para o texto ficar nítido; o navegador limita a altura da imagem. */
    const E = Math.min(2, 16000 / H); cv.width = Math.round(W * E); cv.height = Math.round(H * E); g.scale(E, E);
    const escrever = (t, x, y, fonte, cor, lado) => { g.font = fonte; g.fillStyle = cor; g.textAlign = lado || 'left'; g.fillText(t, x, y); };
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.textBaseline = 'alphabetic';
    escrever(d.titulo, M, M + 22, '700 24px ' + F, '#17202b');
    sub.forEach((t, n) => escrever(t, M, M + 50 + n * 24, '17px ' + F, '#5d6877'));
    const yR = M + 50 + sub.length * 24 + 4, f = 'Faltas ' + quantos(d, 'falta');
    escrever(f, M, yR, '700 18px ' + F, CORES.falta); const xS = M + g.measureText(f).width + 28;
    escrever('Sobras ' + quantos(d, 'sobra'), xS, yR, '700 18px ' + F, CORES.sobra);
    if (!linhas.length) escrever('Nenhum item com falta ou sobra.', M, topo + 23, '700 17px ' + F, '#17202b');
    colunas.forEach((c, k) => c.forEach((x, n) => {
      const x0 = M + k * (L + M), y = topo + n * ALT;
      if (x.titulo) return escrever(x.titulo, x0, y + 24, '700 17px ' + F, '#172d4d');
      escrever(valor(x), x0 + L, y + 23, '700 17px ' + F, CORES[x.tipo], 'right');
      const cabe = L - g.measureText(valor(x)).width - 16; g.font = '17px ' + F;
      let nome = x.nome; while (nome.length > 4 && g.measureText(nome).width > cabe) nome = nome.slice(0, -2) + '…';
      escrever(nome, x0, y + 23, '17px ' + F, '#17202b');
      g.fillStyle = '#e6eaef'; g.fillRect(x0, y + ALT - 1, L, 1);
    }));
    notas.forEach((t, n) => escrever(t, M, topo + corpo + 30 + n * 22, '15px ' + F, '#5d6877'));
    return cv;
  }
  $('relImg').onclick = () => {
    const d = visto;
    desenhar(d).toBlob(b => {
      if (!b) return ($('relMsg').textContent = 'Não foi possível gerar a imagem.');
      const a = el('a'); a.href = URL.createObjectURL(b); a.download = d.arquivo + '.png';
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      $('relMsg').textContent = 'Imagem salva em Downloads: ' + a.download;
    }, 'image/png');
  };
  $('relFechar').onclick = () => $('dRel').close();
  window.Relatorio = { abrir, desenhar };
})();
