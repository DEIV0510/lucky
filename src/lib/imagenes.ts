// Rutas y srcset de las fotos generadas por scripts/imagenes.mjs.
// Se usa igual en el servidor (Astro) y en el navegador (cambio de variante).
import imagenes from '../data/imagenes.json';

type IdFoto = keyof typeof imagenes.productos;
export type Vista = 'frente' | 'espalda' | 'lado' | 'detalle';
export type TipoFoto = Vista | 'sinfondo';

interface Medidas {
  w: number;
  h: number;
  anchos: number[];
}
interface FotoProducto {
  swatch: string;
  vistas: Partial<Record<Vista, Medidas>>;
  sinfondo: Medidas;
}
// Las fichas con modelo traen «detalle» en vez de «lado»: el JSON no tiene la misma forma en todas.
const fotos = imagenes.productos as unknown as Record<IdFoto, FotoProducto>;

export function medidas(id: IdFoto, tipo: TipoFoto): Medidas {
  const p = fotos[id];
  const m = tipo === 'sinfondo' ? p.sinfondo : p.vistas[tipo];
  if (!m) throw new Error(`Sin foto ${tipo} para ${id}`);
  return m;
}

/** Vistas secundarias de una foto, en el orden de la galería (sin el frente). */
export const vistasExtra = (id: IdFoto) =>
  (['espalda', 'lado', 'detalle'] as const).filter((v) => fotos[id].vistas[v]);

export const nombreVista: Record<Vista, string> = {
  frente: 'vista frontal',
  espalda: 'vista de espalda',
  lado: 'vista de lado',
  detalle: 'otra vista',
};

export function srcset(id: IdFoto, tipo: TipoFoto, ext: 'avif' | 'webp') {
  return medidas(id, tipo)
    .anchos.map((a) => `/img/p/${id}-${tipo}-${a}.${ext} ${a}w`)
    .join(', ');
}

export function src(id: IdFoto, tipo: TipoFoto, ancho?: number) {
  const m = medidas(id, tipo);
  const a = ancho && m.anchos.includes(ancho) ? ancho : m.anchos.at(-1);
  return `/img/p/${id}-${tipo}-${a}.webp`;
}

export const logo = {
  srcset: (ext: 'avif' | 'webp') => imagenes.logo.anchos.map((a) => `/img/logo-${a}.${ext} ${a}w`).join(', '),
  src: (a = 160) => `/img/logo-${a}.webp`,
};
