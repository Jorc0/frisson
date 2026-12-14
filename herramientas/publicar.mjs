// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2026 Jorc0
// Sube la versión de manifest.json a las tiendas y la deja en revisión, sin pasar por sus webs.
//   AMO (Firefox): API v5 con JWT. Claves en <secretos>/amo-frisson.env: WEB_EXT_API_KEY, WEB_EXT_API_SECRET.
//   Chrome Web Store: API v2 con OAuth. Claves en <secretos>/chrome-frisson.env: CWS_CLIENT_ID,
//     CWS_CLIENT_SECRET, CWS_REFRESH_TOKEN (lo saca herramientas/chrome-token.mjs), CWS_PUBLISHER_ID, CWS_ITEM_ID.
// <secretos> es FRISSON_SECRETOS o B:/Apps/config/secretos. Las claves nunca van al repo.
// Uso:
//   node herramientas/publicar.mjs --estado              solo mira en qué está cada tienda
//   node herramientas/publicar.mjs [--solo amo|chrome] [--notas "texto"] [--cancelar]
//                                                        empaqueta (empaquetar.mjs) y sube; --cancelar retira antes
//                                                        el envío de Chrome que esté en revisión (si no, Chrome no
//                                                        deja subir: «You may not edit or publish an item that is in
//                                                        review»); al retirarlo, sus cambios vuelven al borrador
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

const RAIZ = path.resolve(import.meta.dirname, '..');
const SECRETOS = process.env.FRISSON_SECRETOS ?? 'B:/Apps/config/secretos';
const VERSION = JSON.parse(fs.readFileSync(path.join(RAIZ, 'manifest.json'), 'utf8')).version;
const paquete = sufijo => path.join(RAIZ, 'web-ext-artifacts', `frisson-${VERSION}-${sufijo}.zip`);
const esperar = ms => new Promise(r => setTimeout(r, ms));

const { values: op } = parseArgs({
  options: { estado: { type: 'boolean' }, solo: { type: 'string' }, notas: { type: 'string' }, cancelar: { type: 'boolean' } },
});

function claves(archivo, nombres) {
  const ruta = path.join(SECRETOS, archivo);
  const env = Object.fromEntries(fs.readFileSync(ruta, 'utf8').split(/\r?\n/)
    .map(l => l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/)).filter(Boolean).map(m => [m[1], m[2]]));
  const faltan = nombres.filter(n => !env[n]);
  if (faltan.length) throw new Error(`Faltan en ${ruta}: ${faltan.join(', ')}`);
  return env;
}

async function pedir(url, opciones, quien) {
  const r = await fetch(url, opciones);
  const texto = await r.text();
  if (!r.ok) throw new Error(`${quien}: ${r.status} ${opciones?.method ?? 'GET'} ${url}\n${texto}`);
  return texto ? JSON.parse(texto) : {};
}

// --- AMO ---
const AMO = 'https://addons.mozilla.org/api/v5/addons';
const amo = claves.bind(null, 'amo-frisson.env', ['WEB_EXT_API_KEY', 'WEB_EXT_API_SECRET']);

