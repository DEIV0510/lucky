// Copias de seguridad: base de datos + fotos subidas en un .tar.gz con manifiesto y sha256 de cada
// archivo. Se guardan en DATA_DIR/respaldos (fuera de lo público) y solo el panel las descarga.
// Restaurar verifica TODO antes de tocar nada y deja antes una copia automática del estado actual.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash, randomBytes } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { DatabaseSync } from 'node:sqlite';
import { base, cerrarBase, uno, todos, correr, tx, ahora } from './db';
import { RUTAS } from './entorno';
import { VERSION_ESQUEMA } from './esquema.mjs';
import { ARCHIVO_MEDIA } from './fotos';
import { registrar } from './auditoria';
import { limpiarCaches } from './sitio';
import { ajuste } from './ajustes';

export const NOMBRE_RESPALDO = /^lucky-(\d{8}-\d{6})-(manual|auto|previo|subido)\.tar\.gz$/;
const MAX_DB = 2 * 1024 ** 3;
const MAX_FOTO = 30 * 1024 * 1024;

// ─── tar (ustar) mínimo ───
function cabecera(nombre: string, tam: number, mtime: number) {
  const h = Buffer.alloc(512, 0);
  const pon = (txt: string, ini: number, largo: number) => h.write(txt, ini, Math.min(largo, Buffer.byteLength(txt)), 'utf8');
  const oct = (n: number, largo: number) => n.toString(8).padStart(largo - 1, '0') + '\0';
  pon(nombre, 0, 100);
  pon(oct(0o644, 8), 100, 8);
  pon(oct(0, 8), 108, 8);
  pon(oct(0, 8), 116, 8);
  pon(oct(tam, 12), 124, 12);
  pon(oct(Math.floor(mtime / 1000), 12), 136, 12);
  h.fill(0x20, 148, 156);
  pon('0', 156, 1);
  pon('ustar\0', 257, 6);
  pon('00', 263, 2);
  let suma = 0;
  for (const b of h) suma += b;
  pon(suma.toString(8).padStart(6, '0') + '\0 ', 148, 8);
  return h;
}

async function* tar(archivos: { nombre: string; ruta: string }[]) {
  for (const a of archivos) {
    const st = await fs.promises.stat(a.ruta);
    yield cabecera(a.nombre, st.size, st.mtimeMs);
    for await (const trozo of fs.createReadStream(a.ruta)) yield trozo as Buffer;
    const resto = st.size % 512;
    if (resto) yield Buffer.alloc(512 - resto, 0);
  }
  yield Buffer.alloc(1024, 0);
}

const sha256Archivo = async (ruta: string) => {
  const h = createHash('sha256');
  for await (const t of fs.createReadStream(ruta)) h.update(t as Buffer);
  return h.digest('hex');
};
const sello = () => new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);

export async function crearRespaldo(tipo: 'manual' | 'auto' | 'previo', adminId: number | null) {
  const tmp = path.join(RUTAS.temporal, 'r-' + randomBytes(6).toString('hex'));
  await fs.promises.mkdir(tmp, { recursive: true });
  try {
    const copiaDb = path.join(tmp, 'lucky.db');
    // copia coherente de la base aunque el servidor esté escribiendo
    base().prepare('VACUUM INTO ?').run(copiaDb);
    const archivos = [{ nombre: 'lucky.db', ruta: copiaDb }];
    for (const n of (await fs.promises.readdir(RUTAS.fotos)).sort()) if (ARCHIVO_MEDIA.test(n)) archivos.push({ nombre: `fotos/${n}`, ruta: path.join(RUTAS.fotos, n) });
    const lista = [];
    for (const a of archivos) lista.push({ ruta: a.nombre, bytes: (await fs.promises.stat(a.ruta)).size, sha256: await sha256Archivo(a.ruta) });
    const manifiesto = { app: 'lucky-store', formato: 1, esquema: VERSION_ESQUEMA, fecha: ahora(), tipo, archivos: lista };
    const rutaMan = path.join(tmp, 'manifiesto.json');
    await fs.promises.writeFile(rutaMan, JSON.stringify(manifiesto, null, 2));
    const nombre = `lucky-${sello()}-${tipo}.tar.gz`;
    const destino = path.join(RUTAS.respaldos, nombre);
    await pipeline(tar([{ nombre: 'manifiesto.json', ruta: rutaMan }, ...archivos]), zlib.createGzip({ level: 6 }), fs.createWriteStream(destino + '.parcial', { mode: 0o600 }));
    await fs.promises.rename(destino + '.parcial', destino);
    if (tipo !== 'previo') registrar(adminId, 'respaldo', 'respaldo', nombre, tipo === 'auto' ? 'Copia automática' : 'Creó una copia de seguridad');
    return nombre;
  } finally {
    await fs.promises.rm(tmp, { recursive: true, force: true });
  }
}

