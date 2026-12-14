// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2026 Jorc0
// En Chromium el fondo es un service worker de un solo archivo; en Firefox, manifest.json ya carga logica.js antes.
if (!globalThis.YFR_logica) importScripts('logica.js');
const VERSION = chrome.runtime.getManifest().version;

// Al dar permiso para YouTube, los scripts solo entran en las páginas que se carguen después:
// recarga las pestañas de YouTube que ya estaban abiertas.
chrome.permissions.onAdded.addListener(async ({ origins = [] }) => {
  if (!origins.length) return;
  for (const t of await chrome.tabs.query({ url: origins })) chrome.tabs.reload(t.id);
});

// Hasta la 0.4 se guardaban las subidas marcadas de cada vídeo; ya no existen.
// Tras actualizar, se apunta desde qué versión se venía (la más vieja, si se actualiza varias veces sin mirar):
// el panel avisa de las novedades hasta que se miran (popup/nucleo.js).
chrome.runtime.onInstalled.addListener(async ({ reason, previousVersion }) => {
  chrome.storage.local.remove('marcas');
  mirarVersion();
  if (reason !== 'update' || !previousVersion) return;
  const { novedadesDesde } = await chrome.storage.local.get('novedadesDesde');
  if (!novedadesDesde) chrome.storage.local.set({ novedadesDesde: previousVersion });
});

// ── Copias que no se actualizan solas ────────────────────────────────────────────────────────────
// Las de las tiendas y el .xpi de GitHub las actualiza el navegador. Un zip descomprimido en Chrome o un
// complemento temporal en Firefox (installType «development») no: una vez al día se pregunta a GitHub por la
// última versión publicada y, si es más nueva, el icono lleva una flecha y el panel una pastilla para descargarla.
const ULTIMA = 'https://api.github.com/repos/Jorc0/frisson/releases/latest';
const DIA = 24 * 3600e3;
async function mirarVersion() {
  // Firefox para Android no tiene chrome.management (ni zips descomprimidos).
  if ((await chrome.management?.getSelf())?.installType !== 'development') return null;
  let { ultimaVersion: ultima } = await chrome.storage.local.get('ultimaVersion');
  if (!ultima || Date.now() - ultima.cuando > DIA) {
    // Sin red o con GitHub caído se queda la de antes, y se vuelve a mirar la próxima vez.
    const r = await fetch(ULTIMA, { headers: { Accept: 'application/vnd.github+json' } }).catch(() => null);
    if (r?.ok) {
      const { tag_name: tag, html_url: url } = await r.json();
      ultima = { v: tag.replace(/^v/, ''), url, cuando: Date.now() };
      chrome.storage.local.set({ ultimaVersion: ultima });
    }
  }
  const nueva = ultima && YFR_logica.comparar(ultima.v, VERSION) > 0 ? { v: ultima.v, url: ultima.url } : null;
  chrome.action.setBadgeText({ text: nueva ? '↑' : '' });
  return nueva;
}
chrome.runtime.onStartup.addListener(mirarVersion);
// El panel pregunta al abrirse.
chrome.runtime.onMessage.addListener((msg, _, responder) => {
  if (msg !== 'yfr:version') return;
  mirarVersion().then(responder);
  return true;
});
