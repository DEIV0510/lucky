// Dónde viven el borrador del panel, lo publicado y las fotos subidas.
//  · turso   → base de datos Turso conectada al proyecto en Vercel (las credenciales las pone Vercel solo).
//              Tabla `panel`: el borrador (todas las tablas del panel en un JSON) y lo publicado (los datos
//              que muestra la tienda). Tabla `archivos`: las fotos ya procesadas. «Publicar» deja lo
//              publicado ahí y la tienda lo muestra al momento. GitHub queda solo como repositorio del código.
//  · carpeta → lo mismo en una carpeta del equipo (para probar sin tocar la base real).
// Escrituras con control de concurrencia: si el borrador cambió desde que se leyó, se rechaza (no se pisa nada).
import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import type { Client, InStatement } from '@libsql/client';
import { ALMACEN, TURSO, DATA_DIR, SITIO_DIR } from './entorno';
import { mensajeError } from './panel';
import { ARCHIVO_MEDIA } from './nombres';
// la primera vez, el borrador sale de aquí (lo que había en el panel al pasar a la base de datos)
import semilla from '../../contenido/borrador.json?raw';

export class Conflicto extends Error {
  constructor() {
    super('Otro cambio se guardó al mismo tiempo. Revisa y vuelve a intentarlo.');
  }
}

/** La base no respondió (red, credenciales o el servicio caído). */
export class ErrorBase extends Error {}

export interface ArchivoNuevo {
  nombre: string;
  datos: Buffer;
}

export interface Publicado {
  version: string;
  texto: string;
}

export interface Almacen {
  /** Versión actual del borrador. */
  version(): Promise<string>;
  /** Texto del borrador en esa versión (Conflicto si ya no es la última). */
  leer(version: string): Promise<string>;
  /** Un archivo de fotos. */
  foto(nombre: string): Promise<Buffer | null>;
  /** Archivos de fotos con su tamaño. */
  listarFotos(): Promise<Map<string, number>>;
  /** Guarda un borrador nuevo encima de `base`. Devuelve la versión nueva. */
  guardar(base: string, borrador: string, nuevas: ArchivoNuevo[], borradas: string[], mensaje: string): Promise<string>;
  /** Publica: la tienda pasa a mostrar `sitio`. Devuelve la versión publicada. */
  publicar(sitio: string, fotos: string[], mensaje: string): Promise<string>;
  /** Lo publicado (null si todavía no se publicó nada desde el panel). */
  publicado(): Promise<Publicado | null>;
}

const nuevaVersion = () => `${Date.now().toString(36)}-${randomBytes(6).toString('hex')}`;
const ahora = () => new Date().toISOString();
const huella = (t: string) => createHash('sha256').update(t).digest('hex').slice(0, 40);
/** Cómo aparece un archivo en lo publicado: «/media/u…-vN"» (base de la foto) o «/media/u…-vN-» (un tamaño). */
const usoEnTienda = (nombre: string): [string, string] => {
  const m = ARCHIVO_MEDIA.exec(nombre);
  const b = m ? `/media/${m[1]}-v${m[2]}` : `/media/${nombre}`;
  return [`${b}"`, `${b}-`];
};
const usaLaTienda = (pub: string, nombre: string) => usoEnTienda(nombre).some((t) => pub.includes(t));

// ─────────────────────────── Turso ───────────────────────────
class AlmacenTurso implements Almacen {
  private db: Promise<Client> | null = null;
  private listo: Promise<void> | null = null;
  private textos = new Map<string, string>();
  private pub: Publicado | null = null;

  /** En Vercel, el cliente por HTTP (solo JavaScript); un archivo local (pruebas) usa el cliente completo. */
  private cliente() {
    return (this.db ??= (async () => {
      const { createClient } = TURSO.url.startsWith('file:') ? await import('@libsql/client') : await import('@libsql/client/web');
      return createClient({ url: TURSO.url, authToken: TURSO.token || undefined });
    })());
  }

  /** Consultas con un error propio si la base no responde. */
  private async q(sql: InStatement) {
    try {
      return await (await this.cliente()).execute(sql);
    } catch (e) {
      throw new ErrorBase(e instanceof Error ? e.message : String(e));
    }
  }
  private async lote(sqls: InStatement[]) {
    try {
      return await (await this.cliente()).batch(sqls, 'write');
    } catch (e) {
      throw new ErrorBase(e instanceof Error ? e.message : String(e));
    }
  }

