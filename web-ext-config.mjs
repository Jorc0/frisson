// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2026 Jorc0
// Lo que no va dentro del paquete de la extensión (web-ext build / lint).
export default {
  ignoreFiles: [
    'web-ext-config.mjs',
    'test',
    'herramientas',
    'docs',
    'lanzamiento',
    '.github',
    '*.md',
    'iconos/icono.svg',
    'iconos/512.png',
  ],
  build: { overwriteDest: true },
};
