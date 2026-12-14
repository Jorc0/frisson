// Ajustes de la extensión y su valor por defecto. Lo usan el puente y el panel.
var YFR_AJUSTES_BASE = {
  activado: true,
  calidad: 'comprimido', // clave de CALIDADES en src/logica.js (el efecto)
  controles: {}, // { calidad: { control: valor } }: lo que se ha movido de cada efecto (lo demás, de serie)
  volumenBaja: 0, // dB de más o de menos para el efecto
  transicion: 'apertura', // 'corte' | 'fundido' | 'apertura'
  duracion: 1.5, // s que tarda el paso (no cuenta en 'corte')
  visual: 'barras', // visualizador sobre el vídeo: 'no' | 'barras' | 'montana' | 'circulo'
  empezarEnBaja: false,
  avisos: true,
  boton: true, // botón redondo en la página de YouTube que abre el panel
};
