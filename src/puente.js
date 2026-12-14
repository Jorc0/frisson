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
      idioma: chrome.i18n.getMessage('lang'), // el de los textos (el inglés si el del navegador no está traducido)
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

  // ── Botón en la página (de serie, abajo a la izquierda, fuera del reproductor): abre el mismo panel encima ──
  // El panel es popup/popup.html en un marco: la misma página que el de la barra, con los mismos permisos.
  const SVG = 'http://www.w3.org/2000/svg';
  const ESTILO = `
    :host { all: initial; }
    :host([hidden]) { display: none !important; }
    button {
      position: fixed; left: 20px; bottom: 20px; z-index: 2147483000;
      width: 44px; height: 44px; padding: 0; border-radius: 50%; cursor: pointer; touch-action: none;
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
      position: fixed; z-index: 2147483000; border: 0; border-radius: 14px;
      background: transparent; color-scheme: normal; box-shadow: 0 10px 34px rgba(0, 0, 0, 0.65);
      transition: transform 0.36s cubic-bezier(0.2, 0.9, 0.25, 1.08), opacity 0.2s ease-out, border-radius 0.36s ease-out,
        left 0.26s cubic-bezier(0.2, 0.8, 0.2, 1), width 0.26s cubic-bezier(0.2, 0.8, 0.2, 1);
    }
    /* Sale del botón redondo y vuelve a él (transform-origin: el centro del botón, lo pone colocar()). */
    iframe.dentro { transform: translateY(6px) scale(0.06); opacity: 0; border-radius: 50%; }
    iframe.dentro.saliendo {
      transition: transform 0.24s cubic-bezier(0.5, 0, 0.75, 0.2), opacity 0.16s ease-in 0.08s, border-radius 0.2s ease-in;
    }
    /* Mientras se arrastra o se estira, sigue a la mano sin retraso. */
    iframe.quieto { transition: none; }
    /* El asa de la esquina libre del panel: tirando de ella cambia su tamaño. Va un poco por fuera de la esquina,
       para no pisar la × ni lo que haya en ella. */
    .asa { position: fixed; z-index: 2147483001; width: 24px; height: 24px; touch-action: none; }
    .asa::after {
      content: ''; position: absolute; inset: 7px; border-radius: 50%;
      background: rgba(255, 255, 255, 0.35); box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.35); transition: background 0.15s, inset 0.15s;
    }
    .asa:hover::after, .asa.tirando::after { inset: 5px; background: #ffcf40; }
    .asa[hidden] { display: none; }
    @media (prefers-reduced-motion: reduce) {
      button path, iframe, iframe.dentro.saliendo { transition: opacity 0.15s; }
      button.traga { animation: none; }
      iframe.dentro { transform: none; border-radius: 14px; }
    }`;
  let anfitrion = null;
  let boton = null;
  let marco = null;
  let asa = null;

  // ── Dónde va: en una esquina (el panel se abre hacia el centro) o libre (donde se deje arrastrando el
  // botón o la cabecera del panel). Su tamaño, con el asa. Se guarda en este navegador: cada pantalla es un mundo.
  const MARGEN = 20;
  const LADO = 44; // el botón
  const HUECO = 12; // entre el botón y el panel
  const ARRIBA = 76; // las esquinas de arriba, por debajo de la barra de YouTube
  const ANCHO_CAJON = 312; // popup/comun.css: los ajustes, novedades… se abren al lado
  const SERIE = { modo: 'ii', x: 0, y: 1, w: 372, h: 640, izq: false, arriba: true };
  const LIM_W = [340, 560];
  const LIM_H = [380, 1000];
  let sitio = { ...SERIE };
  let cajon = false; // un cajón abierto: el marco se ensancha por el lado del centro
  let alLado = false; // si el cajón cabe al lado del panel (si no, en una ventana estrecha, va encima)
  let cargado = false; // hasta que carga, el marco es about:blank (de la página): no se le escribe
  let rumbo = { izq: false, arriba: true }; // hacia dónde crece el panel, tal como quedó la última vez
  const limitar = (v, min, max) => Math.min(max, Math.max(min, v));
  const guardarSitio = () => chrome.storage.local.set({ panelSitio: sitio });
  chrome.storage.local.get('panelSitio').then(s => {
    sitio = { ...SERIE, ...s.panelSitio };
    colocar();
  });
  chrome.storage.onChanged.addListener((cambios, zona) => {
    if (zona !== 'local' || !cambios.panelSitio) return;
    sitio = { ...SERIE, ...cambios.panelSitio.newValue };
    colocar();
  });

  function puntoBoton() {
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    const der = vw - MARGEN - LADO;
    const abajo = vh - MARGEN - LADO;
    if (sitio.modo === 'id') return [der, abajo];
    if (sitio.modo === 'si') return [MARGEN, ARRIBA];
    if (sitio.modo === 'sd') return [der, ARRIBA];
    if (sitio.modo === 'libre') return [limitar(sitio.x * (vw - LADO), 8, vw - LADO - 8), limitar(sitio.y * (vh - LADO), 8, vh - LADO - 8)];
    return [MARGEN, abajo];
  }

  // Pone el botón y, si está abierto, el panel y su asa. En las esquinas y al arrastrar el botón, el panel se abre
  // hacia donde hay más sitio; al arrastrar el panel por su cabecera, mantiene el rumbo (no salta de lado).
  function colocar(mantener) {
    if (!boton) return;
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    const [bx, by] = puntoBoton();
    boton.style.left = `${bx}px`;
    boton.style.top = `${by}px`;
    boton.style.bottom = 'auto';
    if (!marco) return;
    if (!mantener) {
      rumbo = sitio.modo === 'libre' && typeof sitio.izq === 'boolean'
        ? { izq: sitio.izq, arriba: sitio.arriba }
        : { izq: bx + LADO / 2 > vw / 2, arriba: by + LADO / 2 > vh / 2 };
    }
    // Si por ese lado no cabe un panel decente, se abre por el otro.
    const sitioArriba = by - HUECO - MARGEN;
    const sitioAbajo = vh - (by + LADO + HUECO) - MARGEN;
    if (rumbo.arriba && sitioArriba < 300 && sitioAbajo > sitioArriba) rumbo.arriba = false;
    else if (!rumbo.arriba && sitioAbajo < 300 && sitioArriba > sitioAbajo) rumbo.arriba = true;
    // En una ventana estrecha (o con mucho zoom) el panel no pasa del ancho de la ventana y el cajón va encima de él.
    const hueco = vw - 16;
    const minimo = Math.min(LIM_W[0], hueco);
    const encima = hueco < LIM_W[0] + ANCHO_CAJON;
    alLado = cajon && !encima;
    const ancho = limitar(sitio.w, minimo, Math.max(minimo, hueco - (alLado ? ANCHO_CAJON : 0)));
    const w = ancho + (alLado ? ANCHO_CAJON : 0);
    const h = Math.max(200, Math.min(sitio.h, rumbo.arriba ? sitioArriba : sitioAbajo));
    const left = limitar(rumbo.izq ? bx + LADO - w : bx, 8, Math.max(8, vw - 8 - w));
    const top = rumbo.arriba ? by - HUECO - h : by + LADO + HUECO;
    Object.assign(marco.style, { left: `${left}px`, top: `${top}px`, width: `${w}px`, height: `${h}px` });
    marco.style.transformOrigin = `${bx + LADO / 2 - left}px ${by + LADO / 2 - top}px`;
    // El asa, en la esquina más lejana del botón, 8 px por fuera (sin salirse de la ventana).
    asa.style.left = `${limitar((rumbo.izq ? left - 8 : left + w + 8) - 12, 0, vw - 24)}px`;
    asa.style.top = `${limitar((rumbo.arriba ? top - 8 : top + h + 8) - 12, 0, vh - 24)}px`;
    asa.style.cursor = rumbo.izq === rumbo.arriba ? 'nwse-resize' : 'nesw-resize';
    // El panel sabe así de qué lado salen sus cajones y cuánto mide él (sin el cajón).
    if (cargado) marco.contentWindow.postMessage({ yfr: 'marco', izq: rumbo.izq, ancho, encima }, ORIGEN);
  }
  window.addEventListener('resize', () => colocar());

  // Un arrastre con el puntero: mover(dx, dy) en cada paso; soltar() al acabar.
  function arrastrar(el, e, mover, soltar) {
    el.setPointerCapture(e.pointerId);
    const x0 = e.clientX;
    const y0 = e.clientY;
    const paso = ev => mover(ev.clientX - x0, ev.clientY - y0);
    el.addEventListener('pointermove', paso);
    el.addEventListener('lostpointercapture', () => { el.removeEventListener('pointermove', paso); soltar(); }, { once: true });
  }
  // Mover el conjunto deja el botón en (bx, by), en modo libre.
  function moverA(bx, by) {
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    sitio.modo = 'libre';
    sitio.x = limitar(bx, 0, vw - LADO) / (vw - LADO);
    sitio.y = limitar(by, 0, vh - LADO) / (vh - LADO);
  }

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
    // Arrastrado más de 5 px, el botón se mueve (y el panel con él) en vez de abrir o cerrar.
    let arrastrado = false;
    boton.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      const [bx, by] = puntoBoton();
      arrastrado = false;
      arrastrar(boton, e, (dx, dy) => {
        if (!arrastrado && Math.hypot(dx, dy) < 5) return;
        arrastrado = true;
        if (marco) marco.classList.add('quieto');
        moverA(bx + dx, by + dy);
        delete sitio.izq;
        colocar();
      }, () => {
        if (!arrastrado) return;
        if (marco) marco.classList.remove('quieto');
        Object.assign(sitio, rumbo);
        guardarSitio();
      });
    });
    boton.addEventListener('click', () => {
      if (arrastrado) { arrastrado = false; return; }
      if (marco) cerrarPanel();
      else abrirPanel();
    });
    asa = document.createElement('div');
    asa.className = 'asa';
    asa.hidden = true;
    asa.title = L.t('b_asa');
    asa.addEventListener('pointerdown', e => {
      if (e.button !== 0 || !marco) return;
      e.preventDefault();
      const caja = marco.getBoundingClientRect();
      const w0 = caja.width - (alLado ? ANCHO_CAJON : 0);
      const h0 = caja.height;
      const { izq, arriba } = rumbo;
      marco.classList.add('quieto');
      asa.classList.add('tirando');
      arrastrar(asa, e, (dx, dy) => {
        sitio.w = limitar(w0 + (izq ? -dx : dx), LIM_W[0], LIM_W[1]);
        sitio.h = limitar(h0 + (arriba ? -dy : dy), LIM_H[0], LIM_H[1]);
        colocar(true);
      }, () => {
        if (marco) marco.classList.remove('quieto');
        asa.classList.remove('tirando');
        guardarSitio();
      });
    });
    // Doble clic en el asa: el tamaño de serie.
    asa.addEventListener('dblclick', () => {
      sitio.w = SERIE.w;
      sitio.h = SERIE.h;
      colocar(true);
      guardarSitio();
    });
    raiz.append(estilo, boton, asa);
    document.body.append(anfitrion);
    colocar();
  }

  function quitarBoton() {
    cerrarPanel();
    if (anfitrion) anfitrion.remove();
    anfitrion = boton = asa = null;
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
    cajon = cargado = false;
    let salido = false;
    const salir = () => {
      if (salido || marco !== m) return;
      salido = true;
      requestAnimationFrame(() => requestAnimationFrame(() => { if (marco === m) m.classList.remove('dentro'); }));
    };
    m.addEventListener('load', salir, { once: true });
    // Cada página del panel (cambia de diseño) tiene que saber de qué lado abrir sus cajones.
    m.addEventListener('load', () => {
      if (marco !== m) return;
      cargado = true;
      colocar(true);
    });
    setTimeout(salir, 500); // si tarda en cargar, que salga igual
    anfitrion.shadowRoot.insertBefore(m, asa);
    colocar();
    asa.hidden = false;
    boton.setAttribute('aria-expanded', 'true');
  }

  function cerrarPanel() {
    if (!marco) return;
    const m = marco;
    const b = boton;
    // Si el foco estaba en el panel, vuelve al botón redondo (y no se pierde por la página).
    if (anfitrion.shadowRoot.activeElement === m) b.focus({ preventScroll: true });
    marco = null;
    asa.hidden = true;
    b.setAttribute('aria-expanded', 'false');
    if (anfitrion.hidden) return m.remove(); // a pantalla completa no se ve: fuera sin más
    m.classList.remove('quieto');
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

  // Se cierra con Esc, con un clic fuera (los de dentro del marco no llegan aquí), al pasar con el tabulador a la
  // página (para no tapar lo que se enfoca) o con la × del panel. Con la chincheta clavada, solo con la × o con el
  // botón redondo.
  const fijo = () => !!(datos && datos.ajustes.panelFijo);
  const fuera = e => marco && !fijo() && !e.composedPath().includes(anfitrion);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && marco && !fijo()) cerrarPanel(); }, true);
  document.addEventListener('pointerdown', e => { if (fuera(e)) cerrarPanel(); }, true);
  document.addEventListener('focusin', e => { if (fuera(e)) cerrarPanel(); }, true);
  // Del marco del panel solo se escucha a él (la página no puede hacerse pasar por su ventana).
  const ORIGEN = new URL(chrome.runtime.getURL('')).origin;
  let base = null; // dónde estaba el botón al empezar a arrastrar el panel por su cabecera
  window.addEventListener('message', async e => {
    if (!marco || e.source !== marco.contentWindow || e.origin !== ORIGEN) return;
    const d = e.data;
    if (d === 'yfr:cerrar') cerrarPanel();
    else if (d && d.yfr === 'cajon') {
      cajon = !!d.abierto;
      colocar(true);
    } else if (d && d.yfr === 'mover') {
      if (d.fase === 'inicio') {
        base = puntoBoton();
        marco.classList.add('quieto');
      } else if (d.fase === 'mueve' && base) {
        moverA(base[0] + d.dx, base[1] + d.dy);
        Object.assign(sitio, rumbo);
        colocar(true);
      } else if (d.fase === 'fin' && base) {
        base = null;
        marco.classList.remove('quieto');
        guardarSitio();
      }
    } else if (d && d.yfr === 'orden') {
      const r = await ordenar(d.msg);
      if (marco && e.source === marco.contentWindow) e.source.postMessage({ yfr: 'respuesta', n: d.n, r }, ORIGEN);
    }
  });
  // A pantalla completa no tapa el vídeo.
  document.addEventListener('fullscreenchange', () => {
    if (!anfitrion) return;
    anfitrion.hidden = !!document.fullscreenElement;
    if (anfitrion.hidden) cerrarPanel();
  });
})();
