// Lo publicado: los datos que muestra la tienda. Vive en la base de datos (lo deja «Publicar» del panel).
// Mientras no se haya publicado nada desde el panel, se usa contenido/sitio.json (viene con el código).
import inicial from '../../contenido/sitio.json';
import type { Sitio } from '../lib/tipos';
import { almacen } from './almacen';
import { TURSO, ALMACEN } from './entorno';
import { basesUsadas } from './nombres';

interface Copia {
  version: string;
  sitio: Sitio;
  bases: Set<string>;
}
const G = globalThis as unknown as { __luckyPub?: Copia; __luckyPubLeida?: boolean };
const INICIAL = (): Copia => ({ version: '', sitio: inicial as unknown as Sitio, bases: basesUsadas(JSON.stringify(inicial)) });
const copia = () => (G.__luckyPub ??= INICIAL());

/** Lo último que se trajo de la base (o lo que viene con el código). */
export const publicado = (): Sitio => copia().sitio;

/** Trae lo último publicado si cambió. Lanza error si la base no responde. */
export async function cargarPublicado(): Promise<Sitio> {
  // sin base configurada (por ejemplo, una prueba sin credenciales) la tienda sale con lo que trae el código
  if (ALMACEN === 'turso' && !TURSO.url) return copia().sitio;
  const p = await almacen().publicado();
  G.__luckyPubLeida = true;
  if (!p) {
    if (copia().version) G.__luckyPub = INICIAL();
    return copia().sitio;
  }
  if (p.version !== copia().version) G.__luckyPub = { version: p.version, sitio: JSON.parse(p.texto) as Sitio, bases: basesUsadas(p.texto) };
  return copia().sitio;
}

/** true si esta instancia ya leyó lo publicado alguna vez (si la base falla, puede seguir con esa copia). */
export const hayCopiaLeida = () => !!G.__luckyPubLeida;

/** ¿La tienda publicada usa esta foto subida (u…-vN)? */
export const fotoPublicada = (base: string) => copia().bases.has(base);
