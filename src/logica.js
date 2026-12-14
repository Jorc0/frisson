// Decisiones de Frisson para YouTube que no tocan la página: las calidades bajas y sus controles, qué toca
// (baja o alta) en cada segundo según la subida marcada, el valor de una rampa en cada instante, la curva de
// distorsión y el detector de drops.
(function (raiz) {
  'use strict';

  // Cada calidad baja es una cadena de efectos sobre el audio original. Sus controles (los deslizadores del
  // panel) dan, con 'params', los valores de la cadena:
  //   hp: corta los graves por debajo de esa frecuencia (Hz); lp: corta los agudos por encima;
  //   mono: junta los dos canales; bits: escalones del sonido (menos = más áspero);
  //   drive: saturación; ganancia: dB para compensar lo que se pierde de volumen;
  //   ruido: estática de 0 a 1; directo: cuánto llega del sonido directo (0-1); eco: cuánto de la sala (0-1);
  //   sala: lo que tarda en apagarse el eco (s); ola: un filtro de agudos más, aparte (Hz; 0 = no hay),
  //   que no toca la tensión; oleaje: su vaivén (Hz arriba y abajo, siempre menos que 'ola').
  // Escala de a a b siguiendo 'f' de 0 a 1 en proporción (para frecuencias: cada paso suena igual de grande).
  const geo = (a, b, f) => a * (b / a) ** f;
  const fr = (v, min, max) => (v - min) / (max - min);
  const pct = v => `${Math.round(v)} %`;
  const KBPS_LP = [[16, 2500], [24, 3500], [32, 4500], [48, 6500], [64, 8500], [96, 12000], [128, 15000], [192, 19000]];
  function lpDeKbps(k) {
    for (let i = 1; i < KBPS_LP.length; i++) {
      const [k0, f0] = KBPS_LP[i - 1];
      const [k1, f1] = KBPS_LP[i];
      if (k <= k1) return geo(f0, f1, Math.max(0, fr(k, k0, k1)));
    }
    return KBPS_LP[KBPS_LP.length - 1][1];
  }

  const CALIDADES = {
    comprimido: {
      nombre: 'Vídeo comprimido',
      desc: 'Como un vídeo resubido: apagado y sin aire. Por debajo de 40 kbps, en mono.',
      controles: [
        { clave: 'kbps', nombre: 'Calidad', min: 16, max: 192, paso: 8, defecto: 64, izq: 'peor', der: 'mejor', texto: v => `${v} kbps` },
      ],
      params: v => ({ lp: lpDeKbps(v.kbps), mono: v.kbps <= 40, hp: v.kbps <= 32 ? 80 : 0 }),
    },
    movil: {
      nombre: 'Altavoz de móvil',
      desc: 'Sin graves y chillón.',
      controles: [
        { clave: 'tamano', nombre: 'Tamaño del altavoz', min: 8, max: 40, paso: 1, defecto: 16, izq: 'diminuto', der: 'grande', texto: v => `${v} mm` },
        { clave: 'volumen', nombre: 'Volumen del móvil', min: 20, max: 100, paso: 5, defecto: 60, izq: 'bajo', der: 'a tope', texto: pct },
      ],
      params: v => {
        const drive = 0.5 + 5.5 * fr(v.volumen, 20, 100) ** 1.5;
        return { hp: geo(1200, 300, fr(v.tamano, 8, 40)), lp: 9000, mono: true, drive, ganancia: -0.6 * drive };
      },
    },
    radio: {
      nombre: 'Radio AM',
      desc: 'Estrecho, con estática y algo saturado.',
      controles: [
        { clave: 'emisora', nombre: 'Calidad de la emisora', min: 0, max: 100, paso: 5, defecto: 45, izq: 'lejana', der: 'nítida', texto: pct },
        { clave: 'estatica', nombre: 'Estática', min: 0, max: 100, paso: 5, defecto: 20, izq: 'nada', der: 'mucha', texto: pct },
        { clave: 'saturacion', nombre: 'Saturación', min: 0, max: 100, paso: 5, defecto: 45, izq: 'limpia', der: 'rota', texto: pct },
      ],
      params: v => {
        const q = v.emisora / 100;
        const drive = 0.3 + 5.7 * (v.saturacion / 100);
        return { hp: 350 - 200 * q, lp: geo(2000, 5500, q), mono: true, drive, ganancia: -0.5 * drive, ruido: v.estatica / 100 };
      },
    },
    telefono: {
      nombre: 'Llamada de teléfono',
      desc: 'Voz de teléfono, con grano.',
      controles: [
        { clave: 'cobertura', nombre: 'Cobertura', min: 1, max: 5, paso: 1, defecto: 3, izq: 'una raya', der: 'llena', texto: v => '▮'.repeat(v) + '▯'.repeat(5 - v) },
        { clave: 'linea', nombre: 'Ruido de línea', min: 0, max: 100, paso: 5, defecto: 10, izq: 'nada', der: 'mucho', texto: pct },
      ],
      params: v => ({ hp: 400, lp: 3200, mono: true, bits: Math.round(4 + (v.cobertura - 1) * 1.5), ruido: v.linea / 100 }),
    },
    pared: {
      nombre: 'En la habitación de al lado',
      desc: 'Solo llegan los graves, a través de la pared.',
      controles: [
        { clave: 'grosor', nombre: 'Grosor de la pared', min: 5, max: 60, paso: 1, defecto: 30, izq: 'fina', der: 'muro', texto: v => `${v} cm` },
        { clave: 'distancia', nombre: 'Distancia', min: 1, max: 20, paso: 0.5, defecto: 4, izq: 'pegado', der: 'lejos', texto: v => `${String(v).replace('.', ',')} m` },
        { clave: 'sala', nombre: 'Tamaño de la sala', min: 10, max: 400, paso: 10, defecto: 40, izq: 'cuarto', der: 'nave', texto: v => `${v} m²` },
      ],
      params: v => {
        const g = fr(v.grosor, 5, 60);
        const d = fr(v.distancia, 1, 20);
        return {
          lp: geo(900, 150, g), mono: true, ganancia: 2 + 6 * g + 4 * d,
          directo: 1 / (1 + (v.distancia - 1) / 5), eco: 0.15 + 0.6 * d,
          sala: 0.3 + 2.2 * Math.log(v.sala / 10) / Math.log(40),
        };
      },
    },
    agua: {
      nombre: 'Bajo el agua',
      desc: 'Como al meter la cabeza en la piscina.',
      controles: [
        { clave: 'profundidad', nombre: 'Profundidad', min: 0.5, max: 10, paso: 0.5, defecto: 2, izq: 'a ras', der: 'al fondo', texto: v => `${String(v).replace('.', ',')} m` },
        { clave: 'oleaje', nombre: 'Oleaje', min: 0, max: 100, paso: 5, defecto: 40, izq: 'quieta', der: 'movida', texto: pct },
      ],
      // El agua apaga en 'base'; ese corte lo hace el filtro de la ola, para que el oleaje lo pueda mover
      // mucho (de 0,4 a 1,6 veces) sin chocar con la tensión, que baja los otros dos.
      params: v => {
        const base = geo(1200, 250, fr(v.profundidad, 0.5, 10));
        return { lp: base * 1.8, ola: base, mono: true, ganancia: 5, directo: 1, eco: 0.25, sala: 0.6, oleaje: 0.6 * base * (v.oleaje / 100) };
      },
    },
    '8bits': {
      nombre: 'Consola de 8 bits',
      desc: 'Áspero, con escalones.',
      controles: [
        { clave: 'bits', nombre: 'Bits', min: 3, max: 8, paso: 1, defecto: 5, izq: 'roto', der: 'fino', texto: v => `${v} bits` },
        { clave: 'brillo', nombre: 'Brillo', min: 0, max: 100, paso: 5, defecto: 50, izq: 'apagado', der: 'chillón', texto: pct },
      ],
      params: v => ({ lp: geo(3000, 12000, v.brillo / 100), mono: true, bits: v.bits }),
    },
  };
  const CALIDAD_BASE = 'comprimido';

  // Frecuencias de los filtros cuando no deben cortar nada.
  const ABIERTO_HP = 10;
  const abiertoLp = muestreo => Math.min(20000, muestreo / 2);

  // Los controles de una calidad con lo guardado encima de sus valores de serie (lo que no encaja, fuera).
  function valoresDe(clave, guardados) {
    const c = CALIDADES[clave] || CALIDADES[CALIDAD_BASE];
    const v = {};
    for (const k of c.controles) {
      const g = guardados && guardados[k.clave];
      v[k.clave] = Number.isFinite(g) ? Math.min(k.max, Math.max(k.min, g)) : k.defecto;
    }
    return v;
  }

  // La cadena de una calidad con sus controles ('guardados': { clave: valor }) y el volumen en baja (dB).
  function calidad(clave, guardados, volumen = 0) {
    const c = CALIDADES[clave] || CALIDADES[CALIDAD_BASE];
    const p = c.params(valoresDe(clave, guardados));
    return {
      nombre: c.nombre,
      hp: p.hp || 0,
      lp: p.lp || 0,
      mono: !!p.mono,
      bits: p.bits || 0,
      drive: p.drive || 0,
      ganancia: (p.ganancia || 0) + volumen,
      ruido: p.ruido || 0,
      directo: p.directo ?? 1,
      eco: p.eco || 0,
      sala: p.sala || 0,
      ola: p.ola || 0,
      oleaje: p.ola ? p.oleaje || 0 : 0,
    };
  }

  // Ajustes guardados por versiones antiguas: las calidades «128k», «64k» y «32k» son ahora
  // «Vídeo comprimido» con ese número de kbps.
  function migrar(ajustes) {
    const a = { ...ajustes, controles: { ...ajustes.controles } };
    const viejo = { '128k': 128, '64k': 64, '32k': 32 }[a.calidad];
    if (viejo) {
      a.calidad = 'comprimido';
      a.controles.comprimido = { kbps: viejo, ...a.controles.comprimido };
    }
    if (!CALIDADES[a.calidad]) a.calidad = CALIDAD_BASE;
    return a;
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
    CALIDADES, CALIDAD_BASE, ABIERTO_HP, abiertoLp, valoresDe, calidad, migrar, curvaForma,
    estadoEn, siguienteFrontera, valorEn, valorEnTramos, tramosAntes, TENSION, tensionDe,
    niveles, crearDetector, idDeUrl, formatoTiempo,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.YFR_logica = api;
})(globalThis);
