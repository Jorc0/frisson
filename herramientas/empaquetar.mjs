// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2026 Jorc0
// Hace los dos paquetes en web-ext-artifacts/: frisson-<versión>-firefox.zip (el manifiesto tal cual) y
// frisson-<versión>-chromium.zip (Chrome, Edge, Brave), sin lo que Chromium marca como error: background.scripts
// (Firefox lo necesita; Chromium usa service_worker) y browser_specific_settings (solo de Firefox).
// Uso: node herramientas/empaquetar.mjs
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const RAIZ = path.resolve(import.meta.dirname, '..');
const SAL = path.join(RAIZ, 'web-ext-artifacts');
const manifiesto = JSON.parse(fs.readFileSync(path.join(RAIZ, 'manifest.json'), 'utf8'));
const v = manifiesto.version;

// web-ext lee web-ext-config.mjs (lo que no entra en el paquete) de la carpeta desde la que se lanza.
const construir = (carpeta, nombre) => execFileSync(
  'npx', ['--yes', 'web-ext@8', 'build', '--source-dir', '.', '--artifacts-dir', SAL, '--filename', nombre, '--overwrite-dest'],
  { cwd: carpeta, stdio: 'inherit', shell: process.platform === 'win32' },
);

construir(RAIZ, `frisson-${v}-firefox.zip`);

const copia = path.join(SAL, 'chromium');
fs.rmSync(copia, { recursive: true, force: true });
const fuera = new Set(['.git', 'node_modules', 'web-ext-artifacts', 'lanzamiento']);
for (const e of fs.readdirSync(RAIZ)) if (!fuera.has(e)) fs.cpSync(path.join(RAIZ, e), path.join(copia, e), { recursive: true });
delete manifiesto.background.scripts;
delete manifiesto.browser_specific_settings;
fs.writeFileSync(path.join(copia, 'manifest.json'), `${JSON.stringify(manifiesto, null, 2)}\n`);
construir(copia, `frisson-${v}-chromium.zip`);
fs.rmSync(copia, { recursive: true, force: true });
