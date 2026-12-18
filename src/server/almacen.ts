// Dónde vive el borrador del panel.
//  · github  → rama `datos` del repositorio: borrador.json (productos, fotos, textos) + fotos/ (archivos ya
//              procesados). «Publicar» hace un commit en `main` con contenido/sitio.json y public/media/,
//              y Vercel vuelve a armar la tienda. Cada cambio queda en el historial de Git.
//  · carpeta → lo mismo en una carpeta del equipo (para probar sin tocar GitHub).
// Escrituras con control de concurrencia: si la rama cambió desde que se leyó, se rechaza (no se pisa nada).
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { ALMACEN, GITHUB, DATA_DIR, SITIO_DIR } from './entorno';
import { mensajeError } from './panel';

export class Conflicto extends Error {
  constructor() {
    super('Otro cambio se guardó al mismo tiempo. Revisa y vuelve a intentarlo.');
  }
}

export interface ArchivoNuevo {
  nombre: string;
  datos: Buffer;
}

export interface Almacen {
  /** Versión actual del borrador ('' si todavía no hay). */
  version(): Promise<string>;
  /** Texto de borrador.json en esa versión. */
  leer(version: string): Promise<string>;
  /** Un archivo de fotos/ (lo más reciente). */
  foto(nombre: string): Promise<Buffer | null>;
  /** Archivos de fotos/ con su tamaño. */
  listarFotos(): Promise<Map<string, number>>;
  /** Guarda un borrador nuevo encima de `base`. Devuelve la versión nueva. */
  guardar(base: string, borrador: string, nuevas: ArchivoNuevo[], borradas: string[], mensaje: string): Promise<string>;
  /** Publica: deja el sitio y sus fotos en la rama de la tienda. Devuelve el commit. */
  publicar(sitio: string, fotos: string[], mensaje: string): Promise<string>;
}

// ─────────────────────────── GitHub ───────────────────────────
const API = 'https://api.github.com';

class ErrorGitHub extends Error {
  constructor(
    public estado: number,
    detalle: string,
  ) {
    super(`GitHub respondió ${estado}: ${detalle}`);
  }
}

async function gh(ruta: string, init: RequestInit & { crudo?: boolean } = {}) {
  const { crudo, ...resto } = init;
  const r = await fetch(`${API}/repos/${GITHUB.repo}${ruta}`, {
    ...resto,
    headers: {
      Authorization: `Bearer ${GITHUB.token}`,
      Accept: crudo ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'lucky-store-panel',
      ...(resto.body ? { 'Content-Type': 'application/json' } : {}),
      ...(resto.headers as Record<string, string>),
    },
    signal: AbortSignal.timeout(25000),
  });
  return r;
}
async function ghJson<T = any>(ruta: string, init: RequestInit = {}): Promise<T> {
  const r = await gh(ruta, init);
  if (!r.ok) throw new ErrorGitHub(r.status, (await r.text()).slice(0, 300));
  return (await r.json()) as T;
}
const cuerpo = (o: unknown) => JSON.stringify(o);

/** Varias tareas a la vez, como mucho `n` en paralelo. */
async function enTandas<T, R>(lista: T[], n: number, f: (x: T) => Promise<R>) {
  const out: R[] = new Array(lista.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, lista.length) }, async () => {
      while (i < lista.length) {
        const k = i++;
        out[k] = await f(lista[k]);
      }
    }),
  );
  return out;
}

class AlmacenGitHub implements Almacen {
  private etag = '';
  private ultima = '';
  private textos = new Map<string, string>();

  async version() {
    const r = await gh(`/git/ref/heads/${GITHUB.ramaDatos}`, { headers: this.etag ? { 'If-None-Match': this.etag } : {} });
    if (r.status === 304) return this.ultima;
    if (r.status === 404) return '';
    if (!r.ok) throw new ErrorGitHub(r.status, (await r.text()).slice(0, 300));
    const j = (await r.json()) as { object: { sha: string } };
    this.etag = r.headers.get('etag') || '';
    this.ultima = j.object.sha;
    return this.ultima;
  }

