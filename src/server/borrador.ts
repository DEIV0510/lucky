// Ciclo del borrador en cada petición del panel:
//   1. asegurar(): si la versión guardada cambió (otro equipo, otra instancia), se vuelve a leer.
//   2. la página trabaja sobre la base en memoria (SQL normal).
//   3. guardar(): si algo cambió, se vuelca y se guarda como una versión nueva (con las fotos nuevas).
// Todo en fila (una petición a la vez por instancia) para que dos envíos no se mezclen.
import fs from 'node:fs';
import path from 'node:path';
import { almacen, Conflicto } from './almacen';
import { cargarBase, volcarBase, descartarBase, baseCargada } from './db';
import { olvidarBorrador } from './sitio';
import { ADMIN, RUTAS } from './entorno';
import type { Contexto } from './contexto';

interface Estado {
  version: string;
  normal: string;
  revisado: number;
  viejas: Set<string>;
  fila: Promise<unknown>;
}
const G = globalThis as unknown as { __luckyBorrador?: Estado };
const E: Estado = (G.__luckyBorrador ??= { version: '', normal: '', revisado: 0, viejas: new Set(), fila: Promise.resolve() });

/** Ejecuta `fn` cuando terminen las anteriores (una a la vez). */
export function enFila<T>(fn: () => Promise<T>): Promise<T> {
  const r = E.fila.then(fn, fn);
  E.fila = r.catch(() => {});
  return r;
}

/**
 * Deja la base cargada con la última versión guardada.
 * `vigencia`: si se revisó hace menos de esos ms, no se pregunta de nuevo (para visitas sin sesión).
 */
export async function asegurar(vigencia = 0) {
  if (baseCargada() && Date.now() - E.revisado < vigencia) return;
  const a = almacen();
  const v = await a.version();
  E.revisado = Date.now();
  if (!v) throw new Error('Todavía no hay borrador guardado del panel.');
  // `viejas`: versiones ya superadas por un guardado de esta misma instancia
  if (baseCargada() && (v === E.version || E.viejas.has(v))) return;
  let texto: string;
  try {
    texto = await a.leer(v);
  } catch (e) {
    // otro equipo guardó justo entre las dos lecturas: se toma la más nueva
    if (!(e instanceof Conflicto)) throw e;
    return asegurar(0);
  }
  cargarBase(texto, ADMIN);
  olvidarBorrador();
  if (E.version && E.version !== v) E.viejas.add(E.version);
  E.version = v;
  E.normal = volcarBase();
}

/** Guarda el borrador si cambió (o si hay fotos nuevas o borradas). Devuelve true si guardó. */
export async function guardar(ctx: Contexto) {
  if (!baseCargada()) return false;
  const texto = volcarBase();
  const archivos = [...new Set(ctx.archivos)];
  const borradas = [...new Set(ctx.borradas)];
  if (texto === E.normal && !archivos.length && !borradas.length) return false;
  const nuevas = await Promise.all(archivos.map(async (nombre) => ({ nombre, datos: await fs.promises.readFile(path.join(RUTAS.fotos, nombre)) })));
  const hechos = [...new Set(ctx.hechos)];
  const mensaje = `Panel: ${hechos.length ? hechos.slice(0, 6).join(' · ') : 'cambios'}${hechos.length > 6 ? ` (+${hechos.length - 6})` : ''}`;
  try {
    const v = await almacen().guardar(E.version, texto, nuevas, borradas, mensaje.slice(0, 900));
    E.viejas.add(E.version);
    E.version = v;
    E.normal = texto;
    E.revisado = Date.now();
    return true;
  } catch (e) {
    // lo de esta petición no quedó guardado: se descarta y la próxima vez se lee lo último
    descartar();
    throw e;
  }
}

/** Olvida la base en memoria (por ejemplo si un guardado falló a medias). */
export function descartar() {
  descartarBase();
  olvidarBorrador();
  E.version = '';
  E.normal = '';
  E.revisado = 0;
}

export { Conflicto };
