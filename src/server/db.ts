// Conexión única a la base SQLite (node:sqlite). Consultas SIEMPRE con parámetros (?), nunca
// armando SQL con texto del usuario.
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { preparar } from './esquema.mjs';
import { RUTAS, DATA_DIR } from './entorno';

type Valor = string | number | bigint | null | Uint8Array;
export type Fila = Record<string, any>;

interface Estado {
  db: DatabaseSync | null;
  profundidad: number;
  iniciado: boolean;
}
// se guarda en globalThis para que el servidor de desarrollo no abra una conexión por recarga
const G = globalThis as unknown as { __lucky?: Estado };
const E: Estado = (G.__lucky ??= { db: null, profundidad: 0, iniciado: false });

const alIniciar: ((db: DatabaseSync) => void)[] = [];
/** tareas que corren una vez al abrir la base (sembrar, admin desde el entorno…) */
export const registrarInicio = (f: (db: DatabaseSync) => void) => alIniciar.push(f);

export function carpetas() {
  for (const d of [DATA_DIR, RUTAS.fotos, RUTAS.papelera, RUTAS.respaldos, RUTAS.temporal]) fs.mkdirSync(d, { recursive: true, mode: 0o700 });
}

export function base(): DatabaseSync {
  if (E.db) return E.db;
  carpetas();
  const db = new DatabaseSync(RUTAS.base);
  preparar(db);
  E.db = db;
  if (!E.iniciado) {
    E.iniciado = true;
    for (const f of alIniciar) f(db);
  }
  return db;
}

/** Cierra la conexión (para restaurar una copia). La siguiente consulta la vuelve a abrir. */
export function cerrarBase() {
  if (E.db) {
    try {
      E.db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    } catch {}
    E.db.close();
    E.db = null;
  }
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

/** Marca que el contenido cambió (borrador distinto de lo publicado). */
export function tocar() {
  const n = Number(meta('cambios') || 0) + 1;
  ponMeta('cambios', String(n));
  return n;
}
export const cambios = () => Number(meta('cambios') || 0);
