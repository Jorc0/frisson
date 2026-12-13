// Corre en el mundo de la página (YouTube): mete el audio del <video> en Web Audio con dos caminos,
// el original ("seco") y el degradado ("mojado"), y pasa de uno a otro con rampas en el reloj del audio,
// sin cortar la reproducción. Los ajustes y las marcas llegan del puente (src/puente.js) como texto JSON.
(function () {
  'use strict';
  if (window.__yfr) return;
  window.__yfr = true;

  const L = window.YFR_logica;
  const ESTABLE = { alta: { seco: 1, mojado: 0 }, baja: { seco: 0, mojado: 1 } };
  const ANTELACION = 1.5; // s: los cambios de una marca se programan en el reloj del audio con este margen
  const CORTE = 0.01; // s: hasta el corte seco lleva una rampa mínima para que no chasquee
  const AJUSTE = { modo: 'fundido', dur: 0.08 }; // poner en su sitio tras un salto en el vídeo
  const EVENTOS = ['play', 'playing', 'pause', 'waiting', 'seeking', 'seeked', 'timeupdate', 'ratechange', 'emptied'];

  let ajustes = null; // llega del puente; hasta entonces no se hace nada
  let marcas = {};
  let calidadAplicada = null;

  let ctx = null;
  const grafos = new WeakMap(); // <video> → su grafo (createMediaElementSource solo se puede una vez)
  const rechazados = new WeakSet(); // vídeos cuyo audio ya tiene otra extensión
  let grafo = null;
  let enganchando = null;
  let esperandoGesto = false;

  let video = null;
  let idVideo;
  let estado = 'alta'; // lo que suena, o hacia lo que va
  let programada = null; // cambio de una marca ya puesto en el reloj del audio: { tCtx, hacia }
  let forzado = false; // cambio a mano: la marca no lo corrige hasta el próximo salto o frontera
  let inicioPendiente = false; // «empezar en baja» en cuanto se pueda

  document.addEventListener('yfr:datos', e => {
    let d;
    try { d = JSON.parse(e.detail); } catch { return; }
    if (!d || !d.ajustes) return;
    ajustes = d.ajustes;
    marcas = d.marcas || {};
    if (grafo && calidadAplicada !== ajustes.calidad) aplicarCalidad(grafo);
    planificar();
  });
  document.dispatchEvent(new CustomEvent('yfr:pedir'));

  document.addEventListener('yfr:orden', async e => {
    let o;
    try { o = JSON.parse(e.detail); } catch { return; }
    if (o.tipo === 'cambiar') await alternar();
    else if (o.tipo === 'marcar') await marcar();
    responder(o.n);
  });

  // ── El vídeo ────────────────────────────────────────────────────────────────────────────────────

  document.addEventListener('play', e => { if (e.target instanceof HTMLVideoElement) elegir(e.target); }, true);
  document.addEventListener('yt-navigate-finish', () => planificar());

  function elegirSiFalta() {
    if (video && video.isConnected) return;
    const v = document.querySelector('#movie_player video, ytmusic-player video, video');
    if (v) elegir(v);
  }

  function elegir(v) {
    if (v === video) return;
    if (video) {
      for (const ev of EVENTOS) video.removeEventListener(ev, alEvento);
      cancelarProgramada();
      if (grafo && estado === 'baja') cambiar('alta', { modo: 'corte' });
    }
    video = v;
    grafo = grafos.get(v) || null;
    estado = 'alta';
    forzado = false;
    for (const ev of EVENTOS) v.addEventListener(ev, alEvento);
    planificar();
  }

  function alEvento(e) {
    if (e.type === 'seeking') forzado = false;
    planificar();
  }

  const idActual = () => L.idDeUrl(location.href);

  // Un vídeo servido desde otro dominio sin permiso (CORS) llega a Web Audio como silencio: no se engancha.
  // YouTube normalmente usa MediaSource (blob:), que sí se puede.
  function ajeno(v) {
    const src = v.currentSrc;
    if (!src || src.startsWith('blob:')) return false;
    try { return new URL(src, location.href).origin !== location.origin; } catch { return true; }
  }

  // ── Web Audio ───────────────────────────────────────────────────────────────────────────────────

  // Mete el vídeo en el grafo. Solo cuando el AudioContext ya suena: si el navegador lo deja parado
  // (sin gesto del usuario), el vídeo se quedaría mudo, así que se espera al siguiente clic o tecla.
  // 'gesto': la llamada viene de una tecla o un clic del usuario, que es cuando el navegador deja arrancarlo.
  function enganchar(gesto = false) {
    if (grafo) return Promise.resolve(true);
    if (!video || rechazados.has(video) || ajeno(video) || (esperandoGesto && !gesto)) return Promise.resolve(false);
    if (!enganchando) enganchando = intentarEnganchar().finally(() => { enganchando = null; });
    return enganchando;
  }

  async function intentarEnganchar() {
    if (!ctx) ctx = new AudioContext();
    if (ctx.state !== 'running') {
      await Promise.race([ctx.resume().catch(() => {}), new Promise(r => setTimeout(r, 500))]);
    }
    if (ctx.state !== 'running') {
      esperarGesto();
      return false;
    }
    const v = video;
    if (!v || grafo) return !!grafo;
    let fuente;
    try {
      fuente = ctx.createMediaElementSource(v);
    } catch {
      rechazados.add(v);
      avisar('Otra extensión ya usa el audio de este vídeo (¿el volumen extra de Enhancer for YouTube?)', true);
      return false;
    }
    const g = construir(fuente);
    grafos.set(v, g);
    if (v === video) grafo = g;
    return v === video;
  }

  function esperarGesto() {
    if (esperandoGesto) return;
    esperandoGesto = true;
    const listo = () => {
      esperandoGesto = false;
      window.removeEventListener('pointerdown', listo, true);
      window.removeEventListener('keydown', listo, true);
      planificar();
    };
    window.addEventListener('pointerdown', listo, true);
    window.addEventListener('keydown', listo, true);
  }

  // seco: fuente → altavoces. mojado: fuente → graves → agudos (dos filtros = corte más brusco)
  // → mono → escalones/saturación → compensación → altavoces.
  function construir(fuente) {
    const filtro = (tipo, q) => {
      const f = ctx.createBiquadFilter();
      f.type = tipo;
      f.Q.value = q;
      return f;
    };
    const g = {
      hp: filtro('highpass', Math.SQRT1_2),
      lp1: filtro('lowpass', 0.541), // Butterworth de 4.º orden en dos etapas
      lp2: filtro('lowpass', 1.307),
      mono: ctx.createGain(),
      forma: ctx.createWaveShaper(),
      compensa: ctx.createGain(),
      seco: ctx.createGain(),
      mojado: ctx.createGain(),
      rampas: new Map(),
    };
    g.params = { seco: g.seco.gain, mojado: g.mojado.gain, lp1: g.lp1.frequency, lp2: g.lp2.frequency, hp: g.hp.frequency };
    g.mono.channelInterpretation = 'speakers';
    fuente.connect(g.seco).connect(ctx.destination);
    fuente.connect(g.hp).connect(g.lp1).connect(g.lp2).connect(g.mono).connect(g.forma)
      .connect(g.compensa).connect(g.mojado).connect(ctx.destination);
    const t = ctx.currentTime;
    mover(g, 'seco', 1, t, 0);
    mover(g, 'mojado', 0, t, 0);
    aplicarCalidad(g);
    return g;
  }

  function aplicarCalidad(g) {
    const c = L.calidad(ajustes.calidad);
    const t = ctx.currentTime;
    mover(g, 'lp1', c.lp || L.abiertoLp(ctx.sampleRate), t, 0.05, { exp: true });
    mover(g, 'lp2', c.lp || L.abiertoLp(ctx.sampleRate), t, 0.05, { exp: true });
    mover(g, 'hp', c.hp || L.ABIERTO_HP, t, 0.05, { exp: true });
    g.mono.channelCount = c.mono ? 1 : 2;
    g.mono.channelCountMode = c.mono ? 'explicit' : 'max';
    g.forma.curve = L.curvaForma(c);
    g.compensa.gain.value = 10 ** (c.ganancia / 20);
    calidadAplicada = ajustes.calidad;
  }

  // Lleva un parámetro a 'hacia' entre t0 y t0+dur. Se apunta cada rampa para saber su valor en cualquier
  // instante (Firefox no tiene cancelAndHoldAtTime): así un cambio a mitad de otro sale de donde iba, sin saltos;
  // hasta t0 el parámetro se queda quieto en ese valor. 'desde' fuerza el valor de salida (solo cuando ese
  // camino no se oye).
  function mover(g, nombre, hacia, t0, dur, { exp = false, desde } = {}) {
    const p = g.params[nombre];
    const ahora = ctx.currentTime;
    const previa = g.rampas.get(nombre);
    const actual = previa ? L.valorEn(previa, ahora) : p.value;
    const v0 = desde ?? actual;
    p.cancelScheduledValues(ahora);
    p.setValueAtTime(actual, ahora);
    p.setValueAtTime(v0, t0);
    if (dur > 0) {
      if (exp) p.exponentialRampToValueAtTime(hacia, t0 + dur);
      else p.linearRampToValueAtTime(hacia, t0 + dur);
    } else {
      p.setValueAtTime(hacia, t0);
    }
    g.rampas.set(nombre, { t0, t1: t0 + dur, v0, v1: hacia, exp });
  }

  // Pasa a 'hacia' ('alta' o 'baja') en el instante 'cuando' del reloj del audio (por defecto, ya).
  //   corte: de golpe. fundido: un camino baja mientras el otro sube.
  //   apertura: los filtros se abren (o se cierran) poco a poco y al final se cambia de camino.
  function cambiar(hacia, { cuando = 0, modo = ajustes.transicion, dur = ajustes.duracion } = {}) {
    const g = grafo;
    if (!g) return;
    const c = L.calidad(ajustes.calidad);
    const abierto = L.abiertoLp(ctx.sampleRate);
    const lp = c.lp || abierto;
    const hp = c.hp || L.ABIERTO_HP;
    const t0 = Math.max(cuando, ctx.currentTime);
    const e = ESTABLE[hacia];
    if (!(dur > 0)) modo = 'corte';

    if (modo === 'apertura' && hacia === 'alta') {
      for (const n of ['lp1', 'lp2']) mover(g, n, abierto, t0, dur, { exp: true });
      mover(g, 'hp', L.ABIERTO_HP, t0, dur, { exp: true });
      mover(g, 'seco', 1, t0 + dur * 0.6, dur * 0.4);
      mover(g, 'mojado', 0, t0 + dur * 0.6, dur * 0.4);
    } else if (modo === 'apertura') {
      // Si el camino degradado no se oye, sus filtros pueden saltar a abiertos sin que se note y cerrarse desde ahí.
      const callado = L.valorEn(g.rampas.get('mojado'), ctx.currentTime) < 0.01;
      for (const n of ['lp1', 'lp2']) mover(g, n, lp, t0, dur, { exp: true, desde: callado ? abierto : undefined });
      mover(g, 'hp', hp, t0, dur, { exp: true, desde: callado ? L.ABIERTO_HP : undefined });
      mover(g, 'seco', 0, t0, dur * 0.4);
      mover(g, 'mojado', 1, t0, dur * 0.4);
    } else {
      const d = modo === 'corte' ? CORTE : dur;
      for (const n of ['lp1', 'lp2']) mover(g, n, lp, t0, CORTE, { exp: true });
      mover(g, 'hp', hp, t0, CORTE, { exp: true });
      mover(g, 'seco', e.seco, t0, d);
      mover(g, 'mojado', e.mojado, t0, d);
    }
    estado = hacia;
  }

  function programar(hacia, tCtx) {
    const previo = estado;
    cambiar(hacia, { cuando: tCtx });
    estado = previo;
    programada = { tCtx, hacia };
  }

  // Quita el cambio programado si aún no ha empezado; si ya empezó, se deja terminar.
  function cancelarProgramada() {
    if (!programada) return;
    const p = programada;
    programada = null;
    if (ctx.currentTime >= p.tCtx) estado = p.hacia;
    else cambiar(estado, { modo: 'corte' });
  }

  // ── Qué toca en cada momento ────────────────────────────────────────────────────────────────────

  function planificar() {
    if (!ajustes) return;
    const id = idActual();
    if (id !== idVideo) {
      idVideo = id;
      nuevoVideo();
    }
    if (!video) return;
    if (programada && ctx.currentTime >= programada.tCtx) {
      estado = programada.hacia;
      programada = null;
      forzado = false;
    }
    if (!ajustes.activado) {
      cancelarProgramada();
      if (estado === 'baja') cambiar('alta', { modo: 'fundido', dur: 0.3 });
      return;
    }

    const marca = id ? marcas[id] : undefined;
    if (marca == null && !inicioPendiente && estado === 'alta') return;
    if (!grafo) {
      enganchar().then(ok => { if (ok) planificar(); });
      return;
    }
    if (inicioPendiente) {
      inicioPendiente = false;
      if (marca == null) {
        cambiar('baja', { modo: 'corte' });
        forzado = true;
        return;
      }
    }
    if (marca == null) {
      // Se quitó la marca: vuelve a la calidad original, salvo que el usuario la bajara a mano.
      cancelarProgramada();
      if (!forzado && estado === 'baja') cambiar('alta', { modo: 'fundido', dur: 0.3 });
      return;
    }

    const t = video.currentTime;
    const quieto = video.paused || video.seeking || video.readyState < 3;
    if (quieto) cancelarProgramada();
    if (!programada && !forzado) {
      const debido = L.estadoEn(marca, ajustes.antes, t);
      if (debido !== estado) cambiar(debido, AJUSTE);
    }
    if (quieto) return;

    const sig = L.siguienteFrontera(marca, ajustes.antes, t);
    const dt = sig ? (sig.t - t) / (video.playbackRate || 1) : Infinity;
    if (dt > ANTELACION) {
      cancelarProgramada();
      return;
    }
    const tCtx = ctx.currentTime + dt;
    if (programada) {
      // Ya empieza (o casi): no se toca. Si el reloj del vídeo se ha movido algo, se vuelve a encajar.
      if (programada.tCtx <= ctx.currentTime + 0.05 || Math.abs(programada.tCtx - tCtx) < 0.02) return;
      cancelarProgramada();
    }
    programar(sig.hacia, tCtx);
  }

  function nuevoVideo() {
    cancelarProgramada();
    forzado = false;
    inicioPendiente = false;
    const marca = idVideo ? marcas[idVideo] : undefined;
    if (marca == null && idVideo && ajustes.activado && ajustes.empezarEnBaja) inicioPendiente = true;
    else if (marca == null && grafo && estado === 'baja') cambiar('alta', { modo: 'corte' });
  }

  // ── Acciones ────────────────────────────────────────────────────────────────────────────────────

  async function alternar() {
    if (!ajustes || !ajustes.activado) return;
    elegirSiFalta();
    if (!video) return avisar('No hay ningún vídeo en esta página');
    if (!(await enganchar(true))) {
      if (ajeno(video)) avisar('Este vídeo no deja tocar su audio (viene de otro sitio)', true);
      else if (!rechazados.has(video)) avisar('Haz clic en el vídeo y vuelve a pulsar Q');
      return;
    }
    cancelarProgramada();
    const hacia = estado === 'baja' ? 'alta' : 'baja';
    forzado = true;
    cambiar(hacia);
    avisar(hacia === 'baja' ? `▼ ${L.calidad(ajustes.calidad).nombre}` : '▲ Calidad original');
  }

  async function marcar() {
    if (!ajustes || !ajustes.activado) return;
    elegirSiFalta();
    const id = idActual();
    if (!video || !id) return avisar('Abre un vídeo para marcar su subida');
    const t = video.currentTime;
    marcas = { ...marcas, [id]: t };
    document.dispatchEvent(new CustomEvent('yfr:marca', { detail: JSON.stringify({ id, t }) }));
    avisar(`★ Subida marcada en ${L.formatoTiempo(t)}`);
    if (!(await enganchar(true))) return;
    cancelarProgramada();
    forzado = false;
    if (estado !== 'alta') cambiar('alta');
  }

  function responder(n) {
    const id = idActual();
    document.dispatchEvent(new CustomEvent('yfr:respuesta', {
      detail: JSON.stringify({
        n,
        video: !!video,
        id,
        estado: programada ? programada.hacia : estado,
        marca: id && marcas[id] != null ? marcas[id] : null,
        t: video ? video.currentTime : null,
        rechazado: !!video && rechazados.has(video),
      }),
    }));
  }

  window.addEventListener('keydown', e => {
    if (e.code !== 'KeyQ' || e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
    if (!ajustes || !ajustes.activado) return;
    const el = e.composedPath()[0];
    if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.shiftKey) marcar();
    else alternar();
  }, true);

  // ── Avisos ──────────────────────────────────────────────────────────────────────────────────────

  let cartel = null;
  let temporizador = 0;

  function avisar(texto, importante = false) {
    if (!importante && ajustes && !ajustes.avisos) return;
    const sitio = document.fullscreenElement || document.querySelector('#movie_player, ytmusic-player') || document.body;
    if (!cartel) {
      cartel = document.createElement('div');
      Object.assign(cartel.style, {
        top: '12px', left: '12px', zIndex: '2147483647', maxWidth: '70%',
        padding: '6px 11px', borderRadius: '8px', background: 'rgba(0, 0, 0, 0.72)', color: '#fff',
        font: '600 14px/1.35 Roboto, system-ui, sans-serif', pointerEvents: 'none', transition: 'opacity 0.25s',
      });
    }
    cartel.style.position = sitio === document.body ? 'fixed' : 'absolute';
    if (cartel.parentNode !== sitio) sitio.appendChild(cartel);
    cartel.textContent = texto;
    cartel.style.opacity = '1';
    clearTimeout(temporizador);
    temporizador = setTimeout(() => { cartel.style.opacity = '0'; }, importante ? 4000 : 1400);
  }
})();