  async leer(version: string) {
    const guardado = this.textos.get(version);
    if (guardado) return guardado;
    const r = await gh(`/contents/borrador.json?ref=${version}`, { crudo: true });
    if (!r.ok) throw new ErrorGitHub(r.status, (await r.text()).slice(0, 300));
    const t = await r.text();
    this.textos.clear();
    this.textos.set(version, t);
    return t;
  }

  async foto(nombre: string) {
    const r = await gh(`/contents/fotos/${encodeURIComponent(nombre)}?ref=${GITHUB.ramaDatos}`, { crudo: true });
    if (r.status === 404) return null;
    if (!r.ok) throw new ErrorGitHub(r.status, (await r.text()).slice(0, 300));
    return Buffer.from(await r.arrayBuffer());
  }

  /** Árbol de fotos/ de una rama: nombre → sha del archivo y tamaño. */
  private async arbolFotos(rama: string) {
    const c = await ghJson(`/git/commits/${await this.cabeza(rama)}`);
    const raiz = await ghJson<{ tree: { path: string; sha: string; type: string }[] }>(`/git/trees/${c.tree.sha}`);
    const dir = raiz.tree.find((e) => e.path === 'fotos' && e.type === 'tree');
    const m = new Map<string, { sha: string; bytes: number }>();
    if (!dir) return m;
    const t = await ghJson<{ tree: { path: string; sha: string; size?: number; type: string }[]; truncated: boolean }>(`/git/trees/${dir.sha}`);
    if (t.truncated) throw new Error('La carpeta de fotos es demasiado grande para leerla de una vez.');
    for (const e of t.tree) if (e.type === 'blob') m.set(e.path, { sha: e.sha, bytes: e.size ?? 0 });
    return m;
  }

  async listarFotos() {
    const m = await this.arbolFotos(GITHUB.ramaDatos);
    return new Map([...m].map(([k, v]) => [k, v.bytes]));
  }

  private async cabeza(rama: string) {
    const j = await ghJson<{ object: { sha: string } }>(`/git/ref/heads/${rama}`);
    return j.object.sha;
  }

  private async blob(datos: Buffer | string) {
    const j = await ghJson<{ sha: string }>('/git/blobs', {
      method: 'POST',
      body: typeof datos === 'string' ? cuerpo({ content: datos, encoding: 'utf-8' }) : cuerpo({ content: datos.toString('base64'), encoding: 'base64' }),
    });
    return j.sha;
  }

  /** Commit encima de `padre` y mueve la rama (sin forzar: si alguien escribió antes, Conflicto). */
  private async commit(rama: string, padre: string, entradas: Record<string, unknown>[], mensaje: string) {
    const c = await ghJson(`/git/commits/${padre}`);
    const arbol = await ghJson<{ sha: string }>('/git/trees', { method: 'POST', body: cuerpo({ base_tree: c.tree.sha, tree: entradas }) });
    const nuevo = await ghJson<{ sha: string }>('/git/commits', { method: 'POST', body: cuerpo({ message: mensaje, tree: arbol.sha, parents: [padre] }) });
    const r = await gh(`/git/refs/heads/${rama}`, { method: 'PATCH', body: cuerpo({ sha: nuevo.sha, force: false }) });
    if (r.status === 422 || r.status === 409) throw new Conflicto();
    if (!r.ok) throw new ErrorGitHub(r.status, (await r.text()).slice(0, 300));
    return nuevo.sha;
  }

