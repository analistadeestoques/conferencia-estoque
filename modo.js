/* Escolhe a tela pelo aparelho e pela forma de abrir. Tablet: site no navegador = versão web;
   aplicativo instalado = contagem (com o topo do telefone). Telefone e computador não mudam. */
(function () {
  'use strict';
  const original = window.matchMedia.bind(window);
  if (!original('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 600) return;
  const instalado = ['standalone', 'fullscreen', 'minimal-ui'].some(m => original('(display-mode: ' + m + ')').matches);
  const SIM = '(min-width: 0px)', NAO = '(max-width: 0px)';
  const trocas = instalado
    ? [[/\(max-width:\s*720px\)/g, SIM], [/\(min-width:\s*721px\)/g, NAO]]
    : [[/\(pointer:\s*fine\)/g, SIM], [/\(pointer:\s*coarse\)/g, NAO]];
  const trocar = q => trocas.reduce((t, [de, para]) => t.replace(de, para), q);
  window.matchMedia = q => original(trocar(q));
  const regras = lista => Array.from(lista).forEach(r => {
    if (r.media && r.cssRules) r.media.mediaText = trocar(r.media.mediaText);
    if (r.cssRules) regras(r.cssRules);
  });
  Array.from(document.styleSheets).forEach(s => regras(s.cssRules));
})();
