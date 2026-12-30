/* Celular sem nada para contar: o mundo de quem fez o app (30/12/2026). Um analista anda por um planeta com os cinco lugares,
   conta o que há em cada um, e a contagem vira gráfico. Começa pelo lugar da empresa aberta.
   Só move camadas prontas (transform e opacity): leve, sem internet, e para quando a tela sai ou fica escondida. */
(function () {
  'use strict';
  const R = 330, CX = 270, CY = 690, EU = 1.04, TOPO = CY - R; /* palco de 540 x 530 */
  /* objeto do lugar [figura, altura], o que se conta, enfeites do caminho, céu e chão */
  const LUGARES = [
    { k: 'pb', marco: ['guardasol', 190], itens: ['agua', 'latinha', 'picole'], beira: [['coqueiro', 150], ['caixote', 58]], ceu: '#7fcaf0,#d5f0fd 62%,#fff3d2', chao: '#f0d596', cor: '#2f86c9' },
    { k: 'ab', marco: ['piscina', 168], itens: ['drink', 'taca', 'batata'], beira: [['arvore', 142], ['caixa', 74]], ceu: '#b7a2ee,#e6dcfb 60%,#fdeed6', chao: '#d9cdf2', cor: '#7a5cc4' },
    { k: 'sh', marco: ['hotel', 212], itens: ['saco', 'queijo', 'xicara'], beira: [['arvore', 134], ['caixote', 58]], ceu: '#93d6c6,#d9f2ea 60%,#f3f7e8', chao: '#9ccfb9', cor: '#1f8a7c' },
    { k: 'st', marco: ['letreiro', 186], itens: ['garrafa', 'latinhalaranja', 'bombom'], beira: [['arvore', 128], ['caixa', 74]], ceu: '#2a0f2b,#7a2c59 58%,#d3789b', chao: '#8a4a70', cor: '#c14d84', noite: true },
    { k: 'di', marco: ['diamante', 140], itens: ['garrafa', 'suco', 'rolo'], beira: [['coqueiro', 142], ['caixote', 58]], ceu: '#9db6d6,#dbe5f2 60%,#f4f6fb', chao: '#b4c3d7', cor: '#5d7291' }];
  const ANDA = [0, 14], ANOTA = [14, 8], FESTA = [22, 10], LQ = 168, AQ = 224;
  const TANDA = 2500, TCONTA = 3300, TFIM = 5200, PASSO = 128;
  const el = (cls, pai, estilo) => { const e = document.createElement('div'); e.className = cls; if (estilo) e.style.cssText = estilo; if (pai) pai.append(e); return e; };
  const img = (nome, pai, alt) => { const i = new Image(); i.src = 'objetos/' + nome + '.webp'; i.alt = ''; i.draggable = false; if (alt) i.style.height = alt + 'px'; pai.append(i); return i; };
  const lim = (v, a, b) => Math.max(a, Math.min(b, v)), suave = x => { x = lim(x, 0, 1); return x * x * (3 - 2 * x); };
  const pula = x => { x = lim(x, 0, 1); return x ? 1 + 2.7 * Math.pow(x - 1, 3) + 1.7 * Math.pow(x - 1, 2) : 0; };

  const LUGAR_DE = empresa => { const n = String(empresa || '').toLowerCase(); return Math.max(0, LUGARES.findIndex(l => ({ pb: /beach/, ab: /a&b/, sh: /shangri/, st: /status/, di: /diamond/ })[l.k].test(n))); };

  /* Contagem enviada (30/12/2026): enquanto espera a resposta, o analista anota; quando o banco confirma, a prancheta voa até o
     computador e ganha o visto. Só foi() comemora. Dura uns 3 segundos e fica parada: não segura ninguém. */
  window.Envio = (caixa, empresa) => {
    const l = LUGARES[LUGAR_DE(empresa)], parado = matchMedia('(prefers-reduced-motion:reduce)').matches;
    caixa.replaceChildren(); caixa.className = 'mundo mEnvio'; caixa.setAttribute('aria-hidden', 'true');
    const palco = el('mPalco', caixa), medir = () => { palco.style.transform = 'scale(' + caixa.clientWidth / 540 + ')'; };
    medir(); if (window.ResizeObserver) new ResizeObserver(medir).observe(caixa);
    el('mCeu', palco, 'background:linear-gradient(180deg,' + l.ceu + ')');
    const chao = el('mChaoE', palco, 'background:' + l.chao), fundo = el('mFundoE', palco); img(l.marco[0], fundo, l.marco[1] * .72); img(l.beira[0][0], el('mFundoE dir', palco), 118);
    el('mSombra', palco, 'left:82px;top:266px'); el('mSombra', palco, 'left:352px;top:268px;width:118px');
    const eu = el('mEu', palco, 'left:44px;top:52px'), pc = el('mPc', palco); img('computador', pc, 168);
    const rastro = Array.from({ length: 7 }, () => el('mRastro', palco)), folha = el('mFolha', palco); img('prancheta', folha, 74);
    const visto = el('mCarimbo mVistoE', palco); img('selo', visto);
    const selo = el('mQuantos', palco), papel = Array.from({ length: 14 }, (_, i) => ({ d: el('mPapel', palco, 'background:' + ['#f0b429', '#1f3d6b', '#2fb27c', '#ffffff'][i % 4]), a: -2.6 + i * .16, v: 190 + (i * 53 % 90), f: i * 1.9 }));
    const pose = ([de, q], i) => { const f = de + Math.floor(i) % q; eu.style.backgroundPosition = -(f % 8) * LQ + 'px ' + -Math.floor(f / 8) * AQ + 'px'; };
    /* o caminho da prancheta, em arco */
    const arco = q => [176 + 218 * q, 150 - 380 * q * (1 - q) - 18 * q];
    let chegou = 0, quantos = 0, acabou = false, nomes = ['item', 'itens'];
    const chega = t => {
      const q = suave((t - 180) / 820), [x, y] = arco(q), voa = t > 120 && q < 1, bate = pula((t - 1000) / 340), solta = (t - 1000) / 1000;
      folha.style.opacity = voa ? 1 : 0; folha.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) rotate(' + (-18 + 380 * q).toFixed(0) + 'deg) scale(' + (1 - .35 * q).toFixed(2) + ')';
      rastro.forEach((r, i) => { const p = q - .05 - i * .055, [rx, ry] = arco(Math.max(0, p)); r.style.opacity = voa && p > 0 ? (.85 - i * .11).toFixed(2) : 0; r.style.transform = 'translate(' + rx.toFixed(1) + 'px,' + ry.toFixed(1) + 'px) scale(' + (1 - i * .1).toFixed(2) + ')'; });
      const m = t > 1000 && t < 1500 ? Math.sin((t - 1000) / 500 * Math.PI) : 0; pc.style.transform = 'scale(' + (1 + .07 * m).toFixed(3) + ',' + (1 - .05 * m).toFixed(3) + ')';
      const k = t > 1000 ? Math.min(1, bate) : 0; visto.style.opacity = k ? 1 : 0; visto.style.transform = 'scale(' + (k ? 2 - bate : 0).toFixed(3) + ') rotate(' + (-12 + 30 * (1 - k)).toFixed(0) + 'deg)';
      const c = suave((t - 1250) / 750); const n = Math.round(quantos * c); selo.textContent = n + ' ' + nomes[n === 1 ? 0 : 1]; selo.style.opacity = quantos ? suave((t - 1150) / 200) : 0; selo.style.transform = 'translateX(-50%) translateY(' + (12 * (1 - suave((t - 1150) / 260))).toFixed(1) + 'px)';
      papel.forEach(p => { const v = solta > 0 && solta < 1.7; p.d.style.opacity = v ? (1 - suave((solta - 1.1) / .6)).toFixed(2) : 0; if (v) p.d.style.transform = 'translate(' + (412 + Math.cos(p.a) * p.v * solta).toFixed(1) + 'px,' + (120 + Math.sin(p.a) * p.v * solta + 190 * solta * solta).toFixed(1) + 'px) rotate(' + (solta * 400 + p.f * 40).toFixed(0) + 'deg)'; });
      if (t < 1000) pose(ANOTA, 0); else pose(FESTA, Math.min((t - 1000) / 75, 29.9));
      if (t >= 3300) { pose(FESTA, 0); acabou = true; }
    };
    const inicio = performance.now(); let antes = 0;
    pose(ANOTA, 0);
    const passo = agora => {
      if (!caixa.isConnected || acabou) return;
      requestAnimationFrame(passo);
      if (agora - antes < 22) return;
      antes = agora; if (chegou) chega(agora - chegou); else pose(ANOTA, (agora - inicio) / 105);
    };
    if (!parado) requestAnimationFrame(passo);
    return { foi: (n, um, varios) => { quantos = n || 0; if (um) nomes = [um, varios]; if (parado) chega(3300); else chegou = performance.now(); }, em: ms => chega(ms) };
  };

  /* Sem internet (30/12/2026): não é festa nem erro. O analista guarda a prancheta no aparelho, com um relógio de "esperando",
     e o sinal fica procurando rede. Quando a contagem chegar, o app troca esta cena pela Envio. */
  window.SemRede = (caixa, empresa, noCelular) => {
    const l = LUGARES[LUGAR_DE(empresa)], parado = matchMedia('(prefers-reduced-motion:reduce)').matches;
    caixa.replaceChildren(); caixa.className = 'mundo mEnvio mSemRede'; caixa.setAttribute('aria-hidden', 'true');
    const palco = el('mPalco', caixa), medir = () => { palco.style.transform = 'scale(' + caixa.clientWidth / 540 + ')'; };
    medir(); if (window.ResizeObserver) new ResizeObserver(medir).observe(caixa);
    el('mCeu', palco, 'background:linear-gradient(180deg,' + l.ceu + ')'); el('sNublado', palco); el('mChaoE', palco, 'background:' + l.chao);
    img(l.marco[0], el('mFundoE', palco), l.marco[1] * .72);
    const nuvem = el('sNuvem', palco);
    nuvem.innerHTML = '<svg viewBox="0 0 190 112" width="190" height="112"><path fill="#fff" d="M44 104q-38-2-36-34q4-28 38-26q12-40 58-34q32 4 40 34q42-2 42 30q-2 30-38 30z"/><g fill="none" stroke="#5d6f8a" stroke-width="9" stroke-linecap="round"><path class="sOnda s3" d="M62 56q34-30 68 0"/><path class="sOnda s2" d="M74 70q22-19 44 0"/></g><circle class="sOnda s1" cx="96" cy="84" r="6.5" fill="#5d6f8a"/><path d="M66 92L128 36" stroke="#fff" stroke-width="15" stroke-linecap="round"/><path d="M66 92L128 36" stroke="#e0701c" stroke-width="7.5" stroke-linecap="round"/></svg>';
    el('mSombra', palco, 'left:102px;top:266px'); el('mSombra', palco, 'left:' + (noCelular ? 366 : 350) + 'px;top:256px;width:' + (noCelular ? 92 : 122) + 'px');
    const eu = el('mEu', palco, 'left:64px;top:52px'), cofre = el('sCofre', palco, noCelular ? '' : 'left:328px'); img(noCelular ? 'celular' : 'computador', cofre, noCelular ? 150 : 146);
    const folha = el('mFolha', palco); img('prancheta', folha, 74);
    const relogio = el('sRelogio', palco); relogio.innerHTML = '<svg viewBox="0 0 48 48" width="58" height="58"><circle cx="24" cy="24" r="21" fill="#f5a524" stroke="#fff" stroke-width="4"/><path d="M24 13v11.500l7.500 5" fill="none" stroke="#fff" stroke-width="4.500" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    const diz = el('mQuantos sDiz', palco); diz.textContent = 'Guardada';
    const pose = ([de, q], i) => { const f = de + Math.floor(i) % q; eu.style.backgroundPosition = -(f % 8) * LQ + 'px ' + -Math.floor(f / 8) * AQ + 'px'; };
    const arco = q => [196 + 216 * q, 150 - 250 * q * (1 - q) + 40 * q];
    const cena = t => {
      const q = suave((t - 350) / 750), [x, y] = arco(q), voa = t > 300 && q < 1;
      folha.style.opacity = voa ? 1 : 0; folha.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) rotate(' + (-12 + 12 * q).toFixed(0) + 'deg) scale(' + (1 - .62 * q).toFixed(2) + ')';
      const m = t > 1080 && t < 1480 ? Math.sin((t - 1080) / 400 * Math.PI) : 0; cofre.style.transform = 'scale(' + (1 + .07 * m).toFixed(3) + ',' + (1 - .06 * m).toFixed(3) + ')';
      const k = Math.max(0, pula((t - 1180) / 340)); relogio.style.transform = 'scale(' + k.toFixed(3) + ')';
      const d = suave((t - 1350) / 260); diz.style.opacity = d; diz.style.transform = 'translateX(-50%) translateY(' + (10 * (1 - d)).toFixed(1) + 'px)';
      pose(ANOTA, t < 1700 ? 0 : (t - 1700) / 130);
    };
    if (parado) { cena(1690); return { em: cena }; }
    cena(0);
    let inicio = 0, antes = 0;
    const passo = agora => {
      if (!caixa.contains(palco) || !caixa.isConnected) return;
      inicio = inicio || agora; const t = agora - inicio;
      if (t < 3900) requestAnimationFrame(passo); /* depois só o sinal pisca, por CSS */
      if (agora - antes < 22 && t < 3900) return;
      antes = agora; cena(t < 3900 ? t : 1690);
    };
    requestAnimationFrame(passo);
    return { em: cena };
  };

  /* Tudo certo (30/12/2026): a conferência fechou com todos os itens batendo. O analista passa pela prateleira, cada produto
     ganha o visto, e no fim vem o selo. Quem decide se é "tudo certo" é o tratamento.js; aqui só se desenha. */
  window.Certo = (caixa, empresa, total) => {
    const l = LUGARES[LUGAR_DE(empresa)], parado = matchMedia('(prefers-reduced-motion:reduce)').matches;
    caixa.replaceChildren(); caixa.className = 'mundo mEnvio mCerto'; caixa.setAttribute('aria-hidden', 'true');
    const palco = el('mPalco', caixa), medir = () => { palco.style.transform = 'scale(' + caixa.clientWidth / 540 + ')'; };
    medir(); if (window.ResizeObserver) new ResizeObserver(medir).observe(caixa);
    el('mCeu', palco, 'background:linear-gradient(180deg,' + l.ceu + ')'); el('mChaoE', palco, 'background:' + l.chao);
    img(l.marco[0], el('mFundoE', palco), l.marco[1] * .72);
    el('mSombra', palco, 'left:112px;top:266px'); el('mSombra', palco, 'left:258px;top:264px;width:250px');
    const movel = el('cMovel', palco), [a, b, c] = l.itens;
    const vistos = [a, b, c, c, a, b].map((n, i) => { const v = el('cVaga', movel, 'left:' + (12 + i % 3 * 76) + 'px;top:' + (i < 3 ? 10 : 102) + 'px'); img(n, v); const k = el('cVisto', v); k.innerHTML = '<svg viewBox="0 0 24 24" width="30" height="30"><circle cx="12" cy="12" r="11" fill="#1f9d63" stroke="#fff" stroke-width="2"/><path d="M7 12.4l3.4 3.4L17 9" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'; return { v, k }; });
    const eu = el('mEu', palco, 'left:74px;top:52px'), selo = el('mCarimbo cSelo', palco); img('selo', selo);
    const conta = el('mQuantos', palco, 'left:383px;top:20px'), papel = Array.from({ length: 14 }, (_, i) => ({ d: el('mPapel', palco, 'background:' + ['#f0b429', '#1f3d6b', '#2fb27c', '#ffffff'][i % 4]), a: -2.7 + i * .17, v: 190 + (i * 53 % 90), f: i * 1.9 }));
    const pose = ([de, q], i) => { const f = de + Math.floor(i) % q; eu.style.backgroundPosition = -(f % 8) * LQ + 'px ' + -Math.floor(f / 8) * AQ + 'px'; };
    const cena = t => {
      let feitos = 0;
      vistos.forEach((x, i) => { const q = (t - 260 - i * 150) / 260, k = Math.max(0, pula(q)), m = q > 0 && q < 1 ? Math.sin(q * Math.PI) : 0; if (q > 0) feitos++; x.k.style.transform = 'scale(' + k.toFixed(3) + ')'; x.v.style.transform = 'translateY(' + (-9 * m).toFixed(1) + 'px)'; });
      const f = (t - 1300) / 1000, k = Math.max(0, pula((t - 1300) / 340));
      selo.style.opacity = k ? 1 : 0; selo.style.transform = 'scale(' + (k ? 2 - Math.min(k, 1.2) : 0).toFixed(3) + ') rotate(' + (-12 + 30 * (1 - Math.min(1, k))).toFixed(0) + 'deg)';
      conta.textContent = Math.round(total * feitos / 6) + ' de ' + total; conta.style.opacity = suave((t - 200) / 200); conta.style.transform = 'translateX(-50%)';
      papel.forEach(p => { const v = f > 0 && f < 1.7; p.d.style.opacity = v ? (1 - suave((f - 1.1) / .6)).toFixed(2) : 0; if (v) p.d.style.transform = 'translate(' + (383 + Math.cos(p.a) * p.v * f).toFixed(1) + 'px,' + (120 + Math.sin(p.a) * p.v * f + 190 * f * f).toFixed(1) + 'px) rotate(' + (f * 400 + p.f * 40).toFixed(0) + 'deg)'; });
      if (t < 1300) pose(ANOTA, t / 105); else pose(FESTA, Math.min((t - 1300) / 75, 29.9));
    };
    if (parado) { cena(9000); return { em: cena }; }
    cena(0);
    let inicio = 0, antes = 0;
    const passo = agora => {
      if (!caixa.isConnected) return;
      inicio = inicio || agora; const t = agora - inicio;
      if (t < 3600) requestAnimationFrame(passo);
      if (agora - antes < 22 && t < 3600) return;
      antes = agora; cena(t);
    };
    requestAnimationFrame(passo);
    return { em: cena };
  };

  /* Carregando (30/12/2026): o analista caminha e os produtos do lugar passam. A fila corre por CSS; aqui só trocam os passos. */
  window.Caminhada = (caixa, lugar) => {
    const l = LUGARES.find(x => x.k === lugar) || LUGARES[0], parado = matchMedia('(prefers-reduced-motion:reduce)').matches;
    caixa.replaceChildren(); caixa.className = 'mundo mEspera'; caixa.setAttribute('aria-hidden', 'true');
    const palco = el('mPalco', caixa), medir = () => { palco.style.transform = 'scale(' + caixa.clientWidth / 540 + ')'; };
    medir(); if (window.ResizeObserver) new ResizeObserver(medir).observe(caixa);
    el('mCeu', palco, 'background:linear-gradient(180deg,' + l.ceu + ')'); el('eChao', palco, 'background:' + l.chao);
    const fila = el('eFila', palco), volta = [l.itens[0], 'caixote', l.itens[1], l.itens[2], 'caixa'];
    volta.concat(volta).forEach((n, i) => img(n, el('eCoisa', fila, 'left:' + i * 150 + 'px'), /^caix/.test(n) ? 74 : 62));
    el('mSombra', palco, 'left:88px;top:139px;width:74px;height:11px');
    const eu = el('mEu eEu', palco);
    const pose = i => { const f = ANDA[0] + Math.floor(i) % ANDA[1]; eu.style.backgroundPosition = -(f % 8) * LQ + 'px ' + -Math.floor(f / 8) * AQ + 'px'; };
    pose(0);
    let antes = 0;
    const passo = agora => {
      if (!caixa.isConnected) return;
      requestAnimationFrame(passo);
      if (agora - antes < 46) return;
      antes = agora; pose(agora / 62);
    };
    if (!parado) requestAnimationFrame(passo);
  };
  /* Espera(p): p é o texto "Buscando…". Só mostra a caminhada se ele continuar na tela depois de 0,6 s, e tira assim que o texto
     mudar. Tela que se redesenha no meio da busca não recomeça a contagem do tempo. */
  let esperaDesde = 0, esperaViva = 0;
  window.Espera = p => {
    const texto = p.textContent, agora = Date.now();
    if (agora - esperaViva > 400) esperaDesde = agora;
    let cena = null;
    const olho = new MutationObserver(() => { if (p.textContent !== texto) fim(); });
    const fim = () => { olho.disconnect(); clearInterval(pulso); if (cena) cena.remove(); if (p.fimEspera === fim) p.fimEspera = null; };
    const bater = () => {
      if (!p.isConnected) { if (Date.now() - agora > 3000 || cena) fim(); return; }
      esperaViva = Date.now();
      if (cena || esperaViva - esperaDesde < 600) return;
      cena = document.createElement('div'); p.after(cena);
      try { window.Caminhada(cena, document.documentElement.dataset.lugar); } catch (e) { fim(); }
    };
    if (p.fimEspera) p.fimEspera();
    p.fimEspera = fim;
    const pulso = setInterval(bater, 100);
    olho.observe(p, { childList: true, characterData: true, subtree: true });
    setTimeout(bater, 0);
    return p;
  };

  /* Abertura (30/12/2026): enquanto o app carrega por baixo, o analista chega ao lugar e as caixas se arrumam. O #abre é aberto
     no começo do index.html, uma vez por abertura; some em 1,5 segundo, no primeiro toque ou na primeira tecla. */
  window.Abertura = (caixa, lugar) => {
    const l = LUGARES.find(x => x.k === lugar) || LUGARES[0];
    caixa.replaceChildren(); caixa.style.background = 'linear-gradient(180deg,' + l.ceu + ')';
    const palco = el('aPalco', caixa), medir = () => { palco.style.transform = 'translate(-50%,-50%) scale(' + Math.min(innerWidth / 540, innerHeight / 640, 1.25).toFixed(3) + ')'; };
    medir(); addEventListener('resize', medir);
    el('aChao', palco, 'background:' + l.chao);
    const marco = el('aMarco', palco); img(l.marco[0], marco, l.marco[1] * 1.15);
    /* as caixas chegam e param numa pilha, com um item do lugar em cima */
    const pilha = [['caixa', 326, 92, 92], ['caixa', 424, 92, 92], ['caixote', 377, 168, 88], [l.itens[0], 394, 244, 72]].map(([n, x, y, h], i) => { const d = el('aCaixa', palco, 'left:' + x + 'px;bottom:' + y + 'px'); img(n, d, h); return { d, t0: 120 + i * 150 }; });
    const sombra = el('mSombra', palco, 'left:206px;top:542px'), eu = el('mEu', palco, 'left:172px;top:328px');
    const nome = el('aNome', palco); nome.textContent = 'Conferência de Estoque'; if (l.noite) nome.style.color = '#fff';
    const pose = ([de, q], i) => { const f = de + Math.floor(i) % q; eu.style.backgroundPosition = -(f % 8) * LQ + 'px ' + -Math.floor(f / 8) * AQ + 'px'; };
    const cena = t => {
      const q = lim(t / 780, 0, 1), x = -330 * Math.pow(1 - q, 1.6);
      eu.style.transform = sombra.style.transform = 'translateX(' + x.toFixed(1) + 'px)';
      if (q < 1) pose(ANDA, t / 46); else pose(FESTA, Math.min((t - 780) / 75, 9.9));
      marco.style.transform = 'scale(' + (.6 + .4 * Math.max(0, pula(t / 420))).toFixed(3) + ')'; marco.style.opacity = suave(t / 160);
      pilha.forEach(p => { const k = (t - p.t0) / 330, m = k > 1 && k < 1.6 ? Math.sin((k - 1) / .6 * Math.PI) : 0; p.d.style.opacity = suave(k * 4); p.d.style.transform = 'translateY(' + (-300 * (1 - Math.pow(lim(k, 0, 1), 2))).toFixed(1) + 'px) scale(' + (1 + .08 * m).toFixed(3) + ',' + (1 - .1 * m).toFixed(3) + ')'; });
      const n = suave((t - 480) / 300); nome.style.opacity = n; nome.style.transform = 'translateY(' + (18 * (1 - n)).toFixed(1) + 'px)';
    };
    cena(0);
    return { em: cena };
  };
  (() => {
    const caixa = document.getElementById('abre');
    if (!caixa || !caixa.matches(':popover-open')) return;
    let a, inicio = 0, antes = 0, saindo = false;
    try { a = window.Abertura(caixa, document.documentElement.dataset.lugar); } catch (e) { return caixa.hidePopover(); }
    const sair = () => {
      if (saindo) return; saindo = true;
      removeEventListener('pointerdown', toque, true); removeEventListener('keydown', sair, true);
      caixa.classList.add('sai'); setTimeout(() => { if (caixa.matches(':popover-open')) caixa.hidePopover(); caixa.remove(); }, 200);
    };
    /* o toque que pula não pode apertar o botão que está escondido por baixo */
    const toque = ev => {
      ev.preventDefault(); ev.stopPropagation();
      const engole = c => { c.preventDefault(); c.stopPropagation(); };
      addEventListener('click', engole, { capture: true, once: true }); setTimeout(() => removeEventListener('click', engole, true), 450);
      sair();
    };
    addEventListener('pointerdown', toque, true); addEventListener('keydown', sair, true);
    /* o app chama depois de abrir a janela de entrada, que senão ficaria na frente */
    window.Abertura.porCima = () => { if (!saindo && caixa.matches(':popover-open')) { caixa.hidePopover(); caixa.showPopover(); } };
    const passo = agora => {
      if (saindo) return;
      if (!inicio) inicio = agora;
      const t = agora - inicio; if (t >= 1500) return sair();
      requestAnimationFrame(passo); if (agora - antes < 15) return; antes = agora; a.em(t);
    };
    requestAnimationFrame(passo); setTimeout(sair, 2200); /* tela escondida não desenha: sai do mesmo jeito */
  })();

  window.Mundo = (caixa, empresa) => {
    const i0 = LUGAR_DE(empresa);
    const L = LUGARES.map((_, i) => LUGARES[(i0 + i) % 5]), parado = matchMedia('(prefers-reduced-motion:reduce)').matches;
    caixa.classList.add('mundo'); caixa.setAttribute('role', 'img'); caixa.setAttribute('aria-label', 'Um analista percorre os cinco lugares contando o estoque, e a contagem vira gráfico.');
    caixa.replaceChildren();
    const palco = el('mPalco', caixa), medir = () => { palco.style.transform = 'scale(' + caixa.clientWidth / 540 + ')'; };
    medir(); if (window.ResizeObserver) new ResizeObserver(medir).observe(caixa);
    const ceus = L.map(l => el('mCeu', palco, 'background:linear-gradient(180deg,' + l.ceu + ')'));
    const noite = el('mNoite', palco);
    noite.innerHTML = '<svg viewBox="0 0 540 300" width="540" height="300"><g fill="#ffe6a6">' + [[40, 150], [96, 214], [150, 168], [388, 160], [440, 226], [500, 150], [350, 210], [24, 236]].map(([x, y], i) => '<circle cx="' + x + '" cy="' + y + '" r="' + (i % 3 ? 2.2 : 3.4) + '"/>').join('') + '<path d="M470 150a34 34 0 1 0 28 54a29 29 0 0 1-28-54z"/></g></svg>';
    const nuvens = [[-60, 150, 1], [250, 196, .7], [430, 142, .85]].map(([x, y, e]) => { const d = el('mNuvem', palco); d.innerHTML = '<svg width="110" height="50" viewBox="-30 -46 110 50"><path fill="#fff" d="M0 0q-26-2-24-20q4-18 24-14q8-24 34-18q18 4 20 20q26-4 26 16q-2 16-22 16z"/></svg>'; return { d, x, y, e }; });
    /* o planeta: cada lugar ocupa um quinto */
    const planeta = el('mPlaneta', palco, 'left:' + (CX - R) + 'px;top:' + TOPO + 'px;width:' + 2 * R + 'px;height:' + 2 * R + 'px');
    el('mChao', planeta, 'background:radial-gradient(circle,rgba(30,45,80,.07) 0 70%,rgba(30,45,80,.02) 84%,transparent 91%,rgba(255,255,255,.5) 91.5% 94%,transparent 94.5%),conic-gradient(from -36deg,' + L.map((l, i) => l.chao + ' ' + (i * 72 + 6) + 'deg ' + (i * 72 + 66) + 'deg').join(',') + ',' + L[0].chao + ' 366deg)');
    const fincar = (nome, alt, grau, cls) => { const g = el('mFinca ' + (cls || ''), planeta, 'transform:rotate(' + grau + 'deg) translateY(' + -(R - 5) + 'px)'); img(nome, g, alt); return g; };
    L.forEach((l, i) => { const a = i * 72; fincar(l.beira[0][0], l.beira[0][1], a + 33); fincar(l.beira[1][0], l.beira[1][1], a + 43); fincar(l.marco[0], l.marco[1], a - 20, 'mMarco'); });
    const sombra = el('mSombra', palco, 'left:' + (CX - 48) + 'px;top:' + (TOPO - 3) + 'px');
    const eu = el('mEu', palco, 'left:' + (CX - LQ * EU / 2 - 4) + 'px;top:' + (TOPO + 12 - AQ * EU) + 'px');
    /* o que se conta: três coisas à direita, cada uma com o seu visto */
    const coisas = [0, 1, 2].map(j => { const d = el('mCoisa', palco), f = img('agua', d), v = img('selo', d); v.className = 'mVisto'; return { d, f, v, x: CX + 84 + j * 66, y: TOPO + 9 + [10, 27, 55][j] }; });
    /* o painel */
    const painel = el('mPainel', palco), barras = el('mBarras', painel), dizer = el('mDizer', painel);
    const barra = L.map(l => { const c = el('mCol', barras), t = el('mTrilho', c), b = el('mBarra', t, 'background:' + l.cor); img(l.marco[0], c); return b; });
    const titulo = el('mTitulo', dizer), sub = el('mSub', dizer), ass = el('mAss', dizer); img('assinatura', ass);
    const carimbo = el('mCarimbo', painel); img('selo', carimbo);
    const ALT = [.72, .5, .9, .62, .8].map((_, i, a) => a[(i0 + i) % 5]);
    const papel = Array.from({ length: 16 }, (_, i) => ({ d: el('mPapel', palco, 'background:' + ['#f0b429', '#1f3d6b', '#2fb27c', '#ffffff'][i % 4]), x: 40 + i * 31, v: .55 + (i * 37 % 10) / 14, f: i * 1.7 }));

    let feitos = -1, texto = '', giro = 0, tchau = -Infinity, sentido = '';
    const escreve = (t, s) => { if (texto !== t + s) { texto = t + s; titulo.textContent = t; sub.textContent = s; } };
    /* Só escreve no que mudou. */
    const poe = (e, a, v) => { const q = e.mv || (e.mv = {}); v = String(v); if (q[a] !== v) { q[a] = v; e.style[a] = v; } };
    const quadroDe = ([de, q], i) => { const f = de + ((Math.floor(i) % q) + q) % q, p = -(f % 8) * LQ + 'px ' + -Math.floor(f / 8) * AQ + 'px'; if (sentido !== p) { sentido = p; eu.style.backgroundPosition = p; } };
    const cena = pos => { /* pos em lugares: 0 a 5 */
      ceus.forEach((c, i) => { const d = Math.min(Math.abs(pos - i), Math.abs(pos - i - 5), Math.abs(pos - i + 5)); poe(c, 'opacity', i === 0 ? 1 : 0); if (i || d >= 1) poe(c, 'opacity', d < 1 ? (1 - suave(d)).toFixed(3) : i ? 0 : 1); });
      const j = L.findIndex(l => l.noite), d = Math.min(Math.abs(pos - j), Math.abs(pos - j - 5), Math.abs(pos - j + 5));
      poe(noite, 'opacity', lim(1.4 * (1 - suave(d * 1.2)), 0, 1).toFixed(3));
      giro = -72 * pos; poe(planeta, 'transform', 'rotate(' + giro.toFixed(3) + 'deg)');
    };
    const sobe = (i, q) => { poe(barra[i], 'transform', 'scaleY(' + (ALT[i] * q).toFixed(3) + ')'); };
    const VOLTA = 5 * (TANDA + TCONTA) + TFIM;

    function desenhar(t, agora) {
      /* t: 0..VOLTA. Cada lugar: conta e depois anda até o próximo; no último, comemora antes de andar. */
      let i = 0, r = t; const longo = k => TCONTA + (k === 4 ? TFIM : 0) + TANDA;
      while (i < 4 && r >= longo(i)) r -= longo(i++);
      const conta = r < TCONTA, fim = i === 4 && r >= TCONTA && r < TCONTA + TFIM, rf = r - TCONTA, ra = r - (longo(i) - TANDA), q = ra > 0 ? suave(ra / TANDA) : 0;
      cena(i + q);
      for (const c of nuvens) { c.x += .12 * c.e; if (c.x > 560) c.x = -120; poe(c.d, 'transform', 'translate(' + (c.x - q * 30).toFixed(1) + 'px,' + c.y + 'px) scale(' + c.e + ')'); }
      if (i !== feitos) { feitos = i; coisas.forEach((c, j) => { c.f.src = 'objetos/' + L[i].itens[j] + '.webp'; }); if (i === 0) barra.forEach((_, j) => sobe(j, 0)); else for (let j = 0; j < i; j++) sobe(j, 1); }
      /* contar: aparecem, ganham o visto e sobem para o gráfico */
      coisas.forEach((c, j) => {
        const nasce = pula((r - 120 - j * 170) / 380), visto = pula((r - 900 - j * 420) / 300), voo = suave((r - 2350 - j * 130) / 520), alvo = [97 + i * 36, 78];
        const x = c.x + (alvo[0] - c.x) * voo, y = c.y - 26 * voo * 4 * (1 - voo) + (alvo[1] - c.y) * voo, e = conta || r < TCONTA + 50 ? nasce * (1 - .72 * voo) : 0;
        poe(c.d, 'transform', 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) scale(' + Math.max(0, e).toFixed(3) + ')'); poe(c.d, 'opacity', voo > .97 ? 0 : 1); poe(c.v, 'transform', 'scale(' + Math.max(0, visto).toFixed(3) + ')');
      });
      if (conta) sobe(i, pula((r - 2700) / 560)); else sobe(i, 1);
      const prontos = i + (r > 2850 ? 1 : 0);
      if (fim && rf > 250) escreve('Tudo em dia', 'Desenvolvido por'); else if (i === 4 && r > TCONTA + TFIM - 1) escreve('Nova volta', 'começando outra vez'); else escreve(prontos + ' de 5', prontos === 1 ? 'lugar contado' : 'lugares contados');
      const w = fim ? suave((rf - 700) / 1500) : 0, some = fim ? 1 - suave((rf - TFIM + 350) / 300) : 0;
      poe(ass, 'clipPath', 'inset(0 ' + (100 - 100 * w).toFixed(1) + '% 0 0)'); poe(ass, 'opacity', some);
      const k = fim ? pula((rf - 150) / 380) * some : 0; poe(carimbo, 'transform', 'scale(' + (k ? 2.1 - 1.1 * Math.min(1, k) : 0).toFixed(3) + ') rotate(' + (-14 + 26 * (1 - Math.min(1, k))).toFixed(1) + 'deg)'); poe(carimbo, 'opacity', lim(k * 1.6, 0, 1));
      if (i === 4 && ra > 0) barra.forEach((_, j) => sobe(j, 1 - suave(ra / 900)));
      papel.forEach(p => { const u = fim ? rf / 1000 * p.v - .15 : -1, vis = u > 0 && u < 1.6; poe(p.d, 'opacity', vis ? some : 0); if (vis) poe(p.d, 'transform', 'translate(' + (p.x + 16 * Math.sin(u * 5 + p.f)).toFixed(1) + 'px,' + (-14 + u * 330).toFixed(1) + 'px) rotate(' + (u * 420 + p.f * 40).toFixed(0) + 'deg) scaleX(' + Math.cos(u * 9 + p.f).toFixed(2) + ')'); });
      /* o analista */
      if (agora - tchau < 1500) quadroDe(FESTA, (agora - tchau) / 75);
      else if (fim) quadroDe(FESTA, rf / 80); else if (ra > 0) quadroDe(ANDA, (q * 72 * Math.PI / 180 * R) / PASSO * ANDA[1]); else quadroDe(ANOTA, r / 105);
      poe(sombra, 'transform', 'scaleX(' + (fim ? 1 - .22 * Math.max(0, Math.sin(rf / 80 / 10 * Math.PI * 2)) : 1).toFixed(2) + ')');
    }
    if (parado) { desenhar(5 * TCONTA + 4 * TANDA + 3000, 0); return; }
    caixa.onclick = () => { tchau = performance.now(); };
    let t = 0, antes = 0;
    const passo = agora => {
      if (!caixa.isConnected) return; /* chegou o que contar */
      requestAnimationFrame(passo);
      if (antes && agora - antes < 30) return; /* 30 quadros por segundo: liso e poupa a bateria */
      t = (t + (antes ? Math.min(60, agora - antes) : 0)) % VOLTA; antes = agora; desenhar(t, agora);
    };
    desenhar(0, -9e9); requestAnimationFrame(passo);
    caixa.irPara = ms => { t = ms; antes = 0; desenhar(ms, -9e9); };
  };
})();