  async guardar(base: string, borrador: string, nuevas: ArchivoNuevo[], borradas: string[], mensaje: string) {
    if (!base) throw new Error('Falta la rama de datos del panel en GitHub.');
    const shas = await enTandas(nuevas, 4, (a) => this.blob(a.datos));
    const entradas: Record<string, unknown>[] = [
      { path: 'borrador.json', mode: '100644', type: 'blob', sha: await this.blob(borrador) },
      ...nuevas.map((a, i) => ({ path: `fotos/${a.nombre}`, mode: '100644', type: 'blob', sha: shas[i] })),
      ...borradas.map((n) => ({ path: `fotos/${n}`, mode: '100644', type: 'blob', sha: null })),
    ];
    const sha = await this.commit(GITHUB.ramaDatos, base, entradas, mensaje);
    this.ultima = sha;
    this.etag = '';
    this.textos.clear();
    this.textos.set(sha, borrador);
    return sha;
  }

  async publicar(sitio: string, fotos: string[], mensaje: string) {
    const disponibles = await this.arbolFotos(GITHUB.ramaDatos);
    const falta = fotos.filter((n) => !disponibles.has(n));
    if (falta.length) throw new Error(`Faltan ${falta.length} archivos de fotos en el borrador. No se publicó nada.`);
    const blobSitio = await this.blob(sitio);
    const entradas = [
      { path: 'contenido/sitio.json', mode: '100644', type: 'blob', sha: blobSitio },
      ...fotos.map((n) => ({ path: `public/media/${n}`, mode: '100644', type: 'blob', sha: disponibles.get(n)!.sha })),
    ];
    // la rama de la tienda puede moverse (cambios de código): se reintenta sobre la última versión
    for (let i = 0; ; i++) {
      try {
        return await this.commit(GITHUB.ramaSitio, await this.cabeza(GITHUB.ramaSitio), entradas, mensaje);
      } catch (e) {
        if (!(e instanceof Conflicto) || i >= 2) throw e;
      }
    }
  }
}

// ─────────────────────────── carpeta local ───────────────────────────
const huella = (t: string) => createHash('sha256').update(t).digest('hex').slice(0, 40);

class AlmacenCarpeta implements Almacen {
  private archivo = path.join(DATA_DIR, 'borrador.json');
  private fotos = path.join(DATA_DIR, 'fotos');

  async version() {
    try {
      return huella(await fs.promises.readFile(this.archivo, 'utf8'));
    } catch {
      return '';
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
    for (const n of borradas) await fs.promises.rm(path.join(this.fotos, n), { force: true });
    const tmp = `${this.archivo}.${process.pid}.tmp`;
    await fs.promises.writeFile(tmp, borrador, 'utf8');
    await fs.promises.rename(tmp, this.archivo);
    return huella(borrador);
  }
  async publicar(sitio: string, fotos: string[]) {
    const media = path.join(SITIO_DIR, 'public', 'media');
    await fs.promises.mkdir(media, { recursive: true });
    for (const n of fotos) {
      const destino = path.join(media, n);
      if (!fs.existsSync(destino)) await fs.promises.copyFile(path.join(this.fotos, n), destino);
    }
    await fs.promises.mkdir(path.join(SITIO_DIR, 'contenido'), { recursive: true });
    await fs.promises.writeFile(path.join(SITIO_DIR, 'contenido', 'sitio.json'), sitio, 'utf8');
    return 'local-' + huella(sitio);
  }
}

const G = globalThis as unknown as { __luckyAlmacen?: Almacen };
export const almacen = (): Almacen => (G.__luckyAlmacen ??= ALMACEN === 'github' ? new AlmacenGitHub() : new AlmacenCarpeta());

/** Mensaje para el panel cuando falla GitHub (sin datos internos). */
export function errorAlmacen(e: unknown) {
  if (e instanceof Conflicto) return e.message;
  if (e instanceof ErrorGitHub) {
    console.error('[lucky]', e.message);
    if (e.estado === 401 || e.estado === 403) return 'GitHub rechazó el acceso del panel (revisa el token). No se guardó nada.';
    return 'GitHub no respondió bien. No se guardó nada; intenta de nuevo en un momento.';
  }
  if (e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError')) return 'GitHub tardó demasiado en responder. No se guardó nada; intenta de nuevo.';
  return mensajeError(e);
}
