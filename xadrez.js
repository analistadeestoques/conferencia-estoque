/* Celular sem nada para contar: dois robôs jogando xadrez, interrompidos pelo administrador.
   A cena é montada uma vez; depois só as posições mudam, a cada quadro. Para com a tela escondida e quando sai da página. */
(() => {
  /* [quem fala (0 azul, 1 dourado, 'admin' = notificação, null = ninguém), texto, humor, o que acontece] */
  const FALAS = [
    [0, 'Enfim, um xadrez em paz...', 'feliz', 'joga0'],
    [1, 'Sua vez. Sem pressa.', 'feliz', 'joga1'],
    [null, '', 'feliz', 'pensa'],
    ['admin', 'Nova conferência!', 'susto'],
    [0, 'Ah, não! O admin de novo?', 'bravo', 'soco'],
    [1, 'Ele não deixa a gente em paz!', 'bravo', 'braco'],
    [0, 'Ontem foi recontagem...', 'triste'],
    [1, 'Hoje é conferência...', 'triste'],
    [0, 'Amanhã ele conta até as peças!', 'bravo', 'aponta'],
    ['admin', 'Recontagem solicitada!', 'susto'],
    [1, 'Tá, a gente vai...|Mas ninguém mexe no tabuleiro!', 'triste', 'aponta'],
    [null, '', 'feliz', 'furto']
  ];
  const duracao = f => f[3] === 'pensa' ? 2600 : f[3] === 'furto' ? 6200 : 1800 + f[1].length * 40;
  const NS = 'http://www.w3.org/2000/svg', L = '#101a33';
  const lim = (v, a, b) => Math.max(a, Math.min(b, v)), suave = x => { x = lim(x, 0, 1); return x * x * (3 - 2 * x); };
  const volta = x => { x = lim(x, 0, 1); return 1 + 2.7 * Math.pow(x - 1, 3) + 1.7 * Math.pow(x - 1, 2); }; /* passa um pouco e volta */
  const P = (d, f, w = 3) => `<path d="${d}" fill="${f}" stroke="${L}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;
  const S = (d, c, o = 1) => `<path d="${d}" fill="${c}" opacity="${o}"/>`;
  const traco = (d, c, w = 4.5) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const bola = (x, y, r, c, w = 3) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="${L}" stroke-width="${w}"/>`;
  const junta = (x, y, r) => bola(x, y, r, 'url(#xzMetal)') + `<circle cx="${x}" cy="${y}" r="${r * .36}" fill="${L}"/>`;
  const reta = (id, ...cs) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${cs.map((c, i) => `<stop offset="${i / (cs.length - 1)}" stop-color="${c}"/>`).join('')}</linearGradient>`;
  const luz = (id, a, b, c) => `<radialGradient id="${id}" cx=".34" cy=".26" r=".95"><stop offset="0" stop-color="${a}"/><stop offset=".45" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></radialGradient>`;

  /* ---------- o lugar de cada empresa ---------- */
  const nuvem = (x, y, e, c = '#fff', o = .8) => `<path transform="translate(${x} ${y}) scale(${e})" d="M0 0q-26-2-24-20q4-18 24-14q8-24 34-18q18 4 20 20q26-4 26 16q-2 16-22 16z" fill="${c}" opacity="${o}"/>`;
  const LUGARES = {
    praia: [['#8fd2f5', '#d9f2ff', '#fdf3d6'], `<circle cx="424" cy="172" r="34" fill="#ffe07a"/><circle cx="424" cy="172" r="50" fill="#ffe07a" opacity=".28"/><g class="xzNuvem">${nuvem(40, 190, .8)}${nuvem(300, 226, .6)}</g><path fill="#4aaee0" d="M0 292h540v90H0z"/><path class="xzOnda" fill="#7cc8ec" d="M-60 318q30-14 60 0t60 0 60 0 60 0 60 0 60 0 60 0 60 0 60 0 60 0 60 0V400H-60z"/><path class="xzOnda b" fill="#a8def5" d="M-60 346q30-12 60 0t60 0 60 0 60 0 60 0 60 0 60 0 60 0 60 0 60 0 60 0V410H-60z"/><path fill="#f3dba0" d="M0 372q140-18 280-4t260-8v170H0z"/>`],
    piscina: [['#c3b0f2', '#e6dcfb', '#f6ecdc'], `<g class="xzNuvem">${nuvem(70, 186, .7)}${nuvem(380, 210, .8)}</g><path fill="#8f76cf" d="M0 268h540v26H0z" opacity=".45"/><path fill="#f3e6cf" d="M0 288h540v242H0z"/><path fill="#59bfe6" d="M24 306h492l24 92H0z"/><path class="xzOnda" fill="none" stroke="#a9e4f8" stroke-width="5" d="M-60 332q15-8 30 0t30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0"/><path class="xzOnda b" fill="none" stroke="#a9e4f8" stroke-width="5" d="M-60 366q15-8 30 0t30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0"/>`],
    cidade: [['#a5dccd', '#dcf3ec', '#eef7f2'], `<g class="xzNuvem">${nuvem(60, 176, .7)}${nuvem(350, 196, .6)}</g><path fill="#93cbbb" d="M0 400V250h60v-40h70v70h50v-90h76v60h54v-84h64v100h50v-56h70v36h46v164z"/><path fill="#6fb3a1" d="M0 400V300h90v-34h86v52h70v-26h92v40h70v-62h84v44h48v86z"/><g fill="#fff3b8">${[[22, 318], [52, 318], [108, 284], [136, 284], [108, 308], [264, 310], [292, 310], [424, 288], [452, 288], [424, 312], [512, 330]].map(([x, y], i) => `<path class="xzJanela" style="animation-delay:${-i * .9}s" d="M${x} ${y}h14v13h-14z"/>`).join('')}</g><path fill="#8ea3a0" d="M0 392h540v138H0z"/><path stroke="#fff" stroke-width="5" stroke-dasharray="34 26" d="M0 476H540" opacity=".7"/>`],
    noite: [['#3a1230', '#7d2a54', '#c26a8f'], `<g fill="#ffe6a6">${[[60, 160], [140, 196], [196, 150], [330, 172], [486, 200], [300, 214], [30, 220]].map(([x, y], i) => `<path class="xzEstrela" style="animation-delay:${-i * .5}s" d="M${x} ${y - 9}l2.6 6.4 6.4 2.6-6.4 2.6-2.6 6.4-2.6-6.4-6.4-2.6 6.4-2.6z"/>`).join('')}<path d="M414 142a40 40 0 1 0 34 62a34 34 0 0 1-34-62z"/></g><g class="xzNuvem">${nuvem(90, 262, 1, '#d88aa9', .7)}${nuvem(330, 280, 1.1, '#d88aa9', .7)}</g><path fill="#8d3b63" d="M0 340q60-46 130-14q60-48 140-8q70-44 140-4q60-34 130-6v222H0z"/><path fill="#6b274a" d="M0 404q120-22 270-10t270-6v142H0z"/>`],
    cristal: [['#b9c9de', '#e2eaf4', '#eef2f8'], `<path fill="#a9bad0" d="M0 400V270l86-80 74 90 92-126 96 130 84-96 108 110v102z"/><path fill="#c9d6e6" d="M86 190l74 90-56 120H40zM252 154l96 130-60 116h-64zM432 188l108 110v102h-90z" opacity=".75"/><g fill="#fff">${[[86, 178], [252, 142], [432, 176], [348, 262]].map(([x, y], i) => `<path class="xzEstrela" style="animation-delay:${-i * .7}s" d="M${x} ${y - 13}l3.4 9.6 9.6 3.4-9.6 3.4-3.4 9.6-3.4-9.6-9.6-3.4 9.6-3.4z"/>`).join('')}</g><path fill="#93a6bf" d="M0 384l170-10 190 8 180-10v158H0z"/>`],
    padrao: [['#2b4a7d', '#1a2f57', '#0a1226'], '']
  };
  const LUGAR = n => /beach/i.test(n) ? 'praia' : /a&b/i.test(n) ? 'piscina' : /shangri/i.test(n) ? 'cidade' : /status/i.test(n) ? 'noite' : /diamond/i.test(n) ? 'cristal' : 'padrao';

  /* ---------- os robôs ---------- */
  const COR = [{ c: 'xzAz', s: '#1f5597', claro: '#a6e4ff', olho: '#7ff0ff' }, { c: 'xzOu', s: '#9a6416', claro: '#ffe7ae', olho: '#fff06a' }];
  const olhos = (h, o) => h === 'bravo' ? S('M-42-48l32 14q-4 16-20 15t-12-29zM42-48l-32 14q4 16 20 15t12-29z', '#ff7a45')
    : h === 'susto' ? [-24, 24].map(x => `<circle cx="${x}" cy="-37" r="14" fill="${o}"/><circle cx="${x}" cy="-37" r="5" fill="${L}"/>`).join('')
      : h === 'triste' ? [-24, 24].map(x => `<ellipse cx="${x}" cy="-31" rx="11" ry="12" fill="${o}"/>`).join('') + traco('M-40-47l26-10M40-47l-26-10', o)
        : S('M-40-40q16-13 30 0l-3 15q-12 7-24 0zM40-40q-16-13-30 0l3 15q12 7 24 0z', o);
  const boca = (h, o) => h === 'bravo' ? traco('M-14-4q14-10 28 0', '#ff7a45') : h === 'susto' ? `<circle cy="-8" r="6.500" fill="none" stroke="${o}" stroke-width="4.500"/>` : h === 'triste' ? traco('M-12-4q12-10 24 0', o) : traco('M-12-9q12 11 24 0', o);
  const HUM = ['feliz', 'susto', 'bravo', 'triste'];
  function corpoRobo(n) {
    const { c, s, claro, olho } = COR[n], rei = !n;
    let pes = P('M-62 138h124v16H-62z', 'url(#xzMad)') + P('M-60 154h11l-3 66h-11zM60 154h-11l3 66h11z', '#52331d', 2.500);
    for (const q of [-1, 1]) {
      const x = 30 * q;
      pes += traco(`M${16 * q} 126L${x} 154`, L, 25) + traco(`M${16 * q} 126L${x} 154`, '#7c89a6', 18) + P(`M${x - 15} 158h30l-3 46h-24z`, `url(#${c})`)
        + `<g class="xzPe${q > 0 ? n : ''}">` + P(`M${x - 19} 220v-10q2-14 19-14t19 14v10z`, s) + '</g>' + junta(x, 158, 14);
    }
    const tronco = traco('M0 94v28', L, 42) + traco('M0 94v28', '#7c89a6', 34) + P('M-34 112h68l-10 26h-48z', s) + P('M-58 32Q0 12 58 32L44 92Q0 116-44 92z', `url(#${c})`)
      + S('M-50 37q20-10 44-11l-4 9q-20 1-32 9z', '#fff', .55) + P('M-21 47h42l-6 31q-15 11-30 0z', '#141f42') + `<g class="xzPeito">${traco(rei ? 'M-9 62l7 8 13-16' : 'M9 62l-7 8-13-16', olho, 5.500)}</g>` + P('M-14 4h28v24h-28z', 'url(#xzMetal)') + junta(-56, 44, 16) + junta(56, 44, 16);
    const cabeca = P(rei ? 'M-38-92l-8-40 24 18 22-30 22 30 24-18-8 40z' : 'M-26-96q10-42 62-40l-14 13 24 4-16 12 22 12-34 12z', `url(#${rei ? 'xzCoroa' : 'xzCrina'})`)
      + (rei ? `<circle cx="0" cy="-140" r="5" fill="${olho}"/><circle cx="-45" cy="-131" r="4" fill="${olho}"/><circle cx="45" cy="-131" r="4" fill="${olho}"/>` : '')
      + [-72, 72].map(x => bola(x, -36, 17, s) + `<circle class="xzLuz" cx="${x}" cy="-36" r="7" fill="${olho}"/>`).join('')
      + P('M-70-48Q-70-102 0-102T70-48L62-8Q46 20 0 20T-62-8z', `url(#${c})`) + S('M-58-70q12-24 44-26l-3 9q-26 5-34 24z', '#fff', .6)
      + P('M-54-60Q0-78 54-60L48-14Q30 4 0 4T-48-14z', 'url(#xzVisor)') + S('M-46-57q22-9 48-9l-22 60q-16-3-22-10z', '#fff', .07)
      + '<g class="xzRosto">' + HUM.map(h => `<g class="xzO ${h}">${olhos(h, olho)}</g><g class="xzB ${h}">${boca(h, olho)}</g>`).join('') + '</g>';
    return { pes, tronco, cabeca };
  }
  const maoDes = c => P('M-15-12q15-11 30 0l4 18q-6 13-19 13t-19-13z', `url(#${c})`) + [-6, 3, 11].map(d => traco(`M${d - 2} 5v11`, L, 2.500)).join('');
  const bracoDes = n => `<g class="xzBr"><path stroke="${L}" stroke-width="24"/><path stroke="#7c89a6" stroke-width="17"/><path stroke="${L}" stroke-width="17" stroke-dasharray="2 9" opacity=".4"/><circle r="9" fill="url(#xzMetal)" stroke="${L}" stroke-width="3"/><g class="xzMao">${maoDes(COR[n].c)}</g></g>`;

  /* ---------- tabuleiro: coluna 0 é a do azul, 7 a do dourado ---------- */
  const casa = (c, r) => { const f = (r + .5) / 8; return [270 + (c - 3.500) / 4 * (90 + 34 * f), 350 + 48 * f, .82 + .26 * f]; };
  const INICIO = [['a', 0, 0, 1, 'torre'], ['b', 0, 0, 3, 'rei'], ['c', 0, 0, 5, 'dama'], ['d', 0, 1, 2, 'peao'], ['e', 0, 1, 4, 'peao'], ['f', 0, 1, 6, 'peao'],
    ['g', 1, 7, 1, 'torre'], ['h', 1, 7, 3, 'rei'], ['i', 1, 7, 6, 'cavalo'], ['j', 1, 6, 2, 'peao'], ['k', 1, 6, 4, 'peao'], ['l', 1, 6, 5, 'peao']];
  function pecaDes(tipo, lado) {
    const f = `url(#${lado ? 'xzPp' : 'xzPb'})`, b = '<ellipse cy="1" rx="12" ry="4" fill="#000" opacity=".25"/>';
    if (tipo === 'peao') return b + P('M-10 0q-1-5 4-6q3-7 2-12h8q-1 5 2 12q5 1 4 6z', f, 2) + bola(0, -22, 6.500, f, 2);
    if (tipo === 'torre') return b + P('M-11 0q-1-5 3-6l2-18h-4v-9h5v4h3v-4h4v4h3v-4h5v9h-4l2 18q4 1 3 6z', f, 2);
    if (tipo === 'cavalo') return b + P('M-11 0q-1-5 3-7q8-8 5-13l-9 4q-4-4 0-9q3-10 13-11q12 4 10 20q-2 7-1 9q3 2 2 7z', f, 2);
    if (tipo === 'dama') return b + P('M-11 0q-1-5 3-6q4-9 3-18l-6-11 6 4 5-7 5 7 6-4-6 11q-1 9 3 18q4 1 3 6z', f, 2) + bola(0, -39, 3, f, 2);
    return b + P('M-11 0q-1-5 3-6q4-9 2-19q-6-8 6-9q12 1 6 9q-2 10 2 19q4 1 3 6z', f, 2) + traco('M0-35v-11M-4.500-41h9', lado ? '#26345c' : '#c9d3e2', 3.500);
  }
  function mesa() {
    let s = '<ellipse cx="270" cy="496" rx="70" ry="9" fill="#000" opacity=".22"/>' + P('M248 416h44l10 80h-64z', 'url(#xzMad)') + P('M144 400h252v20q-4 6-10 6H154q-6 0-10-6z', 'url(#xzMad)') + P('M174 346h192l30 54H144z', '#7a4a25') + S('M180 350h180l24 48H156z', '#f5e6c6');
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if ((r + c) % 2) {
      const q = (cc, f) => (270 + (cc - 4) / 4 * (90 + 24 * f)).toFixed(1), a = r / 8, b = (r + 1) / 8;
      s += S(`M${q(c, a)} ${350 + 48 * a}H${q(c + 1, a)}L${q(c + 1, b)} ${350 + 48 * b}H${q(c, b)}z`, '#a06a3c');
    }
    return s;
  }
  function balao(txt, quem) {
    const l = txt.split('|'), cx = quem ? 335 : 205, alt = 30 + 30 * l.length, ponta = quem ? 428 : 112;
    return `<rect x="${cx - 192}" y="29" width="384" height="${alt}" rx="28" fill="#0a1830" opacity=".16"/><path d="M${ponta - 14} ${22 + alt}L${ponta} ${48 + alt}L${ponta + 16} ${22 + alt}z" fill="#fff"/><rect x="${cx - 192}" y="24" width="384" height="${alt}" rx="28" fill="#fff"/>`
      + l.map((x, i) => `<text x="${cx}" y="${62 + 30 * i}" font-size="21" font-weight="700" fill="#172d4d">${x}</text>`).join('');
  }
  const notificacao = txt => `<rect x="50" y="26" width="440" height="104" rx="26" fill="#0a1830" opacity=".18"/><rect x="50" y="20" width="440" height="104" rx="26" fill="#fff"/><rect x="70" y="40" width="26" height="26" rx="7" fill="#172d4d"/><path d="M76 53l5 5 9-10" fill="none" stroke="#f0b429" stroke-width="3.500" stroke-linecap="round"/>
<g text-anchor="start"><text x="106" y="59" font-size="16" fill="#5d6877">Conferência de Estoque · agora</text><text x="70" y="88" font-size="19" font-weight="700" fill="#17202b">Admin</text><text x="70" y="111" font-size="19" fill="#17202b">${txt}</text></g><circle cx="464" cy="53" r="8" fill="#e8760c"/>`;

  window.Xadrez = (svg, empresa) => {
    const [ceu, fundo] = LUGARES[LUGAR(empresa || '')], parado = matchMedia('(prefers-reduced-motion:reduce)').matches;
    const c = [corpoRobo(0), corpoRobo(1)], onde = n => `translate(${n ? 428 : 112} 282)${n ? ' scale(-1 1)' : ''}`;
    const estilo = `<defs>${reta('xzCeu', ...ceu)}</defs><rect width="540" height="530" fill="url(#xzCeu)"/>${fundo.replace(/ class="[^"]*"| style="[^"]*"/g, '')}`;
    svg.style.background = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="' + NS + '" viewBox="0 0 540 530">' + estilo + '</svg>')}") center/100% 100%`; svg.style.borderRadius = '5.2%';
    svg.innerHTML = `<defs>${luz('xzAz', '#8cc9ff', '#3f8fd8', '#1f5597')}${luz('xzOu', '#ffe08c', '#e6a935', '#a56b16')}${reta('xzMetal', '#dfe6f0', '#8794ac')}${reta('xzMad', '#b47a45', '#7a4a25')}${reta('xzCoroa', '#d9f4ff', '#6fc3f0')}${reta('xzCrina', '#fff2cc', '#f0bf58')}${reta('xzVisor', '#26345f', '#0c1430')}${reta('xzPb', '#ffffff', '#c6d2e3')}${reta('xzPp', '#5a6da3', '#26345c')}
<clipPath id="xzCorte"><rect width="540" height="530" rx="28"/></clipPath></defs>
<g class="xz${parado ? ' xzParado' : ''}" clip-path="url(#xzCorte)"><ellipse cx="112" cy="503" rx="78" ry="12" opacity=".25"/><ellipse cx="428" cy="503" rx="78" ry="12" opacity=".25"/>
${[0, 1].map(n => `<g transform="${onde(n)}">${bracoDes(n)}<g class="xzPes">${c[n].pes}</g><g class="xzCorpo">${c[n].tronco}<g class="xzCab">${c[n].cabeca}</g></g></g>`).join('')}
${mesa()}<g class="xzPecas"></g>${[0, 1].map(n => `<g transform="${onde(n)}">${bracoDes(n)}</g>`).join('')}<g class="xzEfeito"></g><g class="xzFala"></g></g>`;
    const raiz = svg.querySelector('.xz'), todos = s => [...raiz.querySelectorAll(s)], bracos = todos('.xzBr'), fala = raiz.querySelector('.xzFala'), efeito = raiz.querySelector('.xzEfeito'), camada = raiz.querySelector('.xzPecas');
    const robos = [0, 1].map(n => ({ n, corpo: todos('.xzCorpo')[n], cab: todos('.xzCab')[n], rosto: todos('.xzRosto')[n], tras: bracos[n], frente: bracos[n + 2], v: {} }));
    for (const r of robos) for (const h of HUM) r[h] = [...r.rosto.querySelectorAll('.' + h)];
    let pecas = [];
    const arrumar = () => { camada.innerHTML = ''; pecas = INICIO.map(([id, lado, col, lin, tipo]) => { const g = document.createElementNS(NS, 'g'); g.innerHTML = pecaDes(tipo, lado); camada.append(g); const [x, y, e] = casa(col, lin); return { id, g, x, y, e, alt: 0, px: x, py: y }; }); ordenar(); };
    const ordenar = () => pecas.slice().sort((a, b) => a.y - b.y).forEach(p => camada.append(p.g));
    const pega = id => pecas.find(p => p.id === id);
    /* Braço de duas partes: acha o cotovelo entre o ombro e a mão. */
    function dobra(g, sx, sy, tx, ty, lado, giro) {
      const dx = tx - sx, dy = ty - sy, d = Math.hypot(dx, dy) || 1, T = Math.max(46, d / 2 + 2); /* se a peça está longe, o braço estica */
      const m = Math.sqrt(T * T - d * d / 4), cx = sx + dx / 2 - dy / d * m * lado, cy = sy + dy / 2 + dx / d * m * lado, f = v => v.toFixed(1), [a, b, e, j, mao] = g.children;
      const cam = `M${f(sx)} ${f(sy)}L${f(cx)} ${f(cy)}L${f(sx + dx)} ${f(sy + dy)}`;
      for (const p of [a, b, e]) { poe(p, 'd', cam); poe(p, 'fill', 'none'); poe(p, 'stroke-linecap', 'round'); poe(p, 'stroke-linejoin', 'round'); }
      poe(j, 'cx', f(cx)); poe(j, 'cy', f(cy)); poe(mao, 'transform', `translate(${f(sx + dx)} ${f(sy + dy)}) rotate(${f(giro)})`);
    }
    /* Só escreve o que mudou; e cada valor vai até o alvo com um pouco de balanço. */
    const poe = (e, a, v) => { const q = e.xzv || (e.xzv = {}); if (q[a] !== v) { q[a] = v; e.setAttribute(a, v); } };
    const mola = (r, nome, alvo, dt, forca = 130, freio = 17) => { const v = r.v[nome] || (r.v[nome] = { x: alvo, d: 0 }); const m = dt / 3; for (let i = 0; i < 3; i++) { v.d += ((alvo - v.x) * forca - v.d * freio) * m; v.x += v.d * m; } return v.x; };
    let brilhoAntes = '', k = 0, t = 0, antes = 0, tremor = 0, bateu = false, fez = '', cutucado = [-9e9, -9e9];

    function levar(id, col, lin, rel, ini, dur) { /* a peça acompanha a mão */
      const p = pega(id); if (!p) return null;
      if (p.de === undefined) { p.de = [p.x, p.y, p.e]; }
      const q = suave((rel - ini) / dur), [x, y, e] = casa(col, lin);
      p.x = p.de[0] + (x - p.de[0]) * q; p.y = p.de[1] + (y - p.de[1]) * q; p.e = p.de[2] + (e - p.de[2]) * q; p.alt = 30 * Math.sin(Math.PI * q);
      return p;
    }
    function quadro(dt, agora) {
      const [quem, , h, faz] = FALAS[k], s = agora / 1000, dur = duracao(FALAS[k]);
      tremor *= Math.exp(-dt * 5);
      let brilho = '';
      for (const r of robos) {
        const n = r.n, fala_ = quem === n, meu = (x, y) => [n ? 428 - x : x - 112, y - 282];
        let humor = h, cy = Math.sin(s * 1.9 + n * 2) * 1.8, inc = 0, cab = Math.sin(s * .8 + n * 3) * 1.600, cabY = 0, olhaX = 4, olhaY = 3, mF = [104, 96], mT = [-80, 108], gF = 0, gT = 0, falando = fala_ && t < dur * .62;
        if (falando) { cy -= 3 * Math.abs(Math.sin(s * 7)); cab += 3 * Math.sin(s * 5.500); }
        if (h === 'susto') { const q = Math.exp(-t / 420); cy -= 20 * Math.abs(Math.sin(t / 95)) * q; inc = -5; olhaX = 0; olhaY = -7; cab = 4 * Math.sin(s * 22) * q; mF = [88, -22 + 6 * Math.sin(s * 13)]; mT = [-92, -14 + 6 * Math.cos(s * 13)]; gF = 180; gT = 180; }
        if (h === 'triste') { cabY = 7; cab = 5 + 1.500 * Math.sin(s * 1.300); olhaY = 6; inc = 3; mT = [-70, 116]; if (fala_) { mF = [40, 6]; gF = 150; } }
        if (h === 'bravo') { olhaX = fala_ ? 0 : 5; if (!fala_) cab = 3 * Math.sin(s * 9); }
        /* jogada: vai até a peça, leva e solta */
        const jog = faz === 'joga' + n ? [n ? 'i' : 'e', n ? 5 : 3, n ? 5 : 4] : null;
        if (jog) {
          const p = levar(jog[0], jog[1], jog[2], t, 700, 800), a = meu(p.x, p.y - 30 * p.e - p.alt);
          if (t < 1750) { mF = a; inc = 7; olhaY = 8; olhaX = 6; }
          if (t > 1500 && fez !== faz) { fez = faz; tremor = .25; ordenar(); }
        } else if (/^joga/.test(faz || '')) { olhaY = 8; olhaX = 6; }
        if (faz === 'pensa' && n === 0) { mF = [30, 12]; gF = 160; cab = 7; olhaX = 6; olhaY = 8; for (let i = 0; i < 3; i++) brilho += `<circle cx="${150 + i * 26}" cy="${112 - i * 12}" r="${6 + i * 2.500}" fill="#fff" opacity="${lim(Math.sin(s * 4 - i * .9) + .6, .15, 1).toFixed(2)}"/>`; }
        if (faz === 'pensa' && n === 1) { mF = [100, 88 + 5 * Math.max(0, Math.sin(s * 14))]; olhaX = 5; }
        if (faz === 'soco' && fala_) { const q = t % 900; const bate = t < 1800; mF = bate ? [92, q < 420 ? 96 - 78 * suave(q / 420) : 18 + 82 * suave((q - 420) / 110)] : [104, 96]; inc = 5; if (bate && q > 530 && !bateu) { bateu = true; tremor = 1; } if (q < 420) bateu = false; }
        if (faz === 'braco' && fala_) { mF = [94, -18 + 14 * Math.sin(s * 11)]; mT = [-94, -8 - 14 * Math.sin(s * 11)]; gF = gT = 180; cy -= 4 * Math.abs(Math.sin(s * 8)); }
        if (faz === 'aponta' && fala_) { const q = Math.floor(t / 330) % 4; mF = meu(n ? 330 - q * 14 : 210 + q * 14, 330 - 8 * Math.abs(Math.sin(t / 105))); olhaY = 8; inc = 6; }
        /* final: o azul se distrai, o dourado some com uma peça */
        if (faz === 'furto') {
          if (n === 0) { const vira = t > 500 && t < 3500; humor = t > 4000 ? 'susto' : 'feliz'; olhaX = vira ? -9 : 5; olhaY = vira ? -5 : 9; cab = vira ? -9 : t > 3500 ? 7 : 0; if (vira) { mF = [84, -10 + 3 * Math.sin(s * 3)]; gF = 180; } if (t > 4000) { mF = [36, 8]; gF = 150; brilho += `<text x="112" y="${118 - 8 * Math.abs(Math.sin(s * 4))}" font-size="46" font-weight="800" fill="#fff" stroke="${L}" stroke-width="7" paint-order="stroke">?</text>`; } }
          else {
            const p = pega('e'); humor = 'feliz'; inc = t > 900 && t < 2300 ? 9 : 0;
            if (p) {
              if (t > 900 && t < 1500) { mF = meu(p.px, p.py - 26); olhaX = 7; olhaY = 8; }
              else if (t >= 1500 && t < 2600) { const q = suave((t - 1500) / 1000); p.x = p.px + (404 - p.px) * q; p.y = p.py + (344 - p.py) * q; p.alt = 46 * Math.sin(Math.PI * q); mF = meu(p.x, p.y - 30 - p.alt); if (q > .97) p.g.style.opacity = 0; }
              else if (t >= 2600) { p.g.style.opacity = 0; mF = [104, 96]; }
            }
            if (t > 2600) { cab = 6 * Math.sin(s * 3.200); olhaX = -7; olhaY = -6; for (let i = 0; i < 2; i++) { const u = ((s * .55 + i * .5) % 1); brilho += `<text x="${(478 + 14 * Math.sin(u * 7)).toFixed(1)}" y="${(196 - 62 * u).toFixed(1)}" font-size="28" fill="#fff" stroke="${L}" stroke-width="5" paint-order="stroke" opacity="${(Math.sin(Math.PI * u)).toFixed(2)}">♪</text>`; } }
          }
        }
        if (humor === 'bravo' && fala_) for (let i = 0; i < 4; i++) { const u = (s * 1.100 + i * .25) % 1, x = (n ? 428 : 112) + (i % 2 ? 1 : -1) * (88 + 26 * u); brilho += `<circle cx="${x.toFixed(1)}" cy="${(236 - 40 * u).toFixed(1)}" r="${(5 + 11 * u).toFixed(1)}" fill="#fff" opacity="${(.75 * (1 - u)).toFixed(2)}"/>`; }
        if (humor === 'susto') brilho += `<path transform="translate(${(n ? 428 + 76 : 112 - 76)} ${(176 + (t % 900) / 28).toFixed(1)})" d="M0-12q9 13 0 19q-9-6 0-19z" fill="#8fe0ff" stroke="${L}" stroke-width="2"/>`;
        /* toque no robô: ele pula e acena */
        const toque = agora - cutucado[n]; if (toque < 1300) { cy -= 26 * Math.abs(Math.sin(toque / 210)) * (1 - toque / 1300); if (!jog) { mF = [92, -20 + 14 * Math.sin(toque / 70)]; gF = 180; } humor = 'feliz'; }
        cy = mola(r, 'cy', cy, dt, 260, 24); inc = mola(r, 'inc', inc, dt, 90, 14); cab = mola(r, 'cab', cab, dt, 120, 13); cabY = mola(r, 'cabY', cabY, dt); olhaX = mola(r, 'ox', olhaX, dt, 200, 26); olhaY = mola(r, 'oy', olhaY, dt, 200, 26);
        const solto = jog || faz === 'soco' || faz === 'furto', fx = mola(r, 'fx', mF[0], dt, solto ? 620 : 170, solto ? 46 : 21), fy = mola(r, 'fy', mF[1], dt, solto ? 620 : 170, solto ? 46 : 21), tx = mola(r, 'tx', mT[0], dt, 170, 19), ty = mola(r, 'ty', mT[1], dt, 170, 19);
        gF = mola(r, 'gf', gF, dt, 170, 24); gT = mola(r, 'gt', gT, dt, 170, 24);
        poe(r.corpo, 'transform', `translate(0 ${cy.toFixed(2)}) rotate(${inc.toFixed(2)} 0 124)`);
        poe(r.cab, 'transform', `translate(0 ${cabY.toFixed(2)}) rotate(${cab.toFixed(2)} 0 14)`);
        poe(r.rosto, 'transform', `translate(${olhaX.toFixed(2)} ${olhaY.toFixed(2)})`);
        const pisca = (agora + n * 1700) % 4300, fecha = pisca < 170 && humor !== 'susto' ? Math.abs(pisca - 85) / 85 : 1, abre = falando ? 1 + .9 * Math.abs(Math.sin(s * 13)) : 1;
        for (const m of HUM) { const q = mola(r, 'h' + m, m === humor ? 1 : 0, dt, 300, 34), [o, b] = r[m]; const v = lim(q, 0, 1).toFixed(2), some = v < .03 ? 'none' : 'inline'; poe(o, 'opacity', v); poe(b, 'opacity', v); poe(o, 'display', some); poe(b, 'display', some);
          if (q > .02) { poe(o, 'transform', `translate(0 ${(-35 * (1 - fecha)).toFixed(1)}) scale(1 ${lim(fecha, .08, 1).toFixed(2)})`); poe(b, 'transform', `translate(0 ${(-8 + 8 * abre).toFixed(1)}) scale(1 ${abre.toFixed(2)})`); } }
        /* ombros acompanham o corpo */
        const a = inc * Math.PI / 180, om = (x, y) => [x * Math.cos(a) - (y - 124) * Math.sin(a), 124 + x * Math.sin(a) + (y - 124) * Math.cos(a) + cy], [ax, ay] = om(56, 46), [bx, by] = om(-56, 46);
        dobra(r.frente, ax, ay, fx, fy, 1, gF); dobra(r.tras, bx, by, tx, ty, mola(r, 'lt', mT[1] < 40 ? -1 : 1, dt, 260, 30), -gT);
      }
      for (const [i, p] of pecas.entries()) { const pulo = tremor * 15 * Math.abs(Math.sin(s * 15 + i * 1.300)), g = tremor * 13 * Math.sin(s * 17 + i * 2); poe(p.g, 'transform', `translate(${p.x.toFixed(1)} ${(p.y - p.alt - pulo).toFixed(1)}) rotate(${g.toFixed(1)}) scale(${p.e.toFixed(3)})`); }
      if (brilho !== brilhoAntes) efeito.innerHTML = brilhoAntes = brilho;
      /* balão cresce da ponta; aviso desce e vibra */
      if (quem === 'admin') { const y = -140 * (1 - volta(t / 380)), v = t > 380 && t < 900 ? 3.500 * Math.sin(t / 14) : 0; poe(fala, 'transform', `translate(${v.toFixed(1)} ${y.toFixed(1)})`); poe(fala, 'opacity', 1); }
      else if (quem !== null) { const px = quem ? 428 : 112, py = 48 + 30 + 30 * FALAS[k][1].split('|').length, e = volta(t / 260), sai = lim((dur - t) / 140, 0, 1); poe(fala, 'transform', `translate(${px} ${py}) scale(${(.6 + .4 * e).toFixed(3)}) translate(${-px} ${-py})`); poe(fala, 'opacity', Math.min(suave(t / 140), sai).toFixed(2)); }
    }
    function entrar(novo) {
      k = novo; t = 0; fez = ''; bateu = false;
      const [quem, txt] = FALAS[k];
      if (!k) arrumar();
      for (const p of pecas) { p.de = undefined; p.px = p.x; p.py = p.y; p.alt = 0; }
      fala.innerHTML = quem === null ? '' : quem === 'admin' ? notificacao(txt) : balao(txt, quem);
      if (quem === 'admin') tremor = .7;
      if (txt) svg.setAttribute('aria-label', 'Robôs jogando xadrez. ' + (quem === 'admin' ? 'Admin: ' : '') + txt.replace('|', ' '));
    }
    entrar(0);
    if (parado) { /* sem movimento: troca só a fala e a expressão */
      const mostra = () => { t = 5000; for (const r of robos) r.v = {}; quadro(0, 1000); }; mostra();
      const relogio = setInterval(() => { if (!svg.isConnected) return clearInterval(relogio); do entrar((k + 1) % FALAS.length); while (FALAS[k][0] === null); tremor = 0; mostra(); }, 3200);
      return;
    }
    svg.style.touchAction = 'manipulation';
    svg.onclick = e => { const q = svg.getBoundingClientRect(); cutucado[e.clientX < q.left + q.width / 2 ? 0 : 1] = performance.now(); };
    const passo = agora => {
      if (!svg.isConnected) return; /* chegou o que contar */
      requestAnimationFrame(passo);
      const dt = (agora - antes) / 1000; if (antes && dt < .03) return; /* 30 quadros por segundo: liso e poupa a bateria */
      antes = agora; const d = lim(dt, 0, .05); t += d * 1000;
      if (t >= duracao(FALAS[k])) entrar((k + 1) % FALAS.length);
      quadro(d, agora);
    };
    requestAnimationFrame(passo);
  };
})();
