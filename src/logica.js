// Decisiones de Frisson para YouTube que no tocan la página: los efectos (calidades bajas) y sus controles,
// el valor de una rampa en cada instante y la curva de distorsión.
(function (raiz) {
  'use strict';

  // Cada efecto es una cadena sobre el audio original. Sus controles (los deslizadores del panel) dan,
  // con 'params', los valores de la cadena (lo que no se da, apagado):
  //   hp: corta los graves por debajo de esa frecuencia (Hz); lp: corta los agudos por encima;
  //   cuerpo, cuerpoDb, cuerpoQ: resonancia (Hz, dB de más, anchura) — la bocina, la chapa, el bajo;
  //   mono: junta los dos canales; bits: escalones del sonido (menos = más áspero);
  //   drive: saturación; ganancia: dB para compensar lo que se pierde de volumen;
  //   ruido: estática o siseo de 0 a 1; crujido: chasquidos de disco de 0 a 1;
  //   wow, flutter: cuánto tiembla el tono (s de vaivén del retardo, lento y rápido), como una cinta;
  //   directo: cuánto llega del sonido directo (0-1); eco: cuánto de la sala (0-1);
  //   sala: lo que tarda en apagarse el eco (s);
  //   rep, repVuelta, repNivel: eco que se repite (s entre repeticiones, cuánto vuelve, cuánto se oye);
  //   ola: un filtro de agudos más, aparte (Hz; 0 = no hay); oleaje: su vaivén (Hz arriba y abajo).
  const geo = (a, b, f) => a * (b / a) ** f;
  const fr = (v, min, max) => (v - min) / (max - min);
  const pct = v => `${Math.round(v)} %`;
  const coma = v => String(v).replace('.', ',');
  const KBPS_LP = [[16, 2500], [24, 3500], [32, 4500], [48, 6500], [64, 8500], [96, 12000], [128, 15000], [192, 19000]];
  function lpDeKbps(k) {
    for (let i = 1; i < KBPS_LP.length; i++) {
      const [k0, f0] = KBPS_LP[i - 1];
      const [k1, f1] = KBPS_LP[i];
      if (k <= k1) return geo(f0, f1, Math.max(0, fr(k, k0, k1)));
    }
    return KBPS_LP[KBPS_LP.length - 1][1];
  }

  const GRUPOS = { aparatos: 'Por un aparato', lejos: 'Lejos o a través de algo', viejos: 'De otra época' };

  const CALIDADES = {
    comprimido: {
      nombre: 'Vídeo comprimido',
      grupo: 'aparatos',
      desc: 'Como un vídeo resubido: apagado y sin aire. Por debajo de 40 kbps, en mono.',
      controles: [
        { clave: 'kbps', nombre: 'Calidad', min: 16, max: 192, paso: 8, defecto: 64, izq: 'peor', der: 'mejor', texto: v => `${v} kbps` },
      ],
      params: v => ({ lp: lpDeKbps(v.kbps), mono: v.kbps <= 40, hp: v.kbps <= 32 ? 80 : 0 }),
    },
    movil: {
      nombre: 'Altavoz de móvil',
      grupo: 'aparatos',
      desc: 'Sin graves y chillón.',
      controles: [
        { clave: 'tamano', nombre: 'Tamaño del altavoz', min: 8, max: 40, paso: 1, defecto: 16, izq: 'diminuto', der: 'grande', texto: v => `${v} mm` },
        { clave: 'volumen', nombre: 'Volumen del móvil', min: 20, max: 100, paso: 5, defecto: 60, izq: 'bajo', der: 'a tope', texto: pct },
      ],
      params: v => {
        const drive = 0.5 + 5.5 * fr(v.volumen, 20, 100) ** 1.5;
        return { hp: geo(1200, 300, fr(v.tamano, 8, 40)), lp: 9000, mono: true, drive, ganancia: -2 - 0.6 * drive };
      },
    },
    telefono: {
      nombre: 'Llamada de teléfono',
      grupo: 'aparatos',
      desc: 'Voz de teléfono, con grano.',
      controles: [
        { clave: 'cobertura', nombre: 'Cobertura', min: 1, max: 5, paso: 1, defecto: 3, izq: 'una raya', der: 'llena', texto: v => '▮'.repeat(v) + '▯'.repeat(5 - v) },
        { clave: 'linea', nombre: 'Ruido de línea', min: 0, max: 100, paso: 5, defecto: 10, izq: 'nada', der: 'mucho', texto: pct },
      ],
      params: v => ({ hp: 400, lp: 3200, mono: true, bits: Math.round(4 + (v.cobertura - 1) * 1.5), ruido: v.linea / 100 }),
    },
    walkie: {
      nombre: 'Walkie-talkie',
      grupo: 'aparatos',
      desc: 'Estrecho, roto y con ruido de radio.',
      controles: [
        { clave: 'alcance', nombre: 'Alcance', min: 0, max: 100, paso: 5, defecto: 60, izq: 'al límite', der: 'al lado', texto: pct },
        { clave: 'interferencias', nombre: 'Interferencias', min: 0, max: 100, paso: 5, defecto: 30, izq: 'nada', der: 'muchas', texto: pct },
      ],
      params: v => {
        const a = v.alcance / 100;
        const drive = 3 + 4 * (1 - a);
        return {
          hp: 450, lp: geo(2200, 3400, a), cuerpo: 1600, cuerpoDb: 6, cuerpoQ: 1.2, mono: true, drive,
          ganancia: -6 - 0.8 * drive, ruido: (v.interferencias / 100) * (0.6 + 0.4 * (1 - a)),
        };
      },
    },
    radio: {
      nombre: 'Radio AM',
      grupo: 'aparatos',
      desc: 'Estrecho, con estática y algo saturado.',
      controles: [
        { clave: 'emisora', nombre: 'Calidad de la emisora', min: 0, max: 100, paso: 5, defecto: 45, izq: 'lejana', der: 'nítida', texto: pct },
        { clave: 'estatica', nombre: 'Estática', min: 0, max: 100, paso: 5, defecto: 20, izq: 'nada', der: 'mucha', texto: pct },
        { clave: 'saturacion', nombre: 'Saturación', min: 0, max: 100, paso: 5, defecto: 45, izq: 'limpia', der: 'rota', texto: pct },
      ],
      params: v => {
        const q = v.emisora / 100;
        const drive = 0.3 + 5.7 * (v.saturacion / 100);
        return { hp: 350 - 200 * q, lp: geo(2000, 5500, q), mono: true, drive, ganancia: -3 - 0.5 * drive, ruido: v.estatica / 100 };
      },
    },
    megafonia: {
      nombre: 'Megafonía de estación',
      grupo: 'aparatos',
      desc: 'Una bocina metálica que rebota por todo el andén.',
      controles: [
        { clave: 'bocina', nombre: 'Bocina', min: 0, max: 100, paso: 5, defecto: 40, izq: 'barata', der: 'buena', texto: pct },
        { clave: 'recinto', nombre: 'Recinto', min: 0, max: 100, paso: 5, defecto: 60, izq: 'andén', der: 'estación enorme', texto: pct },
      ],
      params: v => {
        const b = v.bocina / 100;
        const r = v.recinto / 100;
        return {
          hp: geo(700, 300, b), lp: geo(3000, 7000, b), cuerpo: 1400, cuerpoDb: 9 - 4 * b, cuerpoQ: 2, mono: true,
          drive: 1.5 - b, ganancia: 0, directo: 0.8 - 0.4 * r, eco: 0.3 + 0.5 * r, sala: 1.2 + 3.8 * r,
          rep: 0.09 + 0.2 * r, repVuelta: 0.25 + 0.2 * r, repNivel: 0.2 + 0.25 * r,
        };
      },
    },
    pared: {
      nombre: 'En la habitación de al lado',
      grupo: 'lejos',
      desc: 'Solo llegan los graves, a través de la pared.',
      controles: [
        { clave: 'grosor', nombre: 'Grosor de la pared', min: 5, max: 60, paso: 1, defecto: 30, izq: 'fina', der: 'muro', texto: v => `${v} cm` },
        { clave: 'distancia', nombre: 'Distancia', min: 1, max: 20, paso: 0.5, defecto: 4, izq: 'pegado', der: 'lejos', texto: v => `${coma(v)} m` },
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
    auriculares: {
      nombre: 'Auriculares de otro',
      grupo: 'lejos',
      desc: 'El tss-tss que se escapa de los cascos del de al lado.',
      controles: [
        { clave: 'cascos', nombre: 'Cascos', min: 0, max: 100, paso: 5, defecto: 40, izq: 'cerrados', der: 'abiertos', texto: pct },
        { clave: 'distancia', nombre: 'Distancia', min: 0, max: 100, paso: 5, defecto: 30, izq: 'pegado', der: 'otra punta del vagón', texto: pct },
      ],
      params: v => {
        const c = v.cascos / 100;
        const d = v.distancia / 100;
        return {
          hp: geo(2200, 700, c), lp: geo(9000, 5000, d), mono: true, ganancia: 8 - 4 * c,
          directo: 1 - 0.5 * d, eco: 0.1 + 0.3 * d, sala: 0.5,
        };
      },
    },
    coche: {
      nombre: 'Coche con el bajo a tope',
      grupo: 'lejos',
      desc: 'Desde la acera: solo el bombo, y la chapa que vibra.',
      controles: [
        { clave: 'bajo', nombre: 'Bajo', min: 0, max: 100, paso: 5, defecto: 60, izq: 'normal', der: 'subwoofer', texto: pct },
        { clave: 'ventanillas', nombre: 'Ventanillas', min: 0, max: 100, paso: 5, defecto: 0, izq: 'cerradas', der: 'bajadas', texto: pct },
        { clave: 'chapa', nombre: 'Chapa que vibra', min: 0, max: 100, paso: 5, defecto: 40, izq: 'nada', der: 'tiembla todo', texto: pct },
      ],
      params: v => {
        const b = v.bajo / 100;
        const drive = 0.5 + 4 * (v.chapa / 100);
        return {
          hp: 25, lp: geo(160, 1800, v.ventanillas / 100), cuerpo: 55, cuerpoDb: 4 + 10 * b, cuerpoQ: 1.1, mono: true,
          drive, ganancia: 2 - 0.5 * drive - 0.5 * (4 + 10 * b),
        };
      },
    },
    estadio: {
      nombre: 'Concierto desde fuera',
      grupo: 'lejos',
      desc: 'El estadio retumba al otro lado de los muros.',
      controles: [
        { clave: 'distancia', nombre: 'Distancia', min: 20, max: 400, paso: 10, defecto: 120, izq: 'en la puerta', der: 'en el aparcamiento', texto: v => `${v} m` },
        { clave: 'gradas', nombre: 'Eco de las gradas', min: 0, max: 100, paso: 5, defecto: 50, izq: 'poco', der: 'mucho', texto: pct },
      ],
      params: v => {
        const d = fr(v.distancia, 20, 400);
        const e = v.gradas / 100;
        return {
          hp: 30, lp: geo(900, 180, d), mono: true, ganancia: 4 + 8 * d,
          directo: 1 / (1 + 3 * d), eco: 0.35 + 0.4 * e, sala: 2 + 2.5 * e,
          rep: 0.25 + 0.35 * d, repVuelta: 0.2 + 0.3 * e, repNivel: 0.15 + 0.3 * e,
        };
      },
    },
    cueva: {
      nombre: 'Cueva o catedral',
      grupo: 'lejos',
      desc: 'Todo rebota: un eco largo que lo envuelve.',
      controles: [
        { clave: 'sala', nombre: 'Eco', min: 1, max: 8, paso: 0.5, defecto: 3.5, izq: 'capilla', der: 'catedral', texto: v => `${coma(v)} s` },
        { clave: 'distancia', nombre: 'Dónde estás', min: 0, max: 100, paso: 5, defecto: 50, izq: 'delante', der: 'al fondo', texto: pct },
      ],
      params: v => {
        const d = v.distancia / 100;
        return {
          lp: geo(12000, 4000, fr(v.sala, 1, 8)), directo: 1 - 0.7 * d, eco: 0.35 + 0.55 * d, sala: v.sala, ganancia: 1 + 3 * d,
        };
      },
    },
    agua: {
      nombre: 'Bajo el agua',
      grupo: 'lejos',
      desc: 'Como al meter la cabeza en la piscina.',
      controles: [
        { clave: 'profundidad', nombre: 'Profundidad', min: 0.5, max: 10, paso: 0.5, defecto: 2, izq: 'a ras', der: 'al fondo', texto: v => `${coma(v)} m` },
        { clave: 'oleaje', nombre: 'Oleaje', min: 0, max: 100, paso: 5, defecto: 40, izq: 'quieta', der: 'movida', texto: pct },
      ],
      // El agua apaga en 'base'; ese corte lo hace el filtro de la ola, para que el oleaje lo pueda mover
      // mucho (de 0,4 a 1,6 veces) sin que los otros dos filtros se crucen con él.
      params: v => {
        const base = geo(1200, 250, fr(v.profundidad, 0.5, 10));
        return { lp: base * 1.8, ola: base, mono: true, ganancia: 5, directo: 1, eco: 0.25, sala: 0.6, oleaje: 0.6 * base * (v.oleaje / 100) };
      },
    },
    vinilo: {
      nombre: 'Disco de vinilo viejo',
      grupo: 'viejos',
      desc: 'Crujidos, el disco que ondula y la banda estrecha de los de antes.',
      controles: [
        { clave: 'epoca', nombre: 'Época', min: 1930, max: 1980, paso: 5, defecto: 1955, izq: 'gramófono', der: 'tocadiscos', texto: v => `años ${String(v).slice(2)}` },
        { clave: 'desgaste', nombre: 'Desgaste', min: 0, max: 100, paso: 5, defecto: 50, izq: 'nuevo', der: 'rayado', texto: pct },
        { clave: 'alabeo', nombre: 'Disco ondulado', min: 0, max: 100, paso: 5, defecto: 30, izq: 'plano', der: 'como una ola', texto: pct },
      ],
      params: v => {
        const e = fr(v.epoca, 1930, 1980);
        const d = v.desgaste / 100;
        const drive = 0.4 + 1.2 * (1 - e);
        return {
          hp: geo(300, 40, e), lp: geo(3500, 12000, e), mono: e < 0.6, drive, ganancia: -1 + 4 * (1 - e) - 0.3 * drive,
          crujido: d, ruido: 0.03 + 0.12 * d, wow: 0.0035 * (v.alabeo / 100),
        };
      },
    },
    casete: {
      nombre: 'Cinta de casete gastada',
      grupo: 'viejos',
      desc: 'Siseo, agudos que se van y una cinta que tiembla.',
      controles: [
        { clave: 'desgaste', nombre: 'Desgaste', min: 0, max: 100, paso: 5, defecto: 40, izq: 'nueva', der: 'quemada', texto: pct },
        { clave: 'temblor', nombre: 'Cinta estirada', min: 0, max: 100, paso: 5, defecto: 35, izq: 'firme', der: 'muy estirada', texto: pct },
      ],
      params: v => {
        const d = v.desgaste / 100;
        const t = v.temblor / 100;
        const drive = 0.6 + 1.5 * d;
        return {
          hp: 40, lp: geo(15000, 3500, d), drive, ganancia: -2 + 2 * d - 0.3 * drive, ruido: 0.04 + 0.2 * d,
          wow: 0.002 * t, flutter: 0.00025 * t,
        };
      },
    },
    '8bits': {
      nombre: 'Consola de 8 bits',
      grupo: 'viejos',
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

  // Los controles de un efecto con lo guardado encima de sus valores de serie (lo que no encaja, fuera).
  function valoresDe(clave, guardados) {
    const c = CALIDADES[clave] || CALIDADES[CALIDAD_BASE];
    const v = {};
    for (const k of c.controles) {
      const g = guardados && guardados[k.clave];
      v[k.clave] = Number.isFinite(g) ? Math.min(k.max, Math.max(k.min, g)) : k.defecto;
    }
    return v;
  }

  // La cadena de un efecto con sus controles ('guardados': { clave: valor }) y el volumen en baja (dB).
  function calidad(clave, guardados, volumen = 0) {
    const c = CALIDADES[clave] || CALIDADES[CALIDAD_BASE];
    const p = c.params(valoresDe(clave, guardados));
    return {
      nombre: c.nombre,
      hp: p.hp || 0,
      lp: p.lp || 0,
      cuerpo: p.cuerpoDb ? p.cuerpo : 0,
      cuerpoDb: p.cuerpoDb || 0,
      cuerpoQ: p.cuerpoQ || 1,
      mono: !!p.mono,
      bits: p.bits || 0,
      drive: p.drive || 0,
      ganancia: (p.ganancia || 0) + volumen,
      ruido: p.ruido || 0,
      crujido: p.crujido || 0,
      wow: p.wow || 0,
      flutter: p.flutter || 0,
      directo: p.directo ?? 1,
      eco: p.eco || 0,
      sala: p.sala || 0,
      rep: p.repNivel ? p.rep : 0,
      repVuelta: p.repNivel ? p.repVuelta || 0 : 0,
      repNivel: p.repNivel || 0,
      ola: p.ola || 0,
      oleaje: p.ola ? p.oleaje || 0 : 0,
    };
  }

  // Ajustes guardados por versiones antiguas: las calidades «128k», «64k» y «32k» son ahora «Vídeo
  // comprimido» con ese número de kbps, y lo de las subidas marcadas y el modo automático ya no existe.
  function migrar(ajustes) {
    const a = { ...ajustes, controles: { ...ajustes.controles } };
    const viejo = { '128k': 128, '64k': 64, '32k': 32 }[a.calidad];
    if (viejo) {
      a.calidad = 'comprimido';
      a.controles.comprimido = { kbps: viejo, ...a.controles.comprimido };
    }
    if (!CALIDADES[a.calidad]) a.calidad = CALIDAD_BASE;
    for (const k of ['antes', 'tension', 'automatico']) delete a[k];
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

  // Valor de una rampa { t0, t1, v0, v1, exp } en el instante t (lineal o exponencial, como las de Web Audio).
  function valorEn(r, t) {
    if (t < r.t0) return r.v0;
    if (t >= r.t1) return r.v1;
    const f = (t - r.t0) / (r.t1 - r.t0);
    return r.exp ? r.v0 * (r.v1 / r.v0) ** f : r.v0 + (r.v1 - r.v0) * f;
  }

  // Barras del visualizador: 'n' bandas de 'desde' a 'hasta' Hz, cada una igual de ancha al oído
  // (por octavas). Da, para cada barra, los índices [a, b) de las bandas del analizador que recoge.
  function bandasVisor(n, anchoBanda, total, desde = 30, hasta = 16000) {
    const r = [];
    for (let i = 0; i < n; i++) {
      const a = Math.max(1, Math.floor(geo(desde, hasta, i / n) / anchoBanda));
      const b = Math.min(total, Math.max(a + 1, Math.floor(geo(desde, hasta, (i + 1) / n) / anchoBanda)));
      r.push([a, b]);
    }
    return r;
  }

  // Identificador del vídeo de una dirección de YouTube (watch, shorts, live), o null.
  function idDeUrl(href) {
    let u;
    try { u = new URL(href); } catch { return null; }
    if (u.pathname === '/watch') return u.searchParams.get('v') || null;
    const m = u.pathname.match(/^\/(?:shorts|live)\/([\w-]+)/);
    return m ? m[1] : null;
  }

  const api = {
    GRUPOS, CALIDADES, CALIDAD_BASE, ABIERTO_HP, abiertoLp, lpDeKbps, valoresDe, calidad, migrar, curvaForma,
    valorEn, bandasVisor, idDeUrl,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.YFR_logica = api;
})(globalThis);