export function listarRespaldos() {
  if (!fs.existsSync(RUTAS.respaldos)) return [];
  return fs
    .readdirSync(RUTAS.respaldos)
    .filter((n) => NOMBRE_RESPALDO.test(n))
    .map((n) => {
      const st = fs.statSync(path.join(RUTAS.respaldos, n));
      const tipo = NOMBRE_RESPALDO.exec(n)![2];
      return { nombre: n, bytes: st.size, fecha: st.mtime.toISOString(), tipo };
    })
    .sort((a, b) => (a.nombre < b.nombre ? 1 : -1));
}

export function rutaRespaldo(nombre: string) {
  if (!NOMBRE_RESPALDO.test(nombre)) return null;
  const r = path.join(RUTAS.respaldos, nombre);
  return fs.existsSync(r) ? r : null;
}

export function borrarRespaldo(nombre: string, adminId: number) {
  const r = rutaRespaldo(nombre);
  if (!r) throw new Error('Esa copia no existe.');
  fs.rmSync(r);
  registrar(adminId, 'borrar', 'respaldo', nombre, `Borró la copia ${nombre}`);
}

/** Deja solo las últimas N copias automáticas (las manuales no se tocan). */
export function podar(max: number) {
  const auto = listarRespaldos().filter((r) => r.tipo === 'auto' || r.tipo === 'previo');
  for (const r of auto.slice(Math.max(1, max))) fs.rmSync(path.join(RUTAS.respaldos, r.nombre), { force: true });
}

// ─── lectura y verificación ───
async function extraer(archivo: string, destino: string) {
  await fs.promises.mkdir(path.join(destino, 'fotos'), { recursive: true });
  let pendiente = Buffer.alloc(0);
  let actual: { nombre: string; tam: number; resta: number; fd: fs.promises.FileHandle } | null = null;
  let fin = false;
  const nombres = new Set<string>();

  const procesa = async () => {
    while (!fin) {
      if (actual) {
        if (!pendiente.length) return;
        const n = Math.min(actual.resta, pendiente.length);
        await actual.fd.write(pendiente.subarray(0, n));
        pendiente = pendiente.subarray(n);
        actual.resta -= n;
        if (actual.resta === 0) {
          await actual.fd.close();
          const relleno = (512 - (actual.tam % 512)) % 512;
          actual = null;
          if (relleno) {
            if (pendiente.length < relleno) throw new Error('relleno');
            pendiente = pendiente.subarray(relleno);
          }
        }
        continue;
      }
      if (pendiente.length < 512) return;
      const h = pendiente.subarray(0, 512);
      pendiente = pendiente.subarray(512);
      if (h.every((b) => b === 0)) {
        fin = true;
        return;
      }
      let suma = 0;
      for (let i = 0; i < 512; i++) suma += i >= 148 && i < 156 ? 0x20 : h[i];
      const guardada = parseInt(h.subarray(148, 156).toString('ascii').replace(/\0.*$/s, '').trim(), 8);
      if (suma !== guardada) throw new Error('El archivo no es una copia válida (cabecera dañada).');
      const nombre = h.subarray(0, 100).toString('utf8').replace(/\0.*$/s, '');
      const tipo = String.fromCharCode(h[156]);
      const tam = parseInt(h.subarray(124, 136).toString('ascii').replace(/\0.*$/s, '').trim() || '0', 8);
      if (tipo !== '0' && tipo !== '\0') throw new Error('La copia trae algo que no es un archivo normal.');
      const valido = nombre === 'manifiesto.json' || nombre === 'lucky.db' || (nombre.startsWith('fotos/') && ARCHIVO_MEDIA.test(nombre.slice(6)));
      if (!valido) throw new Error('La copia trae un archivo que no corresponde.');
      if (nombres.has(nombre)) throw new Error('La copia trae archivos repetidos.');
      nombres.add(nombre);
      const max = nombre === 'lucky.db' ? MAX_DB : nombre === 'manifiesto.json' ? 1024 * 1024 * 8 : MAX_FOTO;
      if (!Number.isFinite(tam) || tam < 0 || tam > max) throw new Error('La copia trae un archivo demasiado grande.');
      const fd = await fs.promises.open(path.join(destino, ...nombre.split('/')), 'wx', 0o600);
      actual = { nombre, tam, resta: tam, fd };
      if (tam === 0) {
        await fd.close();
        actual = null;
      }
    }
  };

  const gunzip = zlib.createGunzip();
  fs.createReadStream(archivo).pipe(gunzip);
  try {
    for await (const trozo of gunzip) {
      if (fin) break;
      pendiente = Buffer.concat([pendiente, trozo as Buffer]);
      await procesa();
    }
  } catch (e) {
    const abierto = actual as { fd: fs.promises.FileHandle } | null;
    if (abierto) await abierto.fd.close().catch(() => {});
    gunzip.destroy();
    if (e instanceof Error && /copia|archivo/.test(e.message)) throw e;
    throw new Error('El archivo no es una copia válida o está dañado.');
  }
  if (!fin || actual) throw new Error('La copia está incompleta.');
  return nombres;
}

