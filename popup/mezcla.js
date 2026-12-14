// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2026 Jorc0
// El aparato (diseño de serie): pantalla con los vellos, interruptor «Con efecto | Original», teclas con dibujo
// y perillas, y dos pestañas, «Efectos | Ajustes». Lo común está en nucleo.js.
const txtEstado = document.getElementById('estado');
const btnCambiar = document.getElementById('cambiar');
const btnEfecto = document.getElementById('s-efecto');
const btnOriginal = document.getElementById('s-original');

document.getElementById('cerrar').innerHTML = icono('cerrar', 18);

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

// ── La pantalla ───────────────────────────────────────────────────────────────────────────────────
// Los vellos dicen si hay escalofrío: tumbados y grises con el efecto, de punta y dorados (en ola, de izquierda
// a derecha) con la original. Encima, una línea con lo que el efecto deja pasar de cada frecuencia (respuesta.js):
// arriba pasa entera, abajo se pierde (-36 dB o menos).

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
  paso = respuesta(elegida(), actual.controles[elegida()]).db.map(db => Math.min(1, Math.max(0, 1 + db / 36)));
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

btnCambiar.addEventListener('click', cambiar);
btnEfecto.addEventListener('click', () => { if (document.body.dataset.suena === 'original') cambiar(); });
btnOriginal.addEventListener('click', () => { if (document.body.dataset.suena === 'efecto') cambiar(); });

arrancar({
  perillas: true,
  // Los efectos: una fila de teclas por grupo, cada una con su dibujo.
  lista(caja) {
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
      caja.append(titulo, teclas);
    }
  },
  detalle: letrero,
  cambio(ev) { recalcular(ev ? 0.35 : 0); },
  estado(e) {
    const caja = txtEstado.firstElementChild;
    btnCambiar.disabled = btnEfecto.disabled = btnOriginal.disabled = !e.puede;
    btnEfecto.setAttribute('aria-pressed', String(e.baja));
    btnOriginal.setAttribute('aria-pressed', String(e.alta));
    if (e.aviso) pintarNombre(caja, e.aviso);
    else if (e.baja) pintarNombre(caja, L.nombreDe(e.clave), e.clave);
    else pintarNombre(caja, t('p_original'));
    // El nombre va en una línea: si no cabe, más pequeño (así el panel no se mueve al cambiar de efecto).
    txtEstado.style.fontSize = '';
    if (!e.aviso) {
      for (let px = 30; px >= 20 && caja.getBoundingClientRect().width > txtEstado.clientWidth; px -= 2) txtEstado.style.fontSize = `${px}px`;
    }
    if (e.alta !== original) {
      original = e.alta;
      erizar(e.dur);
    }
  },
});
