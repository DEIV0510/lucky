// Fotos de producto y marca a partir del material original (sin generar ni retocar prendas).
//
// Por cada ficha del proveedor:
//   1. Detecta las líneas negras que separan los paneles.
//   2. En cada panel se queda con la mancha más grande (jeans + calzado del modelo):
//      así salen el logo del proveedor, el recuadro de texto y el número de página.
//   3. Centra el producto en un lienzo 2:3 con el mismo blanco del fondo original.
//   4. Exporta AVIF + WebP en varios anchos, sin ampliar nunca por encima del original.
//   5. Del frente saca además una versión con fondo transparente para el hero.
// Logo: se respeta tal cual; solo se vuelve transparente lo que queda FUERA del aro negro.
//
// Uso: npm run images   (lee _material/, escribe public/img/ y src/data/imagenes.json)
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { MATERIAL, fichas, LOGO } from './imagenes.config.mjs';

const OUT = 'public/img';
const OUT_P = `${OUT}/p`;
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT_P, { recursive: true });

const manifest = { productos: {}, logo: null };

// ---------- utilidades ----------
const leer = async (file) => {
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, W: info.width, H: info.height };
};
const minc = (d, i) => Math.min(d[i], d[i + 1], d[i + 2]);
const lum = (d, i) => (d[i] + d[i + 1] + d[i + 2]) / 3;
const tramos = (idx) => {
  const out = [];
  for (const v of idx) {
    const t = out.at(-1);
    if (t && v === t[1] + 1) t[1] = v;
    else out.push([v, v]);
  }
  return out;
};
const hex = ([r, g, b]) => '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
const mediana = (arr) => {
  const s = Float64Array.from(arr).sort();
  return s.length ? s[s.length >> 1] : 255;
};

// Líneas divisorias: columna fina (≤ 10 px) oscura en casi toda la altura, cerca del 40 % del ancho;
// y dos filas oscuras dentro de la columna izquierda.
function paneles({ data, W, H }) {
  const cols = [];
  for (let x = Math.round(W * 0.3); x < Math.round(W * 0.5); x++) {
    let n = 0;
    for (let y = 0; y < H; y++) if (lum(data, (y * W + x) * 3) < 90) n++;
    if (n / H > 0.6) cols.push(x);
  }
  const div = tramos(cols).find(([a, b]) => b - a <= 10);
  if (!div) throw new Error('sin división vertical');
  const filas = [];
  for (let y = 0; y < H; y++) {
    let n = 0;
    for (let x = 10; x < div[0] - 10; x++) if (lum(data, (y * W + x) * 3) < 90) n++;
    if (n / (div[0] - 20) > 0.7) filas.push(y);
  }
  const hs = tramos(filas).filter(([a, b]) => b - a <= 12);
  if (hs.length !== 2) throw new Error(`se esperaban 2 divisiones horizontales, hay ${hs.length}`);
  const [h1, h2] = hs;
  return {
    grande: { x: div[1] + 1, y: 0, w: W - div[1] - 1, h: H },
    chicos: [
      { x: 0, y: 0, w: div[0], h: h1[0] },
      { x: 0, y: h1[1] + 1, w: div[0], h: h2[0] - h1[1] - 1 },
      { x: 0, y: h2[1] + 1, w: div[0], h: H - h2[1] - 1 },
    ],
  };
}

