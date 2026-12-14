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
const txtEstado = document.getElementById('estado');
const btnCambiar = document.getElementById('cambiar');
const btnEfecto = document.getElementById('s-efecto');
const btnOriginal = document.getElementById('s-original');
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

const icono = (nombre, tam = 22) =>
  `<svg viewBox="0 0 24 24" width="${tam}" height="${tam}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONOS[nombre]}</svg>`;
document.getElementById('cerrar').innerHTML = icono('cerrar', 18);

// Los efectos: una fila de teclas por grupo, cada una con su dibujo.
for (const grupo of L.GRUPOS) {
  const titulo = document.createElement('p');
  titulo.className = 'grupo';
  titulo.textContent = t(`g_${grupo}`);
  const teclas = document.createElement('div');
  teclas.className = 'teclas';
  for (const [clave, c] of Object.entries(L.CALIDADES)) {
    if (c.grupo !== grupo) continue;
    const etiqueta = document.createElement('label');
    etiqueta.className = 'tecla';
    etiqueta.title = L.nombreDe(clave);
    const radio = Object.assign(document.createElement('input'), { type: 'radio', name: 'calidad', value: clave });
    radio.setAttribute('aria-label', L.nombreDe(clave));
    etiqueta.append(radio);
    etiqueta.insertAdjacentHTML('beforeend', `${icono(clave)}<span class="led-tecla"></span>`);
    // Al pasar por encima, el letrero dice qué tecla es, y cómo suena.
    etiqueta.addEventListener('pointerenter', () => letrero(clave));
    etiqueta.addEventListener('pointerleave', () => letrero(elegida()));
    teclas.append(etiqueta);
  }
  listaEfectos.append(titulo, teclas);
}

// El letrero de debajo de las teclas: el nombre del elegido (o del que tiene el ratón encima), con su sonido.
const txtElegido = document.getElementById('elegido');
txtElegido.append(nuevoNombre('', null));
function letrero(clave) {
  pintarNombre(txtElegido.firstChild, L.nombreDe(clave), clave);
  txtElegido.classList.toggle('vista', clave !== elegida());
}

// Pestañas «Efectos | Ajustes» (con las flechas se pasa de una a otra, como manda el patrón de pestañas).
const pestanas = [...document.querySelectorAll('[role=tab]')];
function abrirPestana(p) {
  for (const b of pestanas) {
    const esta = b === p;
    b.setAttribute('aria-selected', String(esta));
    b.tabIndex = esta ? 0 : -1;
    document.getElementById(b.getAttribute('aria-controls')).hidden = !esta;
  }
}
for (const p of pestanas) {
  p.addEventListener('click', () => abrirPestana(p));
  p.addEventListener('keydown', e => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const otra = pestanas[(pestanas.indexOf(p) + 1) % pestanas.length];
    abrirPestana(otra);
    otra.focus();
  });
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

function ponerTema(tema) {
  document.documentElement.dataset.tema = tema;
  localStorage.setItem('yfr-tema', tema);
}

// ── Perillas ──────────────────────────────────────────────────────────────────────────────────────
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
// Hasta dónde está girada una perilla.
function marcar(r) {
  r.parentElement.style.setProperty('--g', `${-135 + 270 * ((r.value - r.min) / (r.max - r.min))}deg`);
}
perilla(form.elements.volumenBaja.parentElement, form.elements.volumenBaja);

function pintarDetalles() {
  salidaDuracion.textContent = L.unidad('s')(Number(form.elements.duracion.value));
  form.elements.duracion.disabled = form.elements.transicion.value === 'corte';
  for (const n of ['visualSiempre', 'visualSoloMusica']) form.elements[n].disabled = form.elements.visual.value === 'no';
  const vol = Number(form.elements.volumenBaja.value);
  salidaVolumen.textContent = vol === 0 ? t('p_igual') : `${vol > 0 ? '+' : '−'}${t('u_db', { v: L.numero(Math.abs(vol)) })}`;
  marcar(form.elements.volumenBaja);
}

// El detalle del efecto elegido, debajo de las teclas. Sus perillas no llevan 'name':
// se guardan en actual.controles[calidad].
function pintarControles() {
  const clave = elegida();
  detalle.hidden = false;
  letrero(clave);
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
    // Lo que significan los extremos (de «peor» a «mejor»…) lo lee el lector de pantalla con el valor.
    r.setAttribute('aria-description', `${nombres.a} – ${nombres.b}`);
    r.addEventListener('input', () => { salida.textContent = k.texto(Number(r.value)); });
    const fila = document.createElement('div');
    fila.className = 'control';
    fila.title = `${nombres.nombre}: ${nombres.a} – ${nombres.b}`;
    fila.append(cab, r);
    perilla(fila, r);
    cajaControles.append(fila);
    marcar(r);
  }
  const serie = Object.assign(document.createElement('button'), { type: 'button', className: 'serie', textContent: t('p_serie') });
  serie.addEventListener('click', () => {
    delete actual.controles[clave];
    pintarControles();
    recalcular(0.35);
    guardar();
  });
  serie.disabled = !actual.controles[clave];
  cajaControles.append(serie);
}