function jwtAmo({ WEB_EXT_API_KEY: iss, WEB_EXT_API_SECRET: secreto }) {
  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const ahora = Math.floor(Date.now() / 1000);
  const cuerpo = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ iss, jti: crypto.randomUUID(), iat: ahora, exp: ahora + 60 })}`;
  return `JWT ${cuerpo}.${crypto.createHmac('sha256', secreto).update(cuerpo).digest('base64url')}`;
}
// AMO pide un JWT nuevo por petición (caduca al minuto).
const pedirAmo = (c, ruta, opciones = {}) =>
  pedir(`${AMO}${ruta}`, { ...opciones, headers: { ...opciones.headers, Authorization: jwtAmo(c) } }, 'AMO');

async function versionesAmo(c) {
  return (await pedirAmo(c, '/addon/frisson/versions/?filter=all_with_unlisted')).results;
}

async function estadoAmo() {
  for (const v of await versionesAmo(amo())) console.log(`AMO: ${v.version} ${v.channel} ${v.file.status}`);
}

async function subirAmo() {
  const c = amo();
  if ((await versionesAmo(c)).some(v => v.version === VERSION)) {
    console.log(`AMO: la ${VERSION} ya está subida; nada que hacer.`);
    return;
  }
  const form = new FormData();
  form.append('upload', new Blob([fs.readFileSync(paquete('firefox'))]), path.basename(paquete('firefox')));
  form.append('channel', 'listed');
  let subida = await pedirAmo(c, '/upload/', { method: 'POST', body: form });
  while (!subida.processed) {
    await esperar(3000);
    subida = await pedirAmo(c, `/upload/${subida.uuid}/`);
  }
  if (!subida.valid) {
    const errores = subida.validation?.messages?.filter(m => m.type === 'error').map(m => `- ${m.message}`) ?? [];
    throw new Error(`AMO rechazó el paquete:\n${errores.join('\n')}`);
  }
  const cuerpo = { upload: subida.uuid, ...(op.notas && { release_notes: { 'en-US': op.notas } }) };
  const v = await pedirAmo(c, '/addon/frisson/versions/', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo),
  });
  console.log(`AMO: ${v.version} enviada (${v.file.status}).`);
}

// --- Chrome Web Store ---
const chrome = claves.bind(null, 'chrome-frisson.env',
  ['CWS_CLIENT_ID', 'CWS_CLIENT_SECRET', 'CWS_REFRESH_TOKEN', 'CWS_PUBLISHER_ID', 'CWS_ITEM_ID']);

async function sesionChrome() {
  const c = chrome();
  const { access_token } = await pedir('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({
      client_id: c.CWS_CLIENT_ID, client_secret: c.CWS_CLIENT_SECRET,
      refresh_token: c.CWS_REFRESH_TOKEN, grant_type: 'refresh_token',
    }),
  }, 'Google OAuth');
  const item = `publishers/${c.CWS_PUBLISHER_ID}/items/${c.CWS_ITEM_ID}`;
  return (ruta, opciones = {}) => pedir(`https://chromewebstore.googleapis.com/${ruta.replace('{item}', item)}`,
    { ...opciones, headers: { ...opciones.headers, Authorization: `Bearer ${access_token}` } }, 'Chrome Web Store');
}

const revision = r => r ? `${r.state} ${r.distributionChannels?.map(d => d.crxVersion).join(', ') ?? ''}` : '—';

async function estadoChrome(pedirCws) {
  const s = await pedirCws('v2/{item}:fetchStatus');
  console.log(`Chrome: publicada ${revision(s.publishedItemRevisionStatus)}; enviada ${revision(s.submittedItemRevisionStatus)}`
    + `${s.takenDown ? '; RETIRADA' : ''}${s.warned ? '; con aviso' : ''}`);
}

async function subirChrome() {
  const pedirCws = await sesionChrome();
  if (op.cancelar) {
    await pedirCws('v2/{item}:cancelSubmission', { method: 'POST' });
    console.log('Chrome: envío en revisión retirado.');
  }
  const subida = await pedirCws('upload/v2/{item}:upload', {
    method: 'POST', headers: { 'Content-Type': 'application/zip' }, body: fs.readFileSync(paquete('chromium')),
  });
  let estado = subida.uploadState;
  while (estado === 'IN_PROGRESS') {
    await esperar(3000);
    estado = (await pedirCws('v2/{item}:fetchStatus')).lastAsyncUploadState;
  }
  if (estado !== 'SUCCEEDED') throw new Error(`Chrome: la subida acabó en ${estado}\n${JSON.stringify(subida, null, 2)}`);
  const p = await pedirCws('v2/{item}:publish', { method: 'POST' });
  console.log(`Chrome: ${VERSION} enviada (${p.state}).`);
  if (p.warningInfo) console.log(JSON.stringify(p.warningInfo, null, 2));
}

// --- ---
// Errores como mensaje y código 1, sin volcar la pila: lanzar con peticiones abiertas además tumba Node 24 en Windows.
try {
  if (op.solo && !['amo', 'chrome'].includes(op.solo)) throw new Error(`--solo amo|chrome, no «${op.solo}»`);
  const tiendas = op.solo ? [op.solo] : ['amo', 'chrome'];
  if (op.estado) {
    if (tiendas.includes('amo')) await estadoAmo();
    if (tiendas.includes('chrome')) await estadoChrome(await sesionChrome());
  } else {
    // Antes de empaquetar y subir nada: que no falte ninguna clave (si no, AMO quedaría subida y Chrome no).
    for (const t of tiendas) (t === 'amo' ? amo : chrome)();
    execFileSync(process.execPath, [path.join(RAIZ, 'herramientas', 'empaquetar.mjs')], { stdio: 'inherit' });
    if (tiendas.includes('amo')) await subirAmo();
    if (tiendas.includes('chrome')) await subirChrome();
  }
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
