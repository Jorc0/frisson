// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2026 Jorc0
// El pedal: un pedal de efectos de guitarra. Teclas con dibujo, perillas, y el pulsador con su LED (encendido:
// el efecto está puesto). Los ajustes y lo demás común están en nucleo.js.
const letrero = document.getElementById('elegido');
function pintarLetrero(clave) {
  letrero.textContent = L.nombreDe(clave);
  letrero.classList.toggle('vista', clave !== elegida());
}

document.getElementById('cerrar').replaceChildren(icono('cerrar', 18));
const pulsador = document.getElementById('pulsador');
pulsador.addEventListener('click', cambiar);

arrancar({
  perillas: true,
  lista(caja) {
    for (const grupo of L.GRUPOS) {
      const fila = document.createElement('div');
      fila.className = 'bloque';
      const titulo = Object.assign(document.createElement('p'), { className: 'grupo', textContent: t(`g_${grupo}`) });
      const teclas = Object.assign(document.createElement('div'), { className: 'teclas' });
      for (const [clave, c] of Object.entries(L.CALIDADES)) {
        if (c.grupo !== grupo) continue;
        const etiqueta = document.createElement('label');
        etiqueta.className = 'tecla';
        etiqueta.title = L.nombreDe(clave);
        const radio = Object.assign(document.createElement('input'), { type: 'radio', name: 'calidad', value: clave });
        radio.setAttribute('aria-label', L.nombreDe(clave));
        etiqueta.append(radio);
        etiqueta.append(icono(clave), ledTecla());
        // Al pasar por encima, el letrero dice qué tecla es (los dibujos solos no bastan).
        etiqueta.addEventListener('pointerenter', () => pintarLetrero(clave));
        etiqueta.addEventListener('pointerleave', () => pintarLetrero(elegida()));
        teclas.append(etiqueta);
      }
      fila.style.setProperty('--n', teclas.childElementCount);
      fila.append(titulo, teclas);
      caja.append(fila);
    }
  },
  detalle: pintarLetrero,
  estado(e) {
    document.getElementById('estado').textContent = e.aviso || (e.baja ? L.nombreDe(e.clave) : t('p_original'));
    pulsador.disabled = !e.puede;
  },
});
