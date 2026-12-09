// Fotos del catálogo de consulta (ropa de mujer y prendas sueltas de hombre).
//
// Por cada prenda de scripts/catalogo.config.mjs:
//   1. Recorta lo pedido (texto, logos o marcas de agua quedan fuera) o separa los collages
//      por las franjas lisas que dividen sus fotos.
//   2. Quita los bordes lisos (barras de WhatsApp, márgenes blancos) sin tocar la foto.
//   3. Exporta AVIF en 360/540/720 y un WebP de respaldo en 540, sin ampliar nunca el original.
//   4. Escribe src/data/catalogo.json (lo lee el sitio) y hojas de revisión en .cache/.
// Las fotos no se retocan ni se generan: solo se recortan.
//
// Uso: npm run catalogo   (lee _material/dic/, escribe public/catalogo/ y src/data/catalogo.json)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';
import { prendas, categorias, PRECIO_JEAN } from './catalogo.config.mjs';

const DIR = '_material/dic';
const OUT = 'public/catalogo';
const CACHE = '.cache/catalogo.json';
const ANCHOS = [360, 540, 720];
const RESPALDO = 540;
// SECO=1: solo calcula recortes y hojas de revisión, sin exportar ni tocar public/
const SECO = !!process.env.SECO;
const EXCLUIDAS = { '098': 'captura de Instagram', 188: 'captura de Instagram', 137: '=136', 138: '=139', 171: '=141', 177: '=140', 276: '=261', 280: '=259' };

fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync('.cache', { recursive: true });
const cache = fs.existsSync(CACHE) ? JSON.parse(fs.readFileSync(CACHE, 'utf8')) : {};
const nuevoCache = {};

// ---------- utilidades de imagen ----------
// fuente de una foto: el archivo, o una copia con logos tapados del color del fondo que los rodea
// (solo sobre fondo liso; { n, tapar: [[x0, y0, x1, y1], ...] } en fracciones)
const fuentes = new Map();
async function fuente(sp) {
  const archivo = path.join(DIR, `${sp.n}.jpg`);
  if (!sp.tapar) return archivo;
  const k = JSON.stringify([sp.n, sp.tapar]);
  if (fuentes.has(k)) return fuentes.get(k);
  const { data, info } = await sharp(archivo).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height;
  for (const [x0, y0, x1, y1] of sp.tapar) {
    const L = Math.round(x0 * W), T = Math.round(y0 * H), R = Math.round(x1 * W), B = Math.round(y1 * H);
    // color del fondo: mediana del contorno del rectángulo
    const borde = [];
    for (let x = L; x < R; x++) for (const y of [T, B - 1]) borde.push((y * W + x) * 3);
    for (let y = T; y < B; y++) for (const x of [L, R - 1]) borde.push((y * W + x) * 3);
    const med = [0, 1, 2].map((c) => borde.map((i) => data[i + c]).sort((a, b) => a - b)[borde.length >> 1]);
    for (let y = T; y < B; y++) for (let x = L; x < R; x++) { const i = (y * W + x) * 3; data[i] = med[0]; data[i + 1] = med[1]; data[i + 2] = med[2]; }
  }
  const buf = await sharp(data, { raw: { width: W, height: H, channels: 3 } }).png().toBuffer();
  fuentes.set(k, buf);
  return buf;
}
const leer = async (src) => {
  const { data, info } = await sharp(src).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, W: info.width, H: info.height };
};
const lum = (d, i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];

// ¿la línea (fila o columna) es lisa? desviación baja y casi sin extremos
function lisa(img, r, eje, k) {
  const { data, W } = img;
  const n = eje === 'col' ? r.h : r.w;
  let s = 0, s2 = 0, mn = 255, mx = 0;
  const paso = Math.max(1, Math.floor(n / 400));
  let c = 0;
  for (let j = 0; j < n; j += paso) {
    const x = eje === 'col' ? r.x + k : r.x + j;
    const y = eje === 'col' ? r.y + j : r.y + k;
    const v = lum(data, (y * W + x) * 3);
    s += v; s2 += v * v; c++;
    if (v < mn) mn = v;
    if (v > mx) mx = v;
  }
  const m = s / c;
  const sd = Math.sqrt(Math.max(0, s2 / c - m * m));
  return { ok: sd < 6 && mx - mn < 40, m };
}

