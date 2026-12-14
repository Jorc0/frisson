// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2026 Jorc0
const L = YFR_logica;
const { t } = L;
const form = document.getElementById('ajustes');
const listaEfectos = document.getElementById('efectos');
const detalle = document.getElementById('detalle');
const desc = document.getElementById('desc');
const cajaControles = document.getElementById('controles');
const salidaDuracion = document.getElementById('duracion-txt');
const salidaVolumen = document.getElementById('volumen-txt');
const secAhora = document.getElementById('ahora');
const txtEstado = document.getElementById('estado');
const btnCambiar = document.getElementById('cambiar');
const secPermiso = document.getElementById('permiso');
const ORIGENES = chrome.runtime.getManifest().host_permissions;
const quieto = matchMedia('(prefers-reduced-motion: reduce)');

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
async function mirarPermiso() {
  secPermiso.hidden = await chrome.permissions.contains({ origins: ORIGENES });
}
// request() tiene que salir directamente del clic: nada de await antes.
document.getElementById('permitir').addEventListener('click', () => {
  chrome.permissions.request({ origins: ORIGENES }).then(mirarPermiso);
});
mirarPermiso();

// Un nombre con dos capas: la sucia, con el filtro que imita su efecto, y la limpia encima.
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

// Los efectos, por grupos.
for (const grupo of L.GRUPOS) {
  const titulo = document.createElement('p');
  titulo.className = 'grupo';
  titulo.textContent = t(`g_${grupo}`);
  listaEfectos.append(titulo);
  for (const [clave, c] of Object.entries(L.CALIDADES)) {
    if (c.grupo !== grupo) continue;
    const etiqueta = document.createElement('label');
    etiqueta.className = 'efecto';
    const radio = Object.assign(document.createElement('input'), { type: 'radio', name: 'calidad', value: clave });
    etiqueta.append(radio, nuevoNombre(L.nombreDe(clave), clave));
    listaEfectos.append(etiqueta);
  }
}

// Abierto con el botón de la página: va en un marco encima de YouTube, y se cierra con la × o Esc.
const incrustado = new URLSearchParams(location.search).has('incrustado');
if (incrustado) {
  document.body.classList.add('incrustado');
  const cerrar = () => parent.postMessage('yfr:cerrar', '*');
  const btnCerrar = document.getElementById('cerrar');
  btnCerrar.hidden = false;
  btnCerrar.addEventListener('click', cerrar);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') cerrar(); });
}

let actual = null; // los ajustes tal como se guardan (con los controles de cada calidad)
const elegida = () => form.elements.calidad.value;

// Hasta dónde llega el dorado de un deslizador.
function marcar(r) {
  r.style.setProperty('--p', `${((r.value - r.min) / (r.max - r.min)) * 100}%`);
}

function pintarDetalles() {
  salidaDuracion.textContent = L.unidad('s')(Number(form.elements.duracion.value));
  form.elements.duracion.disabled = form.elements.transicion.value === 'corte';
  for (const n of ['visualSiempre', 'visualSoloMusica']) form.elements[n].disabled = form.elements.visual.value === 'no';
  const vol = Number(form.elements.volumenBaja.value);
  salidaVolumen.textContent = vol === 0 ? t('p_igual') : `${vol > 0 ? '+' : '−'}${t('u_db', { v: L.numero(Math.abs(vol)) })}`;
  for (const r of form.querySelectorAll('input[type=range]')) marcar(r);
}

// El detalle del efecto elegido, debajo de su nombre. Sus deslizadores no llevan 'name':
// se guardan en actual.controles[calidad].
function pintarControles() {
  const clave = elegida();
  const radio = form.querySelector(`input[name=calidad][value="${clave}"]`);
  radio.closest('label').after(detalle);
  detalle.hidden = false;
  desc.textContent = L.descDe(clave);
  const valores = L.valoresDe(clave, actual.controles[clave]);
  cajaControles.replaceChildren();
  const span = texto => {
    const s = document.createElement('span');
    s.textContent = texto;
    return s;
  };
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
    marcar(r);
    const extremos = document.createElement('div');
    extremos.className = 'extremos';
    extremos.append(span(nombres.a), span(nombres.b));
    const fila = document.createElement('div');
    fila.className = 'control';
    fila.append(cab, r, extremos);
    cajaControles.append(fila);
  }
  const serie = Object.assign(document.createElement('button'), { type: 'button', className: 'serie', textContent: t('p_serie') });
  serie.addEventListener('click', () => {
    delete actual.controles[clave];
    pintarControles();
    guardar();
  });
  serie.disabled = !actual.controles[clave];
  cajaControles.append(serie);
}

