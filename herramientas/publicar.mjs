// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2026 Jorc0
// Sube la versión de manifest.json a las tiendas y la deja en revisión, sin pasar por sus webs, y saca su release
// en GitHub con el .xpi firmado.
//   AMO (Firefox): API v5 con JWT. Claves en <secretos>/amo-frisson.env: WEB_EXT_API_KEY, WEB_EXT_API_SECRET.
//   Chrome Web Store: API v2 con OAuth. Claves en <secretos>/chrome-frisson.env: CWS_CLIENT_ID,
//     CWS_CLIENT_SECRET, CWS_REFRESH_TOKEN (lo saca herramientas/chrome-token.mjs), CWS_PUBLISHER_ID, CWS_ITEM_ID.
//   GitHub: el .xpi lo firma AMO en el canal sin publicar (con las claves de AMO); la release lleva los dos zips
//     y el .xpi, y docs/updates.json (GitHub Pages) le dice a Firefox cuál es el último. El token de GitHub
//     es el de git (git credential fill).
// <secretos> es FRISSON_SECRETOS o B:/Apps/config/secretos. Las claves nunca van al repo.
// Uso:
//   node herramientas/publicar.mjs --estado              solo mira en qué está cada tienda
//   node herramientas/publicar.mjs [--solo amo|chrome|github] [--notas "texto"] [--cancelar]
//                                                        empaqueta (empaquetar.mjs) y sube; --cancelar retira antes
//                                                        el envío de Chrome que esté en revisión (si no, Chrome no
//                                                        deja subir: «You may not edit or publish an item that is in
//                                                        review»); al retirarlo, sus cambios vuelven al borrador.
//                                                        Con github, HEAD tiene que estar ya en GitHub (la etiqueta
//                                                        v<versión> sale de él), y después hay que subir
//                                                        docs/updates.json (commit y push)
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

const RAIZ = path.resolve(import.meta.dirname, '..');
const SECRETOS = process.env.FRISSON_SECRETOS ?? 'B:/Apps/config/secretos';
const MANIFIESTO = JSON.parse(fs.readFileSync(path.join(RAIZ, 'manifest.json'), 'utf8'));
const VERSION = MANIFIESTO.version;
const ARTEFACTOS = path.join(RAIZ, 'web-ext-artifacts');
const paquete = sufijo => path.join(ARTEFACTOS, `frisson-${VERSION}-${sufijo}.zip`);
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

// Sube un paquete al canal listed (la tienda) o unlisted (solo firmado, para el .xpi de GitHub).
async function enviarAmo(c, archivo, canal) {
  const form = new FormData();
  form.append('upload', new Blob([fs.readFileSync(archivo)]), path.basename(archivo));
  form.append('channel', canal);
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
  return pedirAmo(c, '/addon/frisson/versions/', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo),
  });
}

async function subirAmo() {
  const c = amo();
  if ((await versionesAmo(c)).some(v => v.version === VERSION)) {
    console.log(`AMO: la ${VERSION} ya está subida; nada que hacer.`);
    return;
  }
  const v = await enviarAmo(c, paquete('firefox'), 'listed');
  console.log(`AMO: ${v.version} enviada (${v.file.status}).`);
}

// El .xpi de GitHub: la versión con una cuarta cifra (AMO no deja repetir un número, ni entre canales ni de una
// versión borrada) y update_url. Si ya hay una de esta versión subida, se usa esa: volver a lanzarlo no gasta números.
const XPI = path.join(ARTEFACTOS, `frisson-${VERSION}-firefox.xpi`);
async function firmarXpi() {
  const c = amo();
  const mias = (await versionesAmo(c)).filter(x => x.channel === 'unlisted' && x.version.startsWith(`${VERSION}.`));
  let v = mias.find(x => x.file.status !== 'disabled');
  if (!v) {
    const numero = `${VERSION}.${1 + Math.max(0, ...mias.map(x => Number(x.version.split('.')[3])))}`;
    execFileSync(process.execPath, [path.join(RAIZ, 'herramientas', 'empaquetar.mjs'), '--xpi', numero], { stdio: 'inherit' });
    v = await enviarAmo(c, path.join(ARTEFACTOS, `frisson-${numero}-xpi.zip`), 'unlisted');
    console.log(`AMO: ${v.version} enviada para firmar (sin publicar).`);
  }
  // Sin publicar no la revisa nadie a mano: la firma tarda unos minutos.
  while (v.file.status !== 'public') {
    if (v.file.status === 'disabled') throw new Error(`AMO no firmó la ${v.version}: ${v.edit_url ?? ''}`);
    await esperar(10000);
    v = await pedirAmo(c, `/addon/frisson/versions/${v.id}/`);
  }
  const r = await fetch(v.file.url, { headers: { Authorization: jwtAmo(c) } });
  if (!r.ok) throw new Error(`AMO: ${r.status} al bajar el .xpi firmado (${v.file.url})`);
  fs.writeFileSync(XPI, Buffer.from(await r.arrayBuffer()));
  console.log(`AMO: ${v.version} firmada → ${path.relative(RAIZ, XPI)}`);
  return v.version;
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

// --- GitHub ---
const REPO = 'Jorc0/frisson';
function tokenGithub() {
  const salida = execFileSync('git', ['credential', 'fill'], { input: 'protocol=https\nhost=github.com\n\n', encoding: 'utf8' });
  const token = salida.match(/^password=(.+)$/m)?.[1];
  if (!token) throw new Error('git credential fill no da ninguna clave de github.com');
  return token;
}
const pedirGithub = (token, url, opciones = {}) => pedir(url.startsWith('https:') ? url : `https://api.github.com/repos/${REPO}${url}`, {
  ...opciones, headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, ...opciones.headers },
}, 'GitHub');

