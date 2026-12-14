// Corre en el mundo de la página (YouTube): mete el audio del <video> en Web Audio con dos caminos,
// el original ("seco") y el degradado ("mojado"), y pasa de uno a otro con rampas en el reloj del audio,
// sin cortar la reproducción. Los ajustes y las marcas llegan del puente (src/puente.js) como texto JSON.
// En modo automático escucha la música y encuentra sola los drops.
(function () {
  'use strict';
  if (window.__yfr) return;
  window.__yfr = true;

  const L = window.YFR_logica;
  const ESTABLE = { alta: { seco: 1, mojado: 0 }, baja: { seco: 0, mojado: 1 } };
  const ANTELACION = 1.5; // s: los cambios de una marca se programan en el reloj del audio con este margen
  const CORTE = 0.01; // s: hasta el corte seco lleva una rampa mínima para que no chasquee
  const AJUSTE = { modo: 'fundido', dur: 0.08 }; // poner en su sitio tras un salto en el vídeo
  const EVENTOS = ['play', 'playing', 'pause', 'waiting', 'seeking', 'seeked', 'timeupdate', 'ratechange', 'emptied', 'durationchange', 'volumechange'];

  // Automático: el análisis va 'RETRASO' s por delante de lo que se oye (el audio sale con ese retraso),
  // así la apertura del drop cae en el golpe aunque se detecte unos milisegundos después de que empiece.
  const RETRASO = 0.09;
  const FFT = 1024; // ventana de análisis: ~21 ms a 48 kHz
  const CADA = 20; // ms entre análisis
  const CIERRE = 2.5; // s que tarda en cerrarse el sonido cuando la música se calma
  const CRECE = 12; // s en los que la calma se sigue apagando poco a poco
  const ABRE_DROP = 0.35; // s de la apertura en un drop encontrado
  const CATEGORIA_MUSICA = /^(music|música|musica|musique|musik|muziek|muzyka)$/i;

  let ajustes = null; // llega del puente; hasta entonces no se hace nada
  let marcas = {};
  let calidadAplicada = null; // la cadena puesta en el grafo, como texto, para no rehacerla si no cambia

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
  let tensa = null; // tensión de la marca puesta en el reloj del audio: { tFin }

  const detector = L.crearDetector();
  let bucle = 0; // intervalo del análisis automático
  let espectro = null;
  let musica = { id: undefined, si: false };

  document.addEventListener('yfr:datos', e => {
    let d;
    try { d = JSON.parse(e.detail); } catch { return; }
    if (!d || !d.ajustes) return;
    ajustes = L.migrar(d.ajustes);
    marcas = d.marcas || {};
    if (grafo) {
      if (calidadAplicada !== JSON.stringify(calidadActual())) aplicarCalidad(grafo);
      aplicarRetraso(grafo);
    }
    planificar();
  });
  document.dispatchEvent(new CustomEvent('yfr:pedir'));

  document.addEventListener('yfr:orden', async e => {
    let o;
    try { o = JSON.parse(e.detail); } catch { return; }
    if (o.tipo === 'cambiar') await alternar();
    else if (o.tipo === 'marcar') await marcar();
    else if (o.tipo === 'probar') await probar();
    else if (o.tipo === 'mover') ajustarMarca(o.d);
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
      escuchar(false);
      tensa = null;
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
    if (grafo) ajustarRuido(grafo);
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

  // El modo automático solo escucha música: en una charla o un vlog, las voces sin graves parecerían
  // una calma eterna. En YouTube Music todo es música; en YouTube se mira la categoría del vídeo.
  function esMusica() {
    if (location.hostname === 'music.youtube.com') return true;
    if (musica.id === idVideo && musica.si) return true;
    let r = null;
    try { r = document.getElementById('movie_player')?.getPlayerResponse?.(); } catch {}
    // Tras cambiar de vídeo, la respuesta del reproductor puede ser aún la del anterior.
    const si = !!r && r.videoDetails?.videoId === idVideo
      && CATEGORIA_MUSICA.test(r.microformat?.playerMicroformatRenderer?.category || '');
    musica = { id: idVideo, si };
    return si;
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
      avisar('Otra extensión ya usa el audio de este vídeo (¿el volumen extra de Enhancer o el Audio Defender de Previews?)', true);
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

  // fuente → analizador (el automático escucha aquí, antes del retraso)
  // fuente → retraso → seco → altavoces
  //                  → mojado: graves → agudos (dos filtros = corte más brusco) → mono
  //                            → escalones/saturación → compensación → directo ─────┬→ mojado → altavoces
  //                                                                   → sala → eco ─┘
  // La estática entra antes de los filtros (suena por la misma «radio») y el oleaje mueve los agudos.
  function construir(fuente) {
    const filtro = (tipo, q) => {
      const f = ctx.createBiquadFilter();
      f.type = tipo;
      f.Q.value = q;
      return f;
    };
    const g = {
      analizador: ctx.createAnalyser(),
      retardo: ctx.createDelay(1),
      hp: filtro('highpass', Math.SQRT1_2),
      lp1: filtro('lowpass', 0.541), // Butterworth de 4.º orden en dos etapas
      lp2: filtro('lowpass', 1.307),
      ola: filtro('lowpass', Math.SQRT1_2), // el del oleaje (agua); abierto en las demás
      mono: ctx.createGain(),
      forma: ctx.createWaveShaper(),
      compensa: ctx.createGain(),
      directo: ctx.createGain(),
      sala: ctx.createConvolver(),
      eco: ctx.createGain(),
      ruido: ctx.createBufferSource(),
      ruidoNivel: ctx.createGain(),
      oleaje: ctx.createOscillator(),
      oleajeHz: ctx.createGain(),
      seco: ctx.createGain(),
      mojado: ctx.createGain(),
      rampas: new Map(),
      salaSeg: 0,
      curva: null,
    };
    g.params = { seco: g.seco.gain, mojado: g.mojado.gain, lp1: g.lp1.frequency, lp2: g.lp2.frequency, hp: g.hp.frequency };
    g.analizador.fftSize = FFT;
    g.analizador.smoothingTimeConstant = 0;
    g.retardo.delayTime.value = retrasoQuerido();
    g.mono.channelInterpretation = 'speakers';
    g.eco.gain.value = 0;
    g.ruidoNivel.gain.value = 0;
    g.oleajeHz.gain.value = 0;
    fuente.connect(g.analizador);
    fuente.connect(g.retardo);
    g.retardo.connect(g.seco).connect(ctx.destination);
    g.retardo.connect(g.hp).connect(g.lp1).connect(g.lp2).connect(g.ola).connect(g.mono).connect(g.forma).connect(g.compensa);
    g.compensa.connect(g.directo).connect(g.mojado);
    g.compensa.connect(g.sala).connect(g.eco).connect(g.mojado);
    g.mojado.connect(ctx.destination);

    const n = ctx.sampleRate * 2;
    const blanco = ctx.createBuffer(1, n, ctx.sampleRate);
    const datos = blanco.getChannelData(0);
    for (let i = 0; i < n; i++) datos[i] = Math.random() * 2 - 1;
    g.ruido.buffer = blanco;
    g.ruido.loop = true;
    g.ruido.connect(g.ruidoNivel).connect(g.hp);
    g.ruido.start();
    g.oleaje.frequency.value = 0.35;
    g.oleaje.connect(g.oleajeHz);
    g.oleajeHz.connect(g.ola.frequency);
    g.oleaje.start();

    const t = ctx.currentTime;
    mover(g, 'seco', 1, t, 0);
    mover(g, 'mojado', 0, t, 0);
    aplicarCalidad(g);
    return g;
  }

  // La calidad baja elegida con sus controles y el volumen en baja.
  const calidadActual = () => L.calidad(ajustes.calidad, ajustes.controles && ajustes.controles[ajustes.calidad], ajustes.volumenBaja || 0);

  // Eco de una sala: ruido que se apaga en 'seg' s (60 dB), distinto en cada oído.
  function respuestaSala(seg) {
    const n = Math.max(1, Math.round(ctx.sampleRate * seg));
    const b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let canal = 0; canal < 2; canal++) {
      const d = b.getChannelData(canal);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp((-6.9 * i) / n);
    }
    return b;
  }

  // Un valor que se mueve un poco cada vez que se toca un deslizador: sin saltos (chasquidos).
  const suave = (p, v) => p.setTargetAtTime(v, ctx.currentTime, 0.03);

  function aplicarCalidad(g) {
    const c = calidadActual();
    const t = ctx.currentTime;
    mover(g, 'lp1', c.lp || L.abiertoLp(ctx.sampleRate), t, 0.05, { exp: true });
    mover(g, 'lp2', c.lp || L.abiertoLp(ctx.sampleRate), t, 0.05, { exp: true });
    mover(g, 'hp', c.hp || L.ABIERTO_HP, t, 0.05, { exp: true });
    g.mono.channelCount = c.mono ? 1 : 2;
    g.mono.channelCountMode = c.mono ? 'explicit' : 'max';
    const curva = `${c.bits}:${c.drive}`;
    if (curva !== g.curva) {
      g.forma.curve = L.curvaForma(c);
      g.curva = curva;
    }
    suave(g.compensa.gain, 10 ** (c.ganancia / 20));
    suave(g.directo.gain, c.directo);
    const seg = Math.round(c.sala * 10) / 10;
    if (c.eco > 0 && seg > 0 && seg !== g.salaSeg) {
      g.sala.buffer = respuestaSala(seg);
      g.salaSeg = seg;
    }
    suave(g.eco.gain, c.eco > 0 && g.salaSeg > 0 ? c.eco : 0);
    suave(g.ola.frequency, c.ola || L.abiertoLp(ctx.sampleRate));
    suave(g.oleajeHz.gain, c.oleaje);
    calidadAplicada = JSON.stringify(c);
    ajustarRuido(g, c);
  }

  // La estática solo suena con el vídeo en marcha, y baja con el volumen de YouTube como la música.
  function ajustarRuido(g, c = calidadActual()) {
    const suena = video && !video.paused && !video.muted && video.readyState >= 3;
    suave(g.ruidoNivel.gain, suena ? 0.12 * c.ruido * video.volume : 0);
  }

  const retrasoQuerido = () => (ajustes && ajustes.automatico ? RETRASO : 0);
  // Lo que va retrasado el audio que se oye respecto al vídeo: los cambios se programan con ese desfase.
  const retraso = () => (grafo ? grafo.retardo.delayTime.value : 0);

  function aplicarRetraso(g) {
    const p = g.retardo.delayTime;
    const v = retrasoQuerido();
    if (Math.abs(p.value - v) < 1e-4) return;
    const t = ctx.currentTime;
    p.cancelScheduledValues(t);
    p.setValueAtTime(p.value, t);
    p.linearRampToValueAtTime(v, t + 0.5);
  }

  // Lleva un parámetro a 'hacia' entre t0 y t0+dur. Lo que ya estaba programado antes de t0 se respeta
  // (p. ej. la tensión que llega hasta la marca) y lo de después se sustituye. Se apuntan las rampas para
  // saber el valor en cualquier instante (Firefox no tiene cancelAndHoldAtTime): así un cambio a mitad de
  // otro sale de donde iba, sin saltos. 'desde' fuerza el valor de salida en t0; 'hacia' null = quedarse
  // desde t0 en el valor que tenga entonces (quitar lo programado después).
  function mover(g, nombre, hacia, t0, dur, { exp = false, desde } = {}) {
    const p = g.params[nombre];
    const ahora = ctx.currentTime;
    const previas = g.rampas.get(nombre);
    const actual = previas ? L.valorEnTramos(previas, ahora) : p.value;
    const quedan = previas ? L.tramosAntes(previas, ahora, t0) : [];
    const v0 = desde ?? (quedan.length ? quedan[quedan.length - 1].v1 : actual);
    hacia ??= v0;
    p.cancelScheduledValues(ahora);
    p.setValueAtTime(actual, ahora);
    for (const r of quedan) {
      p.setValueAtTime(r.v0, r.t0);
      if (r.t1 === r.t0) continue;
      if (r.exp) p.exponentialRampToValueAtTime(r.v1, r.t1);
      else p.linearRampToValueAtTime(r.v1, r.t1);
    }
    p.setValueAtTime(v0, t0);
    if (dur > 0) {
      if (exp) p.exponentialRampToValueAtTime(hacia, t0 + dur);
      else p.linearRampToValueAtTime(hacia, t0 + dur);
    } else {
      p.setValueAtTime(hacia, t0);
    }
    g.rampas.set(nombre, [{ t0: ahora, t1: ahora, v0: actual, v1: actual }, ...quedan, { t0, t1: t0 + dur, v0, v1: hacia, exp }]);
  }

  // Pasa a 'hacia' ('alta' o 'baja') en el instante 'cuando' del reloj del audio (por defecto, ya).
  //   corte: de golpe. fundido: un camino baja mientras el otro sube.
  //   apertura: los filtros se abren (o se cierran) poco a poco y al final se cambia de camino.
  function cambiar(hacia, { cuando = 0, modo = ajustes.transicion, dur = ajustes.duracion } = {}) {
    const g = grafo;
    if (!g) return;
    const c = calidadActual();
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
      const callado = L.valorEnTramos(g.rampas.get('mojado'), ctx.currentTime) < 0.01;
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

  // Apaga aún más el sonido bajo entre t0 y t0+dur (tensión). 'f0' > 0 = se empieza ya a esa fracción.
  function oscurecer(t0, dur, f0 = 0) {
    const g = grafo;
    const c = calidadActual();
    const lp = c.lp || L.abiertoLp(ctx.sampleRate);
    const T = L.TENSION;
    for (const n of ['lp1', 'lp2']) mover(g, n, lp * T.lp, t0, dur, { exp: true, desde: f0 > 0 ? lp * T.lp ** f0 : undefined });
    mover(g, 'mojado', T.nivel, t0, dur, { desde: f0 > 0 ? 1 - (1 - T.nivel) * f0 : undefined });
  }

  // Devuelve el sonido bajo a su calidad sin tensión.
  function aclarar() {
    const g = grafo;
    const c = calidadActual();
    const t = ctx.currentTime;
    for (const n of ['lp1', 'lp2']) mover(g, n, c.lp || L.abiertoLp(ctx.sampleRate), t, 0.08, { exp: true });
    mover(g, 'mojado', 1, t, 0.08);
  }

  function programar(hacia, tCtx) {
    const previo = estado;
    cambiar(hacia, { cuando: tCtx });
    estado = previo;
    programada = { tCtx, hacia };
  }

  // Quita el cambio programado si aún no ha empezado (lo de antes, como la tensión, sigue); si ya empezó,
  // se deja terminar.
  function cancelarProgramada() {
    if (!programada) return;
    const p = programada;
    programada = null;
    if (ctx.currentTime >= p.tCtx) estado = p.hacia;
    else for (const n of Object.keys(grafo.params)) mover(grafo, n, null, p.tCtx, 0);
  }

  // ── Qué toca en cada momento ────────────────────────────────────────────────────────────────────

  function planificar() {
    if (!ajustes) return;
    const id = idActual();
    if (id !== idVideo) {
      idVideo = id;
      nuevoVideo();
    }
    pintarEstrella();
    if (!video) return;
    if (programada && ctx.currentTime >= programada.tCtx) {
      estado = programada.hacia;
      programada = null;
      forzado = false;
    }
    if (!ajustes.activado) {
      escuchar(false);
      cancelarProgramada();
      tensa = null;
      if (estado === 'baja') cambiar('alta', { modo: 'fundido', dur: 0.3 });
      return;
    }

    const marca = id ? marcas[id] : undefined;
    const auto = !!ajustes.automatico && esMusica();
    if (marca == null && !inicioPendiente && estado === 'alta' && !auto) {
      escuchar(false);
      return;
    }
    if (!grafo) {
      enganchar().then(ok => { if (ok) planificar(); });
      return;
    }
    if (inicioPendiente) {
      inicioPendiente = false;
      if (marca == null) {
        cambiar('baja', { modo: 'corte' });
        forzado = true;
        escuchar(false);
        return;
      }
    }
    const t = video.currentTime;
    const quieto = video.paused || video.seeking || video.readyState < 3;
    if (marca == null) {
      // Sin marca (o se quitó): vuelve a la calidad original, salvo que la bajara el usuario o el automático.
      cancelarProgramada();
      tensa = null;
      if (!auto && !forzado && estado === 'baja') cambiar('alta', { modo: 'fundido', dur: 0.3 });
      escuchar(auto && !quieto && !forzado);
      return;
    }

    // Pasada la marca, si el automático escucha, manda él (las calmas y drops que vengan luego).
    const mandaAuto = auto && t > marca + 0.5;
    if (quieto) cancelarProgramada();
    if (!programada && !forzado && !mandaAuto) {
      const debido = L.estadoEn(marca, ajustes.antes, t);
      if (debido !== estado) cambiar(debido, AJUSTE);
    }
    tensar(marca, t, quieto);
    escuchar(mandaAuto && !quieto && !forzado);
    if (quieto) return;

    const sig = L.siguienteFrontera(marca, ajustes.antes, t);
    const dt = sig ? (sig.t - t) / (video.playbackRate || 1) : Infinity;
    if (dt > ANTELACION) {
      cancelarProgramada();
      return;
    }
    const tCtx = ctx.currentTime + dt + retraso();
    if (programada) {
      // Ya empieza (o casi): no se toca. Si el reloj del vídeo se ha movido algo, se vuelve a encajar.
      if (programada.tCtx <= ctx.currentTime + 0.05 || Math.abs(programada.tCtx - tCtx) < 0.02) return;
      cancelarProgramada();
      tensar(marca, t, quieto);
    }
    programar(sig.hacia, tCtx);
  }

  // En los últimos segundos antes de la marca el sonido bajo se va apagando más, hasta la subida.
  // Con la subida ya puesta en el reloj no se toca: rehacer la tensión borraría lo programado después.
  function tensar(marca, t, quieto) {
    if (programada) return;
    const T = L.tensionDe(ajustes.tension, ajustes.antes);
    const ini = marca - T;
    const dentro = T > 0 && !forzado && !quieto && estado === 'baja' && t < marca && t >= ini - ANTELACION;
    if (!dentro) {
      if (tensa && estado === 'baja' && !programada) aclarar();
      tensa = null;
      return;
    }
    const r = video.playbackRate || 1;
    const tIni = ctx.currentTime + Math.max(0, ini - t) / r + retraso();
    const tFin = ctx.currentTime + (marca - t) / r + retraso();
    if (tensa && Math.abs(tensa.tFin - tFin) < 0.03) return;
    oscurecer(tIni, tFin - tIni, Math.max(0, (t - ini) / T));
    tensa = { tFin };
  }

  function nuevoVideo() {
    cancelarProgramada();
    escuchar(false);
    detector.reiniciar(true);
    forzado = false;
    inicioPendiente = false;
    tensa = null;
    const marca = idVideo ? marcas[idVideo] : undefined;
    if (marca == null && idVideo && ajustes.activado && ajustes.empezarEnBaja) inicioPendiente = true;
    else if (marca == null && grafo && estado === 'baja') cambiar('alta', { modo: 'corte' });
  }

  // ── Automático ──────────────────────────────────────────────────────────────────────────────────

  function escuchar(debe) {
    if (debe && !bucle) {
      espectro ||= new Float32Array(FFT / 2);
      bucle = setInterval(oir, CADA);
    } else if (!debe && bucle) {
      clearInterval(bucle);
      bucle = 0;
      detector.reiniciar();
    }
  }

  function oir() {
    const g = grafo;
    if (!g || forzado) return;
    g.analizador.getFloatFrequencyData(espectro);
    const n = L.niveles(espectro, ctx.sampleRate / FFT);
    // Lo analizado es la última ventana: su centro quedó media ventana atrás.
    const ev = detector.paso(ctx.currentTime - FFT / ctx.sampleRate / 2, n.graves, n.total);
    if (ev) reaccionar(ev);
  }

  function reaccionar(ev) {
    if (ev.tipo === 'calma') {
      if (estado !== 'alta' || programada) return;
      const t0 = ctx.currentTime;
      cambiar('baja', { modo: 'apertura', dur: CIERRE });
      oscurecer(t0 + CIERRE, CRECE);
      return;
    }
    if (estado !== 'baja') return;
    cambiar('alta', { cuando: ev.t + retraso(), modo: 'apertura', dur: ABRE_DROP });
    const tVideo = video.currentTime - (ctx.currentTime - ev.t) * (video.playbackRate || 1);
    if (idVideo && marcas[idVideo] == null && tVideo > 0) {
      guardarMarca(idVideo, tVideo);
      avisar(`★ Drop encontrado en ${L.formatoTiempo(tVideo)}: queda marcado`);
    } else {
      avisar('⚡ Drop');
    }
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
    avisar(hacia === 'baja' ? `▼ ${calidadActual().nombre}` : '▲ Calidad original');
  }

  function guardarMarca(id, t) {
    marcas = { ...marcas, [id]: t };
    document.dispatchEvent(new CustomEvent('yfr:marca', { detail: JSON.stringify({ id, t }) }));
  }

  async function marcar() {
    if (!ajustes || !ajustes.activado) return;
    elegirSiFalta();
    const id = idActual();
    if (!video || !id) return avisar('Abre un vídeo para marcar su subida');
    const t = video.currentTime;
    guardarMarca(id, t);
    avisar(`★ Subida marcada en ${L.formatoTiempo(t)}`);
    if (!(await enganchar(true))) return;
    cancelarProgramada();
    forzado = false;
    if (estado !== 'alta') cambiar('alta');
  }

  // Salta a unos segundos antes de la subida (con margen para la tensión) y reproduce.
  async function probar() {
    if (!ajustes || !ajustes.activado) return;
    elegirSiFalta();
    const id = idActual();
    const marca = id ? marcas[id] : undefined;
    if (!video || marca == null) return avisar('Este vídeo no tiene subida marcada');
    forzado = false;
    video.currentTime = Math.max(0, marca - Math.max(L.tensionDe(ajustes.tension, ajustes.antes), 3) - 2);
    if (video.paused) video.play().catch(() => {});
    avisar('▶ Probando la subida');
    if (await enganchar(true)) planificar();
  }

  // Corre la subida 'd' segundos (negativo = antes).
  function ajustarMarca(d) {
    const id = idActual();
    const marca = id ? marcas[id] : undefined;
    if (marca == null || !Number.isFinite(d)) return;
    guardarMarca(id, Math.max(0, marca + d));
    avisar(`★ Subida en ${L.formatoTiempo(marcas[id])}`);
    planificar();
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
        musica: !!video && esMusica(),
        escuchando: !!bucle,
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

  // ── En pantalla ─────────────────────────────────────────────────────────────────────────────────

  // Estrella sobre la barra de progreso de YouTube donde está la subida.
  let estrella = null;

  function pintarEstrella() {
    const marca = idVideo ? marcas[idVideo] : undefined;
    const jugador = document.getElementById('movie_player');
    const barra = jugador && jugador.querySelector('.ytp-progress-bar');
    const dur = video ? video.duration : NaN;
    const ver = ajustes.activado && marca != null && barra && dur > 0 && Number.isFinite(dur)
      && !jugador.classList.contains('ad-showing');
    if (!ver) {
      if (estrella) estrella.remove();
      return;
    }
    if (!estrella) {
      estrella = document.createElement('div');
      estrella.className = 'yfr-estrella';
      estrella.textContent = '★';
      estrella.title = 'Subida (Frisson)';
      Object.assign(estrella.style, {
        position: 'absolute', bottom: '7px', transform: 'translateX(-50%)', zIndex: '60', pointerEvents: 'none',
        color: '#ffcf40', font: '700 15px/1 system-ui, sans-serif', textShadow: '0 0 3px #000, 0 0 6px #000',
      });
    }
    estrella.style.left = `${Math.min(100, (marca / dur) * 100)}%`;
    if (estrella.parentNode !== barra) barra.appendChild(estrella);
  }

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
