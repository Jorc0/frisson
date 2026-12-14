// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2026 Jorc0
// Hace los paquetes en web-ext-artifacts/, cada uno con el manifiesto limpio de lo que su navegador no usa
// (y que las tiendas marcan como aviso o error):
//   frisson-<versión>-firefox.zip: sin background.service_worker (Firefox usa background.scripts).
//   frisson-<versión>-chromium.zip (Chrome, Edge, Brave): sin background.scripts ni browser_specific_settings.
// Con --xpi <versión de 4 cifras> hace solo el del .xpi de GitHub (lo pide publicar.mjs antes de firmarlo):
//   frisson-<versión de 4 cifras>-xpi.zip: el de Firefox con ese número y update_url, para que Firefox lo
//   actualice solo con docs/updates.json. AMO no deja repetir el número de la tienda: de ahí la cuarta cifra.
// Uso: node herramientas/empaquetar.mjs [--xpi 0.8.2.1]
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

const RAIZ = path.resolve(import.meta.dirname, '..');
const SAL = path.join(RAIZ, 'web-ext-artifacts');
const manifiesto = JSON.parse(fs.readFileSync(path.join(RAIZ, 'manifest.json'), 'utf8'));
const v = manifiesto.version;
const { values: op } = parseArgs({ options: { xpi: { type: 'string' } } });

// web-ext lee web-ext-config.mjs (lo que no entra en el paquete) de la carpeta desde la que se lanza.
const construir = (carpeta, nombre) => execFileSync(
  'npx', ['--yes', 'web-ext@8', 'build', '--source-dir', '.', '--artifacts-dir', SAL, '--filename', nombre, '--overwrite-dest'],
  { cwd: carpeta, stdio: 'inherit', shell: process.platform === 'win32' },
);

const fuera = new Set(['.git', 'node_modules', 'web-ext-artifacts', 'lanzamiento']);
const paquete = (sufijo, limpiar, nombre = `frisson-${v}-${sufijo}.zip`) => {
  const copia = path.join(SAL, sufijo);
  fs.rmSync(copia, { recursive: true, force: true });
  for (const e of fs.readdirSync(RAIZ)) if (!fuera.has(e)) fs.cpSync(path.join(RAIZ, e), path.join(copia, e), { recursive: true });
  const m = structuredClone(manifiesto);
  limpiar(m);
  fs.writeFileSync(path.join(copia, 'manifest.json'), `${JSON.stringify(m, null, 2)}\n`);
  construir(copia, nombre);
  fs.rmSync(copia, { recursive: true, force: true });
};

const firefox = m => { delete m.background.service_worker; };
if (op.xpi) {
  if (!op.xpi.startsWith(`${v}.`) || op.xpi.split('.').length !== 4) throw new Error(`--xpi ${op.xpi}: tiene que ser ${v}.<n>`);
  paquete('xpi', m => {
    firefox(m);
    m.version = op.xpi;
    m.browser_specific_settings.gecko.update_url = 'https://jorc0.github.io/frisson/updates.json';
  }, `frisson-${op.xpi}-xpi.zip`);
} else {
  paquete('firefox', firefox);
  paquete('chromium', m => { delete m.background.scripts; delete m.browser_specific_settings; });
}