// Al girar una perilla llegan muchos cambios seguidos: se guardan como mucho cada 80 ms
// (la página los aplica al momento, así se oye mientras se gira).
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
  ponerTema(actual.tema);
  pintarDetalles();
  pintarControles();
  recalcular(0);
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
      tema: e.tema.value,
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
    if (ev.target.name === 'tema') ponerTema(actual.tema);
    pintarDetalles();
    pintarEstado(ultimo);
  }
  recalcular(0.35);
  guardar();
});

// ── La pantalla ───────────────────────────────────────────────────────────────────────────────────
// Los vellos dicen si hay escalofrío: tumbados y grises con el efecto, de punta y dorados (en ola, de izquierda
// a derecha) con la original. Encima, una línea con lo que el efecto deja pasar de cada frecuencia, calculada con
// los mismos filtros que usa la página (src/pagina.js): arriba pasa entera, abajo se pierde.

const N = 96;
const FREC = Float32Array.from({ length: N }, (_, i) => 20 * 1000 ** (i / (N - 1)));
const filtros = (() => {
  const c = new OfflineAudioContext(1, 128, 44100);
  const f = (tipo, q) => {
    const n = c.createBiquadFilter();
    n.type = tipo;
    n.Q.value = q;
    return n;
  };
  return { hp: f('highpass', Math.SQRT1_2), lp1: f('lowpass', 0.541), lp2: f('lowpass', 1.307), ola: f('lowpass', Math.SQRT1_2), cuerpo: f('peaking', 1) };
})();
// De 0 (se pierde: -36 dB o menos) a 1 (pasa entera) en cada frecuencia de FREC.
function respuesta(clave, guardados) {
  const c = L.calidad(clave, guardados);
  filtros.hp.frequency.value = c.hp || 10;
  filtros.lp1.frequency.value = filtros.lp2.frequency.value = Math.min(c.lp || 20000, 20000);
  filtros.ola.frequency.value = c.ola || 20000;
  filtros.cuerpo.frequency.value = c.cuerpo || 1000;
  filtros.cuerpo.gain.value = c.cuerpoDb;
  filtros.cuerpo.Q.value = c.cuerpoQ;
  const total = new Float32Array(N).fill(1);
  const mag = new Float32Array(N);
  const fase = new Float32Array(N);
  for (const n of Object.values(filtros)) {
    n.getFrequencyResponse(FREC, mag, fase);
    for (let i = 0; i < N; i++) total[i] *= mag[i];
  }
  return Array.from(total, m => Math.min(1, Math.max(0, 1 + (20 * Math.log10(Math.max(m, 1e-5))) / 36)));
}

const lienzo = document.getElementById('vello');
const pincel = lienzo.getContext('2d');
let pelos = [];
let ancho = 0;
let alto = 0;
let animando = 0;
let original = false; // lo que pinta la pantalla: la original (true) o el efecto
let paso = new Array(N).fill(1); // lo que deja pasar el efecto elegido
const linea = new Array(N).fill(1); // la línea tal como se ve, de camino a 'paso' (o a llano, en la original)
let tau = 0; // ms que tarda la línea en llegar (constante de tiempo)
let oroLinea = 0;
let antes = 0;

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
  const v = pelos.length ? pelos[0].v : 0;
  pelos = [];
  for (let x = 2; x < ancho - 2; x += 3 + azar() * 2.5) {
    pelos.push({ x, largo: alto * (0.55 + azar() * 0.45), curva: (azar() - 0.5) * 0.5, fase: azar() * 6.28, v, v0: v, inicio: 0, dur: 0 });
  }
}

// Ponerlos de punta (original) o tumbarlos en 'dur' segundos; la ola cruza la pantalla en ese tiempo.
function erizar(dur) {
  const ahora = performance.now();
  for (const p of pelos) {
    p.v0 = p.v;
    p.inicio = ahora + (quieto.matches ? 0 : (p.x / ancho) * dur * 450);
    p.dur = quieto.matches ? 0 : dur * 550 * (0.8 + 0.4 * Math.sin(p.fase));
  }
  tau = quieto.matches ? 0 : dur * 300;
  if (!animando) animando = requestAnimationFrame(dibujar);
}
function recalcular(dur) {
  if (!actual) return;
  paso = respuesta(elegida(), actual.controles[elegida()]);
  tau = quieto.matches ? 0 : dur * 300;
  if (!animando) animando = requestAnimationFrame(dibujar);
}

const suave = f => 1 - (1 - f) ** 3;
const mezclar = (a, b, f) => a.map((x, i) => Math.round(x + (b[i] - x) * f));
const GRIS = [112, 110, 104];
const ORO = [255, 207, 64];
const SUCIO = [143, 163, 184];

