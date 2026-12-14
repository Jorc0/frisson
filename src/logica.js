// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2026 Jorc0
// Decisiones de Frisson que no tocan la página: los efectos y sus controles, los textos
// traducidos, el valor de una rampa en cada instante y la curva de distorsión.
(function (raiz) {
  'use strict';

  // ── Textos ──────────────────────────────────────────────────────────────────────────────────────
  // Están en _locales/<idioma>/messages.json. En las páginas de la extensión y en el mundo aislado los da
  // chrome.i18n; en el mundo de la página no existe, y el puente se los pasa (usarTextos).
  // Los huecos van entre llaves ({v}), no con $1: así el navegador no los toca.
  const i18n = raiz.chrome && raiz.chrome.i18n && raiz.chrome.i18n.getMessage ? raiz.chrome.i18n : null;
  let textos = null;
  let idioma = (i18n && i18n.getUILanguage && i18n.getUILanguage()) || 'en';

  function t(clave, huecos) {
    let s = textos ? textos[clave] : i18n ? i18n.getMessage(clave) : '';
    if (!s) s = clave;
    if (huecos) for (const [k, v] of Object.entries(huecos)) s = s.split(`{${k}}`).join(String(v));
    return s;
  }
  function usarTextos(dic, lengua) {
    textos = dic;
    if (lengua) idioma = lengua;
  }
  const numero = v => new Intl.NumberFormat(idioma, { maximumFractionDigits: 1 }).format(v);
  const unidad = clave => v => t(`u_${clave}`, { v: numero(v) });
  const pct = v => new Intl.NumberFormat(idioma, { style: 'percent' }).format(v / 100);

  // ── Efectos ─────────────────────────────────────────────────────────────────────────────────────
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
  // Los nombres salen de los textos: e_<efecto> y e_<efecto>_d (descripción); de cada control,
  // c_<efecto>_<control> y sus extremos c_<efecto>_<control>_a (mínimo) y _b (máximo).
  const geo = (a, b, f) => a * (b / a) ** f;
  const fr = (v, min, max) => (v - min) / (max - min);
  const KBPS_LP = [[16, 2500], [24, 3500], [32, 4500], [48, 6500], [64, 8500], [96, 12000], [128, 15000], [192, 19000]];
  function lpDeKbps(k) {
    for (let i = 1; i < KBPS_LP.length; i++) {
      const [k0, f0] = KBPS_LP[i - 1];
      const [k1, f1] = KBPS_LP[i];
      if (k <= k1) return geo(f0, f1, Math.max(0, fr(k, k0, k1)));
    }
    return KBPS_LP[KBPS_LP.length - 1][1];
  }

  // Cuánto más bajo se oye (dB) un sonido corriente al cortarle los graves por debajo de 'hp' y los agudos por
  // encima de 'lp', con los mismos cortes que la página: un ruido rosa (lo que suele traer la música), pesado
  // como lo oye el oído (curva A: los graves y los agudos de arriba cuentan menos).
  function perdidaOido(hp, lp) {
    const a = f => {
      const f2 = f * f;
      return ((12194 ** 2 * f2 * f2) / ((f2 + 20.6 ** 2) * Math.sqrt((f2 + 107.7 ** 2) * (f2 + 737.9 ** 2)) * (f2 + 12194 ** 2))) ** 2;
    };
    let queda = 0;
    let total = 0;
    for (let i = 0; i < 96; i++) {
      const f = geo(20, 20000, (i + 0.5) / 96);
      const w = a(f);
      total += w;
      queda += w / (1 + (hp / f) ** 4) / (1 + (f / lp) ** 8);
    }
    return -10 * Math.log10(queda / total);
  }

  const GRUPOS = ['aparatos', 'lejos', 'viejos', 'tu'];

  const CALIDADES = {
    comprimido: {
      grupo: 'aparatos',
      controles: [{ clave: 'kbps', min: 16, max: 192, paso: 8, defecto: 64, texto: unidad('kbps') }],
      params: v => ({ lp: lpDeKbps(v.kbps), mono: v.kbps <= 40, hp: v.kbps <= 32 ? 80 : 0 }),
    },
    movil: {
      grupo: 'aparatos',
      controles: [
        { clave: 'tamano', min: 8, max: 40, paso: 1, defecto: 16, texto: unidad('mm') },
        { clave: 'volumen', min: 20, max: 100, paso: 5, defecto: 60, texto: pct },
      ],
      params: v => {
        const drive = 0.5 + 5.5 * fr(v.volumen, 20, 100) ** 1.5;
        return { hp: geo(1200, 300, fr(v.tamano, 8, 40)), lp: 9000, mono: true, drive, ganancia: -2 - 0.6 * drive };
      },
    },
    telefono: {
      grupo: 'aparatos',
      controles: [
        { clave: 'cobertura', min: 1, max: 5, paso: 1, defecto: 3, texto: v => '▮'.repeat(v) + '▯'.repeat(5 - v) },
        { clave: 'linea', min: 0, max: 100, paso: 5, defecto: 10, texto: pct },
      ],
      params: v => ({ hp: 400, lp: 3200, mono: true, bits: Math.round(4 + (v.cobertura - 1) * 1.5), ruido: v.linea / 100 }),
    },
    walkie: {
      grupo: 'aparatos',
      controles: [
        { clave: 'alcance', min: 0, max: 100, paso: 5, defecto: 60, texto: pct },
        { clave: 'interferencias', min: 0, max: 100, paso: 5, defecto: 30, texto: pct },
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
      grupo: 'aparatos',
      controles: [
        { clave: 'emisora', min: 0, max: 100, paso: 5, defecto: 45, texto: pct },
        { clave: 'estatica', min: 0, max: 100, paso: 5, defecto: 20, texto: pct },
        { clave: 'saturacion', min: 0, max: 100, paso: 5, defecto: 45, texto: pct },
      ],
      params: v => {
        const q = v.emisora / 100;
        const drive = 0.3 + 5.7 * (v.saturacion / 100);
        return { hp: 350 - 200 * q, lp: geo(2000, 5500, q), mono: true, drive, ganancia: -3 - 0.5 * drive, ruido: v.estatica / 100 };
      },
    },
    megafonia: {
      grupo: 'aparatos',
      controles: [
        { clave: 'bocina', min: 0, max: 100, paso: 5, defecto: 40, texto: pct },
        { clave: 'recinto', min: 0, max: 100, paso: 5, defecto: 60, texto: pct },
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
      grupo: 'lejos',
      controles: [
        { clave: 'grosor', min: 5, max: 60, paso: 1, defecto: 30, texto: unidad('cm') },
        { clave: 'distancia', min: 1, max: 20, paso: 0.5, defecto: 4, texto: unidad('m') },
        { clave: 'sala', min: 10, max: 400, paso: 10, defecto: 40, texto: unidad('m2') },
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
      grupo: 'lejos',
      controles: [
        { clave: 'cascos', min: 0, max: 100, paso: 5, defecto: 40, texto: pct },
        { clave: 'distancia', min: 0, max: 100, paso: 5, defecto: 30, texto: pct },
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
      grupo: 'lejos',
      controles: [
        { clave: 'bajo', min: 0, max: 100, paso: 5, defecto: 60, texto: pct },
        { clave: 'ventanillas', min: 0, max: 100, paso: 5, defecto: 0, texto: pct },
        { clave: 'chapa', min: 0, max: 100, paso: 5, defecto: 40, texto: pct },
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
      grupo: 'lejos',
      controles: [
        { clave: 'distancia', min: 20, max: 400, paso: 10, defecto: 120, texto: unidad('m') },
        { clave: 'gradas', min: 0, max: 100, paso: 5, defecto: 50, texto: pct },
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
      grupo: 'lejos',
      controles: [
        { clave: 'sala', min: 1, max: 8, paso: 0.5, defecto: 3.5, texto: unidad('s') },
        { clave: 'distancia', min: 0, max: 100, paso: 5, defecto: 50, texto: pct },
      ],
      params: v => {
        const d = v.distancia / 100;
        return {
          lp: geo(12000, 4000, fr(v.sala, 1, 8)), directo: 1 - 0.7 * d, eco: 0.35 + 0.55 * d, sala: v.sala, ganancia: 1 + 3 * d,
        };
      },
    },
    agua: {
      grupo: 'lejos',
      controles: [
        { clave: 'profundidad', min: 0.5, max: 10, paso: 0.5, defecto: 2, texto: unidad('m') },
        { clave: 'oleaje', min: 0, max: 100, paso: 5, defecto: 40, texto: pct },
      ],
      // El agua apaga en 'base'; ese corte lo hace el filtro de la ola, para que el oleaje lo pueda mover
      // mucho (de 0,4 a 1,6 veces) sin que los otros dos filtros se crucen con él.
      params: v => {
        const base = geo(1200, 250, fr(v.profundidad, 0.5, 10));
        return { lp: base * 1.8, ola: base, mono: true, ganancia: 5, directo: 1, eco: 0.25, sala: 0.6, oleaje: 0.6 * base * (v.oleaje / 100) };
      },
    },
    vinilo: {
      grupo: 'viejos',
      controles: [
        {
          clave: 'epoca', min: 1930, max: 1980, paso: 5, defecto: 1955,
          texto: v => t('u_decada', { aaaa: v - (v % 10), dd: String(v - (v % 10)).slice(2) }),
        },
        { clave: 'desgaste', min: 0, max: 100, paso: 5, defecto: 50, texto: pct },
        { clave: 'alabeo', min: 0, max: 100, paso: 5, defecto: 30, texto: pct },
      ],
      params: v => {
        const e = fr(v.epoca, 1930, 1980);
        const d = v.desgaste / 100;
        const drive = 0.4 + 1.2 * (1 - e);
        return {
          hp: geo(300, 40, e), lp: geo(3500, 12000, e), mono: e < 0.6, drive, ganancia: -1 + 4 * (1 - e) - 0.3 * drive,
          crujido: d, ruido: 0.03 + 0.12 * d, wow: 0.0075 * (v.alabeo / 100),
        };
      },
    },
    casete: {
      grupo: 'viejos',
      controles: [
        { clave: 'desgaste', min: 0, max: 100, paso: 5, defecto: 40, texto: pct },
        { clave: 'temblor', min: 0, max: 100, paso: 5, defecto: 35, texto: pct },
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
      grupo: 'viejos',
      controles: [
        { clave: 'bits', min: 3, max: 8, paso: 1, defecto: 5, texto: unidad('bits') },
        { clave: 'brillo', min: 0, max: 100, paso: 5, defecto: 50, texto: pct },
      ],
      params: v => ({ lp: geo(3000, 12000, v.brillo / 100), mono: true, bits: v.bits }),
    },
    // El que hace cada uno. Con todo al máximo sigue sonando a aparato (mono, sin los graves hondos ni los agudos
    // de arriba), para que Q siempre se note. El volumen se compensa solo, y por lo bajo: la original tiene que
    // ganar al volver, pero por cómo suena, no por sonar más fuerte.
    manual: {
      grupo: 'tu',
      controles: [
        { clave: 'graves', min: 0, max: 100, paso: 5, defecto: 40, texto: pct },
        { clave: 'brillo', min: 0, max: 100, paso: 5, defecto: 35, texto: pct },
        { clave: 'suciedad', min: 0, max: 100, paso: 5, defecto: 25, texto: pct },
        { clave: 'temblor', min: 0, max: 100, paso: 5, defecto: 15, texto: pct },
      ],
      params: v => {
        const hp = geo(700, 60, v.graves / 100);
        const lp = geo(1500, 8000, v.brillo / 100); // al menos una octava por encima de hp: si no, se cruzan
        const s = v.suciedad / 100;
        const drive = 6 * s;
        const wow = 0.003 * (v.temblor / 100);
        return {
          hp, lp, mono: true, drive, ruido: 0.12 * s, wow, flutter: wow / 8,
          ganancia: Math.min(6, 0.6 * perdidaOido(hp, lp)) - 0.5 * drive,
        };
      },
    },
  };
  const CALIDAD_BASE = 'comprimido';

  const nombreDe = clave => t(`e_${CALIDADES[clave] ? clave : CALIDAD_BASE}`);
  const descDe = clave => t(`e_${CALIDADES[clave] ? clave : CALIDAD_BASE}_d`);
  // Nombre y extremos de un control: { nombre, a (mínimo), b (máximo) }.
  function rotulos(clave, control) {
    const base = `c_${clave}_${control}`;
    return { nombre: t(base), a: t(`${base}_a`), b: t(`${base}_b`) };
  }

  // Lo que el mundo de la página necesita traducido (se lo pasa el puente): los avisos y los nombres.
  const AVISOS = ['a_original', 'a_efecto', 'a_otra', 'a_sinVideo', 'a_ajeno', 'a_clic'];
  const clavesPagina = () => [...AVISOS, ...Object.keys(CALIDADES).map(k => `e_${k}`)];

  // Todas las claves de texto que usa esta parte (para comprobar que cada idioma las tiene).
  function clavesTexto() {
    const r = [...AVISOS, ...GRUPOS.map(g => `g_${g}`), ...['kbps', 'mm', 'cm', 'm', 'm2', 's', 'bits', 'db', 'decada'].map(u => `u_${u}`)];
    for (const [clave, c] of Object.entries(CALIDADES)) {
      r.push(`e_${clave}`, `e_${clave}_d`);
      for (const k of c.controles) r.push(`c_${clave}_${k.clave}`, `c_${clave}_${k.clave}_a`, `c_${clave}_${k.clave}_b`);
    }
    return r;
  }

  // Frecuencias de los filtros cuando no deben cortar nada.
  const ABIERTO_HP = 10;
  const abiertoLp = muestreo => Math.min(20000, muestreo / 2);

  // La Q de los filtros que cortan graves (highpass) y agudos (lowpass). Ahí Web Audio no la toma como la Q de
  // siempre sino en dB: lo que sube o baja el sonido justo en el corte. Un Butterworth (sin joroba antes del
  // corte) es −3 dB; el de 4.º orden de los agudos va en dos etapas, de Q 0,541 y 1,307. En 'peaking' (el
  // cuerpo) la Q sí es la de siempre.
  const qDb = q => 20 * Math.log10(q);
  const Q_CORTE = { hp: qDb(Math.SQRT1_2), lp1: qDb(0.541), lp2: qDb(1.307), ola: qDb(Math.SQRT1_2) };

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
      nombre: nombreDe(clave),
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

  // ── Q automática (experimental) ─────────────────────────────────────────────────────────────────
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

  // Detector de drops. Se le pasa, cada pocos milisegundos, el instante y los niveles de graves y total (dB).
  // Devuelve:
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
      media: 0.75, // s sobre los que se promedia para decidir si hay calma (cada análisis suelto va a saltos)
      salto: 8, // dB que tienen que subir los graves sobre los segundos anteriores
      cerca: 6, // y quedarse a menos de estos dB de lo más fuerte
      dominio: -3, // y mandar en el sonido (a menos de estos dB del total): un bombo que entra en la subida no basta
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
      hist.push({ t, p: 10 ** (graves / 10), q: 10 ** (total / 10) });
      while (hist.length && hist[0].t < t - c.ventana) hist.shift();

      if (fase !== 'calma') {
        // Graves y total de los últimos 'media' s: los golpes y huecos de cada análisis se compensan.
        let p = 0;
        let q = 0;
        let n = 0;
        for (let i = hist.length - 1; i >= 0 && hist[i].t >= t - c.media; i--, n++) {
          p += hist[i].p;
          q += hist[i].q;
        }
        const gMedia = 10 * Math.log10(p / n);
        const calmado = gMedia < ref - c.calmaDb || gMedia - 10 * Math.log10(q / n) < c.ratioCalma;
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
      const salta = graves - base >= c.salto && graves >= ref - c.cerca && graves - total >= c.dominio;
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

  // Orden de dos versiones «x.y.z» (< 0, 0, > 0). Una cuarta cifra no cuenta: es la del .xpi de GitHub
  // (0.8.2.1 es la 0.8.2 firmada aparte, porque AMO no deja repetir el número de la tienda).
  function comparar(a, b) {
    const x = a.split('.').map(Number);
    const y = b.split('.').map(Number);
    for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
    return 0;
  }

  const api = {
    GRUPOS, CALIDADES, CALIDAD_BASE, ABIERTO_HP, Q_CORTE, t, usarTextos, numero, unidad, clavesPagina, clavesTexto, nombreDe, descDe,
    rotulos, abiertoLp, lpDeKbps, perdidaOido, valoresDe, calidad, migrar, curvaForma, valorEn, bandasVisor, idDeUrl, comparar,
    niveles, crearDetector,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.YFR_logica = api;
})(globalThis);
