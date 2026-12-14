// Corre en el mundo aislado de la extensión: lee y guarda en chrome.storage, se lo pasa a src/pagina.js
// y le lleva las órdenes del panel. Los datos viajan como texto JSON porque los objetos no cruzan bien entre mundos.
(function () {
  'use strict';
  let datos = null;

  const enviar = () => document.dispatchEvent(new CustomEvent('yfr:datos', { detail: JSON.stringify(datos) }));

  Promise.all([chrome.storage.sync.get('ajustes'), chrome.storage.local.get('marcas')]).then(([s, l]) => {
    datos = { ajustes: { ...YFR_AJUSTES_BASE, ...s.ajustes }, marcas: l.marcas || {} };
    enviar();
    aplicarBoton();
  });

  document.addEventListener('yfr:pedir', () => { if (datos) enviar(); });

  // La página marca la subida de un vídeo: { id, t }. Se relee antes de escribir por si otra pestaña marcó otra.
  document.addEventListener('yfr:marca', async e => {
    let d;
    try { d = JSON.parse(e.detail); } catch { return; }
    if (!d || typeof d.id !== 'string' || !Number.isFinite(d.t)) return;
    const { marcas = {} } = await chrome.storage.local.get('marcas');
    marcas[d.id] = Math.round(d.t * 1000) / 1000;
    await chrome.storage.local.set({ marcas });
  });

  chrome.storage.onChanged.addListener((cambios, zona) => {
    if (!datos) return;
    if (zona === 'sync' && cambios.ajustes) {
      datos.ajustes = { ...YFR_AJUSTES_BASE, ...cambios.ajustes.newValue };
      aplicarBoton();
    } else if (zona === 'local' && cambios.marcas) datos.marcas = cambios.marcas.newValue || {};
    else return;
    enviar();
  });

  // Órdenes del panel ('estado', 'cambiar', 'marcar', 'probar', 'mover' con 'd' en s): la página responde con cómo queda.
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

  // Órdenes del panel: el de la barra llega por mensaje de la extensión, el de la página por su marco.
  function ordenar(msg) {
    if (!msg || !['estado', 'cambiar', 'marcar', 'probar', 'mover'].includes(msg.tipo)) return null;
    if (msg.tipo === 'mover' && !Number.isFinite(msg.d)) return null;
    const id = ++n;
    return new Promise(resolver => {
      pendientes.set(id, resolver);
      setTimeout(() => { if (pendientes.delete(id)) resolver(null); }, 2000);
      document.dispatchEvent(new CustomEvent('yfr:orden', { detail: JSON.stringify({ tipo: msg.tipo, d: msg.d, n: id }) }));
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
      width: 46px; height: 46px; padding: 0; border-radius: 50%; cursor: pointer;
      display: grid; place-items: center;
      background: #16161c; border: 1.5px solid #ffcf40; color: #ffcf40;
      box-shadow: 0 3px 12px rgba(0, 0, 0, 0.5); opacity: 0.85; transition: transform 0.15s, opacity 0.15s;
    }
    button:hover, button[aria-expanded="true"] { opacity: 1; transform: scale(1.08); }
    button:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
    iframe {
      position: fixed; left: 20px; bottom: 78px; z-index: 2147483000;
      width: 372px; height: min(640px, calc(100vh - 110px)); border: 1px solid #3a3a46; border-radius: 10px;
      background: #16161c; color-scheme: dark; box-shadow: 0 8px 30px rgba(0, 0, 0, 0.6);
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
    boton.title = 'Frisson para YouTube';
    boton.setAttribute('aria-label', 'Abrir Frisson para YouTube');
    boton.setAttribute('aria-expanded', 'false');
    // Una onda pequeña que de golpe se hace grande: el paso a la calidad original.
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '24');
    svg.setAttribute('height', '24');
    const onda = document.createElementNS(SVG, 'path');
    onda.setAttribute('d', 'M2 12c1.2 0 1.2-1.5 2.4-1.5S5.6 12 6.8 12s1.2-1.5 2.4-1.5S10.4 12 11 12c.8 0 1.2-8 2.6-8s1.6 16 3 16 1.6-12 3-12 1.2 4 2.4 4');
    onda.setAttribute('fill', 'none');
    onda.setAttribute('stroke', 'currentColor');
    onda.setAttribute('stroke-width', '2');
    onda.setAttribute('stroke-linecap', 'round');
    onda.setAttribute('stroke-linejoin', 'round');
    svg.append(onda);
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
  function abrirPanel() {
    if (marco || !anfitrion) return;
    marco = document.createElement('iframe');
    marco.src = chrome.runtime.getURL('popup/popup.html?incrustado');
    marco.title = 'Frisson para YouTube';
    anfitrion.shadowRoot.append(marco);
    boton.setAttribute('aria-expanded', 'true');
  }

  function cerrarPanel() {
    if (!marco) return;
    marco.remove();
    marco = null;
    boton.setAttribute('aria-expanded', 'false');
  }

  // Se cierra con Esc, con un clic fuera (los de dentro del marco no llegan aquí) o con la × del panel.
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && marco) cerrarPanel(); }, true);
  document.addEventListener('pointerdown', e => { if (marco && !e.composedPath().includes(anfitrion)) cerrarPanel(); }, true);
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
