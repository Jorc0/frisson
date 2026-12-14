// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2026 Jorc0
// Lo que el efecto deja pasar de cada frecuencia, calculado con los mismos filtros que usa la página (src/pagina.js).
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
  const q = L.Q_CORTE;
  return { hp: f('highpass', q.hp), lp1: f('lowpass', q.lp1), lp2: f('lowpass', q.lp2), ola: f('lowpass', q.ola), cuerpo: f('peaking', 1) };
})();
// dB en cada frecuencia de FREC, y la calidad con sus valores (c).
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
  return { db: Array.from(total, m => 20 * Math.log10(Math.max(m, 1e-5))), c };
}
