// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2026 Jorc0
const { test, expect } = require('bun:test');
const L = require('../src/logica.js');

test('las rampas siguen la forma de Web Audio', () => {
  const lin = { t0: 10, t1: 12, v0: 0, v1: 1, exp: false };
  expect(L.valorEn(lin, 9)).toBe(0);
  expect(L.valorEn(lin, 11)).toBeCloseTo(0.5);
  expect(L.valorEn(lin, 13)).toBe(1);
  const exp = { t0: 0, t1: 2, v0: 1000, v1: 16000, exp: true };
  expect(L.valorEn(exp, 1)).toBeCloseTo(4000); // a mitad de tiempo, a mitad de camino en octavas
  expect(L.valorEn({ t0: 5, t1: 5, v0: 3, v1: 7 }, 5)).toBe(7);
});

test('la curva de distorsión deja el silencio en silencio y el tope en el tope', () => {
  for (const clave of Object.keys(L.CALIDADES)) {
    const curva = L.curvaForma(L.calidad(clave));
    if (!curva) continue;
    expect(curva[(curva.length - 1) / 2]).toBe(0);
    expect(curva[curva.length - 1]).toBeCloseTo(1);
    expect(curva[0]).toBeCloseTo(-1);
  }
});

test('los bits dejan tantos escalones como tocan', () => {
  const curva = L.curvaForma({ bits: 3, drive: 0 });
  expect(new Set(curva).size).toBe(9); // de -4/4 a 4/4
});

test('las calidades sin distorsión pasan el audio tal cual', () => {
  expect(L.curvaForma(L.calidad('comprimido'))).toBeNull();
});

// Cada control en su mínimo, su valor de serie y su máximo, combinados.
function combinaciones(clave) {
  let todas = [{}];
  for (const k of L.CALIDADES[clave].controles) {
    todas = todas.flatMap(v => [k.min, k.defecto, k.max].map(x => ({ ...v, [k.clave]: x })));
  }
  return todas;
}

test('todas las calidades dan una cadena que se puede montar en cualquier posición de sus controles', () => {
  for (const clave of Object.keys(L.CALIDADES)) {
    for (const v of combinaciones(clave)) {
      const c = L.calidad(clave, v);
      const donde = `${clave} ${JSON.stringify(v)}`;
      expect(c.lp, donde).toBeGreaterThan(0);
      if (c.hp) expect(c.lp, donde).toBeGreaterThan(c.hp * 2);
      // El oleaje no puede bajar a 0 el filtro que mueve.
      if (c.oleaje) expect(c.oleaje, donde).toBeLessThan(c.ola * 0.7);
      expect(c.directo, donde).toBeGreaterThan(0);
      expect(c.eco >= 0 && c.eco <= 1 && c.ruido >= 0 && c.ruido <= 1, donde).toBe(true);
      expect(c.crujido >= 0 && c.crujido <= 1, donde).toBe(true);
      if (c.eco) expect(c.sala, donde).toBeGreaterThan(0.1);
      expect(Math.abs(c.ganancia), donde).toBeLessThan(15);
      // El temblor cabe de sobra en el retardo de 50 ms y no desafina más de un cuarto de tono.
      expect(c.wow + c.flutter, donde).toBeLessThan(0.02);
      expect(c.wow * 2 * Math.PI * 0.55 + c.flutter * 2 * Math.PI * 7.5, donde).toBeLessThan(0.03);
      // La repetición cabe en su retardo y se apaga sola.
      if (c.repNivel) expect(c.rep > 0.02 && c.rep < 2 && c.repVuelta < 0.8, donde).toBe(true);
      if (c.cuerpo) expect(c.cuerpo > 20 && c.cuerpoDb <= 15, donde).toBe(true);
      for (const k of L.CALIDADES[clave].controles) expect(typeof k.texto(v[k.clave])).toBe('string');
    }
  }
});

test('la pared: más gruesa deja pasar menos agudos; más lejos, menos directo y más eco', () => {
  const fina = L.calidad('pared', { grosor: 5 });
  const muro = L.calidad('pared', { grosor: 60 });
  expect(muro.lp).toBeLessThan(fina.lp / 4);
  const cerca = L.calidad('pared', { distancia: 1 });
  const lejos = L.calidad('pared', { distancia: 20 });
  expect(lejos.directo).toBeLessThan(cerca.directo);
  expect(lejos.eco).toBeGreaterThan(cerca.eco);
  expect(L.calidad('pared', { sala: 400 }).sala).toBeGreaterThan(L.calidad('pared', { sala: 10 }).sala);
});

