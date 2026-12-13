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
  expect(L.curvaForma(L.calidad('64k'))).toBeNull();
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
