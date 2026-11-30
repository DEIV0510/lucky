// Rutas y srcset de las fotos generadas por scripts/imagenes.mjs.
// Se usa igual en el servidor (Astro) y en el navegador (cambio de variante).
import imagenes from '../data/imagenes.json';

type IdFoto = keyof typeof imagenes.productos;
export type TipoFoto = 'frente' | 'espalda' | 'lado' | 'sinfondo';

interface Medidas {
  w: number;
  h: number;
  anchos: number[];
}

export function medidas(id: IdFoto, tipo: TipoFoto): Medidas {
  const p = imagenes.productos[id];
  return tipo === 'sinfondo' ? p.sinfondo : p.vistas[tipo];
}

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
