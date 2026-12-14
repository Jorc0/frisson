// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2026 Jorc0
// Saca una vez el refresh token de la Chrome Web Store y lo guarda como CWS_REFRESH_TOKEN en
// <secretos>/chrome-frisson.env (<secretos> es FRISSON_SECRETOS o B:/Apps/config/secretos).
// Abre el navegador para iniciar sesión con la cuenta dueña de Frisson en la tienda y recoge la respuesta en
// http://localhost:8779/ (si el cliente OAuth es de tipo «Aplicación web», esa dirección tiene que estar en sus
// «URI de redireccionamiento autorizados»; los de tipo «Escritorio» la aceptan sin más). No 8765: Windows puede
// reservar puertos sueltos (netsh interface ipv4 show excludedportrange protocol=tcp) y entonces no deja escuchar.
// Uso: node herramientas/chrome-token.mjs
import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const ARCHIVO = path.join(process.env.FRISSON_SECRETOS ?? 'B:/Apps/config/secretos', 'chrome-frisson.env');
const PUERTO = 8779;
const VUELTA = `http://localhost:${PUERTO}/`;

const texto = fs.readFileSync(ARCHIVO, 'utf8');
const leer = n => texto.match(new RegExp(`^\\s*${n}\\s*=\\s*(.*?)\\s*$`, 'm'))?.[1];
const cliente = leer('CWS_CLIENT_ID'), secreto = leer('CWS_CLIENT_SECRET');
if (!cliente || !secreto) throw new Error(`Faltan CWS_CLIENT_ID o CWS_CLIENT_SECRET en ${ARCHIVO}`);

const estadoEsperado = crypto.randomUUID();
const url = `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
  client_id: cliente, redirect_uri: VUELTA, response_type: 'code', access_type: 'offline', prompt: 'consent',
  scope: 'https://www.googleapis.com/auth/chromewebstore', state: estadoEsperado,
})}`;

// Dos servidores, IPv4 e IPv6: «localhost» puede ir a cualquiera de los dos según el navegador.
const codigo = await new Promise((resolver, fallar) => {
  const servidores = ['127.0.0.1', '::1'].map(host => http.createServer((pet, res) => {
    const q = new URL(pet.url, VUELTA).searchParams;
    if (!q.has('code') && !q.has('error')) { res.writeHead(404).end(); return; }
    const bien = q.get('state') === estadoEsperado && q.has('code');
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' })
      .end(bien ? 'Listo: ya puedes cerrar esta pestaña.' : `Algo falló: ${q.get('error') ?? 'estado distinto'}`);
    for (const s of servidores) s.close();
    if (bien) resolver(q.get('code'));
    else fallar(new Error(`Google respondió ${q.get('error') ?? 'con un estado distinto'}`));
  }).listen(PUERTO, host));
  console.log(`Abre esto si el navegador no se abre solo:\n${url}`);
  // explorer.exe no abre direcciones tan largas con «&», y «start» de cmd las corta en el primer «&».
  execFile('rundll32.exe', ['url.dll,FileProtocolHandler', url]);
});

const r = await fetch('https://oauth2.googleapis.com/token', {
  method: 'POST',
  body: new URLSearchParams({
    code: codigo, client_id: cliente, client_secret: secreto, redirect_uri: VUELTA, grant_type: 'authorization_code',
  }),
});
const respuesta = await r.json();
if (!respuesta.refresh_token) throw new Error(`Google no dio refresh token: ${JSON.stringify(respuesta)}`);

const linea = `CWS_REFRESH_TOKEN=${respuesta.refresh_token}`;
fs.writeFileSync(ARCHIVO, leer('CWS_REFRESH_TOKEN') !== undefined
  ? texto.replace(/^\s*CWS_REFRESH_TOKEN\s*=.*$/m, () => linea)
  : `${texto.replace(/\s*$/, '')}\n${linea}\n`);
console.log(`Guardado CWS_REFRESH_TOKEN en ${ARCHIVO}.`);
