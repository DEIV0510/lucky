// Fotos subidas desde el panel. Se valida el CONTENIDO real (no la extensión ni el tipo que manda
// el navegador), se vuelve a codificar con sharp (eso descarta metadatos y cualquier carga escondida)
// y se guardan con nombre aleatorio. Solo JPEG, PNG, WebP y AVIF: nunca SVG ni HTML.
// Los archivos se generan en una carpeta temporal y se guardan en la base de datos al terminar la
// petición; la tienda los muestra por /media/ cuando están publicados.
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes, createHash } from 'node:crypto';
import sharp from 'sharp';
import { uno, todos, correr, tx, ahora, tocar } from './db';
import { RUTAS } from './entorno';
import { registrar } from './auditoria';
import { contexto } from './contexto';
import { almacen } from './almacen';
import { ARCHIVO_MEDIA } from './nombres';
import { basesUsadas } from './sitio';
import { cargarPublicado } from './publicado';

export { ARCHIVO_MEDIA };

export const MAX_BYTES = 15 * 1024 * 1024;
const MAX_PIXELES = 50_000_000;
const ANCHOS = [360, 540, 720, 1080, 1600];
const ANCHOS_LOGO = [96, 160, 240, 440];
const ICONOS = [32, 48, 180, 192, 512];

export type Uso = 'foto' | 'logo' | 'icono' | 'og';

/** Formato por los primeros bytes del archivo. */
export function formatoReal(b: Uint8Array): 'jpeg' | 'png' | 'webp' | 'avif' | null {
  if (b.length < 16) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return 'png';
  const txt = (i: number, n: number) => String.fromCharCode(...b.slice(i, i + n));
  if (txt(0, 4) === 'RIFF' && txt(8, 4) === 'WEBP') return 'webp';
  if (txt(4, 4) === 'ftyp' && ['avif', 'avis'].includes(txt(8, 4))) return 'avif';
  return null;
}

const nombreSeguro = (s: string) =>
  String(s)
    .normalize('NFC')
    .replace(/[^\p{L}\p{N} ._()-]/gu, '')
    .slice(0, 120);

interface Generado {
  w: number;
  h: number;
  avif: number[];
  webp: number[];
  alfa: boolean;
  og: boolean;
  bytes: number;
}

