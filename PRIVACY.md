# Privacy

Frisson does not collect, store or send any personal data.

- **No data sent.** The extension sends nothing about you anywhere: no analytics, no telemetry, no ads, no remote code. Everything it runs ships inside the package.
- **Update checks.** Store installs make no network requests of their own. A copy installed from GitHub that can't update itself (an unzipped folder in Chrome, a temporary add-on in Firefox) asks GitHub once a day which is the latest version (`api.github.com/repos/Jorc0/frisson/releases/latest`), to show an «Update» button; it sends nothing but that request. The signed Firefox file from GitHub is updated by Firefox itself, which reads `jorc0.github.io/frisson/updates.json` like it does for any add-on.
- **Audio stays in your browser.** The sound of the video is processed on your device with the Web Audio API and is never recorded or uploaded.
- **Settings** (chosen effect, slider positions, options) are saved with the browser's `storage.sync` area. If you use your browser's own sync (for example a Firefox account), the browser may copy them to your other devices; Frisson itself never sees or sends them.
- **Permissions:**
  - `storage`: to remember your settings.
  - Access to `www.youtube.com`, `m.youtube.com` and `music.youtube.com`: to process the audio of the video on those pages. It is requested from the panel and can be withdrawn at any time in the browser's extension settings. Frisson reads nothing else on the page (no history, no account, no comments).

Questions: open an issue at https://github.com/Jorc0/frisson/issues.