// El texto de la release: lo de esta versión en CHANGELOG.md y qué archivo bajar.
function notasGithub() {
  const cambios = fs.readFileSync(path.join(RAIZ, 'CHANGELOG.md'), 'utf8').split(/^## /m)
    .find(s => s.startsWith(`${VERSION}\n`))?.slice(VERSION.length).trim();
  if (!cambios) throw new Error(`CHANGELOG.md no tiene la sección ## ${VERSION}`);
  const f = s => `\`frisson-${VERSION}-${s}\``;
  return `${cambios}

**Which file?** ${f('firefox.xpi')} for Firefox, Zen, LibreWolf, Floorp: open it with the browser (or drag it onto a window). Mozilla signs it and it keeps itself up to date. ${f('chromium.zip')} for Chrome, Edge, Brave (unzip, \`chrome://extensions\` → Developer mode → Load unpacked); this copy doesn't update itself, the panel tells you when there's a new version. ${f('firefox.zip')} is the package sent to addons.mozilla.org, for \`about:debugging\` → Load Temporary Add-on.

[Watch the demo with sound](https://jorc0.github.io/frisson/images/demo.mp4) · [Tell us how it went](https://github.com/${REPO}/issues/new?template=feedback.yml)

Full list in the [changelog](https://github.com/${REPO}/blob/master/CHANGELOG.md#${VERSION.replaceAll('.', '')}).`;
}

async function subirGithub() {
  const numeroXpi = await firmarXpi();
  const token = tokenGithub();
  const etiqueta = `v${VERSION}`;
  const hay = await fetch(`https://api.github.com/repos/${REPO}/releases/tags/${etiqueta}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!hay.ok && hay.status !== 404) throw new Error(`GitHub: ${hay.status} al buscar la release ${etiqueta}\n${await hay.text()}`);
  let release = hay.ok ? await hay.json() : null;
  if (!release) {
    const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: RAIZ, encoding: 'utf8' }).trim();
    release = await pedirGithub(token, '/releases', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tag_name: etiqueta, target_commitish: commit, name: `Frisson ${VERSION}`, body: notasGithub() }),
    });
    console.log(`GitHub: release ${etiqueta} creada en ${commit.slice(0, 7)}.`);
  }
  for (const [archivo, tipo] of [[paquete('firefox'), 'application/zip'], [paquete('chromium'), 'application/zip'], [XPI, 'application/x-xpinstall']]) {
    const nombre = path.basename(archivo);
    if (release.assets.some(a => a.name === nombre)) continue;
    await pedirGithub(token, `https://uploads.github.com/repos/${REPO}/releases/${release.id}/assets?name=${encodeURIComponent(nombre)}`, {
      method: 'POST', headers: { 'Content-Type': tipo }, body: fs.readFileSync(archivo),
    });
    console.log(`GitHub: ${nombre} subido.`);
  }
  // Firefox mira esta lista (update_url del .xpi) y baja el .xpi de la release.
  const hash = crypto.createHash('sha256').update(fs.readFileSync(XPI)).digest('hex');
  const updates = { addons: { [MANIFIESTO.browser_specific_settings.gecko.id]: { updates: [{
    version: numeroXpi,
    update_link: `https://github.com/${REPO}/releases/download/${etiqueta}/${path.basename(XPI)}`,
    update_hash: `sha256:${hash}`,
  }] } } };
  fs.writeFileSync(path.join(RAIZ, 'docs', 'updates.json'), `${JSON.stringify(updates, null, 2)}\n`);
  console.log(`GitHub: ${release.html_url}\nFalta subir docs/updates.json (commit y push) para que los .xpi ya instalados se actualicen.`);
}

// --- ---
// Errores como mensaje y código 1, sin volcar la pila: lanzar con peticiones abiertas además tumba Node 24 en Windows.
try {
  const TODAS = ['amo', 'chrome', 'github'];
  if (op.solo && !TODAS.includes(op.solo)) throw new Error(`--solo ${TODAS.join('|')}, no «${op.solo}»`);
  const tiendas = op.solo ? [op.solo] : TODAS;
  if (op.estado) {
    // Las versiones sin publicar de AMO (las del .xpi) salen con las de la tienda.
    if (tiendas.includes('amo') || tiendas.includes('github')) await estadoAmo();
    if (tiendas.includes('chrome')) await estadoChrome(await sesionChrome());
  } else {
    // Antes de empaquetar y subir nada: que no falte ninguna clave (si no, AMO quedaría subida y Chrome no).
    for (const t of tiendas) (t === 'chrome' ? chrome : t === 'github' ? tokenGithub : amo)();
    if (tiendas.includes('github')) amo();
    execFileSync(process.execPath, [path.join(RAIZ, 'herramientas', 'empaquetar.mjs')], { stdio: 'inherit' });
    if (tiendas.includes('amo')) await subirAmo();
    if (tiendas.includes('chrome')) await subirChrome();
    if (tiendas.includes('github')) await subirGithub();
  }
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
