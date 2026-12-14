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
const { t } = L;
const form = document.getElementById('ajustes');
const quieto = matchMedia('(prefers-reduced-motion: reduce)');
// Abierto con el botón de la página: va en un marco encima de YouTube, y se cierra con la × o Esc.
const incrustado = new URLSearchParams(location.search).has('incrustado');
const ORIGENES = chrome.runtime.getManifest().host_permissions;
let V = {};
let actual = null; // los ajustes tal como se guardan (con los controles de cada calidad)
const elegida = () => form.elements.calidad.value;

// ── Textos ────────────────────────────────────────────────────────────────────────────────────────
document.documentElement.lang = chrome.i18n.getUILanguage();
for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
for (const el of document.querySelectorAll('[data-i18n-label]')) {
  el.setAttribute('aria-label', t(el.dataset.i18nLabel));
  el.title = t(el.dataset.i18nLabel);
}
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
// La chincheta: clavada, un clic fuera del panel no lo cierra (lo mira src/puente.js en los ajustes).
// Dibujo de Lucide (pin), ISC License, como los de iconos.js.
const btnFijar = document.getElementById('fijar');
const pintarFijar = () => btnFijar.setAttribute('aria-pressed', String(!!actual.panelFijo));
if (incrustado) {
  document.body.classList.add('incrustado');
  const btnCerrar = document.getElementById('cerrar');
  btnCerrar.hidden = false;
  btnCerrar.addEventListener('click', cerrar);
  btnFijar.hidden = false;
  btnFijar.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>';
  btnFijar.addEventListener('click', () => {
    if (!actual) return;
    actual.panelFijo = !actual.panelFijo;
    pintarFijar();
    guardar();
  });
}

// ── Piezas para los diseños ───────────────────────────────────────────────────────────────────────
// Un nombre con dos capas: la sucia, con el filtro que imita su efecto (nombres.css), y la limpia encima.
function pintarNombre(caja, texto, efecto) {
  const [sucio, limpio] = caja.children;
  sucio.textContent = limpio.textContent = texto;
  sucio.className = efecto ? `sucio fx-${efecto}` : 'sucio';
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

// Un dibujo de iconos.js, ya como elemento (sin meter HTML en la página).
const icono = (nombre, tam = 22) => document.importNode(new DOMParser().parseFromString(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${tam}" height="${tam}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONOS[nombre]}</svg>`,
  'image/svg+xml',
).documentElement, true);
const ledTecla = () => Object.assign(document.createElement('span'), { className: 'led-tecla' });

// Una perilla encima de un deslizador: la gira el ratón (arrastrando arriba o abajo, o con la rueda) y el teclado
// sigue yendo al deslizador, que se queda debajo, invisible pero enfocable.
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
    const mover = e => poner(v0 + ((y0 - e.clientY) / 140) * rango);
    p.addEventListener('pointermove', mover);
    p.addEventListener('pointerup', () => p.removeEventListener('pointermove', mover), { once: true });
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
function apuntar(a) {
  const diseno = YFR_DISENOS.includes(a.diseno) ? a.diseno : YFR_AJUSTES_BASE.diseno;
  localStorage.setItem('yfr-tema', a.tema);
  localStorage.setItem('yfr-diseno', diseno);
  document.documentElement.dataset.tema = a.tema;
  if (diseno === document.documentElement.dataset.diseno) return false;
  location.replace(YFR_PAGINA(diseno) + location.search);
  return true;
}

// ── Ajustes ───────────────────────────────────────────────────────────────────────────────────────
const salidaDuracion = document.getElementById('duracion-txt');
const salidaVolumen = document.getElementById('volumen-txt');
const cajaControles = document.getElementById('controles');

function pintarDetalles() {
  salidaDuracion.textContent = L.unidad('s')(Number(form.elements.duracion.value));
  form.elements.duracion.disabled = form.elements.transicion.value === 'corte';
  for (const n of ['visualSiempre', 'visualSoloMusica']) form.elements[n].disabled = form.elements.visual.value === 'no';
  const vol = Number(form.elements.volumenBaja.value);
  salidaVolumen.textContent = vol === 0 ? t('p_igual') : `${vol > 0 ? '+' : '−'}${t('u_db', { v: L.numero(Math.abs(vol)) })}`;
  for (const r of form.querySelectorAll('input[type=range]')) marcar(r);
}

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
    r.addEventListener('input', () => { salida.textContent = k.texto(Number(r.value)); });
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
      chrome.storage.sync.set({ ajustes: actual }).then(() => apuntar(actual));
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
  if (V.estado) {
    V.estado({
      aviso: aviso && t(aviso), baja, alta: !aviso && !baja, puede,
      clave: actual ? elegida() : null,
      dur: !actual || actual.transicion === 'corte' ? 0.15 : actual.duracion,
    });
  }
}

// Con el panel delante, la Q llega aquí y no al vídeo: hace lo mismo que en la página.
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && incrustado) { cerrar(); return; }
  if (e.code !== 'KeyQ' || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || e.repeat || !puede) return;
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