// quita bordes lisos de cada lado (máximo 35 % por lado)
function sinBordes(img, r) {
  let { x, y, w, h } = r;
  const tope = (n) => Math.floor(n * 0.35);
  let t = 0;
  while (t < tope(r.h) && lisa(img, { x, y: y + t, w, h: 1 }, 'fila', 0).ok) t++;
  let b = 0;
  while (b < tope(r.h) && lisa(img, { x, y: y + h - 1 - b, w, h: 1 }, 'fila', 0).ok) b++;
  y += t; h -= t + b;
  let l = 0;
  while (l < tope(r.w) && lisa(img, { x: x + l, y, w: 1, h }, 'col', 0).ok) l++;
  let d = 0;
  while (d < tope(r.w) && lisa(img, { x: x + w - 1 - d, y, w: 1, h }, 'col', 0).ok) d++;
  x += l; w -= l + d;
  return { x, y, w, h };
}

// separa por franjas lisas a lo largo de un eje; devuelve los tramos con contenido
function cortes(img, r, eje) {
  const n = eje === 'col' ? r.w : r.h;
  const lisas = [];
  for (let k = 0; k < n; k++) lisas.push(lisa(img, r, eje, k).ok);
  const tramos = [];
  let ini = null;
  for (let k = 0; k <= n; k++) {
    const contenido = k < n && !lisas[k];
    if (contenido && ini === null) ini = k;
    if (!contenido && ini !== null) { tramos.push([ini, k - 1]); ini = null; }
  }
  // tramos muy finos (ruido de una franja) se descartan
  const min = n * 0.12;
  const buenos = tramos.filter(([a, b]) => b - a + 1 >= min);
  return buenos.map(([a, b]) => (eje === 'col' ? { x: r.x + a, y: r.y, w: b - a + 1, h: r.h } : { x: r.x, y: r.y + a, w: r.w, h: b - a + 1 }));
}

function partes(img) {
  const todo = sinBordes(img, { x: 0, y: 0, w: img.W, h: img.H });
  const out = [];
  for (const c of cortes(img, todo, 'col')) {
    const filas = cortes(img, c, 'fila');
    for (const f of filas.length ? filas : [c]) {
      const sub = cortes(img, f, 'col');
      for (const s of sub.length ? sub : [f]) out.push(sinBordes(img, s));
    }
  }
  return out;
}

const fr = (img, [x, y, w, h]) => ({ x: Math.round(img.W * x), y: Math.round(img.H * y), w: Math.round(img.W * w), h: Math.round(img.H * h) });

// Collages sin franja entre fotos: cada caja [x0, y0, x1, y1] es aproximada (fracciones) y
// cada borde interior se ajusta a la costura real más cercana (±5 %), donde el salto de
// luminosidad entre columnas o filas vecinas es máximo. Se dejan 3 px de margen por la costura.
function costura(img, eje, k0, a, b) {
  const { data, W, H } = img;
  const N = eje === 'v' ? W : H;
  const win = Math.round(N * 0.05);
  let mejor = k0, max = -1;
  for (let k = Math.max(2, k0 - win); k <= Math.min(N - 2, k0 + win); k++) {
    let s = 0, c = 0;
    for (let j = a; j < b; j += 2) {
      const i1 = eje === 'v' ? (j * W + k) * 3 : (k * W + j) * 3;
      const i0 = eje === 'v' ? (j * W + k - 2) * 3 : ((k - 2) * W + j) * 3;
      s += Math.abs(lum(data, i1) - lum(data, i0));
      c++;
    }
    if (s / c > max) { max = s / c; mejor = k; }
  }
  return mejor;
}
function caja(img, [x0, y0, x1, y1]) {
  const { W, H } = img;
  const px = (f, N) => Math.round(f * N);
  let L = px(x0, W), T = px(y0, H), R = px(x1, W), B = px(y1, H);
  const m = 3;
  if (x0 > 0) L = costura(img, 'v', L, T, B) + m;
  if (x1 < 1) R = costura(img, 'v', R, T, B) - 1 - m;
  if (y0 > 0) T = costura(img, 'h', T, L, R) + m;
  if (y1 < 1) B = costura(img, 'h', B, L, R) - 1 - m;
  return sinBordes(img, { x: L, y: T, w: R - L, h: B - T });
}

