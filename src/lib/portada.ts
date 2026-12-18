// Piezas de la portada que dependen de lo elegido en el panel.
import { srcset } from './sitio';
import type { Sitio, Producto, Variante, Foto } from './tipos';

const CLASES = [
  { clase: 'izq', z: 0.6, lcp: false },
  { clase: 'centro', z: 1, lcp: true },
  { clase: 'der', z: 0.8, lcp: false },
];

/** Los tres jeans recortados del hero (solo los que existen y tienen recorte sin fondo). */
export function piezasHero(s: Sitio) {
  const elegidos = s.textos.heroJeans
    .map((h) => {
      const p = s.productos.find((x) => x.ref === h.ref);
      const v = p?.variantes.find((x) => x.color === h.color && x.sinfondo) ?? p?.variantes.find((x) => x.sinfondo);
      return p && v ? { p, v, foto: v.sinfondo! } : null;
    })
    .filter((x): x is { p: Producto; v: Variante; foto: Foto } => !!x)
    .slice(0, 3);
  // con menos de tres, la del centro es la principal
  const orden = elegidos.length === 1 ? [1] : elegidos.length === 2 ? [0, 1] : [0, 1, 2];
  return elegidos.map((e, i) => ({ ...e, ...CLASES[orden[i]] }));
}

export function precargaHero(s: Sitio) {
  const c = piezasHero(s).find((x) => x.lcp);
  if (!c) return [];
  return [{ href: `${c.foto.base}-${c.foto.avif[0]}.avif`, imagesrcset: srcset(c.foto, 'avif'), imagesizes: '(min-width: 960px) 20vw, 34vw' }];
}

export const NOMBRES_SECCION: Record<string, string> = {
  hero: 'Inicio',
  coleccion: 'Colección',
  mujer: 'Mujer',
  banners: 'Novedades',
  angulos: 'Ángulos',
  tienda: 'La tienda',
};
export const ANCLA_SECCION: Record<string, string> = {
  hero: 'inicio',
  coleccion: 'coleccion',
  mujer: 'mujer',
  banners: 'novedades',
  angulos: 'angulos',
  tienda: 'tienda',
};
