// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2026 Jorc0
// Lo común a los diseños del panel (Ajustes → Diseño): textos, permiso, ajustes guardados y lo que pasa en la
// pestaña de YouTube. Cada diseño pinta lo suyo y llama a arrancar() con sus ganchos, todos opcionales:
//   lista(caja)     monta los efectos en #efectos: un radio name="calidad" por efecto
//   perillas        true: los mandos de cada efecto son perillas; si no, deslizadores con lo que significan sus extremos
//   detalle(clave)  tras pintar el detalle del efecto elegido (#desc y #controles)
//   estado(e)       lo que suena: { aviso (texto o null), baja (con el efecto), alta (la original), clave, dur, puede }
//   cambio(ev)      tras cualquier cambio de ajustes (ev es null al cargar y al volver a los de serie)
const L = YFR_logica;
const { t, comparar } = L;
const form = document.getElementById('ajustes');
const quieto = matchMedia('(prefers-reduced-motion: reduce)');
// Abierto con el botón de la página: va en un marco encima de YouTube, y se cierra con la × o Esc.
const incrustado = new URLSearchParams(location.search).has('incrustado');
const ORIGENES = chrome.runtime.getManifest().host_permissions;
let V = {};
let actual = null; // los ajustes tal como se guardan (con los controles de cada calidad)
const elegida = () => form.elements.calidad.value;

// ── Textos ────────────────────────────────────────────────────────────────────────────────────────
// El idioma de los textos que salen (si el del navegador no está traducido, el inglés), no el del navegador.
document.documentElement.lang = t('lang');
for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
for (const el of document.querySelectorAll('[data-i18n-label]')) {
  // Si también va con una tecla, su nombre la lleva: es lo que se ve en el botón.
  const atajo = el.getAttribute('aria-keyshortcuts');
  const nombre = t(el.dataset.i18nLabel) + (atajo ? ` (${atajo})` : '');
  el.setAttribute('aria-label', nombre);
  el.title = nombre;
}
// Ayuda que no cabe en la etiqueta: sale debajo al marcar la casilla (comun.css) y los lectores de pantalla
// la leen con ella.
for (const el of document.querySelectorAll('[data-i18n-title]')) {
  const ayuda = Object.assign(document.createElement('p'), { id: `ayuda-${el.dataset.i18nTitle}`, className: 'ayuda', textContent: t(el.dataset.i18nTitle) });
  el.after(ayuda);
  el.querySelector('input').setAttribute('aria-describedby', ayuda.id);
}
// Lo que suena, dicho a los lectores de pantalla solo cuando cambia (los diseños lo pintan a su manera).
const anuncio = Object.assign(document.createElement('p'), { className: 'solo-lector' });
anuncio.setAttribute('role', 'status');
document.body.append(anuncio);
if (quieto.matches) for (const a of document.querySelectorAll('.filtros animate')) a.remove();

// Firefox no da en la instalación el permiso de entrar en las webs a una extensión MV3: sin él,
// los scripts no se cargan en YouTube.
const secPermiso = document.getElementById('permiso');
async function mirarPermiso() {
  secPermiso.hidden = await chrome.permissions.contains({ origins: ORIGENES });
}
// request() tiene que salir directamente del clic: nada de await antes.
document.getElementById('permitir').addEventListener('click', () => {
  chrome.permissions.request({ origins: ORIGENES }).then(mirarPermiso);
});
mirarPermiso();

const cerrar = () => parent.postMessage('yfr:cerrar', '*');

