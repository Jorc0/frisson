// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2026 Jorc0
// El tema, antes de pintar nada: el de chrome.storage llega tarde y se vería un destello del de serie.
// popup.js lo deja aquí apuntado cada vez que cambia.
document.documentElement.dataset.tema = localStorage.getItem('yfr-tema') || 'aluminio';
