// Fuentes autoalojadas (sin peticiones a Google):
// - Archivo variable, ejes de ancho 62–100 y peso 300–800: la versión condensada es la
//   tipografía de impacto y la normal es el texto. Una sola descarga para las dos.
// - JetBrains Mono 400 solo para rótulos tipo etiqueta (REF, tallas, índices).
// Se recortan a los glifos del español, llevan hash en el nombre (caché inmutable) y una
// fuente de respaldo con métricas ajustadas para que el diseño no salte al cargar.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import subsetFont from 'subset-font';
import { createFontStack } from '@capsizecss/core';
import archivo from '@capsizecss/metrics/archivo';
import jetbrains from '@capsizecss/metrics/jetBrainsMono';
import arial from '@capsizecss/metrics/arial';

const OUT_DIR = 'public/fonts';
fs.rmSync(OUT_DIR, { recursive: true, force: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

let chars = '';
for (let c = 0x20; c <= 0x7e; c++) chars += String.fromCharCode(c);
for (let c = 0xa0; c <= 0xff; c++) chars += String.fromCharCode(c);
chars += [0x2013, 0x2014, 0x2018, 0x2019, 0x201c, 0x201d, 0x2026, 0x2022, 0x2192, 0x2190, 0x2197, 0x2212, 0x00d7]
  .map((c) => String.fromCharCode(c))
  .join('');

const hash = (buf) => crypto.createHash('md5').update(buf).digest('hex').slice(0, 8);

async function build(src, base, opts = {}) {
  const input = fs.readFileSync(src);
  const out = await subsetFont(input, chars, { targetFormat: 'woff2', ...opts });
  const name = `${base}.${hash(out)}.woff2`;
  fs.writeFileSync(path.join(OUT_DIR, name), out);
  console.log(`${name}: ${(input.length / 1024).toFixed(1)} KB → ${(out.length / 1024).toFixed(1)} KB`);
  return `/fonts/${name}`;
}

const archivoHref = await build('node_modules/@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2', 'archivo', {
  variationAxes: { wdth: { min: 62, max: 100 }, wght: { min: 300, max: 800 } },
});
const monoHref = await build('node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2', 'mono');

const text = createFontStack([archivo, arial], { fontFaceFormat: 'styleString' });
const mono = createFontStack([jetbrains, { ...arial, familyName: 'Courier New' }], { fontFaceFormat: 'styleString' });

const css = `/* Generado por scripts/fuentes.mjs — no editar a mano. */
@font-face {
  font-family: 'Archivo';
  src: url('${archivoHref}') format('woff2');
  font-weight: 300 800;
  font-stretch: 62% 100%;
  font-style: normal;
  font-display: swap;
}
@font-face {
  font-family: 'JetBrains Mono';
  src: url('${monoHref}') format('woff2');
  font-weight: 400;
  font-style: normal;
  font-display: swap;
}
${text.fontFaces}
${mono.fontFaces}
:root {
  --font: ${text.fontFamily}, system-ui, sans-serif;
  --font-mono: ${mono.fontFamily}, ui-monospace, monospace;
}
`;

fs.writeFileSync('src/styles/fuentes.css', css);
fs.writeFileSync('src/data/fuentes.json', JSON.stringify({ archivo: archivoHref, mono: monoHref }, null, 2) + '\n');
console.log('→ src/styles/fuentes.css, src/data/fuentes.json');