// Mancha principal de un panel: máscara de «no fondo», sin las líneas de marco,
// dilatada 3 px para unir costuras y calzado; se elige la de mayor área.
function producto(img, r) {
  const { data, W } = img;
  const n = r.w * r.h;
  const fg = new Uint8Array(n);
  for (let y = 0; y < r.h; y++)
    for (let x = 0; x < r.w; x++) fg[y * r.w + x] = minc(data, ((r.y + y) * W + r.x + x) * 3) < 228 ? 1 : 0;
  // líneas de marco: solo junto a los bordes del panel (en los paneles chicos la prenda
  // ocupa casi todo el alto, así que no se puede decidir por proporción en el centro)
  const B = 12;
  for (let y = 0; y < r.h; y++) {
    if (y >= B && y < r.h - B) continue;
    let s = 0;
    for (let x = 0; x < r.w; x++) s += fg[y * r.w + x];
    if (s / r.w > 0.6) for (let x = 0; x < r.w; x++) fg[y * r.w + x] = 0;
  }
  for (let x = 0; x < r.w; x++) {
    if (x >= B && x < r.w - B) continue;
    let s = 0;
    for (let y = 0; y < r.h; y++) s += fg[y * r.w + x];
    if (s / r.h > 0.6) for (let y = 0; y < r.h; y++) fg[y * r.w + x] = 0;
  }
  // recuadro de texto del proveedor (abajo a la derecha del panel grande): su borde superior es
  // una raya negra larga y fina; se borra de la máscara todo el recuadro para no pegarlo al calzado
  if (r.h > 900) {
    for (let y = Math.round(r.h * 0.75); y < r.h; y++) {
      let run = 0, best = 0, bx1 = 0;
      for (let x = 0; x < r.w; x++) {
        if (lum(data, ((r.y + y) * W + r.x + x) * 3) < 80) { run++; if (run > best) { best = run; bx1 = x; } }
        else run = 0;
      }
      if (best >= r.w * 0.38) {
        const bx0 = bx1 - best + 1;
        for (let yy = Math.max(0, y - 2); yy < r.h; yy++)
          for (let x = Math.max(0, bx0 - 6); x <= Math.min(r.w - 1, bx1 + 6); x++) fg[yy * r.w + x] = 0;
        break;
      }
    }
  }
  // dilatación cuadrada radio 3 (dos pasadas)
  const R = 3;
  const tmp = new Uint8Array(n);
  const dil = new Uint8Array(n);
  for (let y = 0; y < r.h; y++)
    for (let x = 0; x < r.w; x++) {
      let v = 0;
      for (let k = -R; k <= R && !v; k++) {
        const xx = x + k;
        if (xx >= 0 && xx < r.w && fg[y * r.w + xx]) v = 1;
      }
      tmp[y * r.w + x] = v;
    }
  for (let y = 0; y < r.h; y++)
    for (let x = 0; x < r.w; x++) {
      let v = 0;
      for (let k = -R; k <= R && !v; k++) {
        const yy = y + k;
        if (yy >= 0 && yy < r.h && tmp[yy * r.w + x]) v = 1;
      }
      dil[y * r.w + x] = v;
    }
  // componentes conexas
  const lab = new Int32Array(n);
  let mejor = 0, mejorArea = 0, id = 0;
  const pila = new Int32Array(n);
  for (let p = 0; p < n; p++) {
    if (!dil[p] || lab[p]) continue;
    id++;
    let sp = 0, area = 0;
    pila[sp++] = p;
    lab[p] = id;
    while (sp) {
      const q = pila[--sp];
      area++;
      const qx = q % r.w, qy = (q / r.w) | 0;
      if (qx > 0 && dil[q - 1] && !lab[q - 1]) { lab[q - 1] = id; pila[sp++] = q - 1; }
      if (qx < r.w - 1 && dil[q + 1] && !lab[q + 1]) { lab[q + 1] = id; pila[sp++] = q + 1; }
      if (qy > 0 && dil[q - r.w] && !lab[q - r.w]) { lab[q - r.w] = id; pila[sp++] = q - r.w; }
      if (qy < r.h - 1 && dil[q + r.w] && !lab[q + r.w]) { lab[q + r.w] = id; pila[sp++] = q + r.w; }
    }
    if (area > mejorArea) { mejorArea = area; mejor = id; }
  }
  let x0 = r.w, y0 = r.h, x1 = -1, y1 = -1;
  for (let p = 0; p < n; p++)
    if (lab[p] === mejor && fg[p]) {
      const x = p % r.w, y = (p / r.w) | 0;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  // blanco del fondo: mediana de los píxeles claros del panel
  const R_ = [], G_ = [], B_ = [];
  for (let y = 0; y < r.h; y += 3)
    for (let x = 0; x < r.w; x += 3) {
      const i = ((r.y + y) * W + r.x + x) * 3;
      if (minc(data, i) >= 240) { R_.push(data[i]); G_.push(data[i + 1]); B_.push(data[i + 2]); }
    }
  const bg = [mediana(R_), mediana(G_), mediana(B_)];
  return { lab, mejor, bbox: { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }, bg, toca: { arriba: y0 <= 1, abajo: y1 >= r.h - 2 } };
}

// Recorte del producto en RGB: lo que no es la mancha principal se pinta del blanco del fondo.
function recorteRGB(img, r, prod, margen = 8) {
  const { data, W } = img;
  const { bbox, lab, mejor, bg } = prod;
  const x0 = Math.max(0, bbox.x - margen), y0 = Math.max(0, bbox.y - margen);
  const x1 = Math.min(r.w, bbox.x + bbox.w + margen), y1 = Math.min(r.h, bbox.y + bbox.h + margen);
  const w = x1 - x0, h = y1 - y0;
  const out = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const p = (y0 + y) * r.w + x0 + x;
      const i = ((r.y + y0 + y) * W + r.x + x0 + x) * 3;
      const o = (y * w + x) * 3;
      if (lab[p] === mejor) { out[o] = data[i]; out[o + 1] = data[i + 1]; out[o + 2] = data[i + 2]; }
      else { out[o] = bg[0]; out[o + 1] = bg[1]; out[o + 2] = bg[2]; }
    }
  return { buf: out, w, h };
}

