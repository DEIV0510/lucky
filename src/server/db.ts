// Base SQLite EN MEMORIA (node:sqlite) armada con el borrador guardado (borrador.json).
// Cada petición del panel trabaja sobre ella con SQL normal; al terminar un envío, src/server/borrador.ts
// la vuelve a volcar a JSON y la guarda (base de datos o carpeta). Consultas SIEMPRE con parámetros (?).
import { DatabaseSync } from 'node:sqlite';
import { preparar } from './esquema.mjs';

type Valor = string | number | bigint | null | Uint8Array;
export type Fila = Record<string, any>;

/** Tablas que se guardan, en orden (las referenciadas primero). Sesiones, intentos y límites no se guardan. */
export const TABLAS_GUARDADAS = [
  'meta',
  'ajustes',
  'fotos',
  'categorias',
  'productos',
  'producto_categorias',
  'tallas',
  'variantes',
  'variante_fotos',
  'existencias',
  'banners',
  'menu',
  'paginas',
  'auditoria',
] as const;
/** Claves de meta que se guardan (las demás son del proceso). */
const META_GUARDADA = new Set(['cambios', 'pub_cambios', 'pub_fecha', 'pub_commit', 'pub_nota', 'pub_n', 'sesiones_desde', 'clave_admin', 'clave_cambiada']);
const MAX_AUDITORIA = 400;

interface Estado {
  db: DatabaseSync | null;
  profundidad: number;
}
const G = globalThis as unknown as { __lucky?: Estado };
const E: Estado = (G.__lucky ??= { db: null, profundidad: 0 });

export function base(): DatabaseSync {
  if (!E.db) throw new Error('El borrador del panel no está cargado.');
  return E.db;
}
export const baseCargada = () => !!E.db;

/** Arma una base nueva con el contenido de borrador.json. */
export function cargarBase(texto: string, admin: { usuario: string; hash: string }) {
  const datos = JSON.parse(texto) as { formato: number; tablas: Record<string, Fila[]> };
  if (datos.formato !== 1 || typeof datos.tablas !== 'object') throw new Error('El borrador guardado tiene un formato desconocido.');
  const db = new DatabaseSync(':memory:');
  preparar(db);
  db.exec('PRAGMA foreign_keys = OFF');
  db.exec('BEGIN');
  try {
    for (const t of TABLAS_GUARDADAS) {
      const filas = datos.tablas[t] ?? [];
      if (!filas.length) continue;
      const columnas = new Set((db.prepare(`PRAGMA table_info(${t})`).all() as { name: string }[]).map((c) => c.name));
      for (const f of filas) {
        if (t === 'meta' && f.clave === 'esquema') continue;
        const cols = Object.keys(f).filter((c) => columnas.has(c));
        db.prepare(`INSERT OR REPLACE INTO ${t} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`).run(...cols.map((c) => f[c] as Valor));
      }
    }
    // el administrador viene de las variables de entorno (id 1)
    if (admin.usuario) db.prepare("INSERT INTO admins (id, usuario, hash, creado, clave_cambiada) VALUES (1, ?, ?, '', '')").run(admin.usuario, admin.hash || '-');
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    db.close();
    throw e;
  }
  db.exec('PRAGMA foreign_keys = ON');
  const roto = db.prepare('PRAGMA foreign_key_check').all();
  if (roto.length) console.warn(`[lucky] el borrador tiene ${roto.length} referencias rotas`);
  const anterior = E.db;
  E.db = db;
  E.profundidad = 0;
  try {
    anterior?.close();
  } catch {}
}

/** Descarta la base cargada (la próxima petición la vuelve a leer). */
export function descartarBase() {
  try {
    E.db?.close();
  } catch {}
  E.db = null;
  E.profundidad = 0;
}

/** Vuelca la base a texto JSON (una fila por línea: los cambios se leen bien en el historial de Git). */
export function volcarBase(): string {
  const db = base();
  const partes: string[] = [];
  for (const t of TABLAS_GUARDADAS) {
    let filas = db.prepare(`SELECT * FROM ${t} ORDER BY rowid`).all() as Fila[];
    if (t === 'meta') filas = filas.filter((f) => META_GUARDADA.has(f.clave));
    // el historial no guarda usuario, IP ni detalle (el repositorio puede ser público)
    if (t === 'auditoria') filas = filas.slice(-MAX_AUDITORIA).map(({ usuario, ip, detalle, ...f }) => f);
    partes.push(`${JSON.stringify(t)}: [${filas.length ? '\n' + filas.map((f) => JSON.stringify(f)).join(',\n') + '\n' : ''}]`);
  }
  return `{"formato": 1, "tablas": {\n${partes.join(',\n')}\n}}\n`;
}

export const uno = (sql: string, ...p: Valor[]): Fila | undefined => base().prepare(sql).get(...p) as Fila | undefined;
export const todos = (sql: string, ...p: Valor[]): Fila[] => base().prepare(sql).all(...p) as Fila[];
export const correr = (sql: string, ...p: Valor[]) => {
  const r = base().prepare(sql).run(...p);
  return { cambios: Number(r.changes), id: Number(r.lastInsertRowid) };
};

/** Transacción (anidable con SAVEPOINT). La función debe ser síncrona: nada de await adentro. */
export function tx<T>(fn: () => T): T {
  const db = base();
  const nivel = E.profundidad;
  const nombre = `p${nivel}`;
  db.exec(nivel === 0 ? 'BEGIN IMMEDIATE' : `SAVEPOINT ${nombre}`);
  E.profundidad++;
  try {
    const r = fn();
    if (r instanceof Promise) throw new Error('tx() no admite funciones asíncronas');
    E.profundidad--;
    db.exec(nivel === 0 ? 'COMMIT' : `RELEASE ${nombre}`);
    return r;
  } catch (e) {
    E.profundidad--;
    db.exec(nivel === 0 ? 'ROLLBACK' : `ROLLBACK TO ${nombre}; RELEASE ${nombre}`);
    throw e;
  }
}

export const ahora = () => new Date().toISOString();

// ─── meta (contadores) ───
export const meta = (clave: string) => uno('SELECT valor FROM meta WHERE clave = ?', clave)?.valor as string | undefined;
export const ponMeta = (clave: string, valor: string) =>
  correr('INSERT INTO meta (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor', clave, valor);
export const quitarMeta = (clave: string) => correr('DELETE FROM meta WHERE clave = ?', clave);

/** Marca que el contenido cambió (borrador distinto de lo publicado). */
export function tocar() {
  const n = Number(meta('cambios') || 0) + 1;
  ponMeta('cambios', String(n));
  return n;
}
export const cambios = () => Number(meta('cambios') || 0);