async function generar(entrada: Buffer, id: string, version: number, uso: Uso): Promise<Generado> {
  const opciones = { limitInputPixels: MAX_PIXELES, failOn: 'error' as const, animated: false };
  // orientación EXIF aplicada y tope de tamaño de trabajo
  const { data, info } = await sharp(entrada, opciones)
    .rotate()
    .resize({ width: 2400, height: 2400, fit: 'inside', withoutEnlargement: true })
    .toBuffer({ resolveWithObject: true });
  const stats = await sharp(data).stats();
  const alfa = !stats.isOpaque;
  const W = info.width;
  const H = info.height;
  if (W < 64 || H < 64) throw new Error('La imagen es demasiado pequeña (mínimo 64 × 64 px).');

  await fs.promises.mkdir(RUTAS.fotos, { recursive: true, mode: 0o700 });
  const base = path.join(RUTAS.fotos, `${id}-v${version}`);
  const escritos: string[] = [];
  const escribe = async (ruta: string, buf: Buffer) => {
    await fs.promises.writeFile(ruta, buf, { mode: 0o644 });
    escritos.push(ruta);
  };
  try {
    if (uso === 'icono') {
      for (const s of ICONOS) {
        const png = await sharp(data).resize(s, s, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png({ compressionLevel: 9 }).toBuffer();
        await escribe(`${base}-i${s}.png`, png);
      }
    }
    const lista = uso === 'logo' ? ANCHOS_LOGO : uso === 'og' ? [600, 1200] : ANCHOS;
    const tope = uso === 'og' ? 1200 : 1600;
    const anchos = [...new Set([...lista.filter((a) => a < Math.min(W, tope)), Math.min(W, tope)])].sort((a, b) => a - b);
    let bytes = 0;
    for (const a of anchos) {
      const r = sharp(data).resize({ width: a, withoutEnlargement: true });
      const avif = await r.clone().avif({ quality: 52, effort: 3 }).toBuffer();
      const webp = await r.clone().webp({ quality: 80, alphaQuality: 90, effort: 4 }).toBuffer();
      await escribe(`${base}-${a}.avif`, avif);
      await escribe(`${base}-${a}.webp`, webp);
      bytes += avif.length + webp.length;
    }
    // JPEG para compartir en redes (WhatsApp, Facebook): sin transparencia
    if (uso !== 'logo' && uso !== 'icono') {
      const jpg =
        uso === 'og'
          ? await sharp(data).resize(1200, 630, { fit: 'cover', position: 'attention' }).flatten({ background: '#ffffff' }).jpeg({ quality: 82, mozjpeg: true }).toBuffer()
          : await sharp(data).resize({ width: 1080, withoutEnlargement: true }).flatten({ background: '#ffffff' }).jpeg({ quality: 82, mozjpeg: true }).toBuffer();
      await escribe(`${base}-og.jpg`, jpg);
    }
    // se guardan en el borrador al terminar la petición
    contexto.getStore()?.archivos.push(...escritos.map((r) => path.basename(r)));
    const hReal = Math.round((H * anchos.at(-1)!) / W);
    return { w: anchos.at(-1)!, h: hReal, avif: anchos, webp: anchos, alfa, og: uso !== 'logo' && uso !== 'icono', bytes };
  } catch (e) {
    for (const r of escritos) await fs.promises.rm(r, { force: true });
    throw e;
  }
}

async function validarArchivo(archivo: File) {
  if (!(archivo instanceof File) || !archivo.size) throw new Error('No llegó ningún archivo.');
  if (archivo.size > MAX_BYTES) throw new Error(`«${nombreSeguro(archivo.name)}» pesa más de 15 MB.`);
  const buf = Buffer.from(await archivo.arrayBuffer());
  if (!formatoReal(buf)) throw new Error(`«${nombreSeguro(archivo.name)}» no es una imagen JPEG, PNG, WebP ni AVIF.`);
  return buf;
}

/** Sube una foto nueva y devuelve su id. */
export async function subir(archivo: File, adminId: number, uso: Uso = 'foto', alt = '') {
  const buf = await validarArchivo(archivo);
  const id = 'u' + randomBytes(10).toString('hex');
  let g: Generado;
  try {
    g = await generar(buf, id, 1, uso);
  } catch (e) {
    throw new Error(`«${nombreSeguro(archivo.name)}» no se pudo procesar: ${e instanceof Error && /pequeña/.test(e.message) ? e.message : 'el archivo está dañado o no es una imagen válida.'}`);
  }
  const base = `/media/${id}-v1`;
  correr(
    `INSERT INTO fotos (id, origen, base, w, h, avif, webp, og, alt, archivo, bytes, sha256, alfa, version, creada)
     VALUES (?, 'subida', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
    id,
    base,
    g.w,
    g.h,
    JSON.stringify(g.avif),
    JSON.stringify(g.webp),
    g.og ? `${base}-og.jpg` : null,
    alt.slice(0, 200),
    nombreSeguro(archivo.name),
    g.bytes,
    createHash('sha256').update(buf).digest('hex'),
    g.alfa ? 1 : 0,
    ahora(),
  );
  registrar(adminId, 'subir', 'foto', id, `Subió la foto «${nombreSeguro(archivo.name)}»`);
  return id;
}

/**
 * Fotos que el navegador ya subió una por una (/admin/subir/) y ahora manda por su id.
 * Solo fotos subidas que existen y no están en la papelera; si no tienen descripción, se les pone `alt`.
 */
export function yaSubidas(ids: string[], alt = '') {
  const ok: string[] = [];
  for (const id of ids.slice(0, 30)) {
    if (!/^u[0-9a-f]{20}$/.test(id) || ok.includes(id)) continue;
    const f = uno("SELECT alt FROM fotos WHERE id = ? AND origen = 'subida' AND borrada = 0", id);
    if (!f) continue;
    if (alt && !f.alt) correr('UPDATE fotos SET alt = ? WHERE id = ?', alt.slice(0, 200), id);
    ok.push(id);
  }
  return ok;
}

/** Reemplaza el archivo de una foto subida (misma foto en todos lados, nueva versión). */
export async function reemplazar(id: string, archivo: File, adminId: number, uso: Uso = 'foto') {
  const f = uno("SELECT * FROM fotos WHERE id = ? AND origen = 'subida'", id);
  if (!f) throw new Error('Solo se pueden reemplazar fotos subidas desde el panel.');
  const buf = await validarArchivo(archivo);
  const version = f.version + 1;
  let g: Generado;
  try {
    g = await generar(buf, id, version, uso);
  } catch {
    throw new Error(`«${nombreSeguro(archivo.name)}» no se pudo procesar: el archivo está dañado o no es una imagen válida.`);
  }
  const base = `/media/${id}-v${version}`;
  tx(() => {
    correr(
      'UPDATE fotos SET base = ?, w = ?, h = ?, avif = ?, webp = ?, og = ?, archivo = ?, bytes = ?, sha256 = ?, alfa = ?, version = ? WHERE id = ?',
      base,
      g.w,
      g.h,
      JSON.stringify(g.avif),
      JSON.stringify(g.webp),
      g.og ? `${base}-og.jpg` : null,
      nombreSeguro(archivo.name),
      g.bytes,
      createHash('sha256').update(buf).digest('hex'),
      g.alfa ? 1 : 0,
      version,
      id,
    );
    tocar();
    registrar(adminId, 'reemplazar', 'foto', id, `Reemplazó la foto ${id} (versión ${version})`);
  });
}

/** Dónde se usa una foto ahora mismo (en el borrador). */
export function usos(id: string) {
  const u: { texto: string; href: string }[] = [];
  for (const r of todos(
    `SELECT DISTINCT p.id, p.nombre, p.ref FROM variante_fotos vf JOIN variantes v ON v.id = vf.variante_id JOIN productos p ON p.id = v.producto_id WHERE vf.foto_id = ?
     UNION SELECT DISTINCT p.id, p.nombre, p.ref FROM variantes v JOIN productos p ON p.id = v.producto_id WHERE v.sinfondo = ?`,
    id,
    id,
  ))
    u.push({ texto: `${r.nombre} · ${r.ref}`, href: `/admin/productos/${r.id}/` });
  for (const b of todos('SELECT id, titulo FROM banners WHERE foto_id = ?', id)) u.push({ texto: `Banner «${b.titulo || b.id}»`, href: `/admin/banners/` });
  const marca = JSON.parse((uno("SELECT valor FROM ajustes WHERE clave = 'marca'")?.valor as string) || '{}');
  for (const [k, n] of [
    ['logo', 'Logo'],
    ['icono', 'Ícono del sitio'],
    ['og', 'Imagen para compartir'],
  ])
    if (marca[k] === id) u.push({ texto: n, href: '/admin/diseno/' });
  return u;
}

/** Manda una foto subida a la papelera (si no se usa). Los archivos siguen hasta «Liberar espacio». */
export function borrar(id: string, adminId: number) {
  const f = uno('SELECT * FROM fotos WHERE id = ?', id);
  if (!f) throw new Error('Esa foto no existe.');
  if (f.origen !== 'subida') throw new Error('Las fotos originales del sitio no se borran; puedes quitarlas de los productos.');
  const u = usos(id);
  if (u.length) throw new Error(`La foto se usa en: ${u.map((x) => x.texto).join(', ')}. Quítala de ahí primero.`);
  correr('UPDATE fotos SET borrada = 1 WHERE id = ?', id);
  registrar(adminId, 'borrar', 'foto', id, `Mandó a la papelera la foto «${f.archivo || id}»`);
}
export function recuperar(id: string, adminId: number) {
  correr('UPDATE fotos SET borrada = 0 WHERE id = ?', id);
  registrar(adminId, 'recuperar', 'foto', id, 'Sacó una foto de la papelera');
}

/**
 * Lo que se puede eliminar de verdad: fotos en la papelera que no usa el borrador ni la tienda publicada,
 * y archivos de versiones viejas. Lo que la tienda publicada usa no se borra.
 */
async function sobrantes() {
  // siempre lo último publicado (otra instancia pudo publicar): lo que la tienda usa no se borra
  const publicadas = basesUsadas(JSON.stringify(await cargarPublicado()));
  const filas = todos("SELECT id, version, borrada FROM fotos WHERE origen = 'subida'");
  const vivas = new Set<string>();
  for (const f of filas) if (!f.borrada || publicadas.has(`${f.id}-v${f.version}`)) vivas.add(`${f.id}-v${f.version}`);
  for (const b of publicadas) vivas.add(b);
  const quitar = filas.filter((f) => f.borrada && ![...vivas].some((v) => v.startsWith(`${f.id}-v`))).map((f) => f.id as string);
  const lista = await almacen().listarFotos();
  const archivos: string[] = [];
  let bytes = 0;
  for (const [n, b] of lista) {
    const m = ARCHIVO_MEDIA.exec(n);
    if (!m || !vivas.has(`${m[1]}-v${m[2]}`)) {
      archivos.push(n);
      bytes += b;
    }
  }
  return { quitar, archivos, bytes };
}

export async function espacioLiberable() {
  const r = await sobrantes();
  return { fotos: r.quitar.length, archivos: r.archivos.length, bytes: r.bytes };
}

export async function liberarEspacio(adminId: number) {
  const { quitar, archivos } = await sobrantes();
  contexto.getStore()?.borradas.push(...archivos);
  let n = 0;
  tx(() => {
    for (const id of quitar) n += correr("DELETE FROM fotos WHERE id = ? AND origen = 'subida' AND borrada = 1", id).cambios;
    registrar(adminId, 'liberar', 'foto', '', `Eliminó de forma definitiva ${n} fotos de la papelera y ${archivos.length} archivos sin uso`);
  });
  return { fotos: n, archivos: archivos.length };
}
