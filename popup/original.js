// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2026 Jorc0
// El original (el panel de las primeras versiones): oscuro, lo que suena en grande, los vellos debajo, y la lista
// de efectos escritos como suenan, con el detalle del elegido debajo de su nombre. Lo común está en nucleo.js.
const secAhora = document.getElementById('ahora');
const txtEstado = document.getElementById('estado');
const btnCambiar = document.getElementById('cambiar');
const detalle = document.getElementById('detalle');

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
  const v = pelos.length ? pelos[0].v : 0;
  pelos = [];
  for (let x = 3; x < ancho - 3; x += 4.5 + azar() * 3) {
    pelos.push({ x, largo: alto * (0.45 + azar() * 0.5), curva: (azar() - 0.5) * 0.5, fase: azar() * 6.28, v, v0: v, inicio: 0, dur: 0 });
  }
}

let objetivo = 0;
// Cuándo se movió algo por última vez: la brisa se va calmando y a los 5 s para (nada se mueve sin fin).
let soplo = performance.now();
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
  soplo = ahora;
  if (!animando) animando = requestAnimationFrame(dibujar);
}

const suave = f => 1 - (1 - f) ** 3;
const mezclar = (a, b, f) => a.map((x, i) => Math.round(x + (b[i] - x) * f));
const GRIS = [74, 79, 87];
const ORO = [255, 207, 64];

function dibujar(ahora) {
  animando = 0;
  pincel.clearRect(0, 0, ancho, alto);
  const base = alto - 1.5;
  let moviendose = false;
  const viento = quieto.matches ? 0 : Math.max(0, 1 - (ahora - soplo) / 5000);
  pincel.lineCap = 'round';
  for (const p of pelos) {
    const f = p.dur ? Math.min(1, Math.max(0, (ahora - p.inicio) / p.dur)) : 1;
    if (f < 1) moviendose = true;
    p.v = p.v0 + (objetivo - p.v0) * suave(f);
    // Tumbado: 72°; de punta: casi recto. Tras un cambio se mecen un poco, como con aire.
    const brisa = Math.sin(ahora / 900 + p.fase) * (0.05 - 0.03 * p.v) * viento;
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
  if (moviendose || viento > 0) animando = requestAnimationFrame(dibujar);
}

medir();
dibujar(performance.now());
new ResizeObserver(() => { medir(); dibujar(performance.now()); }).observe(lienzo);

btnCambiar.addEventListener('click', cambiar);

arrancar({
  // Los efectos, por grupos, cada uno escrito como suena.
  lista(caja) {
    for (const grupo of L.GRUPOS) {
      const titulo = document.createElement('p');
      titulo.className = 'grupo';
      titulo.textContent = t(`g_${grupo}`);
      caja.append(titulo);
      for (const [clave, c] of Object.entries(L.CALIDADES)) {
        if (c.grupo !== grupo) continue;
        const etiqueta = document.createElement('label');
        etiqueta.className = 'efecto';
        const radio = Object.assign(document.createElement('input'), { type: 'radio', name: 'calidad', value: clave });
        etiqueta.append(radio, nuevoNombre(L.nombreDe(clave), clave));
        caja.append(etiqueta);
      }
    }
  },
  // El detalle va debajo del nombre del elegido.
  detalle(clave) {
    form.querySelector(`input[name=calidad][value="${clave}"]`).closest('label').after(detalle);
  },
  estado(e) {
    const caja = txtEstado.firstElementChild;
    btnCambiar.disabled = !e.puede;
    secAhora.classList.toggle('sin-video', !!e.aviso);
    secAhora.classList.toggle('baja', e.baja);
    secAhora.classList.toggle('alta', e.alta);
    if (e.aviso) pintarNombre(caja, e.aviso);
    else if (e.baja) pintarNombre(caja, L.nombreDe(e.clave), e.clave);
    else pintarNombre(caja, t('p_original'));
    // El nombre va en una línea: si no cabe, más pequeño (así el panel no se mueve al cambiar de efecto).
    txtEstado.style.fontSize = '';
    if (!e.aviso) {
      for (let px = 34; px >= 20 && caja.getBoundingClientRect().width > txtEstado.clientWidth; px -= 2) txtEstado.style.fontSize = `${px}px`;
    }
    erizar(e.alta ? 1 : 0, e.dur);
  },
});
