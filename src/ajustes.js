// Ajustes de la extensión y su valor por defecto. Lo usan el puente y el panel.
var YFR_AJUSTES_BASE = {
  activado: true,
  calidad: '64k', // clave de CALIDADES en src/logica.js
  transicion: 'apertura', // 'corte' | 'fundido' | 'apertura'
  duracion: 1.5, // s que tarda el paso (no cuenta en 'corte')
  antes: 0, // con subida marcada: s de calidad baja antes de ella (0 = desde el principio del vídeo)
  tension: 8, // s antes de la subida en los que el sonido bajo se apaga aún más (0 = nada)
  automatico: false, // en vídeos de música, encontrar los drops solo
  empezarEnBaja: false,
  avisos: true,
};