  /** Crea las tablas la primera vez y, si no hay borrador, pone el inicial. */
  private preparar() {
    return (this.listo ??= (async () => {
      await this.lote([
        'CREATE TABLE IF NOT EXISTS panel (clave TEXT PRIMARY KEY, version TEXT NOT NULL, valor TEXT NOT NULL, fecha TEXT NOT NULL)',
        'CREATE TABLE IF NOT EXISTS archivos (nombre TEXT PRIMARY KEY, datos BLOB NOT NULL, bytes INTEGER NOT NULL, fecha TEXT NOT NULL)',
      ]);
      const hay = await this.q("SELECT 1 FROM panel WHERE clave = 'borrador'");
      if (!hay.rows.length)
        await this.q({ sql: "INSERT INTO panel (clave, version, valor, fecha) VALUES ('borrador', ?, ?, ?) ON CONFLICT(clave) DO NOTHING", args: [nuevaVersion(), semilla, ahora()] });
    })().catch((e) => {
      this.listo = null;
      throw e;
    }));
  }

  async version() {
    await this.preparar();
    const r = await this.q("SELECT version FROM panel WHERE clave = 'borrador'");
    return String(r.rows[0]?.version ?? '');
  }

  async leer(version: string) {
    const guardado = this.textos.get(version);
    if (guardado) return guardado;
    const r = await this.q({ sql: "SELECT valor FROM panel WHERE clave = 'borrador' AND version = ?", args: [version] });
    if (!r.rows.length) throw new Conflicto();
    const t = String(r.rows[0].valor);
    this.textos.clear();
    this.textos.set(version, t);
    return t;
  }

  async foto(nombre: string) {
    await this.preparar();
    const r = await this.q({ sql: 'SELECT datos FROM archivos WHERE nombre = ?', args: [nombre] });
    const d = r.rows[0]?.datos;
    if (!d) return null;
    return Buffer.from(d as ArrayBuffer);
  }

  async listarFotos() {
    await this.preparar();
    const r = await this.q('SELECT nombre, bytes FROM archivos');
    return new Map(r.rows.map((f) => [String(f.nombre), Number(f.bytes)]));
  }

  async guardar(base: string, borrador: string, nuevas: ArchivoNuevo[], borradas: string[]) {
    await this.preparar();
    const v = nuevaVersion();
    const f = ahora();
    // todo o nada: cada sentencia solo actúa si el borrador quedó en la versión nueva
    const siEsLaNueva = "EXISTS (SELECT 1 FROM panel WHERE clave = 'borrador' AND version = ?)";
    const sqls: InStatement[] = [
      { sql: "UPDATE panel SET valor = ?, version = ?, fecha = ? WHERE clave = 'borrador' AND version = ?", args: [borrador, v, f, base] },
      ...nuevas.map((a) => ({
        sql: `INSERT INTO archivos (nombre, datos, bytes, fecha) SELECT ?, ?, ?, ? WHERE ${siEsLaNueva} ON CONFLICT(nombre) DO UPDATE SET datos = excluded.datos, bytes = excluded.bytes, fecha = excluded.fecha`,
        args: [a.nombre, a.datos, a.datos.length, f, v],
      })),
      // una foto que la tienda todavía muestra no se borra
      ...borradas.map((n) => ({
        sql: `DELETE FROM archivos WHERE nombre = ? AND ${siEsLaNueva} AND instr(coalesce((SELECT valor FROM panel WHERE clave = 'sitio'), ''), ?) = 0 AND instr(coalesce((SELECT valor FROM panel WHERE clave = 'sitio'), ''), ?) = 0`,
        args: [n, v, ...usoEnTienda(n)],
      })),
    ];
    const res = await this.lote(sqls);
    if (!res[0].rowsAffected) throw new Conflicto();
    this.textos.clear();
    this.textos.set(v, borrador);
    return v;
  }

  async publicar(sitio: string, fotos: string[]) {
    await this.preparar();
    const hay = await this.listarFotos();
    const falta = fotos.filter((n) => !hay.has(n));
    if (falta.length) throw new Error(`Faltan ${falta.length} archivos de fotos en el borrador. No se publicó nada.`);
    const v = nuevaVersion();
    await this.q({
      sql: "INSERT INTO panel (clave, version, valor, fecha) VALUES ('sitio', ?, ?, ?) ON CONFLICT(clave) DO UPDATE SET version = excluded.version, valor = excluded.valor, fecha = excluded.fecha",
      args: [v, sitio, ahora()],
    });
    this.pub = { version: v, texto: sitio };
    return v;
  }

