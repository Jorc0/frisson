// Al dar permiso para YouTube, los scripts solo entran en las páginas que se carguen después:
// recarga las pestañas de YouTube que ya estaban abiertas.
chrome.permissions.onAdded.addListener(async ({ origins = [] }) => {
  if (!origins.length) return;
  for (const t of await chrome.tabs.query({ url: origins })) chrome.tabs.reload(t.id);
});
