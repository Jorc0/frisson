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

  // Valor en el instante t de una lista de rampas seguidas (entre una y otra se queda quieto).
  function valorEnTramos(tramos, t) {
    let v = tramos[0].v0;
    for (const r of tramos) {
      if (t < r.t0) return v;
      if (t < r.t1) return valorEn(r, t);
      v = r.v1;
    }
    return v;
  }

  // Lo programado que sigue valiendo entre 'ahora' y 't0': cada rampa recortada a ese trozo.
  // Lo que caía después de 't0' se descarta (lo sustituye lo nuevo).
  function tramosAntes(tramos, ahora, t0) {
    const quedan = [];
    for (const r of tramos) {
      if (r.t1 === r.t0) {
        if (r.t0 >= ahora && r.t0 < t0) quedan.push(r);
        continue;
      }
      const a = Math.max(r.t0, ahora);
      const b = Math.min(r.t1, t0);
      if (b > a) quedan.push({ t0: a, t1: b, v0: valorEn(r, a), v1: valorEn(r, b), exp: r.exp });
    }
    return quedan;
  }

  // Tensión: en los últimos segundos antes de la subida, el sonido bajo se apaga aún más (los agudos
  // bajan hasta 'lp' veces los de su calidad y el volumen hasta 'nivel'), para que la apertura choque más.
  const TENSION = { lp: 0.3, nivel: 0.7 };
  // Segundos de tensión: con «antes» > 0 no puede durar más que el tramo en baja.
  const tensionDe = (tension, antes) => (tension > 0 ? (antes > 0 ? Math.min(tension, antes) : tension) : 0);

  // Energía de los graves (por debajo de 'corte' Hz) y de todo el sonido, en dB, a partir del espectro
  // de un AnalyserNode (dB por banda; la banda 0, la continua, no cuenta).
  function niveles(espectro, anchoBanda, corte = 150) {
    let graves = 0;
    let total = 0;
    for (let i = 1; i < espectro.length; i++) {
      const p = 10 ** (espectro[i] / 10);
      total += p;
      if (i * anchoBanda < corte) graves += p;
    }
    return { graves: 10 * Math.log10(graves), total: 10 * Math.log10(total) };
  }

  // Detector de drops para el modo automático. Se le pasa, cada pocos milisegundos, el instante y los
  // niveles de graves y total (dB). Devuelve:
  //   { tipo: 'calma', t }: la música se ha calmado (los graves caen muy por debajo de lo que venían
  //     sonando, o quedan muy por debajo del resto del sonido) durante 'calmaSeg' s; t = cuándo empezó.
  //   { tipo: 'drop', t }: estando en calma, los graves saltan de golpe por encima de lo de los últimos
  //     segundos y vuelven cerca de lo más fuerte; t = el primer instante del salto.
  // Lo que es casi silencio no cuenta.
  function crearDetector(opciones = {}) {
    const c = {
      silencio: -75, // dB del total por debajo de los cuales no se mira
      calmaDb: 10, // graves tantos dB por debajo de la referencia = calma
      ratioCalma: -15, // graves tantos dB por debajo del total = calma (pasajes sin bajo ni bombo)
      calmaSeg: 2.5,
      salto: 8, // dB que tienen que subir los graves sobre los segundos anteriores
      cerca: 6, // y quedarse a menos de estos dB de lo más fuerte
      ventana: 2.5, // s de historia con los que se compara el salto
      hueco: 0.25, // s justo antes que no entran en la comparación
      confirmar: 0.03, // s que tiene que durar el salto
      descanso: 6, // s tras un drop sin buscar otra calma
      decae: 0.3, // dB/s que olvida la referencia de lo más fuerte
      ...opciones,
    };
    let fase = 'alto';
    let ref = null;
    let ultimo = null;
    let hist = [];
    let calmaDesde = null;
    let candidato = null;
    let ultimoDrop = -Infinity;

    // 'todo' = vídeo nuevo; sin él (pausa, salto) se olvida la historia pero no la fase ni la referencia.
    function reiniciar(todo = false) {
      hist = [];
      calmaDesde = null;
      candidato = null;
      ultimo = null;
      if (todo) {
        fase = 'alto';
        ref = null;
        ultimoDrop = -Infinity;
      }
    }

    function paso(t, graves, total) {
      if (!(total > c.silencio)) {
        candidato = null;
        return null;
      }
      const dt = ultimo == null ? 0 : Math.max(0, t - ultimo);
      ultimo = t;
      ref = ref == null ? graves : Math.max(graves, ref - c.decae * dt);
      hist.push({ t, p: 10 ** (graves / 10) });
      while (hist.length && hist[0].t < t - c.ventana) hist.shift();

      if (fase !== 'calma') {
        const calmado = graves < ref - c.calmaDb || graves - total < c.ratioCalma;
        if (!calmado || t - ultimoDrop < c.descanso) {
          calmaDesde = null;
          return null;
        }
        if (calmaDesde == null) calmaDesde = t;
        if (t - calmaDesde < c.calmaSeg) return null;
        fase = 'calma';
        candidato = null;
        return { tipo: 'calma', t: calmaDesde };
      }

      const previos = hist.filter(h => h.t <= t - c.hueco);
      if (previos.length < 5) return null;
      const base = 10 * Math.log10(previos.reduce((s, h) => s + h.p, 0) / previos.length);
      const salta = graves - base >= c.salto && graves >= ref - c.cerca && graves - total >= c.ratioCalma + 6;
      if (!salta) {
        candidato = null;
        return null;
      }
      if (!candidato) candidato = t;
      if (t - candidato < c.confirmar) return null;
      const tDrop = candidato;
      fase = 'alto';
      ultimoDrop = tDrop;
      calmaDesde = null;
      candidato = null;
      return { tipo: 'drop', t: tDrop };
    }

    return { paso, reiniciar, get fase() { return fase; } };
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
    estadoEn, siguienteFrontera, valorEn, valorEnTramos, tramosAntes, TENSION, tensionDe,
    niveles, crearDetector, idDeUrl, formatoTiempo,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.YFR_logica = api;
})(globalThis);
