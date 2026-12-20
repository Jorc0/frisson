<div align="center">

<img src="iconos/128.png" width="96" height="96" alt="">

# Frisson

**Escucha tus canciones como las recuerdas.**

<a href="https://chromewebstore.google.com/detail/frisson/pgjnffjmejdnnkjgbpmlblbfhjnigajd"><img src="docs/images/chrome-web-store.png" width="206" height="58" alt="Disponible en la Chrome Web Store"></a> <a href="https://addons.mozilla.org/es-ES/firefox/addon/frisson/"><img src="docs/images/firefox-get-the-addon.svg" width="172" height="60" alt="Consíguelo para Firefox"></a>

[![Licencia: GPL-3.0](https://img.shields.io/badge/licencia-GPL--3.0-ffcf40?labelColor=0e0d0c)](LICENSE)
[![Versión](https://img.shields.io/github/v/release/Jorc0/frisson?label=versi%C3%B3n&color=ffcf40&labelColor=0e0d0c)](https://github.com/Jorc0/frisson/releases/latest)
[![Firefox 140+](https://img.shields.io/badge/Firefox-140%2B-ece5d8?labelColor=0e0d0c)](#instalar)
[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/pgjnffjmejdnnkjgbpmlblbfhjnigajd?label=Chrome%20Web%20Store&color=ece5d8&labelColor=0e0d0c)](https://chromewebstore.google.com/detail/frisson/pgjnffjmejdnnkjgbpmlblbfhjnigajd)
[![11 idiomas](https://img.shields.io/badge/idiomas-11-8fa3b8?labelColor=0e0d0c)](_locales)

[Web](https://jorc0.github.io/frisson/index.es.html) · [Descargar](https://github.com/Jorc0/frisson/releases/latest) · [Cuéntanos qué tal](https://github.com/Jorc0/frisson/issues/new?template=feedback.yml) · [Read in English](README.md)

<img src="docs/images/demo.es.gif" width="800" alt="Frisson en un vídeo: el panel dice «En la habitación de al lado» en letras grises borrosas y el visualizador está gris; se pulsa Q, el nombre pasa a un «Original» dorado, el vello dibujado se eriza y el visualizador se llena de color">

*El GIF no tiene sonido, y el sonido es lo importante: **[míralo con sonido](https://jorc0.github.io/frisson/images/demo.es.mp4)** (13 s), o el **[vídeo de dos minutos con una subida y un drop enteros](https://youtu.be/7JsHS8rSOoU)**.*

</div>

## Qué es

Una extensión del navegador para YouTube que pone cualquier canción como la oíste una vez: por la megafonía del cole en el recreo, a través de la pared de la fiesta de al lado, en un disco viejo, en la radio del coche de tu padre. Elige un sonido y el vídeo suena a través de él, en directo.

Una canción nunca es solo la canción: también es dónde la oíste, y oírla así otra vez trae el recuerdo con ella. A algunas personas les basta el sonido, en cualquier momento de la canción: piel de gallina, cosquillas como las del ASMR, *[frisson](https://es.wikipedia.org/wiki/Frisson)*. No le pasa a todo el mundo, ni con los mismos efectos: prueba varios y quédate con los tuyos.

Cuando quieras el contraste, pulsa **Q**: el sonido se abre a la calidad original, sin corte y sin que el vídeo vuelva a empezar.

## Cómo se usa

1. Abre un vídeo de YouTube.
2. Elige un efecto en el panel (el botón de la barra del navegador, o el botón redondo que Frisson pone en la página). Desde ese momento el vídeo suena a través de él.
3. Mueve sus deslizadores hasta que suene como el sitio que recuerdas. Mejor con auriculares.
4. Pulsa **Q** cuando quieras el original. Otra vez, para volver.

Funciona mejor con una canción de la que tengas recuerdos. Y si quieres el salto, pulsa Q justo antes del estribillo o del drop.

![Dos vistas del panel. A la izquierda, el efecto «Vídeo comprimido» puesto, con su nombre borroso en la pantalla oscura. A la derecha, ha vuelto el sonido original, la pantalla se llena de líneas doradas y los ajustes están abiertos en un cajón al lado del panel, así que los efectos siguen a la vista](docs/images/panel.es.png)

## Efectos

| Por un aparato | Lejos o a través de algo | De otra época |
|---|---|---|
| Vídeo comprimido | En la habitación de al lado | Disco de vinilo viejo |
| Altavoz de móvil | Auriculares de otro | Cinta de casete gastada |
| Llamada de teléfono | Coche con el bajo a tope | Consola de 8 bits |
| Walkie-talkie | Concierto desde fuera | **Tú** |
| Radio AM | Cueva o catedral | A tu manera |
| Megafonía de estación | Bajo el agua | |

Cada efecto tiene sus deslizadores, con el nombre de lo que cambiarías en la vida real: lo gruesa que es la pared, lo lejos del escenario que estás, lo hondo que estás bajo el agua, de qué década es el disco, lo gastada que está la cinta. *A tu manera* es el libre: graves, brillo, suciedad y temblor, mezclados como quieras. Los cambios se oyen mientras suena el vídeo.

## Más ajustes

- **Transición:** apertura (el sonido se abre en uno o dos segundos), fundido o corte; de una fracción de segundo a varios segundos.
- **Visualizador sobre el vídeo:** barras, montaña o círculo. Sale con el efecto, en gris; se llena de color cuando se abre el sonido y se va unos segundos después. Si quieres, también sin el efecto (siempre a la vista), solo en YouTube Music y sin color.
- **Empezar cada vídeo con el efecto**, para que la siguiente canción ya sea «antes».
- **Seguir con el efecto cuando YouTube pasa solo al siguiente vídeo** (desactivado de serie). Solo cuenta cuando el vídeo se acaba solo; si eliges otro a mano, empieza en calidad original.
- **Q automática en el drop (experimental, desactivada de serie):** en las canciones, el efecto entra solo cuando la música se calma y la original vuelve en el drop. Escucha los graves una fracción de segundo antes, así que, mientras está puesta, el sonido va unos 0,1 s retrasado. La Q a mano sigue funcionando.
- El volumen del efecto, los avisos sobre el vídeo y el botón redondo de la página se pueden ajustar o quitar. El panel que abre ese botón se cierra al pulsar fuera, salvo que lo claves con la chincheta.
- **Sitio en YouTube:** el botón redondo y su panel pueden ir en cualquier esquina (el panel se abre hacia el centro) o donde los arrastres, por el botón o por la parte de arriba del panel. Tirando de la esquina libre del panel lo haces más grande o más pequeño.
- **Diseño:** cuatro paneles para elegir: *Aparato* (teclas y perillas, en aluminio, grafito, nogal, rosa chicle o ejecutivo), *Clásico* (cada efecto escrito como suena), *Curva* (una gráfica de lo que el efecto le quita al sonido) y *Pedal* (un pedal de guitarra con su pulsador). El botón de la paleta, arriba en el panel, cambia de uno a otro con un clic.

Los ajustes se abren en un cajón al lado del panel (la rueda dentada de arriba), junto a *Novedades* y *Acerca de*. Tras una actualización, una etiqueta «Nuevo» junto al nombre avisa de lo que ha cambiado.

En English, Español, Português (Brasil), Français, Deutsch, Italiano, Русский, हिन्दी, 日本語, 한국어 y 简体中文. El panel sale en el idioma del navegador.

## Instalar

**Firefox** (y Zen, LibreWolf, Floorp…), versión 140 o posterior:

<a href="https://addons.mozilla.org/es-ES/firefox/addon/frisson/"><img src="docs/images/firefox-get-the-addon.svg" width="172" height="60" alt="Consíguelo para Firefox"></a>

O el mismo archivo firmado por Mozilla, desde GitHub:

1. Descarga `frisson-<versión>-firefox.xpi` de la [última versión](https://github.com/Jorc0/frisson/releases/latest).
2. Ábrelo con Firefox (o arrástralo a una ventana de Firefox) y acepta. Se queda instalado y se actualiza solo.

O para probarlo un momento: abre `about:debugging#/runtime/this-firefox`, elige **Cargar complemento temporal…** y selecciona `frisson-<versión>-firefox.zip` (o `manifest.json` en una copia clonada de este repositorio). Firefox olvida los complementos temporales al cerrarse.

**Chrome, Brave, Edge** (versión 121 o posterior). En Edge, acepta «Permitir extensiones de otras tiendas» cuando lo pregunte.

<a href="https://chromewebstore.google.com/detail/frisson/pgjnffjmejdnnkjgbpmlblbfhjnigajd"><img src="docs/images/chrome-web-store.png" width="206" height="58" alt="Disponible en la Chrome Web Store"></a>

O desde el código: descarga `frisson-<versión>-chromium.zip` de la [última versión](https://github.com/Jorc0/frisson/releases/latest) y descomprímelo, abre `chrome://extensions` (`edge://extensions` en Edge), activa el **Modo de desarrollador**, elige **Cargar descomprimida** y selecciona la carpeta donde está `manifest.json`. Esta copia no se actualiza sola: cuando hay una versión nueva, el panel enseña un botón «Actualizar».

La primera vez, el panel pide permiso para funcionar en YouTube; sin él, la extensión no hace nada.

## Cómo funciona

Todo pasa en tu navegador, con la [Web Audio API](https://developer.mozilla.org/es/docs/Web/API/Web_Audio_API). El sonido del vídeo se parte en dos: un camino queda intacto y el otro pasa por el efecto. La Q cambia de uno a otro: de golpe, con un fundido, o abriendo poco a poco los filtros del efecto hasta llegar al sonido intacto y pasarle el relevo.

```mermaid
flowchart LR
  V[Vídeo de YouTube] --> D[Sonido intacto]
  V --> E[Efecto: filtros, cuerpo, distorsión,<br>sala, eco, ruido, vaivén]
  D --> M((Q))
  E --> M
  M --> S[Altavoces]
  M --> A[Visualizador]
```

No se descarga, se recodifica ni se sube nada: el vídeo no cambia, solo lo que te llega a los oídos.

## Preguntas

**¿Funciona fuera de YouTube?** Solo en las páginas de YouTube (`www`, `m` y `music.youtube.com`). Los vídeos incrustados en otras webs no se procesan.

**El sonido se ha callado o se oye doble.** Seguramente otra extensión que también toca el sonido de YouTube (un ecualizador, un amplificador de volumen) choca con Frisson. Desactiva una de las dos en YouTube.

**Con McAfee WebAdvisor no pasa nada.** A algunas personas, con McAfee WebAdvisor puesto, no les sale el botón redondo ni el efecto, y Frisson vuelve a funcionar al quitarlo. Lo seguimos investigando; mientras tanto, la solución es desactivar WebAdvisor mientras usas Frisson. Si te pasa, [abre un aviso](https://github.com/Jorc0/frisson/issues) con tu navegador y lo que salga en la consola.

**La Q no hace nada.** La Q no cuenta mientras escribes en un cuadro de texto, ni con Mayús, Ctrl, Alt o Cmd pulsadas. Con el panel de Frisson delante, la Q también funciona.

**¿La «calidad original» es mejor que la de YouTube?** No: es justo lo que manda YouTube. Solo suena más grande después del efecto, y ese es todo el truco.

**¿Recoge algo?** No. Mira [Privacidad](#privacidad).

## Ideas

No son promesas, solo hacia dónde podría ir. Vota o añade las tuyas en [discussions](https://github.com/Jorc0/frisson/discussions).

- Versiones de tienda para Firefox y Edge (la de Chrome ya está).
- Recordar el segundo exacto en que abrir cada canción, para que la próxima vez pase solo.
- Más efectos. Las propuestas con una referencia de la vida real («la megafonía de un estadio oída desde el aparcamiento») son las más útiles.

## Privacidad

Frisson no recoge nada ni envía nada a ningún sitio. Todo el sonido se procesa en tu navegador, y los ajustes se guardan en el almacenamiento del propio navegador. Más en [PRIVACY.md](PRIVACY.md).

## Echar una mano

- **¿Lo has probado?** [Cuéntanos qué tal](https://github.com/Jorc0/frisson/issues/new?template=feedback.yml), aunque sea en dos líneas: qué canción, qué efecto, si te dio escalofríos.
- **¿Un fallo?** [Abre un issue](https://github.com/Jorc0/frisson/issues/new?template=bug.yml).
- **¿Hablas como nativo alguno de los 11 idiomas?** Las correcciones de `_locales/<idioma>/messages.json` son muy bienvenidas. El inglés (`_locales/en`) es la referencia y lleva notas para quien traduzca.
- Para aportar código, lee antes [CONTRIBUTING.md](CONTRIBUTING.md).
- **¿Quieres dar las gracias?** Frisson es gratis y lo seguirá siendo. Si te dio escalofríos, puedes invitarme a un café en [Ko-fi](https://ko-fi.com/jorc0) o [Buy Me a Coffee](https://buymeacoffee.com/jorc0).

## Desarrollo

Sin compilación: la carpeta es la extensión, la misma para Firefox y para Chromium. Las pruebas de la lógica (parámetros de los efectos, traducciones) se lanzan con [Bun](https://bun.sh):

```sh
bun test
```

Una prueba comprueba que todos los idiomas tengan las mismas claves y huecos que el inglés. `node herramientas/empaquetar.mjs` hace los dos paquetes de tienda (Firefox y Chromium) en `web-ext-artifacts/`.

## Licencia

Frisson es software libre con licencia [GNU General Public License v3.0](LICENSE). Las contribuciones son bienvenidas con las condiciones de [CONTRIBUTING.md](CONTRIBUTING.md). El nombre y el icono se tratan en [TRADEMARKS.md](TRADEMARKS.md): se puede hacer un fork, con otro nombre.

El panel usa [Archivo](https://github.com/Omnibus-Type/Archivo), [Instrument Serif](https://github.com/Instrument/instrument-serif) y [Schibsted Grotesk](https://github.com/schibsted/schibsted-grotesk), con licencia SIL Open Font License (`popup/fuentes/OFL.txt`), y dibujos de [Lucide](https://lucide.dev), con licencia ISC (`popup/iconos.js`).

Frisson es un proyecto independiente, sin relación con YouTube, Google ni Mozilla, que no lo patrocinan ni lo respaldan. YouTube y Chrome son marcas de Google LLC; su uso está sujeto a los permisos de Google. Firefox es una marca de la Mozilla Foundation en EE. UU. y otros países.
