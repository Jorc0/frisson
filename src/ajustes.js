// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2026 Jorc0
// Ajustes de la extensión y su valor por defecto. Lo usan el puente y el panel.
var YFR_AJUSTES_BASE = {
  activado: true,
  calidad: 'comprimido', // clave de CALIDADES en src/logica.js (el efecto)
  controles: {}, // { calidad: { control: valor } }: lo que se ha movido de cada efecto (lo demás, de serie)
  diseno: 'mezcla', // cómo es el panel: 'mezcla' (el aparato) | 'original' | 'curva' | 'pedal' (popup/arranque.js)
  tema: 'aluminio', // colores del aparato: 'aluminio' | 'grafito' | 'nogal' | 'rosa' | 'ejecutivo'
  volumenBaja: 0, // dB de más o de menos para el efecto
  transicion: 'apertura', // 'corte' | 'fundido' | 'apertura'
  duracion: 1.5, // s que tarda el paso (no cuenta en 'corte')
  visual: 'barras', // visualizador sobre el vídeo: 'no' | 'barras' | 'montana' | 'circulo'
  visualSiempre: false, // también sin el efecto (si no, sale con la Q y se va al volver a la original)
  visualSoloMusica: false, // visualizador solo en music.youtube.com
  empezarEnBaja: false,
  seguirEnAutoplay: false, // si YouTube pasa solo al siguiente vídeo, seguir con el efecto
  teclaQ: true, // la Q cambia entre el efecto y la original (en YouTube y con el panel delante)
  avisos: true,
  boton: true, // botón redondo en la página de YouTube que abre el panel
  panelFijo: false, // chincheta del panel de la página: clavada, un clic fuera no lo cierra
};
