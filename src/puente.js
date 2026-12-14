// Corre en el mundo aislado de la extensión: lee y guarda en chrome.storage, se lo pasa a src/pagina.js
// y le lleva las órdenes del panel. Los datos viajan como texto JSON porque los objetos no cruzan bien entre mundos.
(function () {
  'use strict';
  let datos = null;

  const enviar = () => document.dispatchEvent(new CustomEvent('yfr:datos', { detail: JSON.stringify(datos) }));

  Promise.all([chrome.storage.sync.get('ajustes'), chrome.storage.local.get('marcas')]).then(([s, l]) => {
    datos = { ajustes: { ...YFR_AJUSTES_BASE, ...s.ajustes }, marcas: l.marcas || {} };
    enviar();
  });

  document.addEventListener('yfr:pedir', () => { if (datos) enviar(); });

  // La página marca la subida de un vídeo: { id, t }. Se relee antes de escribir por si otra pestaña marcó otra.
  document.addEventListener('yfr:marca', async e => {
    let d;
    try { d = JSON.parse(e.detail); } catch { return; }
    if (!d || typeof d.id !== 'string' || !Number.isFinite(d.t)) return;
    const { marcas = {} } = await chrome.storage.local.get('marcas');
    marcas[d.id] = Math.round(d.t * 1000) / 1000;
    await chrome.storage.local.set({ marcas });
  });

  chrome.storage.onChanged.addListener((cambios, zona) => {
    if (!datos) return;
    if (zona === 'sync' && cambios.ajustes) datos.ajustes = { ...YFR_AJUSTES_BASE, ...cambios.ajustes.newValue };
    else if (zona === 'local' && cambios.marcas) datos.marcas = cambios.marcas.newValue || {};
    else return;
    enviar();
  });

  // Órdenes del panel ('estado', 'cambiar', 'marcar', 'probar', 'mover' con 'd' en s): la página responde con cómo queda.
  let n = 0;
  const pendientes = new Map();
  document.addEventListener('yfr:respuesta', e => {
    let d;
    try { d = JSON.parse(e.detail); } catch { return; }
    const responder = d && pendientes.get(d.n);
    if (!responder) return;
    pendientes.delete(d.n);
    responder(d);
  });

  chrome.runtime.onMessage.addListener(msg => {
    if (!msg || !['estado', 'cambiar', 'marcar', 'probar', 'mover'].includes(msg.tipo)) return;
    if (msg.tipo === 'mover' && !Number.isFinite(msg.d)) return;
    const id = ++n;
    return new Promise(resolver => {
      pendientes.set(id, resolver);
      setTimeout(() => { if (pendientes.delete(id)) resolver(null); }, 2000);
      document.dispatchEvent(new CustomEvent('yfr:orden', { detail: JSON.stringify({ tipo: msg.tipo, d: msg.d, n: id }) }));
    });
  });
})();
