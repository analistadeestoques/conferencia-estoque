/* Teclado de uma mão na contagem do celular (sugestão nº 18).

   Ligado pelo ícone de teclado no topo, que cada aparelho lembra. Com ele ligado, o teclado do
   celular não abre: os campos de quantidade viram só leitura e quem digita é este teclado, preso
   embaixo da tela, com teclas ao alcance do polegar. O OK grava e pula para o campo seguinte.

   Quem soma, grava e pinta continua sendo o app.js: o OK apenas dispara o mesmo Enter que a
   pessoa daria no teclado do celular. Assim não há duas contas no app. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const LIGADO = 'conferencia-estoque-v1-teclado';
  const ligado = () => { try { return localStorage.getItem(LIGADO) === '1'; } catch (e) { return false; } };
  const marcar = v => { try { localStorage.setItem(LIGADO, v ? '1' : '0'); } catch (e) { /* sem memória: segue */ } };

  const caixa = $('tec'), bt = $('bTec');
  if (!caixa || !bt) return;
  let campo = null;

  /* Só os campos de quantidade que estão à vista: o filtro do topo pode esconder itens. */
  const campos = () => [...document.querySelectorAll('#lista input.valor')].filter(c => c.offsetParent !== null);

  function rotulo(c) {
    const it = c.closest('.it'), lab = c.closest('label'), onde = lab && lab.querySelector('span');
    /* Pelos pedaços, não pelo texto do título inteiro: lá o código e o nome ficam colados. */
    const pega = cls => { const e = it && it.querySelector('.titulo ' + cls); return e ? e.textContent.trim() : ''; };
    const nome = [pega('.cod'), pega('.desc')].filter(Boolean).join(' ');
    return nome + (onde ? ' · ' + onde.textContent.trim() : '');
  }
  function destacar() {
    document.querySelectorAll('#lista .tecAtual').forEach(e => e.classList.remove('tecAtual'));
    /* tecCampo marca a caixa que está recebendo os números: aqui o campo não ganha foco,
       e sem essa marca a animação do lançamento não saberia qual caixa acender. */
    document.querySelectorAll('#lista .tecCampo').forEach(e => e.classList.remove('tecCampo'));
    const it = campo && campo.closest('.it');
    if (it) it.classList.add('tecAtual');
    if (campo) campo.classList.add('tecCampo');
  }
  function abrir(c) {
    campo = c;
    caixa.hidden = false;
    document.body.classList.add('tecAberto');
    $('tecNome').textContent = rotulo(c);
    $('tecMostra').textContent = c.value || '0';
    destacar();
    (c.closest('.it') || c).scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  function fechar() {
    campo = null; caixa.hidden = true;
    document.body.classList.remove('tecAberto');
    destacar();
  }
  /* Os campos são refeitos a cada repintura da lista: a trava é reaplicada sempre. */
  function aplicar() {
    const on = ligado();
    bt.setAttribute('aria-pressed', String(on));
    for (const c of document.querySelectorAll('#lista input.valor')) {
      c.readOnly = on;
      c.inputMode = on ? 'none' : 'decimal';
    }
    if (!on) fechar();
    else if (campo && !campo.isConnected) fechar();
  }
  function escrever(t) {
    if (!campo) return;
    const v = campo.value;
    if (t === 'apaga') campo.value = v.slice(0, -1);
    else if (t === 'limpa') campo.value = '';
    else if (t === ',') { if (!v.includes(',')) campo.value = (v || '0') + ','; }
    else campo.value = v + t;
    $('tecMostra').textContent = campo.value || '0';
    campo.dispatchEvent(new Event('input', { bubbles: true }));
  }
  /* OK: o mesmo Enter de sempre (o app.js soma, limpa a caixa e repinta) e vai ao campo seguinte. */
  function ok() {
    if (!campo) return;
    const lista = campos(), i = lista.indexOf(campo);
    campo.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    setTimeout(() => {
      const novos = campos();
      if (!novos.length) return fechar();
      const prox = novos[i + 1] || novos[novos.length - 1];
      abrir(prox);
    }, 0);
  }

  $('tecGrade').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b || !campo) return;
    if (b.dataset.t === 'ok') return ok();
    escrever(b.dataset.t);
  });
  $('tecFechar').onclick = fechar;
  bt.onclick = () => { marcar(!ligado()); aplicar(); };
  /* Tocar no campo escolhe o item; sem isto o toque só punha o cursor, sem abrir nada. */
  document.addEventListener('click', e => {
    if (!ligado()) return;
    const c = e.target.closest('#lista input.valor');
    if (c) abrir(c);
    else if (!e.target.closest('#tec')) { /* toque fora não fecha: atrapalharia quem rola a lista */ }
  });
  new MutationObserver(aplicar).observe(document.getElementById('lista'), { childList: true, subtree: true });
  aplicar();
})();
