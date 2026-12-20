// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2026 Jorc0
// Corre en el mundo de la página (YouTube): mete el audio del <video> en Web Audio con dos caminos,
// el original ("seco") y el del efecto ("mojado"), y pasa de uno a otro con rampas en el reloj del audio,
// sin cortar la reproducción. Lo que suena se dibuja encima del vídeo (visualizador).
// Los ajustes llegan del puente (src/puente.js) como texto JSON.
(function () {
  'use strict';
  if (window.__yfr) return;
  window.__yfr = true;

  const L = window.YFR_logica;
  const ESTABLE = { alta: { seco: 1, mojado: 0 }, baja: { seco: 0, mojado: 1 } };
  const CORTE = 0.01; // s: hasta el corte seco lleva una rampa mínima para que no chasquee
  const EVENTOS = ['play', 'playing', 'pause', 'waiting', 'seeked', 'emptied', 'volumechange'];
  // Q automática (experimental): el análisis va RETRASO s por delante de lo que se oye (el audio sale con ese
  // retraso), así la apertura del drop cae en el golpe aunque se detecte unos milisegundos después.
  const RETRASO = 0.09;
  // s que tarda en ponerse o quitarse ese retraso. Mientras cambia, el audio va un poco más lento o más rápido:
  // en 10 s es un 0,9 % (no se nota); de golpe o en medio segundo se oye como un parón.
  const RAMPA_RETRASO = 10;
  const FFT = 1024; // ventana de análisis: ~21 ms a 48 kHz
  const CADA = 20; // ms entre análisis
  const CIERRE = 2.5; // s que tarda en cerrarse el sonido cuando la canción se calma
  const ABRE_DROP = 0.35; // s de la apertura en un drop
  const CATEGORIA_MUSICA = /^(music|música|musica|musique|musik|muziek|muzyka)$/i;

  let ajustes = null; // llega del puente; hasta entonces no se hace nada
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
  let inicioPendiente = false; // «empezar en baja» en cuanto se pueda
  let fin = null; // { t, estado }: cuándo se acabó el último vídeo y cómo sonaba
  let lengua = 'en'; // la de los textos (para los avisos sobre el vídeo)
  const detector = L.crearDetector();
  let escuchando = 0; // intervalo del análisis de la Q automática
  let espectro = null;
  let musica = { id: undefined, si: false };

  document.addEventListener('yfr:datos', e => {
    let d;
    try { d = JSON.parse(e.detail); } catch { return; }
    if (!d || !d.ajustes) return;
    if (d.textos) L.usarTextos(d.textos, d.idioma);
    if (d.idioma) lengua = d.idioma;
    ajustes = L.migrar(d.ajustes);
    if (grafo && calidadAplicada !== JSON.stringify(calidadActual())) aplicarCalidad(grafo);
    if (grafo) aplicarRetraso(grafo);
    planificar();
  });
  document.dispatchEvent(new CustomEvent('yfr:pedir'));

  document.addEventListener('yfr:orden', async e => {
    let o;
    try { o = JSON.parse(e.detail); } catch { return; }
    if (o.tipo === 'cambiar') await alternar();
    responder(o.n);
  });

  // ── El vídeo ────────────────────────────────────────────────────────────────────────────────────

  document.addEventListener('play', e => { if (e.target instanceof HTMLVideoElement) elegir(e.target); }, true);
  document.addEventListener('yt-navigate-finish', () => planificar());
  // Dentro del minirreproductor se cambia de vídeo sin navegar (lista, reproducción automática).
  document.addEventListener('loadstart', e => { if (e.target === video) planificar(); }, true);
  // Al acabarse un vídeo, YouTube puede pasar solo al siguiente (reproducción automática, listas).
  document.addEventListener('ended', e => { if (e.target === video) fin = { t: Date.now(), estado }; }, true);
  // Un clic o una tecla (menos la Q) después de acabarse es elegir a mano: el siguiente empieza en original.
  const aMano = e => { if (fin && e.code !== 'KeyQ') fin = null; };
  window.addEventListener('pointerdown', aMano, true);
  window.addEventListener('keydown', aMano, true);
  // El cambio de vídeo lo ha hecho YouTube solo si el anterior se acabó hace poco (su cuenta atrás
  // dura unos segundos), nadie ha elegido otro desde entonces y así se ha pedido seguir con el efecto.
  const seguirConEfecto = () =>
    !!fin && ajustes.activado && ajustes.seguirEnAutoplay && fin.estado === 'baja' && Date.now() - fin.t < 30000;

  function elegirSiFalta() {
    if (video && video.isConnected) return;
    const v = document.querySelector('#movie_player video, ytd-miniplayer video, ytmusic-player video, video');
    if (v) elegir(v);
  }

  function elegir(v) {
    if (v === video) return;
    if (video) {
      for (const ev of EVENTOS) video.removeEventListener(ev, alEvento);
      if (grafo && estado === 'baja') cambiar('alta', { modo: 'corte' });
    }
    video = v;
    grafo = grafos.get(v) || null;
    estado = 'alta';
    visorHasta = 0;
    if (ajustes && seguirConEfecto()) inicioPendiente = true;
    for (const ev of EVENTOS) v.addEventListener(ev, alEvento);
    planificar();
  }

  function alEvento(e) {
    if (grafo) ajustarRuido(grafo);
    // Tras un salto, lo de antes ya no sirve para comparar.
    if (e.type === 'seeked') detector.reiniciar();
    planificar();
  }

  // En el minirreproductor la dirección ya es otra página (inicio, búsqueda…) pero el vídeo sigue
  // sonando: entonces el identificador se le pide al propio reproductor.
  function idActual() {
    const id = L.idDeUrl(location.href);
    if (id || !video?.isConnected) return id;
    try { return document.getElementById('movie_player')?.getVideoData?.()?.video_id || null; } catch { return null; }
  }

  // Un vídeo servido desde otro dominio sin permiso (CORS) llega a Web Audio como silencio: no se engancha.
  // YouTube normalmente usa MediaSource (blob:), que sí se puede.
  function ajeno(v) {
    const src = v.currentSrc;
    if (!src || src.startsWith('blob:')) return false;
    try { return new URL(src, location.href).origin !== location.origin; } catch { return true; }
  }

  // La Q automática solo escucha música: en una charla o un vlog, las voces sin graves parecerían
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
  const autoPedido = () => !!ajustes && ajustes.activado && !!ajustes.qAutomatica && !!video && esMusica();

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
      avisar(L.t('a_otra'), true);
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

  // fuente → retraso → seco ────────────────────────────────────────────────────────────────────────────┐
  // fuente → retraso → temblor (retardo que se mece: el tono de una cinta) → graves → agudos (dos filtros =
  //   corte más brusco) → ola → resonancia → mono → escalones/saturación → compensación                  │
  //      → directo ───────────────┬→ mojado ──────────────────────────────────────────────────────────┴→ mezcla → altavoces
  //      → sala → eco ────────────┤                                                                       → visor
  //      → repetición ⟲ → nivel ──┘
  // fuente → escucha (la Q automática analiza aquí, antes del retraso, que solo lo hay con ella)
  // La estática y los crujidos entran antes de los filtros (suenan por el mismo aparato).
  function construir(fuente) {
    const filtro = (tipo, q) => {
      const f = ctx.createBiquadFilter();
      f.type = tipo;
      f.Q.value = q;
      return f;
    };
    const ganancia = (v = 1) => {
      const n = ctx.createGain();
      n.gain.value = v;
      return n;
    };
    const oscilador = hz => {
      const o = ctx.createOscillator();
      o.frequency.value = hz;
      o.start();
      return o;
    };
    const bucle = buffer => {
      const s = ctx.createBufferSource();
      s.buffer = buffer;
      s.loop = true;
      s.start();
      return s;
    };
    const g = {
      retardo: ctx.createDelay(0.5),
      escucha: ctx.createAnalyser(),
      temblor: ctx.createDelay(0.05),
      hp: filtro('highpass', L.Q_CORTE.hp),
      lp1: filtro('lowpass', L.Q_CORTE.lp1), // Butterworth de 4.º orden en dos etapas
      lp2: filtro('lowpass', L.Q_CORTE.lp2),
      ola: filtro('lowpass', L.Q_CORTE.ola), // el del oleaje (agua); abierto en los demás
      cuerpo: filtro('peaking', 1),
      mono: ctx.createGain(),
      forma: ctx.createWaveShaper(),
      compensa: ganancia(),
      directo: ganancia(),
      sala: ctx.createConvolver(),
      eco: ganancia(0),
      rep: ctx.createDelay(2),
      repVuelta: ganancia(0),
      repNivel: ganancia(0),
      ruidoNivel: ganancia(0),
      crujidoNivel: ganancia(0),
      wow: ganancia(0),
      flutter: ganancia(0),
      oleajeHz: ganancia(0),
      seco: ganancia(),
      mojado: ganancia(),
      mezcla: ganancia(),
      visor: ctx.createAnalyser(),
      rampas: new Map(),
      salaSeg: 0,
      curva: null,
    };
    g.params = {
      seco: g.seco.gain, mojado: g.mojado.gain, lp1: g.lp1.frequency, lp2: g.lp2.frequency, hp: g.hp.frequency,
      retardo: g.retardo.delayTime,
    };
    g.mono.channelInterpretation = 'speakers';
    g.cuerpo.gain.value = 0;
    g.temblor.delayTime.value = 0;
    g.visor.fftSize = 4096;
    g.visor.smoothingTimeConstant = 0.72;
    g.visor.minDecibels = -85;
    g.visor.maxDecibels = -20;
    g.escucha.fftSize = FFT;
    g.escucha.smoothingTimeConstant = 0;

    fuente.connect(g.escucha);
    fuente.connect(g.retardo);
    g.retardo.connect(g.seco).connect(g.mezcla);
    g.retardo.connect(g.temblor).connect(g.hp).connect(g.lp1).connect(g.lp2).connect(g.ola).connect(g.cuerpo)
      .connect(g.mono).connect(g.forma).connect(g.compensa);
    g.compensa.connect(g.directo).connect(g.mojado);
    g.compensa.connect(g.sala).connect(g.eco).connect(g.mojado);
    g.compensa.connect(g.rep).connect(g.repNivel).connect(g.mojado);
    g.rep.connect(g.repVuelta).connect(g.rep);
    g.mojado.connect(g.mezcla);
    g.mezcla.connect(ctx.destination);
    g.mezcla.connect(g.visor);

    bucle(ruidoBlanco()).connect(g.ruidoNivel).connect(g.hp);
    bucle(crujidos()).connect(g.crujidoNivel).connect(g.hp);
    oscilador(0.55).connect(g.wow).connect(g.temblor.delayTime);
    oscilador(7.5).connect(g.flutter).connect(g.temblor.delayTime);
    oscilador(0.35).connect(g.oleajeHz).connect(g.ola.frequency);

    const t = ctx.currentTime;
    mover(g, 'seco', 1, t, 0);
    mover(g, 'mojado', 0, t, 0);
    aplicarRetraso(g);
    aplicarCalidad(g);
    return g;
  }

  function ruidoBlanco() {
    const n = ctx.sampleRate * 2;
    const b = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }

  // Crujidos de disco: chasquidos sueltos (unos 12 por segundo) y de vez en cuando uno gordo.
  function crujidos() {
    const sr = ctx.sampleRate;
    const n = sr * 6;
    const b = ctx.createBuffer(1, n, sr);
    const d = b.getChannelData(0);
    const chasquido = (i, amp, largo) => {
      const signo = Math.random() < 0.5 ? -1 : 1;
      for (let k = 0; k < largo && i + k < n; k++) d[i + k] += signo * amp * Math.exp((-4 * k) / largo) * (k % 2 ? -0.6 : 1);
    };
    for (let i = 0; i < n; i++) {
      const r = Math.random() * sr;
      if (r < 12) chasquido(i, 0.15 + 0.35 * Math.random(), 8);
      else if (r < 12.6) chasquido(i, 0.6 + 0.4 * Math.random(), 40);
    }
    return b;
  }

  // El efecto elegido con sus controles y el volumen en baja.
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
    const abierto = L.abiertoLp(ctx.sampleRate);
    // En calidad original los filtros están abiertos (los cierra la apertura): solo se mueven sonando el efecto.
    if (estado === 'baja') {
      mover(g, 'lp1', c.lp || abierto, t, 0.05, { exp: true });
      mover(g, 'lp2', c.lp || abierto, t, 0.05, { exp: true });
      mover(g, 'hp', c.hp || L.ABIERTO_HP, t, 0.05, { exp: true });
    }
    suave(g.ola.frequency, c.ola || abierto);
    suave(g.oleajeHz.gain, c.oleaje);
    g.cuerpo.frequency.value = c.cuerpo || 1000;
    g.cuerpo.Q.value = c.cuerpoQ;
    suave(g.cuerpo.gain, c.cuerpoDb);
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
    if (c.repNivel) suave(g.rep.delayTime, c.rep);
    suave(g.repVuelta.gain, c.repVuelta);
    suave(g.repNivel.gain, c.repNivel);
    // El retardo que se mece necesita margen para no bajar de 0; sin temblor, nada de retardo.
    const temblor = c.wow + c.flutter;
    suave(g.temblor.delayTime, temblor ? temblor + 0.001 : 0);
    suave(g.wow.gain, c.wow);
    suave(g.flutter.gain, c.flutter);
    calidadAplicada = JSON.stringify(c);
    ajustarRuido(g, c);
  }

  // La estática y los crujidos solo suenan con el vídeo en marcha y en el efecto, y bajan con el volumen
  // de YouTube como la música.
  function ajustarRuido(g, c = calidadActual()) {
    const f = video && !video.paused && !video.muted && video.readyState >= 3 ? video.volume : 0;
    suave(g.ruidoNivel.gain, 0.12 * c.ruido * f);
    suave(g.crujidoNivel.gain, 0.5 * c.crujido * f);
  }

  // Con la Q automática el audio sale RETRASO s tarde; sin ella, sin retraso. Sale de 0 al enganchar el vídeo
  // y cambia poco a poco (RAMPA_RETRASO): un salto sería un hueco o un trozo repetido.
  const retrasoQuerido = () => (ajustes && ajustes.activado && ajustes.qAutomatica ? RETRASO : 0);
  // Lo que va retrasado lo que se oye respecto a lo analizado: los cambios del detector se programan con ese desfase.
  const retraso = () => {
    const r = grafo && grafo.rampas.get('retardo');
    return r ? L.valorEn(r, ctx.currentTime) : 0;
  };
  function aplicarRetraso(g) {
    const v = retrasoQuerido();
    const r = g.rampas.get('retardo');
    if ((r ? r.v1 : 0) === v) return;
    mover(g, 'retardo', v, ctx.currentTime, RAMPA_RETRASO);
  }

  // Lleva un parámetro a 'hacia' entre t0 y t0+dur, saliendo del valor que tenga ahora (o de 'desde').
  // Se apunta la rampa para saber el valor en cualquier instante (Firefox no tiene cancelAndHoldAtTime):
  // así un cambio a mitad de otro sale de donde iba, sin saltos.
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

  // Pasa a 'hacia' ('alta' o 'baja'), ahora o en el instante 'cuando' del reloj del audio.
  //   corte: de golpe. fundido: un camino baja mientras el otro sube.
  //   apertura: los filtros se abren (o se cierran) poco a poco y al final se cambia de camino.
  function cambiar(hacia, { modo = ajustes.transicion, dur = ajustes.duracion, cuando = 0 } = {}) {
    const g = grafo;
    if (!g) return;
    const c = calidadActual();
    const abierto = L.abiertoLp(ctx.sampleRate);
    const lp = c.lp || abierto;
    const hp = c.hp || L.ABIERTO_HP;
    const t0 = Math.max(ctx.currentTime, cuando);
    const espera = (t0 - ctx.currentTime) * 1000;
    const e = ESTABLE[hacia];
    if (!(dur > 0)) modo = 'corte';

    if (modo === 'apertura' && hacia === 'alta') {
      for (const n of ['lp1', 'lp2']) mover(g, n, abierto, t0, dur, { exp: true });
      mover(g, 'hp', L.ABIERTO_HP, t0, dur, { exp: true });
      // El cruce de caminos va en el último 40 %: hasta entonces se oye el efecto abriéndose.
      mover(g, 'seco', 1, t0 + dur * 0.6, dur * 0.4);
      mover(g, 'mojado', 0, t0 + dur * 0.6, dur * 0.4);
    } else if (modo === 'apertura') {
      // Si el camino del efecto no se oye, sus filtros pueden saltar a abiertos sin que se note y cerrarse desde ahí.
      const callado = L.valorEn(g.rampas.get('mojado'), t0) < 0.01;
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
    if (hacia === 'alta' && estado === 'baja') destello = performance.now() + espera + (modo === 'apertura' ? dur * 600 : 0);
    if (hacia === 'baja' && estado !== 'baja') visorDesde = performance.now() + espera;
    if (hacia === 'alta') visorHasta = 0;
    estado = hacia;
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
    if (!ajustes.activado) {
      inicioPendiente = false;
      escuchar(false);
      if (grafo && estado === 'baja') cambiar('alta', { modo: 'fundido', dur: 0.3 });
      pintarVisor();
      return;
    }
    // Para empezar en baja, para dibujar siempre o para la Q automática, el audio tiene que pasar ya por Frisson.
    // Si no, no se toca hasta la primera Q.
    const auto = autoPedido();
    if (!grafo && (inicioPendiente || ((auto || (ajustes.visualSiempre && visorPedido())) && !video.paused))) {
      enganchar().then(ok => { if (ok) planificar(); });
      return;
    }
    if (inicioPendiente && grafo) {
      inicioPendiente = false;
      if (estado !== 'baja') cambiar('baja', { modo: 'corte' });
    }
    escuchar(auto && !!grafo && !video.paused);
    pintarVisor();
  }

  function nuevoVideo() {
    visorHasta = 0;
    detector.reiniciar(true);
    inicioPendiente = !!idVideo && ajustes.activado && (ajustes.empezarEnBaja || seguirConEfecto());
    fin = null; // sirve para un solo cambio de vídeo
    if (!inicioPendiente && grafo && estado === 'baja') cambiar('alta', { modo: 'corte' });
  }

  // ── Q automática (experimental) ─────────────────────────────────────────────────────────────────
  // Mientras suena música, cada CADA ms mira los graves: cuando la canción se calma entra el efecto (cerrándose
  // poco a poco) y en el drop se abre en el golpe. La Q a mano sigue mandando; el detector solo actúa en sus
  // momentos.
  function escuchar(debe) {
    if (debe && !escuchando) {
      espectro ||= new Float32Array(FFT / 2);
      escuchando = setInterval(oir, CADA);
    } else if (!debe && escuchando) {
      clearInterval(escuchando);
      escuchando = 0;
      detector.reiniciar();
    }
  }

  function oir() {
    const g = grafo;
    if (!g) return;
    g.escucha.getFloatFrequencyData(espectro);
    const n = L.niveles(espectro, ctx.sampleRate / FFT);
    // Lo analizado es la última ventana: su centro quedó media ventana atrás.
    const ev = detector.paso(ctx.currentTime - FFT / ctx.sampleRate / 2, n.graves, n.total);
    if (!ev) return;
    const nombre = calidadActual().nombre;
    if (ev.tipo === 'calma' && estado === 'alta') {
      cambiar('baja', { modo: 'apertura', dur: CIERRE });
      avisar(L.t('a_efecto', { nombre }));
    } else if (ev.tipo === 'drop' && estado === 'baja') {
      cambiar('alta', { cuando: ev.t + retraso(), modo: 'apertura', dur: ABRE_DROP });
      visorHasta = destello + VISOR_QUEDA;
      avisar(L.t('a_original', { nombre }));
    }
    pintarVisor();
  }

  // ── Acciones ────────────────────────────────────────────────────────────────────────────────────

  async function alternar() {
    if (!ajustes || !ajustes.activado) return;
    elegirSiFalta();
    if (!video) return avisar(L.t('a_sinVideo'));
    if (!(await enganchar(true))) {
      if (ajeno(video)) avisar(L.t('a_ajeno'), true);
      else if (!rechazados.has(video)) avisar(L.t('a_clic'));
      return;
    }
    inicioPendiente = false;
    const hacia = estado === 'baja' ? 'alta' : 'baja';
    cambiar(hacia);
    // Tras abrirse el sonido, el visualizador sigue un rato en color y luego se va.
    if (hacia === 'alta') visorHasta = destello + VISOR_QUEDA;
    if (fin) fin.estado = hacia;
    avisar(L.t(hacia === 'baja' ? 'a_efecto' : 'a_original', { nombre: calidadActual().nombre }));
    pintarVisor();
  }

  function responder(n) {
    document.dispatchEvent(new CustomEvent('yfr:respuesta', {
      detail: JSON.stringify({
        n,
        video: !!video,
        estado,
        rechazado: !!video && rechazados.has(video),
      }),
    }));
  }

  window.addEventListener('keydown', e => {
    if (e.code !== 'KeyQ' || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
    if (!ajustes || !ajustes.activado || ajustes.teclaQ === false) return;
    const el = e.composedPath()[0];
    if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    alternar();
  }, true);

  // ── Visualizador ────────────────────────────────────────────────────────────────────────────────
  // Dibuja lo que suena de verdad (después del efecto) encima del vídeo, por debajo de los controles de
  // YouTube, solo mientras se usa Frisson: aparece con el efecto, gris y sin agudos; al volver a la original
  // se abre en color, con un destello, y se desvanece unos segundos después.

  const BARRAS = 72;
  const VISOR_QUEDA = 4000; // ms en color tras el destello
  const VISOR_ENTRA = 400; // ms del fundido de entrada
  const VISOR_SALE = 1500; // ms del fundido de salida (dentro de VISOR_QUEDA)
  let lienzo = null;
  let pincel = null;
  let dibujo = 0;
  let bytes = null;
  let bandas = null;
  let pausadoDesde = 0;
  let destello = -Infinity;
  let visorDesde = -Infinity; // cuándo se pasó al efecto
  let visorHasta = 0; // hasta cuándo se ve, ya en la original

  const visorPedido = () => !!ajustes && ajustes.activado && !!ajustes.visual && ajustes.visual !== 'no'
    && (!ajustes.visualSoloMusica || location.hostname === 'music.youtube.com')
    && (ajustes.visualSiempre || estado === 'baja' || performance.now() < visorHasta);

  function pintarVisor() {
    if (visorPedido() && grafo && video && !video.paused && !dibujo) dibujo = requestAnimationFrame(cuadro);
    if (!visorPedido()) apagarVisor();
  }

  function apagarVisor() {
    if (dibujo) cancelAnimationFrame(dibujo);
    dibujo = 0;
    if (lienzo) lienzo.remove();
  }

  function colocarLienzo() {
    const sitio = video.closest('#movie_player, ytmusic-player') || video.parentElement;
    if (!lienzo) {
      lienzo = document.createElement('canvas');
      lienzo.id = 'yfr-visor';
      Object.assign(lienzo.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', zIndex: '12', pointerEvents: 'none' });
      pincel = lienzo.getContext('2d');
    }
    if (lienzo.parentNode !== sitio) sitio.appendChild(lienzo);
    const r = window.devicePixelRatio || 1;
    const w = Math.round(sitio.clientWidth * r);
    const h = Math.round(sitio.clientHeight * r);
    if (lienzo.width !== w || lienzo.height !== h) {
      lienzo.width = w;
      lienzo.height = h;
    }
    return { w, h, r };
  }

  function cuadro() {
    dibujo = 0;
    if (!visorPedido() || !grafo || !video || !video.isConnected) return apagarVisor();
    const an = grafo.visor;
    if (!bytes || bytes.length !== an.frequencyBinCount) {
      bytes = new Uint8Array(an.frequencyBinCount);
      bandas = L.bandasVisor(BARRAS, ctx.sampleRate / an.fftSize, bytes.length);
    }
    an.getByteFrequencyData(bytes);
    const alturas = bandas.map(([a, b]) => {
      let m = 0;
      for (let i = a; i < b; i++) if (bytes[i] > m) m = bytes[i];
      return (m / 255) ** 1.5;
    });
    // En pausa se deja caer y, ya en silencio, se para.
    const ahora = performance.now();
    if (video.paused) {
      pausadoDesde ||= ahora;
      if (ahora - pausadoDesde > 1500 && alturas.every(a => a < 0.01)) {
        pincel.clearRect(0, 0, lienzo.width, lienzo.height);
        return;
      }
    } else {
      pausadoDesde = 0;
    }
    const { w, h, r } = colocarLienzo();
    pincel.clearRect(0, 0, w, h);
    // 0 = efecto, 1 = original: lo que va del cruce de caminos.
    const abierto = Math.min(1, Math.max(0, L.valorEn(grafo.rampas.get('seco'), ctx.currentTime)));
    const brillo = ahora < destello ? 0 : Math.max(0, 1 - (ahora - destello) / 900);
    // Sin color (ajuste visualColor), en grises: lo mismo con la saturación a cero y un destello blanco.
    const enColor = ajustes.visualColor !== false;
    const color = (i, alfa = 1) => {
      const tono = (45 - 85 * (i / BARRAS) + 360) % 360;
      const sat = enColor ? 12 + 78 * abierto : 0;
      return `hsla(${tono}, ${sat}%, ${58 + 18 * brillo}%, ${(0.38 + 0.4 * abierto + 0.2 * brillo) * alfa})`;
    };
    pincel.shadowBlur = 24 * brillo * r;
    // Siempre a la vista, sin fundidos; si no, entra con el efecto y sale tras volver a la original.
    pincel.globalAlpha = ajustes.visualSiempre ? 1 : Math.max(0, Math.min(1, (ahora - visorDesde) / VISOR_ENTRA,
      estado === 'baja' ? 1 : (visorHasta - ahora) / VISOR_SALE));
    pincel.shadowColor = enColor ? 'rgba(255, 207, 64, 0.9)' : 'rgba(255, 255, 255, 0.8)';
    const estilo = ajustes.visual;
    if (estilo === 'circulo') dibujarCirculo(alturas, w, h, r, color);
    else if (estilo === 'montana') dibujarMontana(alturas, w, h, color);
    else dibujarBarras(alturas, w, h, color);
    dibujo = requestAnimationFrame(cuadro);
  }

  function dibujarBarras(alturas, w, h, color) {
    const alto = h * 0.32;
    const ancho = w / BARRAS;
    const hueco = ancho * 0.22;
    for (let i = 0; i < BARRAS; i++) {
      const a = Math.max(1, alturas[i] * alto);
      pincel.fillStyle = color(i);
      pincel.fillRect(i * ancho + hueco / 2, h - a, ancho - hueco, a);
    }
  }

  function dibujarMontana(alturas, w, h, color) {
    const alto = h * 0.34;
    const paso = w / (BARRAS - 1);
    const y = i => h - alturas[i] * alto;
    pincel.beginPath();
    pincel.moveTo(0, h);
    pincel.lineTo(0, y(0));
    for (let i = 1; i < BARRAS; i++) {
      const xm = (i - 0.5) * paso;
      pincel.quadraticCurveTo((i - 1) * paso, y(i - 1), xm, (y(i - 1) + y(i)) / 2);
    }
    pincel.lineTo(w, y(BARRAS - 1));
    pincel.lineTo(w, h);
    pincel.closePath();
    const grad = pincel.createLinearGradient(0, 0, w, 0);
    for (const f of [0, 0.5, 1]) grad.addColorStop(f, color(f * (BARRAS - 1), 0.85));
    pincel.fillStyle = grad;
    pincel.fill();
  }

  function dibujarCirculo(alturas, w, h, r, color) {
    const lado = Math.min(w, h);
    const graves = (alturas[0] + alturas[1] + alturas[2] + alturas[3] + alturas[4] + alturas[5]) / 6;
    const r0 = lado * 0.15 * (1 + 0.12 * graves);
    const largo = lado * 0.22;
    pincel.lineWidth = Math.max(2, (Math.PI * r0) / BARRAS) * 0.75;
    pincel.lineCap = 'round';
    for (let i = 0; i < BARRAS; i++) {
      const l = Math.max(1.5 * r, alturas[i] * largo);
      pincel.strokeStyle = color(i);
      for (const lado2 of [-1, 1]) {
        const ang = -Math.PI / 2 + lado2 * ((i + 0.5) / BARRAS) * Math.PI;
        const cx = Math.cos(ang);
        const cy = Math.sin(ang);
        pincel.beginPath();
        pincel.moveTo(w / 2 + cx * r0, h / 2 + cy * r0);
        pincel.lineTo(w / 2 + cx * (r0 + l), h / 2 + cy * (r0 + l));
        pincel.stroke();
      }
    }
  }

  // ── Avisos ──────────────────────────────────────────────────────────────────────────────────────

  let cartel = null;
  let temporizador = 0;

  function avisar(texto, importante = false) {
    if (!importante && ajustes && !ajustes.avisos) return;
    const sitio = document.fullscreenElement || document.querySelector('#movie_player, ytmusic-player') || document.body;
    if (!cartel) {
      cartel = document.createElement('div');
      // Los lectores de pantalla lo leen al cambiar (lo de la Q en la página, sin el panel delante).
      cartel.setAttribute('role', 'status');
      Object.assign(cartel.style, {
        top: '12px', left: '12px', zIndex: '2147483647', maxWidth: '70%',
        padding: '6px 11px', borderRadius: '8px', background: 'rgba(0, 0, 0, 0.72)', color: '#fff',
        font: '600 14px/1.35 Roboto, system-ui, sans-serif', pointerEvents: 'none', transition: 'opacity 0.25s',
      });
    }
    cartel.lang = lengua;
    cartel.style.position = sitio === document.body ? 'fixed' : 'absolute';
    if (cartel.parentNode !== sitio) sitio.appendChild(cartel);
    cartel.textContent = texto;
    cartel.style.opacity = '1';
    clearTimeout(temporizador);
    temporizador = setTimeout(() => { cartel.style.opacity = '0'; }, importante ? 4000 : 1400);
  }
})();
