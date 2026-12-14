// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2026 Jorc0
// Corre en el mundo aislado de la extensión: lee y guarda en chrome.storage, se lo pasa a src/pagina.js
// y le lleva las órdenes del panel. Los datos viajan como texto JSON porque los objetos no cruzan bien entre mundos.
(function () {
  'use strict';
  const L = YFR_logica;
  let datos = null;

  const enviar = () => document.dispatchEvent(new CustomEvent('yfr:datos', { detail: JSON.stringify(datos) }));

  // La página no tiene chrome.i18n: se le pasan ya traducidos los textos que enseña.
  chrome.storage.sync.get('ajustes').then(s => {
    datos = {
      ajustes: { ...YFR_AJUSTES_BASE, ...s.ajustes },
      textos: Object.fromEntries(L.clavesPagina().map(k => [k, chrome.i18n.getMessage(k)])),
      idioma: chrome.i18n.getUILanguage(),
    };
    enviar();
    aplicarBoton();
  });

  document.addEventListener('yfr:pedir', () => { if (datos) enviar(); });

  chrome.storage.onChanged.addListener((cambios, zona) => {
    if (!datos || zona !== 'sync' || !cambios.ajustes) return;
    datos.ajustes = { ...YFR_AJUSTES_BASE, ...cambios.ajustes.newValue };
    aplicarBoton();
    enviar();
  });

  // Órdenes del panel ('estado', 'cambiar'): la página responde con cómo queda.
  let n = 0;
  const pendientes = new Map();
  document.addEventListener('yfr:respuesta', e => {
    let d;
    try { d = JSON.parse(e.detail); } catch { return; }
    const responder = d && pendientes.get(d.n);
    if (!responder) return;
    pendientes.delete(d.n);
    responder(d);
  });

  // El panel de la barra las manda por mensaje de la extensión; el de la página, por su marco.
  function ordenar(msg) {
    if (!msg || !['estado', 'cambiar'].includes(msg.tipo)) return null;
    const id = ++n;
    return new Promise(resolver => {
      pendientes.set(id, resolver);
      setTimeout(() => { if (pendientes.delete(id)) resolver(null); }, 2000);
      document.dispatchEvent(new CustomEvent('yfr:orden', { detail: JSON.stringify({ tipo: msg.tipo, n: id }) }));
    });
  }
  chrome.runtime.onMessage.addListener(msg => ordenar(msg) || undefined);

  // ── Botón en la página (abajo a la izquierda, fuera del reproductor): abre el mismo panel encima de YouTube ──
  // El panel es popup/popup.html en un marco: la misma página que el de la barra, con los mismos permisos.
  const SVG = 'http://www.w3.org/2000/svg';
  const ESTILO = `
    :host { all: initial; }
    :host([hidden]) { display: none !important; }
    button {
      position: fixed; left: 20px; bottom: 20px; z-index: 2147483000;
      width: 44px; height: 44px; padding: 0; border-radius: 50%; cursor: pointer;
      display: grid; place-items: center;
      background: #0e0d0c; border: 1px solid rgba(255, 207, 64, 0.45); color: #ffcf40;
      box-shadow: 0 3px 14px rgba(0, 0, 0, 0.55); opacity: 0.8; transition: opacity 0.2s, border-color 0.2s;
    }
    button path { transition: transform 0.35s cubic-bezier(0.2, 0.9, 0.3, 1.4); transform-origin: 50% 85%; transform-box: fill-box; }
    button:not(:hover):not([aria-expanded="true"]) path.vello { transform: rotate(50deg) scaleY(0.8); }
    button:hover, button[aria-expanded="true"] { opacity: 1; border-color: #ffcf40; }
    button:focus-visible { outline: 2px solid #ece5d8; outline-offset: 2px; }
    /* Al recoger el panel, el botón se lo traga: un pellizco hacia dentro y vuelta. */
    button.traga { animation: tragar 0.32s cubic-bezier(0.3, 0.7, 0.4, 1.4); }
    @keyframes tragar { 40% { transform: scale(0.86); } }
    iframe {
      position: fixed; left: 20px; bottom: 76px; z-index: 2147483000;
      width: 372px; height: min(640px, calc(100vh - 108px)); border: 0; border-radius: 14px;
      background: transparent; color-scheme: normal; box-shadow: 0 10px 34px rgba(0, 0, 0, 0.65);
      /* Sale del botón redondo y vuelve a él: el centro del botón queda 34 px por debajo del marco. */
      transform-origin: 22px calc(100% + 34px);
      transition: transform 0.36s cubic-bezier(0.2, 0.9, 0.25, 1.08), opacity 0.2s ease-out, border-radius 0.36s ease-out;
    }
    iframe.dentro { transform: translateY(6px) scale(0.06); opacity: 0; border-radius: 50%; }
    iframe.dentro.saliendo {
      transition: transform 0.24s cubic-bezier(0.5, 0, 0.75, 0.2), opacity 0.16s ease-in 0.08s, border-radius 0.2s ease-in;
    }
    @media (prefers-reduced-motion: reduce) {
      button path, iframe, iframe.dentro.saliendo { transition: opacity 0.15s; }
      button.traga { animation: none; }
      iframe.dentro { transform: none; border-radius: 14px; }
    }`;
  let anfitrion = null;
  let boton = null;
  let marco = null;

  function aplicarBoton() {
    if (!datos.ajustes.boton) quitarBoton();
    else if (document.body) ponerBoton();
    else document.addEventListener('DOMContentLoaded', () => { if (datos.ajustes.boton) ponerBoton(); }, { once: true });
  }

  function ponerBoton() {
    if (anfitrion) return;
    anfitrion = document.createElement('div');
    anfitrion.id = 'yfr-boton';
    anfitrion.hidden = !!document.fullscreenElement;
    const raiz = anfitrion.attachShadow({ mode: 'open' });
    const estilo = document.createElement('style');
    estilo.textContent = ESTILO;
    boton = document.createElement('button');
    boton.type = 'button';
    boton.title = L.t('n_nombre');
    boton.setAttribute('aria-label', L.t('b_abrir'));
    boton.setAttribute('aria-expanded', 'false');
    // Tres vellos sobre la piel: tumbados en reposo, se ponen de punta al pasar por encima.
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '24');
    svg.setAttribute('height', '24');
    const trazos = [
      ['M3.5 19.5c3-1.4 14-1.4 17 0', 'piel'],
      ['M8.2 18.6c-.5-2.6.6-5.2-.4-8.2', 'vello'],
      ['M12 18.3c.2-3.6-.6-7.4.3-11.3', 'vello'],
      ['M15.8 18.6c.4-2.4-.5-5 .5-8', 'vello'],
    ];
    for (const [d, clase] of trazos) {
      const p = document.createElementNS(SVG, 'path');
      p.setAttribute('d', d);
      p.setAttribute('class', clase);
      p.setAttribute('fill', 'none');
      p.setAttribute('stroke', 'currentColor');
      p.setAttribute('stroke-width', clase === 'piel' ? '1.6' : '1.8');
      p.setAttribute('stroke-linecap', 'round');
      svg.append(p);
    }
    boton.append(svg);
    boton.addEventListener('click', () => (marco ? cerrarPanel() : abrirPanel()));
    raiz.append(estilo, boton);
    document.body.append(anfitrion);
  }

  function quitarBoton() {
    cerrarPanel();
    if (anfitrion) anfitrion.remove();
    anfitrion = boton = null;
  }

  // El panel se crea al abrirlo y se quita al cerrarlo: cerrado no pregunta nada a la página.
  // Sale del botón redondo creciendo (en cuanto ha cargado, para no crecer vacío) y, al cerrarlo,
  // se encoge de vuelta a él antes de quitarse.
  function abrirPanel() {
    if (marco || !anfitrion) return;
    const m = (marco = document.createElement('iframe'));
    m.src = chrome.runtime.getURL('popup/popup.html?incrustado');
    m.title = L.t('n_nombre');
    m.className = 'dentro';
    let salido = false;
    const salir = () => {
      if (salido || marco !== m) return;
      salido = true;
      requestAnimationFrame(() => requestAnimationFrame(() => { if (marco === m) m.classList.remove('dentro'); }));
    };
    m.addEventListener('load', salir, { once: true });
    setTimeout(salir, 500); // si tarda en cargar, que salga igual
    anfitrion.shadowRoot.append(m);
    boton.setAttribute('aria-expanded', 'true');
  }

  function cerrarPanel() {
    if (!marco) return;
    const m = marco;
    const b = boton;
    marco = null;
    b.setAttribute('aria-expanded', 'false');
    if (anfitrion.hidden) return m.remove(); // a pantalla completa no se ve: fuera sin más
    m.classList.add('dentro', 'saliendo');
    let quitado = false;
    const quitar = () => {
      if (quitado) return;
      quitado = true;
      m.remove();
      b.classList.remove('traga');
      b.getBoundingClientRect();
      b.classList.add('traga');
    };
    m.addEventListener('transitionend', e => { if (e.propertyName === 'opacity') quitar(); });
    setTimeout(quitar, 400); // por si no llega el final de la transición
  }

  // Se cierra con Esc, con un clic fuera (los de dentro del marco no llegan aquí) o con la × del panel.
  // Con la chincheta clavada, solo con la × o con el botón redondo.
  const fijo = () => !!(datos && datos.ajustes.panelFijo);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && marco && !fijo()) cerrarPanel(); }, true);
  document.addEventListener('pointerdown', e => { if (marco && !fijo() && !e.composedPath().includes(anfitrion)) cerrarPanel(); }, true);
  // Del marco del panel solo se escucha a él (la página no puede hacerse pasar por su ventana).
  const ORIGEN = new URL(chrome.runtime.getURL('')).origin;
  window.addEventListener('message', async e => {
    if (!marco || e.source !== marco.contentWindow || e.origin !== ORIGEN) return;
    if (e.data === 'yfr:cerrar') cerrarPanel();
    else if (e.data && e.data.yfr === 'orden') {
      const r = await ordenar(e.data.msg);
      if (marco && e.source === marco.contentWindow) e.source.postMessage({ yfr: 'respuesta', n: e.data.n, r }, ORIGEN);
    }
  });
  // A pantalla completa no tapa el vídeo.
  document.addEventListener('fullscreenchange', () => {
    if (!anfitrion) return;
    anfitrion.hidden = !!document.fullscreenElement;
    if (anfitrion.hidden) cerrarPanel();
  });
})();