// Al arrastrar un deslizador llegan muchos cambios seguidos: se guardan como mucho cada 80 ms
// (la página los aplica al momento, así se oye mientras se arrastra).
let guardando = 0;
function guardar() {
  if (guardando) return;
  guardando = setTimeout(() => {
    guardando = 0;
    chrome.storage.sync.set({ ajustes: actual });
  }, 80);
}

chrome.storage.sync.get('ajustes').then(({ ajustes }) => {
  actual = L.migrar({ ...YFR_AJUSTES_BASE, ...ajustes });
  for (const el of form.elements) {
    if (!el.name) continue;
    if (el.type === 'checkbox') el.checked = !!actual[el.name];
    else if (el.type === 'radio') el.checked = actual[el.name] === el.value;
    else el.value = String(actual[el.name]);
  }
  pintarDetalles();
  pintarControles();
  pintarEstado(ultimo);
});

form.addEventListener('input', ev => {
  if (!actual) return;
  const e = form.elements;
  const control = ev.target.dataset && ev.target.dataset.control;
  if (control) {
    actual.controles[elegida()] = { ...actual.controles[elegida()], [control]: Number(ev.target.value) };
    cajaControles.querySelector('.serie').disabled = false;
    marcar(ev.target);
  } else {
    Object.assign(actual, {
      activado: e.activado.checked,
      calidad: elegida(),
      transicion: e.transicion.value,
      duracion: Number(e.duracion.value),
      volumenBaja: Number(e.volumenBaja.value),
      visual: e.visual.value,
      visualSiempre: e.visualSiempre.checked,
      visualSoloMusica: e.visualSoloMusica.checked,
      empezarEnBaja: e.empezarEnBaja.checked,
      seguirEnAutoplay: e.seguirEnAutoplay.checked,
      avisos: e.avisos.checked,
      boton: e.boton.checked,
    });
    if (ev.target.name === 'calidad') pintarControles();
    pintarDetalles();
    pintarEstado(ultimo);
  }
  guardar();
});

// ── Los vellos: tumbados con el efecto, de punta (en ola, de izquierda a derecha) con la original ──

const lienzo = document.getElementById('vello');
const pincel = lienzo.getContext('2d');
let pelos = [];
let ancho = 0;
let alto = 0;
let animando = 0;

function medir() {
  const dpr = devicePixelRatio || 1;
  ancho = lienzo.clientWidth;
  alto = lienzo.clientHeight;
  lienzo.width = Math.round(ancho * dpr);
  lienzo.height = Math.round(alto * dpr);
  pincel.setTransform(dpr, 0, 0, dpr, 0, 0);
  // Siempre los mismos pelos (azar con semilla): no cambian de sitio al abrir el panel.
  let semilla = 7;
  const azar = () => ((semilla = (semilla * 16807) % 2147483647) / 2147483647);
  const antes = pelos;
  pelos = [];
  for (let x = 3; x < ancho - 3; x += 4.5 + azar() * 3) {
    const v = antes.length ? antes[0].v : 0;
    pelos.push({ x, largo: alto * (0.45 + azar() * 0.5), curva: (azar() - 0.5) * 0.5, fase: azar() * 6.28, v, v0: v, inicio: 0, dur: 0 });
  }
}

let objetivo = 0;
// Ponerlos de punta (1) o tumbarlos (0) en 'dur' segundos; la ola cruza el panel en ese tiempo.
function erizar(hacia, dur) {
  if (hacia === objetivo) return;
  objetivo = hacia;
  const ahora = performance.now();
  for (const p of pelos) {
    p.v0 = p.v;
    p.inicio = ahora + (quieto.matches ? 0 : (p.x / ancho) * dur * 450);
    p.dur = quieto.matches ? 0 : dur * 550 * (0.8 + 0.4 * Math.sin(p.fase));
  }
  if (!animando) animando = requestAnimationFrame(dibujar);
}