test('los kbps siguen la tabla y por debajo de 40 van en mono', () => {
  expect(L.calidad('comprimido', { kbps: 64 }).lp).toBeCloseTo(8500);
  expect(L.calidad('comprimido', { kbps: 128 }).lp).toBeCloseTo(15000);
  expect(L.calidad('comprimido', { kbps: 80 }).lp).toBeGreaterThan(8500);
  expect(L.calidad('comprimido', { kbps: 80 }).lp).toBeLessThan(12000);
  expect(L.calidad('comprimido', { kbps: 32 }).mono).toBe(true);
  expect(L.calidad('comprimido', { kbps: 48 }).mono).toBe(false);
});

test('lo guardado fuera de rango se recorta y lo que falta va de serie', () => {
  expect(L.valoresDe('pared', { grosor: 500, distancia: 'x' })).toEqual({ grosor: 60, distancia: 4, sala: 40 });
  expect(L.valoresDe('nada', null)).toEqual({ kbps: 64 });
});

test('los ajustes viejos pasan a «Vídeo comprimido» con sus kbps, sin pisar lo ya movido', () => {
  expect(L.migrar({ calidad: '32k' })).toEqual({ calidad: 'comprimido', controles: { comprimido: { kbps: 32 } } });
  expect(L.migrar({ calidad: '128k', controles: { comprimido: { kbps: 96 } } }).controles.comprimido.kbps).toBe(96);
  expect(L.migrar({ calidad: 'pared', controles: { pared: { grosor: 9 } } }))
    .toEqual({ calidad: 'pared', controles: { pared: { grosor: 9 } } });
  expect(L.migrar({ calidad: 'inventada' }).calidad).toBe(L.CALIDAD_BASE);
});

test('lo de las subidas marcadas y el automático se tira al migrar', () => {
  const a = L.migrar({ calidad: 'pared', antes: 10, tension: 8, automatico: true, avisos: false });
  expect(a).toEqual({ calidad: 'pared', controles: {}, avisos: false });
});

test('cada efecto está en un grupo del menú', () => {
  for (const [clave, c] of Object.entries(L.CALIDADES)) expect(L.GRUPOS, clave).toContain(c.grupo);
});

test('«A tu manera» con todo abierto sigue estropeando, y su volumen sube poco', () => {
  const abierto = L.calidad('manual', { graves: 100, brillo: 100, suciedad: 0, temblor: 0 });
  expect(abierto.mono).toBe(true);
  expect(abierto.lp).toBeLessThanOrEqual(8000);
  expect(abierto.hp).toBeGreaterThanOrEqual(60);
  for (const v of combinaciones('manual')) expect(L.calidad('manual', v).ganancia, JSON.stringify(v)).toBeLessThanOrEqual(6);
  // Cuanto más se estrecha, más se compensa (sin saturar, que eso ya sube el volumen).
  const estrecho = L.calidad('manual', { graves: 0, brillo: 0, suciedad: 0 });
  expect(estrecho.ganancia).toBeGreaterThan(abierto.ganancia);
});

test('los cortes de graves y agudos no hacen joroba: Q en dB de Butterworth', () => {
  // En lowpass/highpass Web Audio da, justo en el corte, Q dB: −3 dB entre las dos etapas de los agudos y en los graves.
  expect(L.Q_CORTE.lp1 + L.Q_CORTE.lp2).toBeCloseTo(-3.01, 1);
  expect(L.Q_CORTE.hp).toBeCloseTo(-3.01, 1);
  expect(L.Q_CORTE.ola).toBeCloseTo(-3.01, 1);
});

// Cada idioma tiene todas las claves del inglés (el de serie), ninguna de más, y con los mismos huecos.
const fs = require('node:fs');
const path = require('node:path');
const LOCALES = path.join(__dirname, '..', '_locales');
const leerIdioma = l => JSON.parse(fs.readFileSync(path.join(LOCALES, l, 'messages.json'), 'utf8'));
const huecos = s => [...s.matchAll(/\{\w+\}/g)].map(m => m[0]).sort();
// La década puede decirse con el año entero o con sus dos cifras (the 1950s, años 50).
const HUECOS_A_ELEGIR = { u_decada: ['{aaaa}', '{dd}'] };

test('el inglés tiene todos los textos de los efectos, avisos y unidades', () => {
  const en = leerIdioma('en');
  for (const k of L.clavesTexto()) expect(en[k] && en[k].message, k).toBeTruthy();
});

