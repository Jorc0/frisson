# Contributing

Thanks for wanting to help. The most useful things right now:

- **Feedback:** did it give you chills, and with which song and effect? [Tell us](https://github.com/Jorc0/frisson/issues/new?template=feedback.yml).
- **Translations:** native speakers checking `_locales/<language>/messages.json`. English (`_locales/en`) is the reference and its `description` fields explain each text. Keep `{placeholders}` as they are and keep texts short: the panel is 340 px wide.
- **Bugs:** with the browser, version and video where it happened.

## Code

- No build step and no dependencies at runtime. Keep it that way: stores reject remote code, and a small extension is easier to trust.
- Run `bun test` before sending a pull request.
- Comments and names in the code are in Spanish; that is fine to keep or to follow.
- New source files start with `// SPDX-License-Identifier: GPL-3.0-only`.

## Contributor licence agreement

Frisson is GPL-3.0 and will stay free. So that the author can keep maintaining it, publish it in stores and offer it under other terms in the future if needed, contributions come with this agreement. By opening a pull request you confirm that:

1. The contribution is your own work, or you have the right to submit it.
2. You license it to everyone under the GPL-3.0, like the rest of the project.
3. You also grant Jorc0, the project's author, a perpetual, worldwide, non-exclusive, royalty-free and irrevocable licence to use, copy, modify, distribute, sublicense and relicense your contribution, including under licences other than the GPL-3.0.
4. You keep the copyright of your contribution and may use it however you like.

If you do not agree, please open an issue describing the change instead of a pull request.