async function verificar(archivo: string, dir: string) {
  const nombres = await extraer(archivo, dir);
  if (!nombres.has('manifiesto.json') || !nombres.has('lucky.db')) throw new Error('A la copia le falta la base de datos o el manifiesto.');
  let man: { app: string; formato: number; esquema: number; fecha: string; archivos: { ruta: string; bytes: number; sha256: string }[] };
  try {
    man = JSON.parse(await fs.promises.readFile(path.join(dir, 'manifiesto.json'), 'utf8'));
  } catch {
    throw new Error('El manifiesto de la copia está dañado.');
  }
  if (man.app !== 'lucky-store' || man.formato !== 1 || !Array.isArray(man.archivos)) throw new Error('El archivo no es una copia de esta tienda.');
  if (man.esquema > VERSION_ESQUEMA) throw new Error('La copia es de una versión más nueva del sistema.');
  const listados = new Set(man.archivos.map((a) => a.ruta));
  for (const n of nombres) if (n !== 'manifiesto.json' && !listados.has(n)) throw new Error('La copia trae archivos que no están en su manifiesto.');
  for (const a of man.archivos) {
    const r = path.join(dir, ...a.ruta.split('/'));
    if (!nombres.has(a.ruta) || !fs.existsSync(r)) throw new Error(`A la copia le falta ${a.ruta}.`);
    if (fs.statSync(r).size !== a.bytes || (await sha256Archivo(r)) !== a.sha256) throw new Error(`${a.ruta} no coincide con su huella: la copia está alterada o dañada.`);
  }
  const db = new DatabaseSync(path.join(dir, 'lucky.db'), { readOnly: true });
  try {
    const ok = db.prepare('PRAGMA integrity_check').get() as { integrity_check: string };
    if (ok.integrity_check !== 'ok') throw new Error('La base de datos de la copia está dañada.');
    const admins = db.prepare('SELECT COUNT(*) AS n FROM admins WHERE activo = 1').get() as { n: number };
    if (!admins.n) throw new Error('La copia no tiene ningún administrador: no se restaura para no dejar el panel sin acceso.');
    if (!db.prepare('SELECT 1 FROM publicaciones LIMIT 1').get()) throw new Error('La copia no tiene ninguna publicación.');
  } finally {
    db.close();
  }
  return man;
}

/** Revisa una copia sin restaurarla. */
export async function comprobar(archivo: string) {
  const dir = path.join(RUTAS.temporal, 'v-' + randomBytes(6).toString('hex'));
  try {
    const m = await verificar(archivo, dir);
    return { fecha: m.fecha, archivos: m.archivos.length, esquema: m.esquema };
  } finally {
    await fs.promises.rm(dir, { recursive: true, force: true });
  }
}

let restaurando = false;
export const enRestauracion = () => restaurando;