test('cada idioma tiene las mismas claves y huecos que el inglés', () => {
  const en = leerIdioma('en');
  const idiomas = fs.readdirSync(LOCALES).filter(l => l !== 'en');
  expect(idiomas).toContain('es');
  for (const l of idiomas) {
    const d = leerIdioma(l);
    expect(Object.keys(d).sort(), l).toEqual(Object.keys(en).sort());
    for (const [k, v] of Object.entries(en)) {
      expect(d[k].message.trim().length, `${l} ${k}`).toBeGreaterThan(0);
      const h = huecos(d[k].message);
      if (HUECOS_A_ELEGIR[k]) expect(h.length > 0 && h.every(x => HUECOS_A_ELEGIR[k].includes(x)), `${l} ${k}`).toBe(true);
      else expect(h, `${l} ${k}`).toEqual(huecos(v.message));
      // chrome.i18n se come los $ sueltos (son sus marcadores).
      expect(d[k].message.includes('$'), `${l} ${k}`).toBe(false);
    }
  }
  expect(leerIdioma('en').n_desc.message.length).toBeLessThanOrEqual(132);
  for (const l of idiomas) expect(leerIdioma(l).n_desc.message.length, l).toBeLessThanOrEqual(132);
});

test('el vinilo: más desgaste, más crujidos; más viejo, banda más estrecha; ondulado, tiembla', () => {
  expect(L.calidad('vinilo', { desgaste: 100 }).crujido).toBeGreaterThan(L.calidad('vinilo', { desgaste: 0 }).crujido);
  const viejo = L.calidad('vinilo', { epoca: 1930 });
  const nuevo = L.calidad('vinilo', { epoca: 1980 });
  expect(viejo.lp / viejo.hp).toBeLessThan(nuevo.lp / nuevo.hp / 4);
  expect(L.calidad('vinilo', { alabeo: 0 }).wow).toBe(0);
  expect(L.calidad('vinilo', { alabeo: 100 }).wow).toBeGreaterThan(0.002);
  // De serie (30 %) el disco ya se nota: el tono sube y baja más de un 0,6 % (unos 10 cents).
  expect(L.calidad('vinilo', {}).wow * 2 * Math.PI * 0.55).toBeGreaterThan(0.006);
});

test('sin temblor ni repetición, esos caminos quedan a cero', () => {
  const c = L.calidad('comprimido');
  expect([c.wow, c.flutter, c.crujido, c.rep, c.repVuelta, c.repNivel, c.cuerpo, c.cuerpoDb]).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
});

test('el coche: más bajo, más resonancia abajo; ventanillas bajadas, más agudos', () => {
  expect(L.calidad('coche', { bajo: 100 }).cuerpoDb).toBeGreaterThan(L.calidad('coche', { bajo: 0 }).cuerpoDb);
  expect(L.calidad('coche').cuerpo).toBeLessThan(80);
  expect(L.calidad('coche', { ventanillas: 100 }).lp).toBeGreaterThan(L.calidad('coche', { ventanillas: 0 }).lp * 5);
});

test('las barras del visualizador cubren de los graves a los agudos sin huecos ni solapes', () => {
  const anchoBanda = 48000 / 4096;
  const b = L.bandasVisor(72, anchoBanda, 2048);
  expect(b).toHaveLength(72);
  for (let i = 0; i < b.length; i++) {
    expect(b[i][1]).toBeGreaterThan(b[i][0]);
    if (i) expect(b[i][0]).toBeGreaterThanOrEqual(b[i - 1][0]);
  }
  expect(b[0][0] * anchoBanda).toBeLessThan(40);
  expect(b[71][1] * anchoBanda).toBeGreaterThan(15000);
  expect(b[71][1]).toBeLessThanOrEqual(2048);
});

test('una calidad desconocida cae en la de serie', () => {
  expect(L.calidad('nada').nombre).toBe(L.nombreDe(L.CALIDAD_BASE));
});

test('con los textos en español, las unidades y las décadas salen en español', () => {
  const es = Object.fromEntries(Object.entries(leerIdioma('es')).map(([k, v]) => [k, v.message]));
  L.usarTextos(es, 'es');
  const epoca = L.CALIDADES.vinilo.controles.find(k => k.clave === 'epoca');
  expect(epoca.texto(1955)).toBe('años 50');
  expect(L.unidad('m')(2.5)).toBe('2,5 m');
  expect(L.t('a_efecto', { nombre: L.nombreDe('agua') })).toBe('▼ Bajo el agua');
  expect(L.calidad('pared').nombre).toBe('En la habitación de al lado');
});

test('el filtro abierto no pasa de la mitad del muestreo', () => {
  expect(L.abiertoLp(48000)).toBe(20000);
  expect(L.abiertoLp(22050)).toBe(11025);
});

