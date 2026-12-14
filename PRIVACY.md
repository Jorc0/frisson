# Privacy

Frisson does not collect, store or send any personal data.

- **No network requests.** The extension does not contact any server: no analytics, no telemetry, no ads, no remote code. Everything it runs ships inside the package.
- **Audio stays in your browser.** The sound of the video is processed on your device with the Web Audio API and is never recorded or uploaded.
- **Settings** (chosen effect, slider positions, options) are saved with the browser's `storage.sync` area. If you use your browser's own sync (for example a Firefox account), the browser may copy them to your other devices; Frisson itself never sees or sends them.
- **Permissions:**
  - `storage`: to remember your settings.
  - Access to `www.youtube.com`, `m.youtube.com` and `music.youtube.com`: to process the audio of the video on those pages. It is requested from the panel and can be withdrawn at any time in the browser's extension settings. Frisson reads nothing else on the page (no history, no account, no comments).

Questions: open an issue at https://github.com/Jorc0/frisson/issues.
