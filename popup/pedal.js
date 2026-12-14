// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2026 Jorc0
// El pedal: un pedal de efectos de guitarra. Teclas con dibujo, perillas, y el pulsador con su LED (encendido:
// el efecto está puesto). Los ajustes, en la «trasera». Lo común está en nucleo.js.
const letrero = document.getElementById('elegido');
function pintarLetrero(clave) {
  letrero.textContent = L.nombreDe(clave);
  letrero.classList.toggle('vista', clave !== elegida());
}

const trasera = document.getElementById('trasera');
trasera.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>';
document.getElementById('cerrar').innerHTML = icono('cerrar', 18);
trasera.addEventListener('click', () => {
  const abierta = trasera.getAttribute('aria-expanded') !== 'true';
  trasera.setAttribute('aria-expanded', String(abierta));
  document.querySelector('.trasera').hidden = !abierta;
  document.querySelector('.frente').hidden = abierta;
});
const pulsador = document.getElementById('pulsador');
pulsador.addEventListener('click', cambiar);

arrancar({
  perillas: true,
  lista(caja) {
    for (const grupo of L.GRUPOS) {
      const fila = document.createElement('div');
      fila.className = 'fila-teclas';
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
        etiqueta.insertAdjacentHTML('beforeend', `${icono(clave)}<span class="led-tecla"></span>`);
        // Al pasar por encima, el letrero dice qué tecla es (los dibujos solos no bastan).
        etiqueta.addEventListener('pointerenter', () => pintarLetrero(clave));
        etiqueta.addEventListener('pointerleave', () => pintarLetrero(elegida()));
        teclas.append(etiqueta);
      }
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
