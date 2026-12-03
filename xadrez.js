/* Celular sem nada para contar: dois robôs jogando xadrez, interrompidos pelo administrador. */
(() => {
  /* [quem fala (0 azul, 1 dourado, 'admin' = notificação), texto, humor] */
  const FALAS = [
    [0, 'Enfim, um xadrez em paz...', 'feliz'],
    [1, 'Sua vez. Sem pressa.', 'feliz'],
    ['admin', 'Nova conferência!', 'susto'],
    [0, 'Ah, não! O admin de novo?', 'bravo'],
    [1, 'Ele não deixa a gente em paz!', 'bravo'],
    [0, 'Ontem foi recontagem...', 'triste'],
    [1, 'Hoje é conferência...', 'triste'],
    [0, 'Amanhã ele conta até as peças!', 'bravo'],
    ['admin', 'Recontagem solicitada!', 'susto'],
    [1, 'Tá, a gente vai...|Mas ninguém mexe no tabuleiro!', 'triste']
  ];
  const duracao = f => 1800 + f[1].length * 40;
  const L = '#0d1230';
  const P = (d, f, w = 5) => `<path d="${d}" fill="${f}" stroke="${L}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;
  const S = (d, c, o = 1) => `<path d="${d}" fill="${c}" opacity="${o}"/>`;
  const traco = (d, c) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="4" stroke-linecap="round"/>`;
  const junta = (x, y, r = 11) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#8b96ad" stroke="${L}" stroke-width="5"/><circle cx="${x}" cy="${y}" r="${r * .35}" fill="${L}"/>`;
  const tubo = (d, w = 15) => `<path d="${d}" fill="none" stroke="${L}" stroke-width="${w + 9}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#6c7894" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${L}" stroke-width="${w}" stroke-dasharray="2 9" opacity=".55"/>`;
  const mao = (x, y, c) => P(`M${x - 14} ${y - 12}q14-10 28 0l4 18q-6 12-18 12t-18-12z`, c) + [-6, 3, 11].map(d => traco(`M${x + d} ${y + 4}v12`, L)).join('');
  function rosto(h, cor, pisca) {
    if (pisca) return traco('M-38-34h26M12-34h26', cor) + traco('M-11-8q11 9 22 0', cor);
    if (h === 'bravo') return P('M-42-48l32 14q-4 16-20 15t-12-29zM42-48l-32 14q4 16 20 15t12-29z', '#ff7a45', 3) + traco('M-14-4q14-10 28 0', '#ff7a45');
    if (h === 'susto') return `<circle cx="-24" cy="-37" r="14" fill="${cor}" stroke="${L}" stroke-width="3"/><circle cx="24" cy="-37" r="14" fill="${cor}" stroke="${L}" stroke-width="3"/><circle cx="-24" cy="-37" r="5" fill="${L}"/><circle cx="24" cy="-37" r="5" fill="${L}"/><circle cy="-8" r="6" fill="none" stroke="${cor}" stroke-width="4"/>`;
    if (h === 'triste') return `<ellipse cx="-24" cy="-32" rx="11" ry="12" fill="${cor}"/><ellipse cx="24" cy="-32" rx="11" ry="12" fill="${cor}"/>` + traco('M-40-47l26-10M40-47l-26-10M-12-4q12-10 24 0', cor);
    return P('M-40-40q16-12 30 0l-3 14q-12 7-24 0zM40-40q-16-12-30 0l3 14q12 7 24 0z', cor, 3) + traco('M-11-8q11 9 22 0', cor);
  }
  /* tipo 'rei' (coroa) ou 'cavalo' (crina). O cavalo é espelhado para olhar para a mesa. */
  function robo(tipo, h, dy, erguido, pisca) {
    const rei_ = tipo === 'rei';
    const [c, s, claro, olho] = rei_ ? ['#3f8fd8', '#245a9c', '#8fdcff', '#7ff0ff'] : ['#e0a63c', '#a8701f', '#ffe09a', '#fff06a'];
    let r = P('M-62 138h124v16H-62z', '#6b4426') + P('M-60 154h11l-3 66h-11zM60 154h-11l3 66h11z', '#52331d', 4);
    for (const q of [-1, 1]) {
      const x = 30 * q;
      r += tubo(`M${16 * q} 128L${x} 154`, 18) + P(`M${x - 15} 158h30l-3 46h-24z`, c) + S(`M${x + 3} 162h9l-3 38h-8z`, s, .9) + P(`M${x - 19} 220v-10q2-14 19-14t19 14v10z`, s) + junta(x, 158, 15);
    }
    /* Daqui para cima o corpo balança; as pernas ficam no chão. */
    let t = tubo('M-52 46Q-92 66-80 104') + mao(-80, 110, c) + tubo('M0 96v26', 34) + P('M-34 112h68l-10 26h-48z', s)
      + P('M-58 32Q0 12 58 32L44 92Q0 116-44 92z', c) + S('M20 30q22 3 32 8l-12 50q-8 8-20 12z', s, .9) + S('M-50 36q20-10 44-11l-4 10q-20 1-32 9z', claro)
      + P('M-20 48h40l-6 30q-14 10-28 0z', L) + `<path d="${rei_ ? 'M-8 62l6 7 12-14' : 'M8 62l-6 7-12-14'}" fill="none" stroke="${olho}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`
      + P('M-14 6h28v22h-28z', '#6c7894') + junta(-56, 44, 17) + junta(56, 44, 17)
      + P(rei_ ? 'M-38-92l-8-40 24 18 22-30 22 30 24-18-8 40z' : 'M-26-96q10-42 62-40l-14 13 24 4-16 12 22 12-34 12z', claro)
      + P('M-70-48Q-70-102 0-102T70-48L62-8Q46 20 0 20T-62-8z', c) + S('M30-96q34 14 35 48l-8 38q-8 14-24 21q20-50-3-107z', s) + S('M-56-72q10-20 38-24l-3 9q-22 5-29 21z', claro)
      + P('M-54-60Q0-78 54-60L48-14Q30 4 0 4T-48-14z', '#141b3a') + rosto(h, olho, pisca);
    for (const x of [-72, 72]) t += `<circle cx="${x}" cy="-36" r="18" fill="${s}" stroke="${L}" stroke-width="5"/><circle cx="${x}" cy="-36" r="7" fill="${olho}" stroke="${L}" stroke-width="3"/>`;
    t += erguido ? tubo('M54 46Q100 40 92-6') + mao(92, -16 + erguido, c) : tubo('M54 46Q76 112 112 90') + mao(120, 88, c);
    return r + `<g transform="translate(0 ${dy})">${t}</g>`;
  }
  function peca(x, y, c) {
    return P(`M${x - 11} ${y}q12-12 6-24h10q-6 12 6 24z`, c, 3) + `<circle cx="${x}" cy="${y - 30}" r="8" fill="${c}" stroke="${L}" stroke-width="3"/>`;
  }
  function mesa() {
    let s = P('M246 414h48l10 82h-68z', '#7a4e2a') + P('M150 396h240v22H150z', '#9a6535') + P('M180 358h180l30 38H150z', '#f2e3c0');
    const larg = y => 180 + 60 * (y - 358) / 38;
    for (let r = 0; r < 3; r++) for (let c = 0; c < 8; c++) {
      if (!((r + c) % 2)) continue;
      const y0 = 360 + r * 12, w0 = larg(y0), w1 = larg(y0 + 12);
      s += S(`M${270 - w0 / 2 + w0 * c / 8} ${y0}h${w0 / 8}L${270 - w1 / 2 + w1 * (c + 1) / 8} ${y0 + 12}h${-w1 / 8}z`, '#8a5a34');
    }
    return s;
  }
  function balao(txt, quem) {
    const linhas = txt.split('|'), cx = quem ? 335 : 205, alt = 30 + 30 * linhas.length, ponta = quem ? 428 : 112;
    return `<path d="M${ponta - 14} ${22 + alt}L${ponta} ${50 + alt}L${ponta + 16} ${22 + alt}z" fill="#fff"/><rect x="${cx - 192}" y="24" width="384" height="${alt}" rx="28" fill="#fff"/>`
      + linhas.map((l, i) => `<text x="${cx}" y="${62 + 30 * i}" font-size="21" font-weight="700" fill="#172d4d">${l}</text>`).join('');
  }
  /* Aviso do administrador com cara de notificação do celular. */
  const notificacao = (txt, t) => `<g transform="translate(0 ${-130 * Math.pow(1 - Math.min(t / 300, 1), 3)})"><rect x="50" y="20" width="440" height="104" rx="26" fill="#fff"/>
<rect x="70" y="40" width="26" height="26" rx="7" fill="#172d4d"/><path d="M76 53l5 5 9-10" fill="none" stroke="#b58a45" stroke-width="3.5" stroke-linecap="round"/>
<g text-anchor="start"><text x="106" y="59" font-size="16" fill="#5d6877">Conferência de Estoque · agora</text><text x="70" y="88" font-size="19" font-weight="700" fill="#17202b">Admin</text><text x="70" y="111" font-size="19" fill="#17202b">${txt}</text></g>
<circle cx="464" cy="53" r="8" fill="#e8760c"/></g>`;
  function quadro(k, t, agora) {
    const [quem, txt, h] = FALAS[k], s = agora / 170;
    let r = '<rect width="540" height="530" rx="28" fill="url(#xzFundo)"/><ellipse cx="270" cy="500" rx="240" ry="20" fill="#000" opacity=".35"/>';
    ['rei', 'cavalo'].forEach((tipo, n) => {
      const fala = quem === n;
      const dy = fala ? -6 * Math.abs(Math.sin(s * 1.1)) : 2 * Math.sin((s + n * 7) * .35);
      const erguido = h === 'susto' || (fala && h === 'bravo') ? .1 + 6 * Math.sin(s * 1.7) : 0;
      r += `<g transform="translate(${n ? 428 : 112} 282)${n ? ' scale(-1 1)' : ''}">${robo(tipo, h, dy, erguido, h === 'feliz' && (agora + n * 1500) % 3900 < 220)}</g>`;
    });
    const mov = k ? 1 : Math.min(t / 1700, 1);
    r += mesa() + peca(212 + 36 * mov, 380 - 12 * mov - 24 * Math.sin(Math.PI * mov), '#fff') + peca(212, 384, '#fff') + peca(296, 372, '#34406a') + peca(334, 384, '#34406a');
    return r + (quem === 'admin' ? notificacao(txt, t) : balao(txt, quem));
  }
  const grad = (id, a, b) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
  window.Xadrez = svg => {
    svg.innerHTML = '<defs>' + grad('xzFundo', '#2b4a7d', '#0a1226') + '</defs><g></g>';
    const cena = svg.lastChild, parado = matchMedia('(prefers-reduced-motion:reduce)').matches;
    let k = 0, inicio = Date.now();
    const pintar = () => {
      const agora = Date.now();
      if (agora - inicio >= duracao(FALAS[k])) { k = (k + 1) % FALAS.length; inicio = agora; }
      cena.innerHTML = quadro(k, parado ? 5000 : agora - inicio, parado ? 1000 : agora);
      svg.setAttribute('aria-label', 'Robôs jogando xadrez. ' + (FALAS[k][0] === 'admin' ? 'Admin: ' : '') + FALAS[k][1].replace('|', ' '));
    };
    pintar();
    /* Para sozinho quando a tela sai (chegou o que contar). */
    const relogio = setInterval(() => { if (!svg.isConnected) return clearInterval(relogio); pintar(); }, 80);
  };
})();
