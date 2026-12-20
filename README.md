<div align="center">

<img src="iconos/128.png" width="96" height="96" alt="">

# Frisson

**Hear your songs the way you remember them.**

<a href="https://chromewebstore.google.com/detail/frisson/pgjnffjmejdnnkjgbpmlblbfhjnigajd"><img src="docs/images/chrome-web-store.png" width="206" height="58" alt="Available in the Chrome Web Store"></a> <a href="https://addons.mozilla.org/firefox/addon/frisson/"><img src="docs/images/firefox-get-the-addon.svg" width="172" height="60" alt="Get the add-on for Firefox"></a>

[![License: GPL-3.0](https://img.shields.io/badge/license-GPL--3.0-ffcf40?labelColor=0e0d0c)](LICENSE)
[![Release](https://img.shields.io/github/v/release/Jorc0/frisson?color=ffcf40&labelColor=0e0d0c)](https://github.com/Jorc0/frisson/releases/latest)
[![Firefox 140+](https://img.shields.io/badge/Firefox-140%2B-ece5d8?labelColor=0e0d0c)](#install)
[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/pgjnffjmejdnnkjgbpmlblbfhjnigajd?label=Chrome%20Web%20Store&color=ece5d8&labelColor=0e0d0c)](https://chromewebstore.google.com/detail/frisson/pgjnffjmejdnnkjgbpmlblbfhjnigajd)
[![11 languages](https://img.shields.io/badge/languages-11-8fa3b8?labelColor=0e0d0c)](_locales)

[Website](https://jorc0.github.io/frisson/) · [Download](https://github.com/Jorc0/frisson/releases/latest) · [Tell us how it went](https://github.com/Jorc0/frisson/issues/new?template=feedback.yml) · [Leer en español](README.es.md)

<img src="docs/images/demo.gif" width="800" alt="Frisson on a video: the panel says 'The room next door' in blurred grey letters and the visualizer is grey; Q is pressed, the name turns into a gold 'Original', the drawn hairs stand up and the visualizer fills with colour">

*The GIF has no sound, and the sound is the point: **[watch it with sound](https://jorc0.github.io/frisson/images/demo.mp4)** (13 s), or the **[two-minute video with a full build-up and drop](https://youtu.be/L-2OfanP994)**.*

</div>

## What it is

A browser extension for YouTube that plays any song the way you once heard it: over the school PA at break time, through the wall of a party next door, on an old record, on your dad's car radio. Pick a sound and the video plays through it, live.

A song is never just the song: it is also where you heard it, and hearing it that way again brings the memory with it. For some people the sound alone is enough, at any moment of the song: goosebumps, ASMR-like tingles, *[frisson](https://en.wikipedia.org/wiki/Frisson)*. Not everyone feels it, and not with the same effects, so try a few and keep your own.

When you want the contrast, press **Q**: the sound opens up to full quality, with no cut and no restart.

## How to use it

1. Open a video on YouTube.
2. Pick an effect in the panel (the toolbar button, or the round button Frisson adds to the page). From then on the video plays through it.
3. Move its sliders until it sounds like the place you remember. Headphones help.
4. Press **Q** whenever you want the original. Press it again to go back.

It works best with a song you have memories of. And if you want the jump, press Q right before the chorus or the drop.

![Two views of the panel. Left: the «Compressed video» effect is on, its name blurred on the dark screen. Right: the original sound is back, gold lines fill the screen, and the settings are open in a drawer beside the panel, so the effects stay in view](docs/images/panel.png)

## Effects

| Through a device | Far away or through something | From another era |
|---|---|---|
| Compressed video | The room next door | Old vinyl record |
| Phone speaker | Someone else's headphones | Worn-out cassette |
| Phone call | Car with the bass cranked | 8-bit console |
| Walkie-talkie | Concert from outside | **Yours** |
| AM radio | Cave or cathedral | Your own |
| Station announcement | Underwater | |

Every effect has its own sliders, named after what you would change in real life: how thick the wall is, how far from the stage you stand, how deep you are under water, what decade the record is from, how worn the tape is. *Your own* is the free one: bass, brightness, grit and wobble, mixed however you like. Changes are heard while the video plays.

## More settings

- **Transition:** opens up (the sound blooms over a second or two), crossfade, or instant; duration from a fraction of a second to several seconds.
- **Visualizer over the video:** bars, mountain or circle. It appears with the effect, grey, bursts into colour when the sound opens and fades out a few seconds later. Optionally, also without the effect (always on), only on YouTube Music, and without colour.
- **Start every video with the effect**, so the next song is already "before".
- **Keep the effect when YouTube autoplays the next video** (off by default). Only applies when a video ends on its own; picking another video by hand always starts in full quality.
- **Automatic Q at the drop (experimental, off by default):** in songs, the effect comes in by itself when the music calms down and the original comes back at the drop. It listens to the bass a split second ahead, so the sound is delayed by about 0.1 s while it is on. Q still works by hand.
- Effect volume, short notices over the video, and the round on-page button can be adjusted or turned off. The panel opened from that button closes when you click outside it, unless you pin it open.
- **Place on YouTube:** the round button and its panel can sit in any corner (the panel opens towards the middle) or anywhere you drag them, by the button or by the panel's top. Pull the panel's free corner to make it bigger or smaller.
- **Design:** four panels to choose from: *Device* (keys and knobs, in aluminum, graphite, walnut, bubblegum or executive), *Classic* (each effect written the way it sounds), *Curve* (a graph of what the effect takes away from the sound) and *Pedal* (a guitar pedal with its footswitch). The palette button at the top of the panel switches between them in one click.

Settings open in a drawer beside the panel (the gear at the top), next to *What's new* and *About*. After an update, a small «New» tag next to the name points to what changed.

Available in English, Español, Português (Brasil), Français, Deutsch, Italiano, Русский, हिन्दी, 日本語, 한국어 and 简体中文. The panel follows the browser language.

## Install

**Firefox** (and Zen, LibreWolf, Floorp…), version 140 or later:

<a href="https://addons.mozilla.org/firefox/addon/frisson/"><img src="docs/images/firefox-get-the-addon.svg" width="172" height="60" alt="Get the add-on for Firefox"></a>

Or the same file signed by Mozilla, from GitHub:

1. Download `frisson-<version>-firefox.xpi` from the [latest release](https://github.com/Jorc0/frisson/releases/latest).
2. Open it with Firefox (or drag it onto a Firefox window) and accept. It stays installed and updates itself.

Or for a quick try: open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on…** and select `frisson-<version>-firefox.zip` (or `manifest.json` in a clone of this repository). Firefox forgets temporary add-ons when it closes.

**Chrome, Brave, Edge** (version 121 or later). In Edge, accept "Allow extensions from other stores" when it asks.

<a href="https://chromewebstore.google.com/detail/frisson/pgjnffjmejdnnkjgbpmlblbfhjnigajd"><img src="docs/images/chrome-web-store.png" width="206" height="58" alt="Available in the Chrome Web Store"></a>

Or from source: download `frisson-<version>-chromium.zip` from the [latest release](https://github.com/Jorc0/frisson/releases/latest) and unzip it, open `chrome://extensions` (`edge://extensions` in Edge), turn on **Developer mode**, choose **Load unpacked** and select the folder that holds `manifest.json`. This copy doesn't update itself: when there is a new version, the panel shows an «Update» button.

The first time, the panel asks for permission to work on YouTube; without it the extension does nothing.

## How it works

Everything happens in your browser with the [Web Audio API](https://developer.mozilla.org/docs/Web/API/Web_Audio_API). The video's sound is split in two: one path stays untouched, the other goes through the effect. Q moves between them, either at once, with a crossfade, or by slowly opening the effect's filters until they reach the untouched sound and then handing over to it.

```mermaid
flowchart LR
  V[YouTube video] --> D[Untouched sound]
  V --> E[Effect: filters, body, distortion,<br>room, echo, noise, wobble]
  D --> M((Q))
  E --> M
  M --> S[Speakers]
  M --> A[Visualizer]
```

Nothing is downloaded, re-encoded or uploaded: the video itself is not changed, only what reaches your ears.

## Questions

**Does it work outside YouTube?** Only YouTube's own pages (`www`, `m` and `music.youtube.com`). Videos embedded in other sites are not processed.

**The sound went silent or doubled.** Another extension that also processes YouTube audio (an equalizer, a volume booster) is probably clashing with Frisson. Turn one of them off for YouTube.

**Nothing happens with McAfee WebAdvisor.** Some people see no round button and no effect while McAfee WebAdvisor is on, and Frisson works again once it is removed. We are still looking into it; meanwhile, the way around it is to turn WebAdvisor off while you use Frisson. If it happens to you, please [open an issue](https://github.com/Jorc0/frisson/issues) with your browser and what the console shows.

**Q does nothing.** Q is ignored while you type in a text box, and with Shift, Ctrl, Alt or Cmd held. With the Frisson panel in front, Q works too.

**Is the "original quality" better than YouTube's?** No: it is exactly what YouTube sends. It only sounds bigger after the effect, which is the whole trick.

**Does it collect anything?** No. See [Privacy](#privacy).

## Ideas

Not promises, just where it could go. Vote or add yours in [discussions](https://github.com/Jorc0/frisson/discussions).

- Store versions for Firefox and Edge (Chrome is already out).
- Remember the exact second to open each song, so it happens by itself next time.
- More effects. Proposals with a real-life reference ("a stadium PA heard from the parking lot") are the most useful.

## Privacy

Frisson collects nothing and sends nothing anywhere. All audio processing happens in your browser; your settings are kept in the browser's own storage. Details in [PRIVACY.md](PRIVACY.md).

## Help out

- **Tried it?** [Tell us how it went](https://github.com/Jorc0/frisson/issues/new?template=feedback.yml), even in two lines: which song, which effect, whether you got the chills.
- **Found a bug?** [Open an issue](https://github.com/Jorc0/frisson/issues/new?template=bug.yml).
- **Speak one of the 11 languages natively?** Corrections to `_locales/<language>/messages.json` are very welcome. English (`_locales/en`) is the reference and carries notes for translators.
- Code contributions: read [CONTRIBUTING.md](CONTRIBUTING.md) first.
- **Want to say thanks?** Frisson is free and will stay free. If it gave you chills, you can buy me a coffee on [Ko-fi](https://ko-fi.com/jorc0) or [Buy Me a Coffee](https://buymeacoffee.com/jorc0).

## Development

No build step: the folder is the extension, the same for Firefox and Chromium. Tests for the pure logic (effect parameters, translations) run with [Bun](https://bun.sh):

```sh
bun test
```

A test checks every language has the same keys and placeholders as English. `node herramientas/empaquetar.mjs` builds the two store packages (Firefox and Chromium) into `web-ext-artifacts/`.

## License

Frisson is free software under the [GNU General Public License v3.0](LICENSE). Contributions are welcome under the terms in [CONTRIBUTING.md](CONTRIBUTING.md). The name and icon are covered in [TRADEMARKS.md](TRADEMARKS.md): forks are welcome, under a different name.

The panel uses [Archivo](https://github.com/Omnibus-Type/Archivo), [Instrument Serif](https://github.com/Instrument/instrument-serif) and [Schibsted Grotesk](https://github.com/schibsted/schibsted-grotesk) under the SIL Open Font License (`popup/fuentes/OFL.txt`), and icons from [Lucide](https://lucide.dev) under the ISC License (`popup/iconos.js`).

Frisson is an independent project. It is not affiliated with, endorsed or sponsored by YouTube, Google or Mozilla. YouTube and Chrome are trademarks of Google LLC; use of these trademarks is subject to Google Permissions. Firefox is a trademark of the Mozilla Foundation in the U.S. and other countries.
