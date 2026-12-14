// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2026 Jorc0
// La curva: lo que cada efecto le quita al sonido, dibujado con los mismos filtros que usa Frisson (respuesta.js).
// La lista de efectos y los ajustes se abren encima, como pantallas. Lo común está en nucleo.js.
const DB_MIN = -42;
const DB_MAX = 12;
function trazo(db, ancho, alto) {
  return db.map((v, i) => {
    const x = (i / (N - 1)) * ancho;
    const y = ((DB_MAX - Math.max(DB_MIN, Math.min(DB_MAX, v))) / (DB_MAX - DB_MIN)) * alto;
    return `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join('');
}
// Lo que hace el efecto además de filtrar, en palabras.
function rasgos(c) {
  const r = [];
  if (c.mono) r.push('p_r_mono');
  if (c.drive > 1 || c.bits) r.push('p_r_saturado');
  if (c.ruido) r.push('p_r_estatica');
  if (c.crujido) r.push('p_r_crujidos');
  if (c.wow || c.flutter) r.push('p_r_tiembla');
  if (c.eco || c.repNivel) r.push('p_r_eco');
  if (c.oleaje) r.push('p_r_ondula');
  return r.map(t);
}

// La gráfica grande: del efecto a llano (la original) en lo que dura la transición.
const ANCHO = 340;
const ALTO = 132;
const LLANO = new Array(N).fill(0);
const svgCurva = document.getElementById('curva');
let curvaEfecto = LLANO;
let abierto = 0;
let objetivo = 0;
let desde = 0;
let inicio = 0;
let durMs = 1500;
let animando = 0;
function pintarCurva(ahora = performance.now()) {
  animando = 0;
  const f = durMs ? Math.min(1, (ahora - inicio) / durMs) : 1;
  abierto = desde + (objetivo - desde) * (1 - (1 - f) ** 3);
  const d = trazo(curvaEfecto.map((v, i) => v + (LLANO[i] - v) * abierto), ANCHO, ALTO);
  svgCurva.querySelector('.trazo').setAttribute('d', d);
  svgCurva.querySelector('.relleno').setAttribute('d', `${d}L${ANCHO} ${ALTO}L0 ${ALTO}Z`);
  if (f < 1) animando = requestAnimationFrame(pintarCurva);
}
function abrirA(v, dur) {
  if (v === objetivo) return;
  desde = abierto;
  objetivo = v;
  inicio = performance.now();
  durMs = quieto.matches ? 0 : dur * 1000;
  if (!animando) animando = requestAnimationFrame(pintarCurva);
}
function redibujar() {
  const { db, c } = respuesta(elegida(), actual.controles[elegida()]);
  curvaEfecto = db;
  document.getElementById('rasgos').replaceChildren(...rasgos(c).map(x => Object.assign(document.createElement('span'), { textContent: x })));
  pintarCurva();
}

// Cada efecto de la lista lleva su curva en pequeño.
function miniatura(clave) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 44 20');
  s.setAttribute('class', 'mini');
  s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.dataset.clave = clave;
  s.append(p);
  return s;
}
function pintarMiniaturas() {
  for (const p of document.querySelectorAll('.mini path')) {
    p.setAttribute('d', trazo(respuesta(p.dataset.clave, actual.controles[p.dataset.clave]).db, 44, 20));
  }
}

// Mientras la lista está abierta, lo de debajo no se alcanza con el tabulador; al cerrarla, el foco vuelve al botón.
const debajo = () => [document.getElementById('principal'), ...form.children].filter(el => !el.matches('.capa, .cajon'));
const btnLista = document.getElementById('abrir-lista');
function abrirCapa(id) {
  const capa = document.getElementById(id);
  capa.hidden = false;
  document.body.classList.add('con-capa');
  for (const el of debajo()) el.inert = true;
  btnLista.setAttribute('aria-expanded', 'true');
  (capa.querySelector('input:checked') || capa.querySelector('.volver')).focus();
}
function cerrarCapas() {
  if (!document.body.classList.contains('con-capa')) return;
  const desde = [...document.querySelectorAll('.capa')].some(c => c.contains(document.activeElement));
  for (const c of document.querySelectorAll('.capa')) c.hidden = true;
  document.body.classList.remove('con-capa');
  for (const el of debajo()) el.inert = false;
  btnLista.setAttribute('aria-expanded', 'false');
  if (desde || document.activeElement === document.body) btnLista.focus();
}

// Una línea por octava y la del 0 (el sonido entero).
const rejilla = svgCurva.querySelector('.rejilla');
for (const hz of [63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]) {
  const x = (Math.log(hz / 20) / Math.log(1000)) * ANCHO;
  const linea = document.createElementNS('http://www.w3.org/2000/svg', 'line');
  for (const [k, v] of Object.entries({ x1: x, x2: x, y1: 0, y2: ALTO })) linea.setAttribute(k, v);
  rejilla.append(linea);
}
svgCurva.querySelector('.llano').setAttribute('d', `M0 ${(DB_MAX / (DB_MAX - DB_MIN)) * ALTO}H${ANCHO}`);
for (const [id, cual] of [['s-efecto', 'efecto'], ['s-original', 'original']]) {
  document.getElementById(id).addEventListener('click', () => { if (document.body.dataset.suena !== cual) cambiar(); });
}
btnLista.addEventListener('click', () => abrirCapa('lista'));
document.getElementById('cerrar').replaceChildren(icono('cerrar', 18));
for (const b of document.querySelectorAll('.volver')) b.addEventListener('click', cerrarCapas);
// Con una pantalla abierta, Esc vuelve atrás (y no cierra el panel).
addEventListener('keydown', e => {
  if (e.key === 'Escape' && document.body.classList.contains('con-capa')) { e.stopImmediatePropagation(); cerrarCapas(); }
}, true);

arrancar({
  lista(caja) {
    for (const grupo of L.GRUPOS) {
      caja.append(Object.assign(document.createElement('p'), { className: 'grupo', textContent: t(`g_${grupo}`) }));
      for (const [clave, c] of Object.entries(L.CALIDADES)) {
        if (c.grupo !== grupo) continue;
        const etiqueta = document.createElement('label');
        etiqueta.className = 'efecto';
        const radio = Object.assign(document.createElement('input'), { type: 'radio', name: 'calidad', value: clave });
        etiqueta.append(radio, miniatura(clave), Object.assign(document.createElement('span'), { textContent: L.nombreDe(clave) }));
        caja.append(etiqueta);
      }
    }
  },
  detalle(clave) {
    document.getElementById('elegido').textContent = L.nombreDe(clave);
  },
  estado(e) {
    const sE = document.getElementById('s-efecto');
    const sO = document.getElementById('s-original');
    sE.setAttribute('aria-pressed', String(e.baja));
    sO.setAttribute('aria-pressed', String(e.alta));
    sE.disabled = sO.disabled = !e.puede;
    const aviso = document.getElementById('aviso');
    aviso.hidden = !e.aviso;
    aviso.textContent = e.aviso || '';
    abrirA(e.alta ? 1 : 0, e.dur);
  },
  cambio(ev) {
    redibujar();
    if (!ev || ev.target.name === 'calidad' || ev.target.dataset.control) pintarMiniaturas();
    // Elegido un efecto con el ratón, la lista se cierra sola (con el teclado se sigue en ella).
    if (ev && ev.target.name === 'calidad' && !ev.target.matches(':focus-visible')) setTimeout(cerrarCapas, 180);
  },
});
