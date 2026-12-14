const L = YFR_logica;
const form = document.getElementById('ajustes');
const selCalidad = document.getElementById('calidad');
const desc = document.getElementById('desc');
const cajaControles = document.getElementById('controles');
const salidaDuracion = document.getElementById('duracion-txt');
const salidaVolumen = document.getElementById('volumen-txt');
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

// Abierto con el botón de la página: va en un marco encima de YouTube, y se cierra con la × o Esc.
const incrustado = new URLSearchParams(location.search).has('incrustado');
if (incrustado) {
  document.body.classList.add('incrustado');
  const cerrar = () => parent.postMessage('yfr:cerrar', '*');
  const btnCerrar = document.getElementById('cerrar');
  btnCerrar.hidden = false;
  btnCerrar.addEventListener('click', cerrar);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') cerrar(); });
}

let actual = null; // los ajustes tal como se guardan (con los controles de cada calidad)

function pintarDetalles() {
  desc.textContent = (L.CALIDADES[selCalidad.value] || {}).desc || '';
  salidaDuracion.textContent = `${Number(form.elements.duracion.value).toFixed(1)} s`;
  form.elements.duracion.disabled = form.elements.transicion.value === 'corte';
  const vol = Number(form.elements.volumenBaja.value);
  salidaVolumen.textContent = vol === 0 ? 'igual' : `${vol > 0 ? '+' : '−'}${Math.abs(vol)} dB`;
}

// Los deslizadores de la calidad elegida. No llevan 'name': se guardan en actual.controles[calidad].
function pintarControles() {
  const clave = selCalidad.value;
  const valores = L.valoresDe(clave, actual.controles[clave]);
  cajaControles.replaceChildren();
  const span = (texto, clase) => {
    const s = document.createElement('span');
    s.textContent = texto;
    if (clase) s.className = clase;
    return s;
  };
  for (const k of L.CALIDADES[clave].controles) {
    const salida = document.createElement('output');
    salida.textContent = k.texto(valores[k.clave]);
    const cab = document.createElement('div');
    cab.className = 'cab';
    cab.append(span(k.nombre), salida);
    const r = Object.assign(document.createElement('input'), { type: 'range', min: k.min, max: k.max, step: k.paso });
    r.value = valores[k.clave];
    r.dataset.control = k.clave;
    r.setAttribute('aria-label', k.nombre);
    r.addEventListener('input', () => { salida.textContent = k.texto(Number(r.value)); });
    const extremos = document.createElement('div');
    extremos.className = 'extremos';
    extremos.append(span(k.izq), span(k.der));
    const fila = document.createElement('div');
    fila.className = 'control';
    fila.append(cab, r, extremos);
    cajaControles.append(fila);
  }
  const serie = Object.assign(document.createElement('button'), { type: 'button', className: 'serie', textContent: 'Valores de serie' });
  serie.addEventListener('click', () => {
    delete actual.controles[clave];
    pintarControles();
    guardar();
  });
  serie.disabled = !actual.controles[clave];
  cajaControles.append(serie);
}

// Al arrastrar un deslizador llegan muchos cambios seguidos: se guardan como mucho cada 80 ms
// (la página los aplica al momento, así se oye mientras se arrastra).
let guardando = 0;
function guardar() {
  if (guardando) return;
  guardando = setTimeout(() => {
    guardando = 0;
    chrome.storage.sync.set({ ajustes: actual });
  }, 80);
}

chrome.storage.sync.get('ajustes').then(({ ajustes }) => {
  actual = L.migrar({ ...YFR_AJUSTES_BASE, ...ajustes });
  for (const el of form.elements) {
    if (!el.name) continue;
    if (el.type === 'checkbox') el.checked = !!actual[el.name];
    else if (el.type === 'radio') el.checked = actual[el.name] === el.value;
    else el.value = String(actual[el.name]);
  }
  pintarDetalles();
  pintarControles();
});

form.addEventListener('input', ev => {
  if (!actual) return;
  const e = form.elements;
  const control = ev.target.dataset && ev.target.dataset.control;
  if (control) {
    actual.controles[e.calidad.value] = { ...actual.controles[e.calidad.value], [control]: Number(ev.target.value) };
    cajaControles.querySelector('.serie').disabled = false;
  } else {
    Object.assign(actual, {
      activado: e.activado.checked,
      calidad: e.calidad.value,
      transicion: e.transicion.value,
      duracion: Number(e.duracion.value),
      volumenBaja: Number(e.volumenBaja.value),
      antes: Number(e.antes.value),
      tension: Number(e.tension.value),
      automatico: e.automatico.checked,
      empezarEnBaja: e.empezarEnBaja.checked,
      avisos: e.avisos.checked,
      boton: e.boton.checked,
    });
    if (ev.target === selCalidad) pintarControles();
  }
  pintarDetalles();
  guardar();
});

// ── Lo que pasa en la pestaña de YouTube ─────────────────────────────────────────────────────────

let pestana = null;
let ultimo = null;
let marcaPintada; // para no rehacer los botones de la marca cada segundo (se perdería el clic)

let pedidos = 0;

// En la página, el panel va en un marco y habla con ella por su ventana; en la barra, con la pestaña de delante.
function enviarOrden(msg) {
  if (incrustado) {
    return new Promise(resolver => {
      const n = ++pedidos;
      const terminar = r => { removeEventListener('message', alResponder); resolver(r); };
      const alResponder = e => { if (e.source === parent && e.data && e.data.yfr === 'respuesta' && e.data.n === n) terminar(e.data.r); };
      addEventListener('message', alResponder);
      parent.postMessage({ yfr: 'orden', n, msg }, '*');
      setTimeout(() => terminar(null), 2500);
    });
  }
  return (async () => {
    if (pestana == null) {
      const [t] = await chrome.tabs.query({ active: true, currentWindow: true });
      pestana = t ? t.id : -1;
    }
    return chrome.tabs.sendMessage(pestana, msg);
  })();
}

async function orden(tipo, extra) {
  let r = null;
  try { r = await enviarOrden({ tipo, ...extra }); } catch { /* no es YouTube */ }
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