// ---------- exportar ----------
async function exportar(n, r, base, src, extra) {
  const sale = [...new Set([...ANCHOS.filter((a) => a < r.w), Math.min(r.w, ANCHOS.at(-1))])].sort((a, b) => a - b);
  const webp = Math.min(RESPALDO, r.w);
  const clave = crypto.createHash('md5').update(JSON.stringify([n, r, sale, webp, extra ?? null, fs.statSync(path.join(DIR, `${n}.jpg`)).size])).digest('hex');
  const archivos = [...sale.map((a) => `${base}-${a}.avif`), `${base}-${webp}.webp`];
  nuevoCache[base] = clave;
  if (SECO) return { sale, webp };
  if (cache[base] === clave && archivos.every((f) => fs.existsSync(path.join(OUT, f)))) return { sale, webp };
  const s = () => sharp(src).extract({ left: r.x, top: r.y, width: r.w, height: r.h });
  for (const a of sale) await s().resize({ width: a, kernel: 'lanczos3' }).avif({ quality: 56, effort: 5 }).toFile(path.join(OUT, `${base}-${a}.avif`));
  await s().resize({ width: webp, kernel: 'lanczos3' }).webp({ quality: 78, effort: 5 }).toFile(path.join(OUT, `${base}-${webp}.webp`));
  return { sale, webp };
}