export async function restaurarRespaldo(archivo: string, adminId: number) {
  if (restaurando) throw new Error('Ya hay una restauración en curso.');
  restaurando = true;
  const dir = path.join(RUTAS.temporal, 'x-' + randomBytes(6).toString('hex'));
  const viejo = path.join(RUTAS.temporal, 'antes-' + randomBytes(6).toString('hex'));
  try {
    const man = await verificar(archivo, dir);
    // copia del estado actual por si hay que volver atrás
    const previo = await crearRespaldo('previo', adminId);
    registrar(adminId, 'restaurar', 'respaldo', path.basename(archivo), `Va a restaurar la copia del ${man.fecha} (antes se guardó ${previo})`);
    // el acceso al panel NO vuelve atrás: se conservan las cuentas y sesiones de ahora
    // (si la contraseña se cambió después de la copia, sigue valiendo la nueva)
    const admins = todos('SELECT * FROM admins');
    const sesiones = todos('SELECT * FROM sesiones');
    cerrarBase();
    await fs.promises.mkdir(viejo, { recursive: true });
    for (const ext of ['', '-wal', '-shm']) if (fs.existsSync(RUTAS.base + ext)) await fs.promises.rename(RUTAS.base + ext, path.join(viejo, 'lucky.db' + ext));
    await fs.promises.rename(RUTAS.fotos, path.join(viejo, 'fotos'));
    await fs.promises.rename(path.join(dir, 'fotos'), RUTAS.fotos);
    await fs.promises.copyFile(path.join(dir, 'lucky.db'), RUTAS.base);
    limpiarCaches();
    base(); // reabre y aplica migraciones si la copia es de una versión anterior
    const inserta = (t: string, f: Record<string, unknown>) => {
      const cols = Object.keys(f);
      correr(`INSERT INTO ${t} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, ...(cols.map((c) => f[c]) as (string | number | null)[]));
    };
    tx(() => {
      correr('DELETE FROM sesiones');
      correr('DELETE FROM admins');
      for (const a of admins) inserta('admins', a);
      for (const s of sesiones) inserta('sesiones', s);
    });
    registrar(null, 'restaurar', 'respaldo', path.basename(archivo), `Se restauró la copia del ${man.fecha}. Copia previa: ${previo}`);
    await fs.promises.rm(viejo, { recursive: true, force: true });
    return { fecha: man.fecha, previo };
  } catch (e) {
    // si algo falló a mitad del cambio, se vuelve a lo que había
    if (fs.existsSync(path.join(viejo, 'lucky.db'))) {
      cerrarBase();
      for (const ext of ['', '-wal', '-shm']) {
        await fs.promises.rm(RUTAS.base + ext, { force: true });
        if (fs.existsSync(path.join(viejo, 'lucky.db' + ext))) await fs.promises.rename(path.join(viejo, 'lucky.db' + ext), RUTAS.base + ext);
      }
      if (fs.existsSync(path.join(viejo, 'fotos'))) {
        await fs.promises.rm(RUTAS.fotos, { recursive: true, force: true });
        await fs.promises.rename(path.join(viejo, 'fotos'), RUTAS.fotos);
      }
      limpiarCaches();
      base();
    }
    throw e;
  } finally {
    restaurando = false;
    await fs.promises.rm(dir, { recursive: true, force: true });
  }
}

/** Copia que el administrador sube desde su equipo: se revisa completa antes de guardarla. */
export async function guardarSubido(archivo: File, adminId: number) {
  if (!(archivo instanceof File) || !archivo.size) throw new Error('No llegó ningún archivo.');
  const tmp = path.join(RUTAS.temporal, 's-' + randomBytes(6).toString('hex') + '.tar.gz');
  try {
    await pipeline(archivo.stream() as unknown as NodeJS.ReadableStream, fs.createWriteStream(tmp, { mode: 0o600 }));
    const r = await comprobar(tmp);
    const nombre = `lucky-${sello()}-subido.tar.gz`;
    await fs.promises.rename(tmp, path.join(RUTAS.respaldos, nombre));
    registrar(adminId, 'subir', 'respaldo', nombre, `Subió una copia de seguridad del ${r.fecha}`);
    return nombre;
  } finally {
    await fs.promises.rm(tmp, { force: true });
  }
}

/** Copia automática diaria (la revisa el servidor cada hora). */
export async function respaldoAutomatico() {
  const c = ajuste('config');
  if (!c.respaldoAuto) return;
  const ultima = listarRespaldos().find((r) => r.tipo === 'auto');
  if (ultima && Date.now() - Date.parse(ultima.fecha) < 23.5 * 3600e3) return;
  if (!uno('SELECT 1 FROM publicaciones LIMIT 1')) return;
  await crearRespaldo('auto', null);
  podar(c.respaldosMax);
}
