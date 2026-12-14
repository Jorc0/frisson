const L = YFR_logica;
const form = document.getElementById('ajustes');
const selCalidad = document.getElementById('calidad');
const desc = document.getElementById('desc');
const salidaDuracion = document.getElementById('duracion-txt');
const txtEstado = document.getElementById('estado');
const txtMarca = document.getElementById('marca');
const btnCambiar = document.getElementById('cambiar');
const btnMarcar = document.getElementById('marcar');
const secPermiso = document.getElementById('permiso');
const ORIGENES = chrome.runtime.getManifest().host_permissions;

// Firefox no da en la instalación el permiso de entrar en las webs a una extensión MV3: sin él,
// los scripts no se cargan en YouTube.
async function mirarPermiso() {
  secPermiso.hidden = await chrome.permissions.contains({ origins: ORIGENES });
}
// request() tiene que salir directamente del clic: nada de await antes.
document.getElementById('permitir').addEventListener('click', () => {
  chrome.permissions.request({ origins: ORIGENES }).then(mirarPermiso);
});
mirarPermiso();

for (const [clave, c] of Object.entries(L.CALIDADES)) selCalidad.add(new Option(c.nombre, clave));

function pintarDetalles() {
  desc.textContent = (L.CALIDADES[selCalidad.value] || {}).desc || '';
  salidaDuracion.textContent = `${Number(form.elements.duracion.value).toFixed(1)} s`;
  form.elements.duracion.disabled = form.elements.transicion.value === 'corte';
}

chrome.storage.sync.get('ajustes').then(({ ajustes }) => {
  const a = { ...YFR_AJUSTES_BASE, ...ajustes };
  for (const el of form.elements) {
    if (el.type === 'checkbox') el.checked = !!a[el.name];
    else if (el.type === 'radio') el.checked = a[el.name] === el.value;
    else if (el.name) el.value = String(a[el.name]);
  }
  pintarDetalles();
});

form.addEventListener('input', () => {
  const e = form.elements;
  const ajustes = {
    activado: e.activado.checked,
    calidad: e.calidad.value,
    transicion: e.transicion.value,
    duracion: Number(e.duracion.value),
    antes: Number(e.antes.value),
    tension: Number(e.tension.value),
    automatico: e.automatico.checked,
    empezarEnBaja: e.empezarEnBaja.checked,
    avisos: e.avisos.checked,
  };
  pintarDetalles();
  chrome.storage.sync.set({ ajustes });
});

// ── Lo que pasa en la pestaña de YouTube ─────────────────────────────────────────────────────────

let pestana = null;
let ultimo = null;
let marcaPintada; // para no rehacer los botones de la marca cada segundo (se perdería el clic)

async function orden(tipo, extra) {
  if (pestana == null) {
    const [t] = await chrome.tabs.query({ active: true, currentWindow: true });
    pestana = t ? t.id : -1;
  }
  let r = null;
  try { r = await chrome.tabs.sendMessage(pestana, { tipo, ...extra }); } catch { /* no es YouTube */ }
  pintarEstado(r);
}

function pintarEstado(r) {
  ultimo = r;
  const hay = !!(r && r.video);
  btnCambiar.disabled = !hay;
  btnMarcar.disabled = !hay || !r.id;
  if (!r) txtEstado.textContent = 'Abre un vídeo de YouTube.';
  else if (!r.video) txtEstado.textContent = 'No hay ningún vídeo en esta página.';
  else if (r.rechazado) txtEstado.textContent = 'Otra extensión usa el audio de este vídeo.';
  else txtEstado.textContent = (r.estado === 'baja'
    ? `Ahora: calidad baja (${L.calidad(form.elements.calidad.value).nombre})`
    : 'Ahora: calidad original') + (r.escuchando ? ' · escuchando la música' : '');
  if (r && r.video && form.elements.automatico.checked && !r.musica) {
    txtEstado.textContent += ' · el automático solo actúa en vídeos de música';
  }

  const clave = hay && r.id ? `${r.id}:${r.marca}` : '';
  if (clave === marcaPintada) return;
  marcaPintada = clave;
  txtMarca.replaceChildren();
  if (!clave) return;
  if (r.marca == null) {
    txtMarca.textContent = 'Este vídeo no tiene subida marcada.';
    return;
  }
  const boton = (texto, titulo, alClic) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = texto;
    if (titulo) b.title = titulo;
    b.addEventListener('click', alClic);
    return b;
  };
  const linea = document.createElement('div');
  linea.append(`Subida en ${L.formatoTiempo(r.marca)}`);
  linea.append(boton('Quitar', '', quitarMarca));
  const afinar = document.createElement('div');
  afinar.className = 'afinar';
  for (const d of [-0.5, -0.1, 0.1, 0.5]) {
    const txt = `${d > 0 ? '+' : '−'}${String(Math.abs(d)).replace('.', ',')}`;
    afinar.append(boton(txt, d < 0 ? `Mover la subida ${Math.abs(d)} s antes` : `Mover la subida ${d} s después`,
      () => orden('mover', { d })));
  }
  afinar.append(boton('▶ Probar', 'Saltar a unos segundos antes de la subida y reproducir', () => orden('probar')));
  txtMarca.append(linea, afinar);
}

async function quitarMarca() {
  if (!ultimo || !ultimo.id) return;
  const { marcas = {} } = await chrome.storage.local.get('marcas');
  delete marcas[ultimo.id];
  await chrome.storage.local.set({ marcas });
  marcaPintada = undefined;
  orden('estado');
}

btnCambiar.addEventListener('click', () => orden('cambiar'));
btnMarcar.addEventListener('click', () => orden('marcar'));
orden('estado');
setInterval(() => orden('estado'), 1000);