function dibujar(ahora) {
  animando = 0;
  pincel.clearRect(0, 0, ancho, alto);
  const dt = antes ? Math.min(100, ahora - antes) : 16;
  antes = ahora;
  const k = tau ? 1 - Math.exp(-dt / tau) : 1;
  let moviendose = false;
  for (let i = 0; i < N; i++) {
    const meta = original ? 1 : paso[i];
    linea[i] += (meta - linea[i]) * k;
    if (Math.abs(meta - linea[i]) > 0.002) moviendose = true;
  }
  oroLinea += ((original ? 1 : 0) - oroLinea) * k;

  const base = alto - 0.5;
  pincel.lineCap = 'round';
  for (const p of pelos) {
    const f = p.dur ? Math.min(1, Math.max(0, (ahora - p.inicio) / p.dur)) : 1;
    if (f < 1) moviendose = true;
    p.v = p.v0 + ((original ? 1 : 0) - p.v0) * suave(f);
    // Tumbado: 75°; de punta: casi recto. En reposo se mecen un poco, como con aire.
    const brisa = quieto.matches ? 0 : Math.sin(ahora / 900 + p.fase) * (0.05 - 0.03 * p.v);
    const angulo = (1 - p.v) * 1.3 + p.curva * 0.15 + brisa;
    const largo = p.largo * (0.7 + 0.3 * p.v);
    const punta = [p.x + Math.sin(angulo) * largo, base - Math.cos(angulo) * largo];
    const medio = [p.x + Math.sin(angulo * 0.6) * largo * 0.5 + p.curva * 3, base - Math.cos(angulo * 0.6) * largo * 0.5];
    const [r, g, b] = mezclar(GRIS, ORO, p.v);
    pincel.strokeStyle = `rgba(${r}, ${g}, ${b}, ${0.5 + 0.5 * p.v})`;
    pincel.lineWidth = 1 + 0.3 * p.v;
    pincel.beginPath();
    pincel.moveTo(p.x, base);
    pincel.quadraticCurveTo(medio[0], medio[1], punta[0], punta[1]);
    pincel.stroke();
  }

  pincel.beginPath();
  for (let i = 0; i < N; i++) pincel[i ? 'lineTo' : 'moveTo']((i / (N - 1)) * ancho, 3 + (1 - linea[i]) * (alto - 8));
  const [r, g, b] = mezclar(SUCIO, ORO, oroLinea);
  pincel.strokeStyle = `rgb(${r}, ${g}, ${b})`;
  pincel.lineWidth = 1.5;
  pincel.lineJoin = 'round';
  pincel.stroke();
  pincel.lineTo(ancho, alto);
  pincel.lineTo(0, alto);
  pincel.fillStyle = `rgba(${r}, ${g}, ${b}, 0.1)`;
  pincel.fill();

  // La brisa no para mientras se ve; sin movimiento, se para en cuanto todo llega.
  if (moviendose || !quieto.matches) animando = requestAnimationFrame(dibujar);
  else antes = 0;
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
  const puede = !!(r && r.video && actual && actual.activado);
  btnCambiar.disabled = btnEfecto.disabled = btnOriginal.disabled = !puede;
  let aviso = null;
  if (!r) aviso = 'p_sinYoutube';
  else if (!r.video) aviso = 'p_sinVideo';
  else if (r.rechazado) aviso = 'p_rechazado';
  else if (actual && !actual.activado) aviso = 'p_apagado';
  const baja = !aviso && r.estado === 'baja';
  document.body.dataset.suena = aviso ? 'nada' : baja ? 'efecto' : 'original';
  btnEfecto.setAttribute('aria-pressed', String(baja));
  btnOriginal.setAttribute('aria-pressed', String(!aviso && !baja));
  if (aviso) pintarNombre(caja, t(aviso));
  else if (baja) pintarNombre(caja, L.nombreDe(elegida()), elegida());
  else pintarNombre(caja, t('p_original'));
  // El nombre va en una línea: si no cabe, más pequeño (así el panel no se mueve al cambiar de efecto).
  txtEstado.style.fontSize = '';
  if (!aviso) {
    for (let px = 30; px >= 20 && caja.getBoundingClientRect().width > txtEstado.clientWidth; px -= 2) txtEstado.style.fontSize = `${px}px`;
  }
  const ahoraOriginal = !aviso && !baja;
  if (ahoraOriginal !== original) {
    original = ahoraOriginal;
    erizar(!actual || actual.transicion === 'corte' ? 0.15 : actual.duracion);
  }
}

btnCambiar.addEventListener('click', () => orden('cambiar'));
btnEfecto.addEventListener('click', () => { if (document.body.dataset.suena === 'original') orden('cambiar'); });
btnOriginal.addEventListener('click', () => { if (document.body.dataset.suena === 'efecto') orden('cambiar'); });
// Con el panel delante, la Q llega aquí y no al vídeo: hace lo mismo que en la página.
document.addEventListener('keydown', e => {
  if (e.code !== 'KeyQ' || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || e.repeat || btnCambiar.disabled) return;
  e.preventDefault();
  orden('cambiar');
});
orden('estado');
setInterval(() => orden('estado'), 1000);
