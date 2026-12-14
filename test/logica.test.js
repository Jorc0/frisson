const { test, expect } = require('bun:test');
const L = require('../src/logica.js');

test('sin «antes», todo lo que va antes de la subida suena en baja', () => {
  expect(L.estadoEn(90, 0, 0)).toBe('baja');
  expect(L.estadoEn(90, 0, 89.99)).toBe('baja');
  expect(L.estadoEn(90, 0, 90)).toBe('alta');
  expect(L.estadoEn(90, 0, 200)).toBe('alta');
});

test('con «antes», solo baja ese tramo previo a la subida', () => {
  expect(L.estadoEn(90, 15, 10)).toBe('alta');
  expect(L.estadoEn(90, 15, 75)).toBe('baja');
  expect(L.estadoEn(90, 15, 90)).toBe('alta');
});

test('sin marca no hay nada que decidir', () => {
  expect(L.estadoEn(undefined, 0, 10)).toBeNull();
  expect(L.siguienteFrontera(null, 0, 10)).toBeNull();
});

test('la próxima frontera depende de dónde está la reproducción', () => {
  expect(L.siguienteFrontera(90, 15, 10)).toEqual({ t: 75, hacia: 'baja' });
  expect(L.siguienteFrontera(90, 15, 80)).toEqual({ t: 90, hacia: 'alta' });
  expect(L.siguienteFrontera(90, 15, 95)).toBeNull();
  expect(L.siguienteFrontera(90, 0, 0)).toEqual({ t: 90, hacia: 'alta' });
});

test('si «antes» es más largo que lo que hay hasta la marca, baja desde el principio', () => {
  expect(L.estadoEn(5, 30, 0)).toBe('baja');
  expect(L.siguienteFrontera(5, 30, 0)).toEqual({ t: 5, hacia: 'alta' });
});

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
      if (c.eco) expect(c.sala, donde).toBeGreaterThan(0.1);
      expect(Math.abs(c.ganancia), donde).toBeLessThan(15);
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

test('el volumen en baja se suma a la compensación de la calidad', () => {
  expect(L.calidad('pared', {}, -6).ganancia).toBeCloseTo(L.calidad('pared', {}).ganancia - 6);
});

test('los ajustes viejos pasan a «Vídeo comprimido» con sus kbps, sin pisar lo ya movido', () => {
  expect(L.migrar({ calidad: '32k' })).toEqual({ calidad: 'comprimido', controles: { comprimido: { kbps: 32 } } });
  expect(L.migrar({ calidad: '128k', controles: { comprimido: { kbps: 96 } } }).controles.comprimido.kbps).toBe(96);
  expect(L.migrar({ calidad: 'pared', controles: { pared: { grosor: 9 } } }))
    .toEqual({ calidad: 'pared', controles: { pared: { grosor: 9 } } });
  expect(L.migrar({ calidad: 'inventada' }).calidad).toBe(L.CALIDAD_BASE);
});

test('una calidad desconocida cae en la de serie', () => {
  expect(L.calidad('nada').nombre).toBe(L.CALIDADES[L.CALIDAD_BASE].nombre);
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

test('escribe los tiempos como en el reproductor, con décimas', () => {
  expect(L.formatoTiempo(83.42)).toBe('1:23.4');
  expect(L.formatoTiempo(5)).toBe('0:05.0');
  expect(L.formatoTiempo(59.96)).toBe('1:00.0');
  expect(L.formatoTiempo(3723.4)).toBe('1:02:03.4');
});

test('las rampas seguidas dan su valor en cada trozo y se quedan quietas entre medias', () => {
  const tramos = [
    { t0: 0, t1: 0, v0: 5, v1: 5 },
    { t0: 1, t1: 2, v0: 5, v1: 1 },
    { t0: 3, t1: 4, v0: 1, v1: 3 },
  ];
  expect(L.valorEnTramos(tramos, 0.5)).toBe(5);
  expect(L.valorEnTramos(tramos, 1.5)).toBeCloseTo(3);
  expect(L.valorEnTramos(tramos, 2.5)).toBe(1);
  expect(L.valorEnTramos(tramos, 9)).toBe(3);
});

test('lo programado antes de un cambio nuevo se conserva recortado; lo de después se descarta', () => {
  // La tensión va de 10 a 20 s; un cambio a los 20 la respeta entera desde el instante actual.
  const tension = { t0: 10, t1: 20, v0: 8000, v1: 2000, exp: true };
  const quedan = L.tramosAntes([tension], 15, 20);
  expect(quedan).toHaveLength(1);
  expect(quedan[0].t0).toBe(15);
  expect(quedan[0].v0).toBeCloseTo(4000);
  expect(quedan[0].v1).toBe(2000);
  // Un cambio a los 18 la corta ahí, en el valor que lleva a los 18.
  const cortada = L.tramosAntes([tension], 15, 18);
  expect(cortada[0].t1).toBe(18);
  expect(cortada[0].v1).toBeCloseTo(L.valorEn(tension, 18));
  // Un cambio ya mismo lo descarta todo.
  expect(L.tramosAntes([tension], 15, 15)).toEqual([]);
  expect(L.tramosAntes([{ t0: 1, t1: 2, v0: 0, v1: 1 }], 5, 9)).toEqual([]);
});

test('la tensión no dura más que el tramo en baja', () => {
  expect(L.tensionDe(8, 0)).toBe(8);
  expect(L.tensionDe(8, 5)).toBe(5);
  expect(L.tensionDe(0, 30)).toBe(0);
});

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
  expect(ev[2].t).toBeCloseTo(16, 1);
  expect(ev[3].t).toBeCloseTo(24, 1);
});

test('una canción con bajo todo el rato no hace nada', () => {
  const ev = escuchar([[10, -12, -10], [20, -14, -11], [30, -11, -9], [40, -13, -10]]);
  expect(ev).toEqual([]);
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