  async publicado() {
    await this.preparar();
    const r = await this.q("SELECT version FROM panel WHERE clave = 'sitio'");
    const v = r.rows[0]?.version;
    if (!v) return null;
    if (this.pub?.version === v) return this.pub;
    const t = await this.q({ sql: "SELECT valor FROM panel WHERE clave = 'sitio' AND version = ?", args: [String(v)] });
    if (!t.rows.length) return this.pub;
    this.pub = { version: String(v), texto: String(t.rows[0].valor) };
    return this.pub;
  }
}

// ─────────────────────────── carpeta local ───────────────────────────
class AlmacenCarpeta implements Almacen {
  private archivo = path.join(DATA_DIR, 'borrador.json');
  private fotos = path.join(DATA_DIR, 'fotos');
  private sitio = path.join(SITIO_DIR, 'contenido', 'sitio.json');

  async version() {
    try {
      return huella(await fs.promises.readFile(this.archivo, 'utf8'));
    } catch {
      // primera vez: el borrador inicial
      await fs.promises.mkdir(DATA_DIR, { recursive: true, mode: 0o700 });
      await fs.promises.writeFile(this.archivo, semilla, { encoding: 'utf8', flag: 'wx' }).catch(() => {});
      return huella(await fs.promises.readFile(this.archivo, 'utf8'));
    }
  }
  async leer(version: string) {
    const t = await fs.promises.readFile(this.archivo, 'utf8');
    if (huella(t) !== version) throw new Conflicto();
    return t;
  }
  async foto(nombre: string) {
    try {
      return await fs.promises.readFile(path.join(this.fotos, nombre));
    } catch {
      return null;
    }
  }
  async listarFotos() {
    const m = new Map<string, number>();
    for (const n of fs.existsSync(this.fotos) ? await fs.promises.readdir(this.fotos) : []) m.set(n, (await fs.promises.stat(path.join(this.fotos, n))).size);
    return m;
  }
  async guardar(base: string, borrador: string, nuevas: ArchivoNuevo[], borradas: string[]) {
    if ((await this.version()) !== base) throw new Conflicto();
    await fs.promises.mkdir(this.fotos, { recursive: true, mode: 0o700 });
    for (const a of nuevas) await fs.promises.writeFile(path.join(this.fotos, a.nombre), a.datos);
    const pub = (await this.publicado())?.texto ?? '';
    for (const n of borradas) if (!usaLaTienda(pub, n)) await fs.promises.rm(path.join(this.fotos, n), { force: true });
    const tmp = `${this.archivo}.${process.pid}.tmp`;
    await fs.promises.writeFile(tmp, borrador, 'utf8');
    await fs.promises.rename(tmp, this.archivo);
    return huella(borrador);
  }
  async publicar(sitio: string, fotos: string[]) {
    const hay = await this.listarFotos();
    const falta = fotos.filter((n) => !hay.has(n));
    if (falta.length) throw new Error(`Faltan ${falta.length} archivos de fotos en el borrador. No se publicó nada.`);
    await fs.promises.mkdir(path.dirname(this.sitio), { recursive: true });
    const tmp = `${this.sitio}.${process.pid}.tmp`;
    await fs.promises.writeFile(tmp, sitio, 'utf8');
    await fs.promises.rename(tmp, this.sitio);
    return 'local-' + huella(sitio);
  }
  async publicado() {
    try {
      const texto = await fs.promises.readFile(this.sitio, 'utf8');
      return { version: huella(texto), texto };
    } catch {
      return null;
    }
  }
}

const G = globalThis as unknown as { __luckyAlmacen?: Almacen };
export const almacen = (): Almacen => (G.__luckyAlmacen ??= ALMACEN === 'turso' ? new AlmacenTurso() : new AlmacenCarpeta());

/** Mensaje para el panel cuando falla la base de datos (sin datos internos). */
export function errorAlmacen(e: unknown) {
  if (e instanceof Conflicto) return e.message;
  if (e instanceof ErrorBase) {
    console.error('[lucky] base de datos:', e.message);
    return 'La base de datos no respondió. No se guardó nada; intenta de nuevo en un momento.';
  }
  return mensajeError(e);
}
