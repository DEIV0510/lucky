// ─────────────────────────────────────────────────────────────────────────────
//  CATÁLOGO
//  Para sumar un producto: agregar sus fichas en scripts/imagenes.config.mjs,
//  correr `npm run images` y añadir aquí una entrada con sus variantes.
//  `foto` es el id de la ficha (mismo nombre que en imagenes.config.mjs).
//  Precios en pesos colombianos, sin puntos. No se publican existencias:
//  la disponibilidad de cada talla se confirma por WhatsApp.
// ─────────────────────────────────────────────────────────────────────────────
import imagenes from './imagenes.json';

export type Vista = 'frente' | 'espalda' | 'lado';

export interface Variante {
  /** id en la URL: ?color=negro */
  color: string;
  nombre: string;
  /** id de la foto en imagenes.json */
  foto: keyof typeof imagenes.productos;
}

export interface Producto {
  slug: string;
  nombre: string;
  fit: string;
  ref: string;
  precio: number;
  tallas: number[];
  resumen: string;
  variantes: Variante[];
}

export const productos: Producto[] = [
  {
    slug: 'relax-fit-tiktok-liso-063',
    nombre: 'Relax Fit TikTok Liso',
    fit: 'Relax Fit',
    ref: '063',
    precio: 65000,
    tallas: [28, 30, 32, 34, 36],
    resumen: 'Corte relajado de pierna recta y cinco bolsillos. Liso: sin rotos ni desgastes.',
    variantes: [
      { color: 'gris-oscuro', nombre: 'Gris oscuro', foto: '063-gris-oscuro' },
      { color: 'negro', nombre: 'Negro', foto: '063-negro' },
      { color: 'gris-claro', nombre: 'Gris claro', foto: '063-gris-claro' },
    ],
  },
  {
    slug: 'baggy-extra-cargo-069',
    nombre: 'Baggy Extra Cargo',
    fit: 'Baggy Cargo',
    ref: '069',
    precio: 80000,
    tallas: [28, 30, 32, 34],
    resumen: 'Pierna amplia con bolsillos cargo a los lados.',
    variantes: [{ color: 'negro', nombre: 'Negro', foto: '069-negro' }],
  },
  {
    slug: 'baggy-extra-cargo-070',
    nombre: 'Baggy Extra Cargo',
    fit: 'Baggy Cargo',
    ref: '070',
    precio: 80000,
    tallas: [28, 30, 32, 34],
    resumen: 'Pierna amplia con bolsillos cargo a los lados.',
    variantes: [
      { color: 'hielo', nombre: 'Hielo', foto: '070-hielo' },
      { color: 'dirty', nombre: 'Dirty', foto: '070-dirty' },
    ],
  },
];

export const precio = (n: number) => '$' + String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

export const urlProducto = (p: Producto, v?: Variante) =>
  `/coleccion/${p.slug}/${v && v !== p.variantes[0] ? `?color=${v.color}` : ''}`;

export const swatch = (v: Variante) => imagenes.productos[v.foto].swatch;

export const totalTonos = productos.reduce((n, p) => n + p.variantes.length, 0);
