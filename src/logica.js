// Decisiones de Frisson para YouTube que no tocan la página: las calidades bajas, qué toca (baja o alta)
// en cada segundo según la subida marcada, el valor de una rampa en cada instante y la curva de distorsión.
(function (raiz) {
  'use strict';

  // Cada calidad baja es una cadena de filtros sobre el audio original:
  //   hp: corta los graves por debajo de esa frecuencia (Hz); lp: corta los agudos por encima;
  //   mono: junta los dos canales; bits: escalones del sonido (menos = más áspero);
  //   drive: saturación (radio vieja); ganancia: dB para compensar lo que se pierde de volumen.
  const CALIDADES = {
    '128k': { nombre: '128 kbps', desc: 'Casi igual: solo pierde el brillo de arriba.', lp: 15000 },
    '64k': { nombre: '64 kbps', desc: 'Como un vídeo resubido: apagado y sin aire.', lp: 8500 },
    '32k': { nombre: '32 kbps', desc: 'Muy apagado y en mono.', hp: 80, lp: 4500, mono: true },
    movil: { nombre: 'Altavoz de móvil', desc: 'Sin graves y chillón.', hp: 700, lp: 9000, mono: true, drive: 2, ganancia: -3 },
    radio: { nombre: 'Radio AM', desc: 'Estrecho y algo saturado.', hp: 250, lp: 3500, mono: true, drive: 3, ganancia: -2 },
    telefono: { nombre: 'Llamada de teléfono', desc: 'Voz de teléfono, con grano.', hp: 400, lp: 3200, mono: true, bits: 7 },
    pared: { nombre: 'En la habitación de al lado', desc: 'Solo llegan los graves, a través de la pared.', lp: 350, mono: true, ganancia: 5 },
    '8bits': { nombre: 'Consola de 8 bits', desc: 'Áspero, con escalones.', lp: 7000, mono: true, bits: 5 },
  };
  const CALIDAD_BASE = '64k';

  // Frecuencias de los filtros cuando no deben cortar nada.
  const ABIERTO_HP = 10;
  const abiertoLp = muestreo => Math.min(20000, muestreo / 2);

  function calidad(clave) {
    const c = CALIDADES[clave] || CALIDADES[CALIDAD_BASE];
    return {
      nombre: c.nombre,
      hp: c.hp || 0,
      lp: c.lp || 0,
      mono: !!c.mono,
      bits: c.bits || 0,
      drive: c.drive || 0,
      ganancia: c.ganancia || 0,
    };
  }

  // Curva del WaveShaper: saturación suave (tanh) y escalones de 'bits'. null = pasar el audio tal cual.
  // Con un número impar de puntos el 0 cae justo en el centro y el silencio sigue siendo silencio.
  function curvaForma(c, puntos = 8193) {
    if (!c.bits && !c.drive) return null;
    const curva = new Float32Array(puntos);
    const escalones = c.bits ? 2 ** (c.bits - 1) : 0;
    const norma = c.drive ? Math.tanh(c.drive) : 1;
    for (let i = 0; i < puntos; i++) {
      const x = (i * 2) / (puntos - 1) - 1;
      let y = c.drive ? Math.tanh(c.drive * x) / norma : x;
      if (escalones) y = Math.round(y * escalones) / escalones;
      curva[i] = y;
    }
    return curva;
  }

  // Con la subida marcada en 'marca' (s): antes de ella suena en baja y desde ella en alta.
  // Con 'antes' > 0 solo baja esos segundos antes de la subida; el resto del vídeo va en alta.
  function estadoEn(marca, antes, t) {
    if (!(marca >= 0)) return null;
    if (t >= marca) return 'alta';
    if (antes > 0 && t < marca - antes) return 'alta';
    return 'baja';
  }

  // El próximo cambio que provoca la marca después de 't': { t, hacia } o null.
  function siguienteFrontera(marca, antes, t) {
    if (!(marca >= 0)) return null;
    const fronteras = [];
    if (antes > 0 && marca - antes > 0) fronteras.push({ t: marca - antes, hacia: 'baja' });
    fronteras.push({ t: marca, hacia: 'alta' });
    return fronteras.find(f => f.t > t) || null;
  }

  // Valor de una rampa { t0, t1, v0, v1, exp } en el instante t (lineal o exponencial, como las de Web Audio).
  function valorEn(r, t) {
    if (t < r.t0) return r.v0;
    if (t >= r.t1) return r.v1;
    const f = (t - r.t0) / (r.t1 - r.t0);
    return r.exp ? r.v0 * (r.v1 / r.v0) ** f : r.v0 + (r.v1 - r.v0) * f;
  }

  // Identificador del vídeo de una dirección de YouTube (watch, shorts, live), o null.
  function idDeUrl(href) {
    let u;
    try { u = new URL(href); } catch { return null; }
    if (u.pathname === '/watch') return u.searchParams.get('v') || null;
    const m = u.pathname.match(/^\/(?:shorts|live)\/([\w-]+)/);
    return m ? m[1] : null;
  }

  // 83.42 → "1:23.4"; 3723.4 → "1:02:03.4".
  function formatoTiempo(s) {
    const d = Math.max(0, Math.round(s * 10));
    const h = Math.floor(d / 36000);
    const m = Math.floor((d % 36000) / 600);
    const seg = ((d % 600) / 10).toFixed(1).padStart(4, '0');
    return h ? `${h}:${String(m).padStart(2, '0')}:${seg}` : `${m}:${seg}`;
  }

  const api = {
    CALIDADES, CALIDAD_BASE, ABIERTO_HP, abiertoLp, calidad, curvaForma,
    estadoEn, siguienteFrontera, valorEn, idDeUrl, formatoTiempo,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.YFR_logica = api;
})(globalThis);
