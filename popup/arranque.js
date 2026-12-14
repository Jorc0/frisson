// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2026 Jorc0
// Antes de pintar nada: el diseño y los colores elegidos. Los de chrome.storage llegan tarde (se vería un destello
// del de serie); nucleo.js los deja aquí apuntados cada vez que cambian. Si el diseño es otro, se va a su página.
const YFR_DISENOS = ['mezcla', 'original', 'curva', 'pedal'];
const YFR_PAGINA = d => (d === 'mezcla' ? 'popup.html' : `${d}.html`);
{
  const d = localStorage.getItem('yfr-diseno');
  if (YFR_DISENOS.includes(d) && d !== document.documentElement.dataset.diseno) location.replace(YFR_PAGINA(d) + location.search);
  document.documentElement.dataset.tema = localStorage.getItem('yfr-tema') || 'aluminio';
}