test('saca el id de cada tipo de dirección de YouTube', () => {
  expect(L.idDeUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s')).toBe('dQw4w9WgXcQ');
  expect(L.idDeUrl('https://music.youtube.com/watch?v=abc_DEF-123&list=RD')).toBe('abc_DEF-123');
  expect(L.idDeUrl('https://www.youtube.com/shorts/Xy-z_9')).toBe('Xy-z_9');
  expect(L.idDeUrl('https://www.youtube.com/live/QQ11')).toBe('QQ11');
  expect(L.idDeUrl('https://www.youtube.com/')).toBeNull();
  expect(L.idDeUrl('https://www.youtube.com/watch')).toBeNull();
});


// Chromium mete cada archivo una sola vez por página: si los dos mundos nombran logica.js igual, el aislado
// se queda sin ella (y sin puente, botón ni efecto). Por eso el aislado la escribe «src//logica.js».
test('logica.js entra en los dos mundos con nombres distintos', () => {
  const m = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'manifest.json'), 'utf8'));
  const nombres = m.content_scripts.map(c => c.js.find(j => j.endsWith('logica.js')));
  expect(nombres.length).toBe(2);
  expect(new Set(nombres).size).toBe(2);
  for (const n of nombres) expect(path.normalize(n)).toBe(path.normalize('src/logica.js'));
});

test('las versiones se comparan por números, y la cuarta cifra del .xpi de GitHub no cuenta', () => {
  expect(L.comparar('0.10.0', '0.9.9')).toBeGreaterThan(0);
  expect(L.comparar('0.8.1', '0.8.2')).toBeLessThan(0);
  expect(L.comparar('1.0', '1.0.0')).toBe(0);
  expect(L.comparar('0.8.2.1', '0.8.2')).toBe(0);
  expect(L.comparar('0.8.2.1', '0.8.3')).toBeLessThan(0);
});

// ── Q automática (experimental) ──
test('los niveles separan los graves del resto', () => {
  const espectro = new Float32Array(512).fill(-Infinity);
  espectro[0] = 0; // la continua no cuenta
  espectro[2] = -10; // 94 Hz con bandas de 47 Hz
  espectro[100] = -10;
  const n = L.niveles(espectro, 46.875);
  expect(n.graves).toBeCloseTo(-10);
  expect(n.total).toBeCloseTo(-10 + 10 * Math.log10(2));
  expect(L.niveles(new Float32Array(512).fill(-Infinity), 46.875).total).toBe(-Infinity);
});

// Una canción de mentira a 50 análisis por segundo: tramos de [hasta, graves, total] en dB.
function escuchar(tramos, detector = L.crearDetector()) {
  const eventos = [];
  for (let t = 0; t < tramos[tramos.length - 1][0]; t += 0.02) {
    const [, graves, total] = tramos.find(([hasta]) => t < hasta);
    const ev = detector.paso(t, graves, total);
    if (ev) eventos.push({ ...ev, alAvisar: t });
  }
  return eventos;
}

test('una intro sin bajo es calma y el primer drop se encuentra en su sitio', () => {
  const ev = escuchar([[6, -45, -20], [16, -12, -10], [24, -38, -18], [32, -12, -10]]);
  expect(ev.map(e => e.tipo)).toEqual(['calma', 'drop', 'calma', 'drop']);
  expect(ev[0].t).toBeCloseTo(0, 1);
  expect(ev[0].alAvisar).toBeGreaterThanOrEqual(2.5);
  expect(ev[1].t).toBeCloseTo(6, 1);
  expect(ev[1].alAvisar - ev[1].t).toBeLessThan(0.07); // se sabe enseguida: cabe en el retraso del audio
  expect(Math.abs(ev[2].t - 16)).toBeLessThan(0.75); // la calma se decide con la media de 0,75 s
  expect(ev[3].t).toBeCloseTo(24, 1);
});

test('un bombo que entra en la subida no es el drop: el drop es cuando los graves mandan', () => {
  const ev = escuchar([[6, -45, -20], [10, -30, -25], [16, -12, -10]]);
  expect(ev.map(e => e.tipo)).toEqual(['calma', 'drop']);
  expect(ev[1].t).toBeCloseTo(10, 1);
});

test('una canción con bajo todo el rato no hace nada', () => {
  expect(escuchar([[10, -12, -10], [20, -14, -11], [30, -11, -9], [40, -13, -10]])).toEqual([]);
});

test('un hueco corto en los graves no es una calma', () => {
  expect(escuchar([[10, -12, -10], [11.5, -40, -18], [20, -12, -10]])).toEqual([]);
});

test('el silencio no cuenta como calma', () => {
  expect(escuchar([[10, -12, -10], [20, -200, -200], [30, -12, -10]])).toEqual([]);
});

test('tras pausar o saltar se olvida la historia pero sigue en calma', () => {
  const d = L.crearDetector();
  escuchar([[6, -45, -20]], d);
  expect(d.fase).toBe('calma');
  d.reiniciar();
  expect(d.fase).toBe('calma');
  d.reiniciar(true);
  expect(d.fase).toBe('alto');
});