// ---------- prendas ----------
const slug = (s) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[«»"]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const usadas = new Set();
const salida = [];
const hoja = [];
const slugs = new Set();
for (const p of prendas) {
  const linea = p.linea ?? 'mujer';
  const pref = linea === 'hombre' ? 'H' : 'M';
  const codigo = `${pref}-${p.c}`;
  const grupos = p.colores ?? [{ n: null, f: p.f ?? [p.c] }];
  const fotos = [];
  const colores = [];
  let primera = null;
  for (const g of grupos) {
    const desde = fotos.length;
    for (const spec of g.f) {
      const sp = typeof spec === 'string' ? { n: spec } : spec;
      usadas.add(sp.n);
      const src = await fuente(sp);
      const img = await leer(src);
      let regiones;
      if (sp.cajas) regiones = sp.cajas.map((c) => caja(img, c));
      else if (sp.partes) {
        regiones = partes(img);
        if (sp.usar) regiones = sp.usar.map((k) => regiones[k]);
      } else if (sp.r) regiones = [sinBordes(img, fr(img, sp.r))];
      else regiones = [sinBordes(img, { x: 0, y: 0, w: img.W, h: img.H })];
      for (const r of regiones) {
        const id = `${p.c}-${fotos.length + 1}`;
        const { sale, webp } = await exportar(sp.n, r, id, src, sp.tapar);
        if (!primera) primera = { n: sp.n, src, r };
        fotos.push({ id, w: r.w, h: r.h, anchos: sale, webp });
        hoja.push({ n: sp.n, src, r, rotulo: `${codigo} · ${fotos.length}${g.n ? ' · ' + g.n : ''}` });
      }
    }
    if (g.n) colores.push({ nombre: g.n, desde, hasta: fotos.length });
  }
  // foto para la vista previa del enlace (WhatsApp, redes): JPEG, que todas las apps leen
  const og = `${p.c}-og.jpg`;
  const claveOg = crypto.createHash('md5').update(JSON.stringify([primera.n, primera.r, 'og1', fs.statSync(path.join(DIR, `${primera.n}.jpg`)).size])).digest('hex');
  nuevoCache[og] = claveOg;
  if (!SECO && !(cache[og] === claveOg && fs.existsSync(path.join(OUT, og)))) {
    await sharp(primera.src).extract({ left: primera.r.x, top: primera.r.y, width: primera.r.w, height: primera.r.h }).resize({ width: Math.min(600, primera.r.w) }).jpeg({ quality: 78, mozjpeg: true }).toFile(path.join(OUT, og));
  }
  let s = `${slug(p.n)}-${p.c}`;
  if (slugs.has(s)) throw new Error(`slug repetido ${s}`);
  slugs.add(s);
  for (const t of p.t) if (t !== 'hombre' && !categorias[t]) throw new Error(`categoría desconocida ${t} en ${p.c}`);
  // precio solo para los jeans; en un conjunto (nombre que no empieza por «Jean») es el del jean
  const conJean = p.t.includes('jeans') || p.jean;
  const precio = conJean ? { precio: PRECIO_JEAN, ...(/^jean\b/i.test(p.n) ? {} : { soloJean: true }) } : {};
  salida.push({ codigo, linea, slug: s, nombre: p.n, cats: p.t, og: `/catalogo/${og}`, fotos, ...precio, ...(colores.length ? { colores } : {}) });
  console.log(`${codigo} ${p.n}: ${fotos.length} foto(s)${colores.length ? ' · ' + colores.map((c) => c.nombre).join('/') : ''}`);
}

// ---------- cobertura: ninguna foto se queda por fuera sin motivo ----------
const sobrantes = [];
for (let i = 24; i <= 298; i++) {
  const n = String(i).padStart(3, '0');
  if (!usadas.has(n) && !(n in EXCLUIDAS) && !(String(i) in EXCLUIDAS)) sobrantes.push(n);
}
console.log(sobrantes.length ? `SIN USAR: ${sobrantes.join(' ')}` : 'Cobertura completa: 024–298 usadas o excluidas con motivo.');

// limpia exportaciones viejas que ya no corresponden a ninguna foto
const vigentes = new Set(Object.keys(nuevoCache));
for (const f of fs.readdirSync(OUT)) {
  const base = f.replace(/-\d+\.(avif|webp)$/, '');
  if (!vigentes.has(base)) fs.rmSync(path.join(OUT, f));
}
fs.writeFileSync(CACHE, JSON.stringify(nuevoCache));

const cats = Object.fromEntries(Object.entries(categorias).map(([k, v]) => [k, v]));
fs.writeFileSync('src/data/catalogo.json', JSON.stringify({ categorias: cats, prendas: salida }, null, 1) + '\n');

// ---------- hojas de revisión (no se publican) ----------
{
  const ALTO = 300, POR = 40;
  for (let h = 0; h * POR < hoja.length; h++) {
    const lote = hoja.slice(h * POR, (h + 1) * POR);
    const piezas = [];
    let x = 0, y = 0, fila = 0;
    const ANCHO = 2400;
    for (const t of lote) {
      const buf = await sharp(t.src).extract({ left: t.r.x, top: t.r.y, width: t.r.w, height: t.r.h }).resize({ height: ALTO }).toBuffer();
      const m = await sharp(buf).metadata();
      if (x + m.width > ANCHO) { x = 0; y += ALTO + 30; }
      piezas.push({ input: buf, left: x, top: y });
      const txt = t.rotulo.replace(/&/g, '&amp;').replace(/</g, '&lt;');
      piezas.push({ input: Buffer.from(`<svg width="${Math.max(m.width, 60)}" height="28" xmlns="http://www.w3.org/2000/svg"><text x="2" y="20" font-size="15" font-family="Arial" fill="#000">${txt}</text></svg>`), left: x, top: y + ALTO + 1 });
      x += m.width + 8;
      fila = y + ALTO + 30;
    }
    await sharp({ create: { width: ANCHO, height: fila, channels: 3, background: '#e6e6e6' } })
      .composite(piezas)
      .jpeg({ quality: 70 })
      .toFile(`.cache/hoja-catalogo-${String(h + 1).padStart(2, '0')}.jpg`);
  }
}
console.log(`→ ${salida.length} prendas, ${hoja.length} fotos · public/catalogo, src/data/catalogo.json, .cache/hoja-catalogo-*.jpg`);
