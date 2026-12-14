# Frisson

*[Leer en español](README.es.md)*

A browser extension for YouTube built around one moment: the music has been muffled, far away or broken the whole time, and then suddenly it is whole. You choose when. Press **Q** and the sound opens up to full quality, with no cut and no restart.

That jump is a classic way to get *frisson*, the chills some music gives you. Films do it when a song leaves the room next door and fills the screen; DJs do it with a filter sweep before the drop. Frisson lets you do it to any YouTube video, by hand, at the exact second you want.

![The panel: the effect, its controls and the hair that stands up when the sound opens](docs/images/panel.png)

> Version 0.6 for Firefox and Firefox-based browsers ([what changed](CHANGELOG.md)). **Tried it? [Tell us how it went](https://github.com/Jorc0/frisson/issues/new?template=feedback.yml)**, even in two lines. Bugs go to [issues](https://github.com/Jorc0/frisson/issues/new?template=bug.yml), questions and ideas to [discussions](https://github.com/Jorc0/frisson/discussions).

## How to use it

1. Open a video on YouTube.
2. Pick an effect in the panel (the toolbar button, or the round button Frisson adds to the page). From then on the video plays through it.
3. Press **Q** when the song is about to hit. Press it again to go back.

The degraded sound is on purpose: it is the "before" that makes the "after" hit.

## Effects

| Through a device | Far away or through something | From another era |
|---|---|---|
| Compressed video | The room next door | Old vinyl record |
| Phone speaker | Someone else's headphones | Worn-out cassette |
| Phone call | Car with the bass cranked | 8-bit console |
| Walkie-talkie | Concert from outside | |
| AM radio | Cave or cathedral | |
| Station announcement | Underwater | |

Every effect has its own sliders, named after what you would change in real life: how thick the wall is, how far from the stage you stand, how deep you are under water, what decade the record is from, how worn the tape is. Changes are heard while the video plays.

## More settings

- **Transition:** opens up (the sound blooms over a second or two), crossfade, or instant; duration from a fraction of a second to several seconds.
- **Visualizer over the video:** bars, mountain or circle. Grey while the effect is on, in colour when the sound opens.
- **Start every video with the effect**, so the next song is already "before".
- **Keep the effect when YouTube autoplays the next video** (off by default). Only applies when a video ends on its own; picking another video by hand always starts in full quality.
- Effect volume, short notices over the video, and the round on-page button can be adjusted or turned off.

Available in English, Español, Português (Brasil), Français, Deutsch, Italiano, Русский, हिन्दी, 日本語, 한국어 and 简体中文. The panel follows the browser language.

## Install

From the store: *coming soon on addons.mozilla.org*.

From source (Firefox 128 or later, Zen, LibreWolf, Floorp…):

1. Download or clone this repository.
2. Open `about:debugging#/runtime/this-firefox` and choose **Load Temporary Add-on…**.
3. Select `manifest.json`.

The first time, the panel asks for permission to work on YouTube; without it the extension does nothing.

A Chromium build (Chrome, Edge, Brave) is planned but not tested yet.

## Things to know

- Only YouTube's own pages are processed (`www`, `m` and `music.youtube.com`). Videos embedded in other sites are not.
- Other extensions that also process YouTube audio (equalizers, volume boosters) can clash with Frisson. If the sound goes silent or doubles, turn one of them off for YouTube.
- Q does nothing while you type in a text box.

## Privacy

Frisson collects nothing and sends nothing anywhere. All audio processing happens in your browser with the Web Audio API; your settings are kept in the browser's own storage. Details in [PRIVACY.md](PRIVACY.md).

## Development

No build step: the folder is the extension. Tests for the pure logic (effect parameters, translations) run with [Bun](https://bun.sh):

```sh
bun test
```

Translations live in `_locales/<language>/messages.json`. English (`_locales/en`) is the reference and carries notes for translators; a test checks every language has the same keys and placeholders. Corrections from native speakers are very welcome.

## License

Frisson is free software under the [GNU General Public License v3.0](LICENSE). Contributions are welcome under the terms in [CONTRIBUTING.md](CONTRIBUTING.md). The name and icon are covered in [TRADEMARKS.md](TRADEMARKS.md): forks are welcome, under a different name.

The panel uses [Instrument Serif](https://github.com/Instrument/instrument-serif) under the SIL Open Font License (`popup/fuentes/OFL.txt`).

Frisson is an independent project. It is not affiliated with, endorsed or sponsored by YouTube, Google or Mozilla. YouTube is a trademark of Google LLC.