const suave = f => 1 - (1 - f) ** 3;
function mezclar(a, b, f) {
  return a.map((x, i) => Math.round(x + (b[i] - x) * f));
}
const GRIS = [74, 79, 87];
const ORO = [255, 207, 64];

function dibujar(ahora) {
  animando = 0;
  pincel.clearRect(0, 0, ancho, alto);
  const base = alto - 1.5;
  let moviendose = false;
  pincel.lineCap = 'round';
  for (const p of pelos) {
    const f = p.dur ? Math.min(1, Math.max(0, (ahora - p.inicio) / p.dur)) : 1;
    if (f < 1) moviendose = true;
    p.v = p.v0 + (objetivo - p.v0) * suave(f);
    // Tumbado: 72°; de punta: casi recto. En reposo se mecen un poco, como con aire.
    const brisa = quieto.matches ? 0 : Math.sin(ahora / 900 + p.fase) * (0.05 - 0.03 * p.v);
    const angulo = (1 - p.v) * 1.26 + p.curva * 0.15 + brisa;
    const largo = p.largo * (0.8 + 0.2 * p.v);
    const punta = [p.x + Math.sin(angulo) * largo, base - Math.cos(angulo) * largo];
    const medio = [p.x + Math.sin(angulo * 0.6) * largo * 0.5 + p.curva * 3, base - Math.cos(angulo * 0.6) * largo * 0.5];
    const [r, g, b] = mezclar(GRIS, ORO, p.v);
    pincel.strokeStyle = `rgba(${r}, ${g}, ${b}, ${0.55 + 0.45 * p.v})`;
    pincel.lineWidth = 1 + 0.25 * p.v;
    pincel.beginPath();
    pincel.moveTo(p.x, base);
    pincel.quadraticCurveTo(medio[0], medio[1], punta[0], punta[1]);
    pincel.stroke();
  }
  pincel.fillStyle = '#2b2824';
  pincel.fillRect(0, base, ancho, 1);
  if (moviendose || !quieto.matches) animando = requestAnimationFrame(dibujar);
}

medir();
dibujar(performance.now());
new ResizeObserver(() => { medir(); dibujar(performance.now()); }).observe(lienzo);

// ── Lo que pasa en la pestaña de YouTube ─────────────────────────────────────────────────────────

let pestana = null;
let pedidos = 0;
let ultimo = null; // la última respuesta de la página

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

function pintarEstado(r) {
  ultimo = r;
  const caja = txtEstado.firstElementChild;
  btnCambiar.disabled = !(r && r.video && actual && actual.activado);
  let aviso = null;
  if (!r) aviso = 'p_sinYoutube';
  else if (!r.video) aviso = 'p_sinVideo';
  else if (r.rechazado) aviso = 'p_rechazado';
  else if (actual && !actual.activado) aviso = 'p_apagado';
  const baja = !aviso && r.estado === 'baja';
  secAhora.classList.toggle('sin-video', !!aviso);
  secAhora.classList.toggle('baja', baja);
  secAhora.classList.toggle('alta', !aviso && !baja);
  if (aviso) pintarNombre(caja, t(aviso));
  else if (baja) pintarNombre(caja, L.nombreDe(elegida()), elegida());
  else pintarNombre(caja, t('p_original'));
  // El nombre va en una línea: si no cabe, más pequeño (así el panel no se mueve al cambiar de efecto).
  txtEstado.style.fontSize = '';
  if (!aviso) {
    for (let px = 34; px >= 20 && caja.getBoundingClientRect().width > txtEstado.clientWidth; px -= 2) txtEstado.style.fontSize = `${px}px`;
  }
  const dur = !actual || actual.transicion === 'corte' ? 0.15 : actual.duracion;
  erizar(!aviso && !baja ? 1 : 0, dur);
}

btnCambiar.addEventListener('click', () => orden('cambiar'));
// Con el panel delante, la Q llega aquí y no al vídeo: hace lo mismo que en la página.
document.addEventListener('keydown', e => {
  if (e.code !== 'KeyQ' || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || e.repeat || btnCambiar.disabled) return;
  e.preventDefault();
  orden('cambiar');
});
orden('estado');
setInterval(() => orden('estado'), 1000);