// Lienzo 2:3 con el producto centrado (aire de ~5 % arriba y abajo).
async function lienzo({ buf, w, h }, bg) {
  let H = Math.round(h * 1.1);
  let W = Math.round((H * 2) / 3);
  if (W < Math.round(w * 1.12)) { W = Math.round(w * 1.12); H = Math.round(W * 1.5); }
  const src = await sharp(buf, { raw: { width: w, height: h, channels: 3 } }).png().toBuffer();
  return sharp({ create: { width: W, height: H, channels: 3, background: { r: bg[0], g: bg[1], b: bg[2] } } })
    .composite([{ input: src, left: Math.round((W - w) / 2), top: Math.round((H - h) / 2) }])
    .png()
    .toBuffer()
    .then((png) => ({ png, W, H }));
}

// Fondo transparente: relleno desde el borde por píxeles casi blancos y neutros;
// en el contorno, alfa según cuánto se aparta del blanco y color «sin blanco» (sin halo).
function transparente({ buf, w, h }) {
  const n = w * h;
  const esFondo = (p) => {
    const i = p * 3;
    const m = Math.min(buf[i], buf[i + 1], buf[i + 2]);
    const M = Math.max(buf[i], buf[i + 1], buf[i + 2]);
    return m >= 238 && M - m <= 12;
  };
  const fondo = new Uint8Array(n);
  const pila = new Int32Array(n);
  let sp = 0;
  const empuja = (p) => { if (!fondo[p] && esFondo(p)) { fondo[p] = 1; pila[sp++] = p; } };
  for (let x = 0; x < w; x++) { empuja(x); empuja((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { empuja(y * w); empuja(y * w + w - 1); }
  while (sp) {
    const q = pila[--sp];
    const x = q % w, y = (q / w) | 0;
    if (x > 0) empuja(q - 1);
    if (x < w - 1) empuja(q + 1);
    if (y > 0) empuja(q - w);
    if (y < h - 1) empuja(q + w);
  }
  // distancia (en píxeles, hasta 3) al fondo
  const dist = new Uint8Array(n).fill(255);
  for (let p = 0; p < n; p++) if (fondo[p]) dist[p] = 0;
  for (let paso = 1; paso <= 3; paso++)
    for (let p = 0; p < n; p++) {
      if (dist[p] !== 255) continue;
      const x = p % w, y = (p / w) | 0;
      if ((x > 0 && dist[p - 1] === paso - 1) || (x < w - 1 && dist[p + 1] === paso - 1) ||
          (y > 0 && dist[p - w] === paso - 1) || (y < h - 1 && dist[p + w] === paso - 1)) dist[p] = paso;
    }
  const mn = (p) => Math.min(buf[p * 3], buf[p * 3 + 1], buf[p * 3 + 2]);
  const rgba = Buffer.alloc(n * 4);
  for (let p = 0; p < n; p++) {
    const i = p * 3, o = p * 4;
    if (fondo[p]) { rgba[o + 3] = 0; continue; }
    const x = p % w, y = (p / w) | 0;
    let a = 1;
    if (dist[p] <= 3) {
      // mezcla con el blanco: el tono «puro» es el más oscuro de alrededor que ya no es borde
      let ref = 255;
      for (let dy = -4; dy <= 4; dy++)
        for (let dx = -4; dx <= 4; dx++) {
          const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const q = yy * w + xx;
          if (dist[q] > 3) ref = Math.min(ref, mn(q));
        }
      const m = mn(p);
      a = ref < 250 ? Math.min(1, Math.max(0, (255 - m) / (255 - ref))) : 1;
      if (a < 0.04) a = 0;
    }
    for (let c = 0; c < 3; c++) {
      const v = a < 1 ? (buf[i + c] - (1 - a) * 255) / a : buf[i + c];
      rgba[o + c] = Math.max(0, Math.min(255, Math.round(v)));
    }
    rgba[o + 3] = Math.round(a * 255);
  }
  return rgba;
}

// Exporta AVIF + WebP en los anchos pedidos que no superen el original.
async function exportar(input, base, anchos, natural, opts = {}) {
  const ws = [...new Set([...anchos.filter((a) => a < natural), natural])].sort((a, b) => a - b);
  for (const w of ws) {
    const s = () => sharp(input.buf ?? input, input.raw ? { raw: input.raw } : undefined).resize({ width: w, kernel: 'lanczos3' });
    await s().avif({ quality: opts.avifQ ?? 58, effort: 6, ...(opts.alpha ? {} : { chromaSubsampling: '4:4:4' }) }).toFile(`${base}-${w}.avif`);
    await s().webp({ quality: opts.webpQ ?? 82, effort: 6, ...(opts.alpha ? { alphaQuality: 80 } : {}) }).toFile(`${base}-${w}.webp`);
  }
  return ws;
}

// Color de muestra para el selector: mediana del denim (franja media, sin calzado).
function muestra(img, r, prod) {
  const { data, W } = img;
  const { bbox, lab, mejor } = prod;
  const R_ = [], G_ = [], B_ = [];
  for (let y = Math.round(bbox.y + bbox.h * 0.25); y < bbox.y + bbox.h * 0.6; y += 2)
    for (let x = bbox.x; x < bbox.x + bbox.w; x += 2) {
      const p = y * r.w + x;
      if (lab[p] !== mejor) continue;
      const i = ((r.y + y) * W + r.x + x) * 3;
      if (minc(data, i) > 235) continue;
      R_.push(data[i]); G_.push(data[i + 1]); B_.push(data[i + 2]);
    }
  return hex([mediana(R_), mediana(G_), mediana(B_)]);
}

// Ficha con modelo: la foto del panel chico entera (sin la línea del marco ni el blanco de sobra).
function recorteModelo(img, r) {
  const { data, W } = img;
  const m = 6;
  const R = { x: r.x + m, y: r.y + m, w: r.w - 2 * m, h: r.h - 2 * m };
  let x0 = R.w, y0 = R.h, x1 = -1, y1 = -1;
  for (let y = 0; y < R.h; y++)
    for (let x = 0; x < R.w; x++)
      if (minc(data, ((R.y + y) * W + R.x + x) * 3) < 235) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  const buf = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) data.copy(buf, y * w * 3, ((R.y + y0 + y) * W + R.x + x0) * 3, ((R.y + y0 + y) * W + R.x + x0 + w) * 3);
  // tono de la muestra: franja central (cadera a rodilla), sin blancos
  const R_ = [], G_ = [], B_ = [];
  for (let y = Math.round(h * 0.4); y < h * 0.75; y += 2)
    for (let x = Math.round(w * 0.3); x < w * 0.7; x += 2) {
      const i = (y * w + x) * 3;
      if (Math.min(buf[i], buf[i + 1], buf[i + 2]) > 235) continue;
      R_.push(buf[i]); G_.push(buf[i + 1]); B_.push(buf[i + 2]);
    }
  return { buf, w, h, swatch: hex([mediana(R_), mediana(G_), mediana(B_)]), toca: { arriba: y0 <= 2, abajo: y1 >= R.h - 3 } };
}

// Lienzo 2:3 blanco; si la foto llega al borde superior (modelo cortado en la cintura), va pegada arriba.
async function lienzoModelo(rec) {
  let W = Math.round(rec.w * 1.06);
  let H = Math.round((W * 3) / 2);
  if (H < rec.h) { H = rec.h; W = Math.round((H * 2) / 3); }
  const src = await sharp(rec.buf, { raw: { width: rec.w, height: rec.h, channels: 3 } }).png().toBuffer();
  const top = rec.toca.arriba ? 0 : rec.toca.abajo ? H - rec.h : Math.round((H - rec.h) / 2);
  const png = await sharp({ create: { width: W, height: H, channels: 3, background: '#ffffff' } })
    .composite([{ input: src, left: Math.round((W - rec.w) / 2), top }])
    .png()
    .toBuffer();
  return { png, W, H };
}

// ---------- productos ----------
const hoja = [];
for (const f of fichas) {
  const img = await leer(path.join(MATERIAL, f.archivo));
  const lay = paneles(img);
  const entrada = { swatch: null, vistas: {} };

  if (f.modo === 'modelo') {
    for (const [k, vista] of f.paneles.entries()) {
      const rec = recorteModelo(img, lay.chicos[k]);
      const { png, W, H } = await lienzoModelo(rec);
      const anchos = vista === 'frente' ? [360, 480, 640] : [240, 320];
      const ws = await exportar(png, `${OUT_P}/${f.id}-${vista}`, anchos, W);
      entrada.vistas[vista] = { w: W, h: H, anchos: ws, fondo: '#ffffff', toca: rec.toca };
      hoja.push({ png, W, H, rotulo: `${f.id} ${vista}` });
      if (vista === 'frente') {
        entrada.swatch = rec.swatch;
        const rgba = transparente(rec);
        const raw = { width: rec.w, height: rec.h, channels: 4 };
        const wsT = await exportar({ buf: rgba, raw }, `${OUT_P}/${f.id}-sinfondo`, [240, 360, 480], rec.w, { alpha: true, avifQ: 60, webpQ: 84 });
        entrada.sinfondo = { w: rec.w, h: rec.h, anchos: wsT };
      }
      console.log(`${f.id} ${vista}: foto ${rec.w}×${rec.h} → lienzo ${W}×${H}${rec.toca.arriba ? ' · pegada arriba' : ''}`);
    }
    manifest.productos[f.id] = entrada;
    continue;
  }

  const tareas = [{ vista: 'frente', r: lay.grande }];
  f.paneles.forEach((v, k) => { if (v !== 'frente') tareas.push({ vista: v, r: lay.chicos[k] }); });

  for (const { vista, r } of tareas) {
    const prod = producto(img, r);
    const rec = recorteRGB(img, r, prod);
    const { png, W, H } = await lienzo(rec, prod.bg);
    const anchos = vista === 'frente' ? [360, 480, 640] : [240, 320];
    const ws = await exportar(png, `${OUT_P}/${f.id}-${vista}`, anchos, W);
    entrada.vistas[vista] = { w: W, h: H, anchos: ws, fondo: hex(prod.bg), toca: prod.toca };
    hoja.push({ png, W, H, rotulo: `${f.id} ${vista}` });
    if (vista === 'frente') {
      entrada.swatch = muestra(img, r, prod);
      // versión sin fondo para el hero
      const rgba = transparente(rec);
      const raw = { width: rec.w, height: rec.h, channels: 4 };
      const wsT = await exportar({ buf: rgba, raw }, `${OUT_P}/${f.id}-sinfondo`, [240, 360, 480], rec.w, { alpha: true, avifQ: 60, webpQ: 84 });
      entrada.sinfondo = { w: rec.w, h: rec.h, anchos: wsT };
      hoja.push({ png: await sharp(rgba, { raw }).flatten({ background: '#9aa36b' }).png().toBuffer(), W: rec.w, H: rec.h, rotulo: `${f.id} sin fondo` });
    }
    console.log(`${f.id} ${vista}: producto ${prod.bbox.w}×${prod.bbox.h} → lienzo ${W}×${H} · fondo ${hex(prod.bg)}${prod.toca.arriba || prod.toca.abajo ? ' · TOCA EL BORDE' : ''}`);
  }
  manifest.productos[f.id] = entrada;
}

// ---------- logo ----------
{
  const img = await leer(path.join(MATERIAL, LOGO));
  const { data, W, H } = img;
  // aro exterior: extremos de los píxeles oscuros
  let x0 = W, x1 = 0, y0 = H, y1 = 0;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (lum(data, (y * W + x) * 3) < 70) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const rad = Math.max(x1 - x0, y1 - y0) / 2 + 1;
  // recorte cuadrado al aro y alfa circular con 1 px de suavizado
  const L = Math.ceil(rad * 2 + 2);
  const ox = Math.round(cx - L / 2), oy = Math.round(cy - L / 2);
  const rgba = Buffer.alloc(L * L * 4);
  for (let y = 0; y < L; y++)
    for (let x = 0; x < L; x++) {
      const sx = ox + x, sy = oy + y;
      const o = (y * L + x) * 4;
      const d = Math.hypot(sx + 0.5 - cx - 0.5, sy + 0.5 - cy - 0.5);
      const a = Math.max(0, Math.min(1, rad - d + 0.5));
      if (sx < 0 || sy < 0 || sx >= W || sy >= H) continue;
      const i = (sy * W + sx) * 3;
      rgba[o] = data[i]; rgba[o + 1] = data[i + 1]; rgba[o + 2] = data[i + 2];
      rgba[o + 3] = Math.round(a * 255);
    }
  const raw = { width: L, height: L, channels: 4 };
  const base = `${OUT}/logo`;
  const ws = await exportar({ buf: rgba, raw }, base, [96, 160, 240, 440], L, { alpha: true, avifQ: 62, webpQ: 86 });
  await sharp(rgba, { raw }).resize(512).png({ compressionLevel: 9 }).toFile(`${base}-512.png`);
  manifest.logo = { w: L, h: L, anchos: ws };
  console.log(`logo: aro ${Math.round(rad * 2)} px, centro ${cx.toFixed(1)},${cy.toFixed(1)}`);

  // colores del trébol: verdes del logo (más claro y más oscuro)
  const verdes = [];
  for (let p = 0; p < W * H; p += 3) {
    const i = p * 3, r = data[i], g = data[i + 1], b = data[i + 2];
    if (g > b + 40 && g >= r && lum(data, i) > 60) verdes.push([r, g, b, lum(data, i)]);
  }
  verdes.sort((a, b) => a[3] - b[3]);
  const pct = (q) => hex(verdes[Math.floor(verdes.length * q)]);
  manifest.trebol = { oscuro: pct(0.03), medio: pct(0.5), claro: pct(0.97) };
  console.log('trébol', manifest.trebol);

  // favicons e íconos (fondo papel donde hace falta opacidad)
  const papel = { r: 243, g: 243, b: 239, alpha: 1 };
  const disco = sharp(rgba, { raw });
  await disco.clone().resize(32).png().toFile(`${OUT}/favicon-32.png`);
  await disco.clone().resize(48).png().toFile(`${OUT}/favicon-48.png`);
  const pad = async (size, inner, file) => {
    const ic = await sharp(rgba, { raw }).resize(inner).png().toBuffer();
    await sharp({ create: { width: size, height: size, channels: 4, background: papel } })
      .composite([{ input: ic, gravity: 'center' }])
      .png()
      .toFile(file);
  };
  await pad(180, 156, `${OUT}/apple-touch-icon.png`);
  await pad(192, 168, `${OUT}/icon-192.png`);
  await pad(512, 400, `${OUT}/icon-512.png`);

  // imagen para compartir (Open Graph 1200×630): logo + jeans sin fondo sobre papel
  const og = [];
  const logo = await sharp(rgba, { raw }).resize(300).png().toBuffer();
  og.push({ input: logo, left: 110, top: 165 });
  const trio = ['069-negro', '070-dirty', '063-gris-oscuro'];
  let left = 520;
  for (const [k, id] of trio.entries()) {
    const file = `${OUT_P}/${id}-sinfondo-${manifest.productos[id].sinfondo.w}.webp`;
    const alto = k === 1 ? 560 : 510;
    const b = await sharp(file).resize({ height: alto }).png().toBuffer();
    const m = await sharp(b).metadata();
    og.push({ input: b, left, top: 630 - alto - 35 });
    left += m.width - 30;
  }
  await sharp({ create: { width: 1200, height: 630, channels: 4, background: papel } })
    .composite(og)
    .flatten({ background: papel })
    .jpeg({ quality: 84, mozjpeg: true })
    .toFile(`${OUT}/og-lucky-store.jpg`);
}

// ---------- hoja de contacto para revisar a ojo (no se publica) ----------
{
  const alto = 360;
  const piezas = [];
  let x = 0;
  for (const t of hoja) {
    const w = Math.round((t.W * alto) / t.H);
    piezas.push({ input: await sharp(t.png).resize({ height: alto }).png().toBuffer(), left: x, top: 0 });
    x += w + 8;
  }
  fs.mkdirSync('.cache', { recursive: true });
  await sharp({ create: { width: x, height: alto, channels: 3, background: '#c00' } })
    .composite(piezas)
    .jpeg({ quality: 80 })
    .toFile('.cache/hoja-productos.jpg');
}

fs.writeFileSync('src/data/imagenes.json', JSON.stringify(manifest, null, 2) + '\n');
console.log('→ public/img, src/data/imagenes.json, .cache/hoja-productos.jpg');