// Un dibujo de iconos.js, ya como elemento (sin meter HTML en la página).
const icono = (nombre, tam = 22) => document.importNode(new DOMParser().parseFromString(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${tam}" height="${tam}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONOS[nombre]}</svg>`,
  'image/svg+xml',
).documentElement, true);
const ledTecla = () => Object.assign(document.createElement('span'), { className: 'led-tecla' });

// ── Cabecera: diseño rápido, engranaje, chincheta y ✕, en ese orden en los cuatro diseños ─────────────────────
// La chincheta y la ✕, solo en la página de YouTube. Clavada, un clic fuera del panel no lo cierra
// (lo mira src/puente.js en los ajustes).
const btnFijar = document.getElementById('fijar');
const pintarFijar = () => btnFijar.setAttribute('aria-pressed', String(!!actual.panelFijo));
if (incrustado) {
  document.body.classList.add('incrustado');
  const btnCerrar = document.getElementById('cerrar');
  btnCerrar.hidden = false;
  btnCerrar.addEventListener('click', cerrar);
  btnFijar.hidden = false;
  btnFijar.replaceChildren(icono('fijar', 16));
  btnFijar.addEventListener('click', () => {
    if (!actual) return;
    actual.panelFijo = !actual.panelFijo;
    pintarFijar();
    guardar();
  });
}
function botonCabecera(id, etiqueta, dibujo) {
  const b = Object.assign(document.createElement('button'), { id, type: 'button', className: 'icono', title: t(etiqueta) });
  b.setAttribute('aria-label', t(etiqueta));
  b.append(icono(dibujo, 18));
  return b;
}
const btnRapido = botonCabecera('rapido', 'p_diseno', 'diseno');
const btnEngranaje = botonCabecera('engranaje', 'p_ajustes', 'ajustes');
btnEngranaje.setAttribute('aria-expanded', 'false');
btnEngranaje.setAttribute('aria-controls', 'cajon-ajustes');
btnFijar.before(btnRapido, btnEngranaje);

// El menú rápido: los diseños (y, en el aparato, sus colores). Mueve los mismos radios de los ajustes,
// así que se guarda y se cambia de página igual que desde allí.
const menu = Object.assign(document.createElement('div'), { id: 'menu-rapido', className: 'menu-rapido' });
menu.popover = 'auto';
menu.setAttribute('role', 'menu');
for (const [nombre, titulo] of [['diseno', 'p_diseno'], ['tema', 'p_tema']]) {
  const radios = form.querySelectorAll(`input[name="${nombre}"]`);
  if (!radios.length) continue;
  if (menu.firstChild) {
    const raya = document.createElement('div');
    raya.setAttribute('role', 'separator');
    menu.append(raya);
  }
  // Cada grupo con su título: los diseños por un lado y los colores por otro.
  const grupo = document.createElement('div');
  grupo.setAttribute('role', 'group');
  grupo.setAttribute('aria-labelledby', `menu-${nombre}`);
  const cab = Object.assign(document.createElement('p'), { id: `menu-${nombre}`, textContent: t(titulo) });
  cab.setAttribute('role', 'presentation');
  grupo.append(cab);
  for (const r of radios) {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: r.nextElementSibling.textContent });
    b.setAttribute('role', 'menuitemradio');
    b.dataset[nombre] = r.value;
    b.addEventListener('click', () => {
      if (!r.checked) {
        r.checked = true;
        r.dispatchEvent(new Event('input', { bubbles: true }));
        pintarMenu();
      }
      if (nombre === 'diseno') menu.hidePopover();
    });
    grupo.append(b);
  }
  menu.append(grupo);
}
document.body.append(menu);
btnRapido.popoverTargetElement = menu;
btnRapido.setAttribute('aria-haspopup', 'menu');
function pintarMenu() {
  for (const b of menu.querySelectorAll('button')) {
    const [nombre, valor] = Object.entries(b.dataset)[0];
    b.setAttribute('aria-checked', String(form.elements[nombre].value === valor));
  }
}
// Esc lo cierra el navegador; se apunta cuándo, para que esa misma Esc no cierre también el cajón o el panel.
let menuAbierto = false;
let menuCerrado = 0;
menu.addEventListener('beforetoggle', e => {
  menuAbierto = e.newState === 'open';
  if (!menuAbierto) { menuCerrado = performance.now(); return; }
  pintarMenu();
  const r = btnRapido.getBoundingClientRect();
  menu.style.top = `${r.bottom + 6}px`;
  menu.style.right = `${Math.max(8, document.documentElement.clientWidth - r.right)}px`;
});
menu.addEventListener('toggle', e => {
  if (e.newState === 'open') (menu.querySelector('[aria-checked="true"]') || menu.querySelector('button')).focus();
});
menu.addEventListener('keydown', e => {
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
  e.preventDefault();
  const bs = [...menu.querySelectorAll('button')];
  bs[(bs.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : bs.length - 1)) % bs.length].focus();
});

// ── Cajones: ajustes, novedades y «acerca de» salen a la derecha y no tapan los efectos ─────────────────────
// Uno cada vez. En la página de YouTube el marco se ensancha para dejarles sitio (src/puente.js).
let cajonAbierto = null;
let vueltaCajon = null; // a quién vuelve el foco al cerrarlo
let quitandoCajon = 0;
function nuevoCajon(id) {
  const cajon = Object.assign(document.createElement('div'), { id, className: 'cajon', hidden: true });
  cajon.append(Object.assign(document.createElement('div'), { className: 'cajon-cuerpo' }));
  document.body.append(cajon);
  return cajon;
}
const cajones = {
  'cajon-ajustes': 'p_ajustes',
  'cajon-novedades': 'p_novedades',
  'cajon-acerca': 'p_acerca',
};
for (const [id, titulo] of Object.entries(cajones)) {
  const cajon = document.getElementById(id) || nuevoCajon(id);
  const cab = Object.assign(document.createElement('div'), { className: 'cajon-cab' });
  const nombre = Object.assign(document.createElement('span'), { id: `${id}-titulo`, textContent: t(titulo) });
  const x = Object.assign(document.createElement('button'), { type: 'button', title: t('p_cerrar') });
  x.setAttribute('aria-label', t('p_cerrar'));
  x.append(icono('cerrar', 16));
  x.addEventListener('click', cerrarCajon);
  cab.append(nombre, x);
  cajon.prepend(cab);
  cajon.tabIndex = -1;
  cajon.setAttribute('role', 'dialog');
  cajon.setAttribute('aria-labelledby', nombre.id);
}
function abrirCajon(id, desde) {
  const cajon = document.getElementById(id);
  if (cajonAbierto === cajon) return cerrarCajon();
  clearTimeout(quitandoCajon);
  if (cajonAbierto) cajonAbierto.hidden = true;
  if (!cajonAbierto) vueltaCajon = desde;
  cajonAbierto = cajon;
  if (id === 'cajon-novedades') pintarNovedades();
  if (id === 'cajon-acerca') pintarAcerca();
  cajon.hidden = false;
  cajon.scrollTop = 0;
  document.body.classList.add('con-cajon');
  btnEngranaje.setAttribute('aria-expanded', String(id === 'cajon-ajustes'));
  if (incrustado) parent.postMessage({ yfr: 'cajon', abierto: true }, '*');
  cajon.focus({ preventScroll: true });
}
function cerrarCajon() {
  const cajon = cajonAbierto;
  if (!cajon) return;
  cajonAbierto = null;
  btnEngranaje.setAttribute('aria-expanded', 'false');
  if (cajon.contains(document.activeElement) && vueltaCajon && vueltaCajon.isConnected && !vueltaCajon.hidden) vueltaCajon.focus();
  const quitar = () => { cajon.hidden = true; document.body.classList.remove('con-cajon'); };
  if (!incrustado) return quitar();
  // El marco se estrecha y se lo lleva por la derecha; al acabar, fuera.
  parent.postMessage({ yfr: 'cajon', abierto: false }, '*');
  quitandoCajon = setTimeout(quitar, quieto.matches ? 0 : 280);
}
btnEngranaje.addEventListener('click', () => abrirCajon('cajon-ajustes', btnEngranaje));
const pie = Object.assign(document.createElement('div'), { className: 'cajon-pie' });
for (const [id, titulo] of [['cajon-novedades', 'p_novedades'], ['cajon-acerca', 'p_acerca']]) {
  const b = Object.assign(document.createElement('button'), { type: 'button', textContent: t(titulo) });
  b.addEventListener('click', () => abrirCajon(id, btnEngranaje));
  pie.append(b);
}

// ── Sitio del panel en YouTube: una esquina (se abre hacia el centro) o libre (donde se deje arrastrándolo) ─────
// Lo coloca src/puente.js y se guarda en este navegador (chrome.storage.local), no con los ajustes.
const campoSitio = Object.assign(document.createElement('fieldset'), { className: 'sitio' });
campoSitio.append(Object.assign(document.createElement('legend'), { textContent: t('p_sitio') }));
const mapa = Object.assign(document.createElement('div'), { className: 'mapa' });
const otroSitio = Object.assign(document.createElement('div'), { className: 'sitio-libre' });
const radiosSitio = {};
for (const s of ['si', 'sd', 'ii', 'id', 'libre']) {
  const label = Object.assign(document.createElement('label'), { className: `sitio-${s}` });
  const r = Object.assign(document.createElement('input'), { type: 'radio', name: 'sitio', value: s });
  r.setAttribute('form', 'sin-formulario'); // fuera de #ajustes: no va con los ajustes que se sincronizan
  label.append(r, Object.assign(document.createElement('span'), { textContent: t(`p_sitio_${s}`) }));
  radiosSitio[s] = r;
  (s === 'libre' ? otroSitio : mapa).append(label);
}
otroSitio.append(Object.assign(document.createElement('p'), { className: 'nota', textContent: t('p_sitio_nota') }));
const filaSitio = Object.assign(document.createElement('div'), { className: 'sitio-fila' });
filaSitio.append(mapa, otroSitio);
// El tamaño, también sin tirar del asa: de un clic o con el teclado, con los mismos botones que los demás grupos
// de opciones del diseño (.opciones), debajo de su nombre.
const TAMANOS = { p: [340, 520], m: [372, 640], g: [460, 780] };
const filaTamano = Object.assign(document.createElement('div'), { className: 'sitio-tamano' });
const opcionesTamano = Object.assign(document.createElement('div'), { className: 'opciones' });
opcionesTamano.setAttribute('role', 'radiogroup');
opcionesTamano.setAttribute('aria-labelledby', 'tamano-t');
filaTamano.append(Object.assign(document.createElement('span'), { id: 'tamano-t', textContent: t('p_tamano') }), opcionesTamano);
const radiosTamano = {};
for (const k of Object.keys(TAMANOS)) {
  const label = document.createElement('label');
  const r = Object.assign(document.createElement('input'), { type: 'radio', name: 'tamano', value: k });
  r.setAttribute('form', 'sin-formulario');
  label.append(r, Object.assign(document.createElement('span'), { textContent: t(`p_tamano_${k}`) }));
  radiosTamano[k] = r;
  opcionesTamano.append(label);
}
campoSitio.append(filaSitio, filaTamano);
campoSitio.addEventListener('input', e => {
  e.stopPropagation();
  const cambio = e.target.name === 'tamano'
    ? { w: TAMANOS[e.target.value][0], h: TAMANOS[e.target.value][1] }
    : { modo: e.target.value };
  chrome.storage.local.get('panelSitio').then(({ panelSitio }) => {
    chrome.storage.local.set({ panelSitio: { ...panelSitio, ...cambio } });
  });
});
const pintarSitio = s => {
  radiosSitio[(s && radiosSitio[s.modo] && s.modo) || 'ii'].checked = true;
  // Con el asa se puede dejar de cualquier tamaño: entonces no hay ninguno marcado.
  const [w, h] = s && s.w ? [s.w, s.h] : TAMANOS.m;
  for (const [k, r] of Object.entries(radiosTamano)) r.checked = TAMANOS[k][0] === w && TAMANOS[k][1] === h;
};
chrome.storage.local.get('panelSitio').then(({ panelSitio }) => pintarSitio(panelSitio));
chrome.storage.onChanged.addListener((cambios, zona) => {
  if (zona === 'local' && cambios.panelSitio) pintarSitio(cambios.panelSitio.newValue);
});
document.querySelector('#cajon-ajustes .cajon-cuerpo').append(campoSitio, pie);

if (incrustado) {
  // El marco dice hacia qué lado crece (los cajones salen por ahí) y cuánto mide el panel sin ellos.
  addEventListener('message', e => {
    if (e.source !== parent || !e.data || e.data.yfr !== 'marco') return;
    document.body.classList.toggle('crece-izq', !!e.data.izq);
    // En una ventana estrecha (o con mucho zoom) el cajón no cabe al lado: va encima del panel.
    document.body.classList.toggle('cajon-encima', !!e.data.encima);
    document.body.style.width = `${e.data.ancho}px`;
  });
  // Se arrastra por la cabecera (por donde no hay botones). Con coordenadas de pantalla: el marco se mueve debajo.
  const cab = document.querySelector('header');
  cab.classList.add('agarre');
  cab.addEventListener('pointerdown', e => {
    if (e.button !== 0 || e.target.closest('button, a, input')) return;
    e.preventDefault();
    cab.setPointerCapture(e.pointerId);
    const x0 = e.screenX;
    const y0 = e.screenY;
    parent.postMessage({ yfr: 'mover', fase: 'inicio' }, '*');
    const mover = ev => parent.postMessage({ yfr: 'mover', fase: 'mueve', dx: ev.screenX - x0, dy: ev.screenY - y0 }, '*');
    cab.addEventListener('pointermove', mover);
    cab.addEventListener('lostpointercapture', () => {
      cab.removeEventListener('pointermove', mover);
      parent.postMessage({ yfr: 'mover', fase: 'fin' }, '*');
    }, { once: true });
  });
}

// ── Novedades ────────────────────────────────────────────────────────────────────────────────────────────
// Lo que trae cada versión, en palabras de todos los días (textos nv_*). Las técnicas no salen.
const NOVEDADES = ['0.8.2', '0.8.0', '0.7.0', '0.6.2', '0.6.1', '0.6.0', '0.5.0', '0.4.0', '0.1.0'];
const VERSION = chrome.runtime.getManifest().version;
// Tras una actualización, src/fondo.js apunta desde qué versión venía; hasta que se miran las novedades,
// una pastilla junto al nombre lo dice (sin tapar nada ni abrirse sola).
let nuevas = [];
const avisoNovedad = Object.assign(document.createElement('button'), { type: 'button', className: 'aviso-novedad', hidden: true, textContent: t('p_nuevo') });
avisoNovedad.title = t('p_aviso_novedad');
avisoNovedad.setAttribute('aria-label', t('p_aviso_novedad'));
avisoNovedad.addEventListener('click', () => abrirCajon('cajon-novedades', btnEngranaje));
document.querySelector('header > .marca').after(avisoNovedad);
chrome.storage.local.get('novedadesDesde').then(({ novedadesDesde: desde }) => {
  if (!desde) return;
  nuevas = NOVEDADES.filter(v => comparar(v, desde) > 0 && comparar(v, VERSION) <= 0);
  if (nuevas.length) avisoNovedad.hidden = false;
  else chrome.storage.local.remove('novedadesDesde');
});
// Una copia que no viene de una tienda (zip descomprimido, complemento temporal) no se actualiza sola: el fondo
// mira en GitHub si hay una versión más nueva (src/fondo.js) y aquí sale una pastilla que lleva a descargarla.
chrome.runtime.sendMessage('yfr:version').then(nueva => {
  if (!nueva) return;
  const a = Object.assign(document.createElement('a'), {
    className: 'aviso-novedad', href: nueva.url, target: '_blank', rel: 'noopener', textContent: t('p_actualizar'),
  });
  a.title = t('p_aviso_version', { v: nueva.v });
  a.setAttribute('aria-label', a.title);
  avisoNovedad.after(a);
});
function pintarNovedades() {
  avisoNovedad.hidden = true;
  chrome.storage.local.remove('novedadesDesde');
  const cuerpo = document.querySelector('#cajon-novedades .cajon-cuerpo');
  const tienes = Object.assign(document.createElement('p'), { className: 'tienes', textContent: t('p_tienes', { v: VERSION }) });
  cuerpo.replaceChildren(tienes);
  for (const v of NOVEDADES) {
    if (comparar(v, VERSION) > 0) continue;
    const sec = Object.assign(document.createElement('section'), { className: 'version' });
    const h = Object.assign(document.createElement('h3'), { textContent: t('p_version', { v }) });
    if (nuevas.includes(v)) {
      sec.classList.add('nueva');
      h.append(Object.assign(document.createElement('small'), { textContent: t('p_nuevo') }));
    }
    const ul = document.createElement('ul');
    for (const linea of t(`nv_${v.replaceAll('.', '_')}`).split('\n')) ul.append(Object.assign(document.createElement('li'), { textContent: linea }));
    sec.append(h, ul);
    cuerpo.append(sec);
  }
}

// ── Acerca de ────────────────────────────────────────────────────────────────────────────────────────────
function pintarAcerca() {
  const cuerpo = document.querySelector('#cajon-acerca .cajon-cuerpo');
  if (cuerpo.firstChild) return;
  const el = (tag, props) => Object.assign(document.createElement(tag), props);
  const enlace = (clave, href) => el('a', { href, textContent: t(clave), target: '_blank', rel: 'noopener' });
  const ficha = el('div', { className: 'ficha' });
  const datos = el('div');
  datos.append(el('b', { textContent: t('n_nombre') }), el('span', { textContent: t('p_version', { v: VERSION }) }));
  ficha.append(el('img', { src: '../iconos/128.png', alt: '' }), datos);
  const nav = el('nav');
  const REPO = 'https://github.com/Jorc0/frisson';
  nav.append(
    enlace('p_web', 'https://jorc0.github.io/frisson/'),
    enlace('p_opinar', `${REPO}/issues/new?template=feedback.yml`),
    enlace('p_codigo', REPO),
    enlace('p_licencia', `${REPO}/blob/master/LICENSE`),
  );
  cuerpo.className = 'cajon-cuerpo acerca';
  cuerpo.append(
    ficha,
    el('p', { textContent: t('n_desc') }),
    el('p', { className: 'tenue', textContent: t('p_privacidad') }),
    nav,
    el('p', { className: 'tenue', textContent: t('p_creditos') }),
  );
}

// ── Piezas para los diseños ───────────────────────────────────────────────────────────────────────
// Un nombre con dos capas: la sucia, con el filtro que imita su efecto (nombres.css), y la limpia encima.
function pintarNombre(caja, texto, efecto) {
  const [sucio, limpio] = caja.children;
  const clase = efecto ? `sucio fx-${efecto}` : 'sucio';
  // Se pinta cada segundo: solo se toca si cambia.
  if (limpio.textContent !== texto) sucio.textContent = limpio.textContent = texto;
  if (sucio.className !== clase) sucio.className = clase;
}
function nuevoNombre(texto, efecto) {
  const caja = document.createElement('span');
  caja.className = 'nombre';
  caja.append(document.createElement('span'), document.createElement('span'));
  caja.children[1].className = 'limpio';
  caja.children[1].setAttribute('aria-hidden', 'true');
  pintarNombre(caja, texto, efecto);
  return caja;
}

// Una perilla encima de un deslizador: la gira el ratón (arrastrando arriba o abajo, con la rueda, o con un clic:
// en su mitad de arriba sube y en la de abajo baja) y el teclado sigue yendo al deslizador, que se queda debajo,
// invisible pero enfocable.
function perilla(fila, r) {
  const p = document.createElement('div');
  p.className = 'perilla';
  p.setAttribute('aria-hidden', 'true');
  p.append(document.createElement('i'));
  const poner = v => {
    const salto = Number(r.step) || 1;
    const nuevo = Math.min(Number(r.max), Math.max(Number(r.min), Math.round(v / salto) * salto));
    if (nuevo === Number(r.value)) return;
    r.value = nuevo;
    r.dispatchEvent(new Event('input', { bubbles: true }));
  };
  p.addEventListener('pointerdown', ev => {
    p.setPointerCapture(ev.pointerId);
    const y0 = ev.clientY;
    const v0 = Number(r.value);
    const rango = r.max - r.min;
    let girada = false;
    const mover = e => {
      if (!girada && Math.abs(y0 - e.clientY) < 4) return;
      girada = true;
      poner(v0 + ((y0 - e.clientY) / 140) * rango);
    };
    p.addEventListener('pointermove', mover);
    p.addEventListener('pointerup', e => {
      p.removeEventListener('pointermove', mover);
      if (girada) return;
      // Un clic: un décimo del recorrido (como poco, un paso).
      const caja = p.getBoundingClientRect();
      const salto = Math.max(Number(r.step) || 1, rango / 10);
      poner(v0 + (e.clientY < caja.top + caja.height / 2 ? salto : -salto));
      r.focus({ preventScroll: true });
    }, { once: true });
  });
  p.addEventListener('wheel', ev => {
    ev.preventDefault();
    poner(Number(r.value) - Math.sign(ev.deltaY) * (Number(r.step) || 1));
  }, { passive: false });
  r.after(p);
  fila.classList.add('con-perilla');
}
// Hasta dónde llega un mando: el relleno del deslizador (--p) y el giro de su perilla (--g).
function marcar(r) {
  const f = (r.value - r.min) / (r.max - r.min);
  r.style.setProperty('--p', `${f * 100}%`);
  r.parentElement.style.setProperty('--g', `${-135 + 270 * f}deg`);
}

// El diseño y los colores elegidos se apuntan también en localStorage: arranque.js los pone antes de pintar.
// Si el diseño no es el de esta página, se va a la suya (uno que no conoce, de una versión más nueva: el de serie).
// Si se cambia desde el cajón de ajustes, la página nueva lo abre otra vez con el foco en el diseño (#diseno):
// así se puede seguir con las flechas por los diseños sin perder el sitio.
function apuntar(a, volver = false) {
  const diseno = YFR_DISENOS.includes(a.diseno) ? a.diseno : YFR_AJUSTES_BASE.diseno;
  localStorage.setItem('yfr-tema', a.tema);
  localStorage.setItem('yfr-diseno', diseno);
  document.documentElement.dataset.tema = a.tema;
  if (diseno === document.documentElement.dataset.diseno) return false;
  location.replace(YFR_PAGINA(diseno) + location.search + (volver ? '#diseno' : ''));
  return true;
}

// ── Ajustes ───────────────────────────────────────────────────────────────────────────────────────
const salidaDuracion = document.getElementById('duracion-txt');
const salidaVolumen = document.getElementById('volumen-txt');
const cajaControles = document.getElementById('controles');

// Los lectores de pantalla dicen el valor de cada mando como se ve escrito (con su unidad), no el número suelto.
const decir = (r, texto) => r.setAttribute('aria-valuetext', texto);
function pintarDetalles() {
  salidaDuracion.textContent = L.unidad('s')(Number(form.elements.duracion.value));
  decir(form.elements.duracion, salidaDuracion.textContent);
  form.elements.duracion.disabled = form.elements.transicion.value === 'corte';
  for (const n of ['visualSiempre', 'visualColor', 'visualSoloMusica']) form.elements[n].disabled = form.elements.visual.value === 'no';
  const vol = Number(form.elements.volumenBaja.value);
  salidaVolumen.textContent = vol === 0 ? t('p_igual') : `${vol > 0 ? '+' : '−'}${t('u_db', { v: L.numero(Math.abs(vol)) })}`;
  decir(form.elements.volumenBaja, salidaVolumen.textContent);
  for (const r of form.querySelectorAll('input[type=range]')) marcar(r);
}
// Las rayitas de algunos mandos (▮▮▯▯▯), en palabras: «2 / 5».
const enPalabras = texto => (/^[▮▯]+$/.test(texto) ? `${texto.split('▮').length - 1} / ${texto.length}` : texto);

// El detalle del efecto elegido. Sus mandos no llevan 'name': se guardan en actual.controles[calidad].
function pintarControles() {
  const clave = elegida();
  document.getElementById('detalle').hidden = false;
  document.getElementById('desc').textContent = L.descDe(clave);
  const valores = L.valoresDe(clave, actual.controles[clave]);
  cajaControles.replaceChildren();
  const span = texto => Object.assign(document.createElement('span'), { textContent: texto });
  for (const k of L.CALIDADES[clave].controles) {
    const nombres = L.rotulos(clave, k.clave);
    const salida = document.createElement('output');
    salida.textContent = k.texto(valores[k.clave]);
    const cab = document.createElement('div');
    cab.className = 'cab';
    cab.append(span(nombres.nombre), salida);
    const r = Object.assign(document.createElement('input'), { type: 'range', min: k.min, max: k.max, step: k.paso });
    r.value = valores[k.clave];
    r.dataset.control = k.clave;
    r.setAttribute('aria-label', nombres.nombre);
    decir(r, enPalabras(salida.textContent));
    r.addEventListener('input', () => {
      salida.textContent = k.texto(Number(r.value));
      decir(r, enPalabras(salida.textContent));
    });
    const fila = document.createElement('div');
    fila.className = 'control';
    fila.append(cab, r);
    if (V.perillas) {
      // Lo que significan los extremos (de «peor» a «mejor»…) lo lee el lector de pantalla con el valor.
      r.setAttribute('aria-description', `${nombres.a} – ${nombres.b}`);
      fila.title = `${nombres.nombre}: ${nombres.a} – ${nombres.b}`;
      perilla(fila, r);
    } else {
      const extremos = document.createElement('div');
      extremos.className = 'extremos';
      extremos.append(span(nombres.a), span(nombres.b));
      fila.append(extremos);
    }
    cajaControles.append(fila);
    marcar(r);
  }
  const serie = Object.assign(document.createElement('button'), { type: 'button', className: 'serie', textContent: t('p_serie') });
  serie.addEventListener('click', () => {
    delete actual.controles[clave];
    pintarControles();
    if (V.cambio) V.cambio(null);
    guardar();
  });
  serie.disabled = !actual.controles[clave];
  cajaControles.append(serie);
  if (V.detalle) V.detalle(clave);
}

// Al girar un mando llegan muchos cambios seguidos: se guardan como mucho cada 80 ms
// (la página los aplica al momento, así se oye mientras se gira).
let guardando = 0;
function guardar() {
  if (guardando) return;
  guardando = setTimeout(() => {
    guardando = 0;
    chrome.storage.sync.set({ ajustes: actual });
  }, 80);
}

function cargar() {
  chrome.storage.sync.get('ajustes').then(({ ajustes }) => {
    actual = L.migrar({ ...YFR_AJUSTES_BASE, ...ajustes });
    if (apuntar(actual)) return;
    for (const el of form.elements) {
      if (!el.name) continue;
      if (el.type === 'checkbox') el.checked = !!actual[el.name];
      else if (el.type === 'radio') el.checked = actual[el.name] === el.value;
      else el.value = String(actual[el.name]);
    }
    pintarDetalles();
    pintarControles();
    if (V.cambio) V.cambio(null);
    pintarEstado(ultimo);
    pintarFijar();
    // Vuelta de otro diseño elegido en el cajón: sigue abierto, con el foco donde estaba.
    if (location.hash === '#diseno') {
      history.replaceState(null, '', location.pathname + location.search);
      abrirCajon('cajon-ajustes', btnEngranaje);
      form.querySelector('input[name=diseno]:checked').focus();
    }
  });
}

form.addEventListener('input', ev => {
  if (!actual) return;
  const control = ev.target.dataset.control;
  if (control) {
    actual.controles[elegida()] = { ...actual.controles[elegida()], [control]: Number(ev.target.value) };
    cajaControles.querySelector('.serie').disabled = false;
    marcar(ev.target);
  } else {
    // Cada diseño trae los mismos ajustes, más los suyos (los colores, en el aparato).
    for (const el of form.elements) {
      if (!el.name) continue;
      if (el.type === 'checkbox') actual[el.name] = el.checked;
      else if (el.type === 'radio') { if (el.checked) actual[el.name] = el.value; }
      else actual[el.name] = Number(el.value);
    }
    if (ev.target.name === 'diseno') {
      // Otro diseño es otra página: se guarda ya, antes de irse a ella.
      clearTimeout(guardando);
      guardando = 0;
      chrome.storage.sync.set({ ajustes: actual }).then(() => apuntar(actual, !!cajonAbierto));
      return;
    }
    if (ev.target.name === 'tema') apuntar(actual);
    if (ev.target.name === 'calidad') pintarControles();
    pintarDetalles();
    pintarEstado(ultimo);
  }
  if (V.cambio) V.cambio(ev);
  guardar();
});

// ── Lo que pasa en la pestaña de YouTube ─────────────────────────────────────────────────────────
let pestana = null;
let pedidos = 0;
let ultimo = null; // la última respuesta de la página
let puede = false; // si se puede cambiar entre el efecto y la original

// En la página, el panel va en un marco y habla con ella por su ventana; en la barra, con la pestaña de delante.
function enviarOrden(msg) {
  if (incrustado) {
    return new Promise(resolver => {
      const n = ++pedidos;
      const terminar = r => { removeEventListener('message', alResponder); resolver(r); };
      const alResponder = e => { if (e.source === parent && e.data && e.data.yfr === 'respuesta' && e.data.n === n) terminar(e.data.r); };
      addEventListener('message', alResponder);
      parent.postMessage({ yfr: 'orden', n, msg }, '*');
      setTimeout(() => terminar(null), 2500);
    });
  }
  return (async () => {
    if (pestana == null) {
      const [p] = await chrome.tabs.query({ active: true, currentWindow: true });
      pestana = p ? p.id : -1;
    }
    return chrome.tabs.sendMessage(pestana, msg);
  })();
}

async function orden(tipo) {
  let r = null;
  try { r = await enviarOrden({ tipo }); } catch { /* no es YouTube */ }
  pintarEstado(r);
}
function cambiar() { if (puede) orden('cambiar'); }

function pintarEstado(r) {
  ultimo = r;
  puede = !!(r && r.video && actual && actual.activado);
  let aviso = null;
  if (!r) aviso = 'p_sinYoutube';
  else if (!r.video) aviso = 'p_sinVideo';
  else if (r.rechazado) aviso = 'p_rechazado';
  else if (actual && !actual.activado) aviso = 'p_apagado';
  const baja = !aviso && r.estado === 'baja';
  document.body.dataset.suena = aviso ? 'nada' : baja ? 'efecto' : 'original';
  const dicho = aviso ? t(aviso) : baja ? L.nombreDe(elegida()) : t('p_original');
  if (anuncio.textContent !== dicho) anuncio.textContent = dicho;
  if (V.estado) {
    V.estado({
      aviso: aviso && t(aviso), baja, alta: !aviso && !baja, puede,
      clave: actual ? elegida() : null,
      dur: !actual || actual.transicion === 'corte' ? 0.15 : actual.duracion,
    });
  }
}

// Con el panel delante, la Q llega aquí y no al vídeo: hace lo mismo que en la página.
// Esc cierra lo de más arriba: el menú rápido (eso lo hace el navegador), el cajón o, en YouTube, el panel.
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if (menuAbierto || performance.now() - menuCerrado < 100) return;
    if (cajonAbierto) cerrarCajon();
    else if (incrustado) cerrar();
    return;
  }
  if (e.code !== 'KeyQ' || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || e.repeat || !puede || !actual.teclaQ) return;
  e.preventDefault();
  cambiar();
});

// El diseño monta lo suyo y arranca: ajustes guardados y, cada segundo, lo que suena.
function arrancar(ganchos) {
  V = ganchos;
  if (V.lista) V.lista(document.getElementById('efectos'));
  if (V.perillas) perilla(form.elements.volumenBaja.parentElement, form.elements.volumenBaja);
  cargar();
  orden('estado');
  setInterval(() => orden('estado'), 1000);
}
