// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2026 Jorc0
// Al dar permiso para YouTube, los scripts solo entran en las páginas que se carguen después:
// recarga las pestañas de YouTube que ya estaban abiertas.
chrome.permissions.onAdded.addListener(async ({ origins = [] }) => {
  if (!origins.length) return;
  for (const t of await chrome.tabs.query({ url: origins })) chrome.tabs.reload(t.id);
});

// Hasta la 0.4 se guardaban las subidas marcadas de cada vídeo; ya no existen.
chrome.runtime.onInstalled.addListener(() => chrome.storage.local.remove('marcas'));
