// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2026 Jorc0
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
  if (reason !== 'update' || !previousVersion) return;
  const { novedadesDesde } = await chrome.storage.local.get('novedadesDesde');
  if (!novedadesDesde) chrome.storage.local.set({ novedadesDesde: previousVersion });
});
