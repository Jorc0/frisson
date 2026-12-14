# Frisson

*[Read in English](README.md)*

Una extensión del navegador para YouTube pensada para un momento: la música ha sonado todo el rato apagada, lejos o rota, y de pronto suena entera. Tú eliges cuándo. Pulsa **Q** y el sonido se abre a la calidad original, sin corte y sin que el vídeo vuelva a empezar.

Ese salto es una forma clásica de provocar *frisson*, los escalofríos que da cierta música. El cine lo hace cuando una canción sale de la habitación de al lado y llena la pantalla; los DJ, con un filtro que se abre antes del drop. Frisson te deja hacerlo con cualquier vídeo de YouTube, a mano y en el segundo exacto que quieras.

![El panel: el efecto, sus controles y el vello que se eriza cuando se abre el sonido](docs/images/panel.es.png)

> Versión 0.6 para Firefox y navegadores basados en Firefox ([qué ha cambiado](CHANGELOG.md)). **¿Lo has probado? [Cuéntanos qué tal](https://github.com/Jorc0/frisson/issues/new?template=feedback.yml)**, aunque sea en dos líneas. Los fallos van a [issues](https://github.com/Jorc0/frisson/issues/new?template=bug.yml); las dudas y las ideas, a [discussions](https://github.com/Jorc0/frisson/discussions).

## Cómo se usa

1. Abre un vídeo de YouTube.
2. Elige un efecto en el panel (el botón de la barra del navegador, o el botón redondo que Frisson pone en la página). Desde ese momento el vídeo suena a través de él.
3. Pulsa **Q** cuando la canción vaya a romper. Otra vez, para volver.

El sonido estropeado es a propósito: es el «antes» que hace que el «después» llegue.

## Efectos

| Por un aparato | Lejos o a través de algo | De otra época |
|---|---|---|
| Vídeo comprimido | En la habitación de al lado | Disco de vinilo viejo |
| Altavoz de móvil | Auriculares de otro | Cinta de casete gastada |
| Llamada de teléfono | Coche con el bajo a tope | Consola de 8 bits |
| Walkie-talkie | Concierto desde fuera | |
| Radio AM | Cueva o catedral | |
| Megafonía de estación | Bajo el agua | |

Cada efecto tiene sus deslizadores, con el nombre de lo que cambiarías en la vida real: lo gruesa que es la pared, lo lejos del escenario que estás, lo hondo que estás bajo el agua, de qué década es el disco, lo gastada que está la cinta. Los cambios se oyen mientras suena el vídeo.

## Más ajustes

- **Transición:** apertura (el sonido se abre en uno o dos segundos), fundido o corte; de una fracción de segundo a varios segundos.
- **Visualizador sobre el vídeo:** barras, montaña o círculo. En gris con el efecto, en color cuando se abre el sonido.
- **Empezar cada vídeo con el efecto**, para que la siguiente canción ya sea «antes».
- **Seguir con el efecto cuando YouTube pasa solo al siguiente vídeo** (desactivado de serie). Solo cuenta cuando el vídeo se acaba solo; si eliges otro a mano, empieza en calidad original.
- El volumen del efecto, los avisos sobre el vídeo y el botón redondo de la página se pueden ajustar o quitar.

En English, Español, Português (Brasil), Français, Deutsch, Italiano, Русский, हिन्दी, 日本語, 한국어 y 简体中文. El panel sale en el idioma del navegador.

## Instalar

Desde la tienda: *pronto en addons.mozilla.org*.

Desde el código (Firefox 128 o posterior, Zen, LibreWolf, Floorp…):

1. Descarga o clona este repositorio.
2. Abre `about:debugging#/runtime/this-firefox` y elige **Cargar complemento temporal…**.
3. Selecciona `manifest.json`.

La primera vez, el panel pide permiso para funcionar en YouTube; sin él, la extensión no hace nada.

Hay prevista una versión para Chromium (Chrome, Edge, Brave), aún sin probar.

## Conviene saber

- Solo se procesan las páginas de YouTube (`www`, `m` y `music.youtube.com`). Los vídeos incrustados en otras webs, no.
- Otras extensiones que también tocan el sonido de YouTube (ecualizadores, amplificadores de volumen) pueden chocar con Frisson. Si el sonido se calla o se duplica, desactiva una de las dos en YouTube.
- La Q no hace nada mientras escribes en un cuadro de texto.

## Privacidad

Frisson no recoge nada ni envía nada a ningún sitio. Todo el sonido se procesa en tu navegador con la Web Audio API, y los ajustes se guardan en el almacenamiento del propio navegador. Más en [PRIVACY.md](PRIVACY.md).

## Desarrollo

Sin compilación: la carpeta es la extensión. Las pruebas de la lógica (parámetros de los efectos, traducciones) se lanzan con [Bun](https://bun.sh):

```sh
bun test
```

Las traducciones están en `_locales/<idioma>/messages.json`. El inglés (`_locales/en`) es la referencia y lleva notas para quien traduzca; una prueba comprueba que todos los idiomas tengan las mismas claves y huecos. Las correcciones de hablantes nativos son muy bienvenidas.

## Licencia

Frisson es software libre con licencia [GNU General Public License v3.0](LICENSE). Las contribuciones son bienvenidas con las condiciones de [CONTRIBUTING.md](CONTRIBUTING.md). El nombre y el icono se tratan en [TRADEMARKS.md](TRADEMARKS.md): se puede hacer un fork, con otro nombre.

El panel usa [Instrument Serif](https://github.com/Instrument/instrument-serif), con licencia SIL Open Font License (`popup/fuentes/OFL.txt`).

Frisson es un proyecto independiente, sin relación con YouTube, Google ni Mozilla, que no lo patrocinan ni lo respaldan. YouTube es una marca de Google LLC.
